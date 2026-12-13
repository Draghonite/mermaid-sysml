import { ParserRuleContext, TerminalNode } from 'antlr4ng';
import type {
  SysmlAttributeUsage,
  SysmlConnection,
  SysmlConnectionEnd,
  SysmlFlowFeature,
  SysmlInterfaceDef,
  SysmlPartUsage,
  SysmlPortUsage,
  SysmlRequirementConstraint,
} from '../sysmlDb.js';
import { SysmlDB } from '../sysmlDb.js';
import type { SysMLv2Parser } from './generated/SysMLv2Parser.js';
import { SysMLv2Lexer } from './generated/SysMLv2Lexer.js';

const NESTED_BODY = new Set(['usageBody', 'definitionBody', 'interfaceBody', 'enumerationBody']);

interface FeatureInfo {
  name: string;
  typeName?: string;
  subsets?: string;
  redefines?: string;
  multiplicity?: string;
  conjugate: boolean;
  value?: string;
  unit?: string;
}

interface UsageSink {
  addPart(part: SysmlPartUsage): void;
  addPort(port: SysmlPortUsage): void;
  addAttribute(attribute: SysmlAttributeUsage): void;
  addConnection(connection: SysmlConnection): void;
}

/** Walk a `rootNamespace` tree and record the diagram subset `SysmlDB` already renders. */
export function populateModel(tree: ParserRuleContext, parser: SysMLv2Parser, db: SysmlDB): void {
  for (const element of childrenNamed(parser, tree, 'packageBodyElement')) {
    collectPackageElement(parser, element, db, undefined, undefined);
  }
}

function collectPackageElement(
  parser: SysMLv2Parser,
  element: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  docs: string[] | undefined,
): void {
  const imported = childNamed(parser, element, 'importRule');
  if (imported) {
    collectImport(parser, imported, db, packageName);
    return;
  }
  const member = childNamed(parser, element, 'packageMember');
  if (!member) {
    return;
  }
  const definition = childNamed(parser, member, 'definitionElement');
  if (definition) {
    collectDefinition(parser, definition, db, packageName, docs);
    return;
  }
  const usage = childNamed(parser, member, 'usageElement');
  if (usage) {
    dispatchUsage(parser, usage, dbSink(db, undefined, packageName), db, packageName);
  }
}

function collectPackage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  parent: string | undefined,
): void {
  const declaration = childNamed(parser, ctx, 'packageDeclaration');
  const name = identificationName(parser, declaration);
  const body = childNamed(parser, ctx, 'packageBody');
  const docs: string[] = [];
  if (body) {
    for (const element of childrenNamed(parser, body, 'packageBodyElement')) {
      collectPackageElement(parser, element, db, name, docs);
    }
  }
  const doc = joinDocs(docs);
  db.addPackage({
    name,
    ...(doc ? { doc } : {}),
    ...(parent ? { parent } : {}),
  });
}

function collectDefinition(
  parser: SysMLv2Parser,
  element: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  docs: string[] | undefined,
): void {
  const child = childRules(element)[0];
  if (!child) {
    return;
  }
  switch (ruleName(parser, child)) {
    case 'package':
    case 'libraryPackage':
      collectPackage(parser, child, db, packageName);
      return;
    case 'partDefinition':
      collectPartDefinition(parser, child, db, packageName);
      return;
    case 'portDefinition':
      collectPortDefinition(parser, child, db, packageName);
      return;
    case 'interfaceDefinition':
      collectInterfaceDefinition(parser, child, db, packageName);
      return;
    case 'connectionDefinition':
      collectConnectionDefinition(parser, child, db, packageName);
      return;
    case 'enumerationDefinition':
      collectEnumerationDefinition(parser, child, db, packageName);
      return;
    case 'annotatingElement': {
      const doc = documentationText(parser, child);
      if (doc && docs) {
        docs.push(doc);
      }
      return;
    }
    default:
      return;
  }
}

function collectPartDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const definition = childNamed(parser, ctx, 'definition');
  const declaration = definition ? childNamed(parser, definition, 'definitionDeclaration') : undefined;
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = definition ? childNamed(parser, definition, 'definitionBody') : undefined;
  const docs: string[] = [];
  if (body) {
    walkDefinitionBody(parser, body, dbSink(db, name), db, packageName, docs);
  }
  const doc = joinDocs(docs);
  db.addPartDef({
    name,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectPortDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const definition = childNamed(parser, ctx, 'definition');
  const declaration = definition ? childNamed(parser, definition, 'definitionDeclaration') : undefined;
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = definition ? childNamed(parser, definition, 'definitionBody') : undefined;
  const collected = body ? collectPortBody(parser, body) : { flows: [], docs: [] };
  const doc = joinDocs(collected.docs);
  db.addPortDef({
    name,
    flows: collected.flows,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectPortBody(
  parser: SysMLv2Parser,
  body: ParserRuleContext,
): { flows: SysmlFlowFeature[]; docs: string[] } {
  const flows: SysmlFlowFeature[] = [];
  const docs: string[] = [];
  for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
    const doc = documentationText(parser, item);
    if (doc) {
      docs.push(doc);
    }
    const usage =
      descendant(parser, item, 'defaultReferenceUsage') ??
      descendant(parser, item, 'referenceUsage') ??
      descendant(parser, item, 'attributeUsage');
    if (!usage) {
      continue;
    }
    const direction = directionOf(parser, usage);
    if (!direction) {
      continue;
    }
    const feature = featureOf(parser, usage);
    flows.push({
      direction,
      name: feature.name,
      ...(feature.typeName ? { typeName: feature.typeName } : {}),
      ...(feature.subsets ? { subsets: feature.subsets } : {}),
    });
  }
  return { flows, docs };
}

function collectInterfaceDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const declaration = childNamed(parser, ctx, 'definitionDeclaration');
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = childNamed(parser, ctx, 'interfaceBody');
  const definition: SysmlInterfaceDef = {
    name,
    ends: [],
    flows: [],
    ...(specializes ? { specializes } : {}),
    ...(packageName ? { packageName } : {}),
  };
  const docs: string[] = [];
  if (body) {
    for (const item of childrenNamed(parser, body, 'interfaceBodyItem')) {
      const doc = documentationText(parser, item);
      if (doc) {
        docs.push(doc);
      }
      const end =
        descendant(parser, item, 'defaultInterfaceEnd') ?? descendant(parser, item, 'endOccurrenceUsageElement');
      if (end) {
        const feature = featureOf(parser, end);
        definition.ends.push({ name: feature.name, typeName: feature.typeName ?? '' });
        continue;
      }
      const flow = descendant(parser, item, 'flowUsage');
      if (!flow) {
        continue;
      }
      const endpoints = descendants(parser, flow, 'flowEnd').map((node) => node.getText());
      if (endpoints[0] && endpoints[1]) {
        definition.flows.push({ source: endpoints[0], target: endpoints[1] });
      }
    }
  }
  const doc = joinDocs(docs);
  if (doc) {
    definition.doc = doc;
  }
  db.addInterfaceDef(definition);
}

function collectConnectionDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const definition = childNamed(parser, ctx, 'definition');
  const declaration = definition ? childNamed(parser, definition, 'definitionDeclaration') : undefined;
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = definition ? childNamed(parser, definition, 'definitionBody') : undefined;
  const ends: SysmlConnectionEnd[] = [];
  const docs: string[] = [];
  if (body) {
    for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
      const doc = documentationText(parser, item);
      if (doc) {
        docs.push(doc);
      }
      const end = childNamed(parser, item, 'endOccurrenceUsageElement');
      if (!end) {
        continue;
      }
      const feature = featureOf(parser, end);
      ends.push({ name: feature.name, typeName: feature.typeName ?? '' });
    }
  }
  const doc = joinDocs(docs);
  db.addConnectionDef({
    name,
    ends,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectRequirement(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const declaration = descendant(parser, ctx, 'usageDeclaration', NESTED_BODY);
  const name = identificationName(parser, declaration);
  const shortName = shortNameOf(parser, declaration);
  const body = childNamed(parser, ctx, 'requirementBody');
  const docs: string[] = [];
  let subject: { name: string; typeName?: string } | undefined;
  let frame: string | undefined;
  const constraints: SysmlRequirementConstraint[] = [];
  if (body) {
    for (const item of childrenNamed(parser, body, 'requirementBodyItem')) {
      const doc = documentationText(parser, item);
      if (doc) {
        docs.push(doc);
      }
      const subjectUsage = descendant(parser, item, 'subjectUsage');
      if (subjectUsage) {
        const feature = featureOf(parser, subjectUsage);
        subject = {
          name: feature.name,
          ...(feature.typeName ? { typeName: feature.typeName } : {}),
        };
      }
      const framed = descendant(parser, item, 'framedConcernUsage');
      if (framed) {
        frame = nonempty(descendant(parser, framed, 'ownedReferenceSubsetting')?.getText());
      }
      const constraint = descendant(parser, item, 'requirementConstraintMember');
      if (constraint) {
        const kindText = descendant(parser, constraint, 'requirementKind')?.getText();
        const expression = descendant(parser, constraint, 'ownedExpression');
        const text = expression ? spacedText(parser, expression) : '';
        if (text) {
          constraints.push({ kind: kindText === 'assume' ? 'assume' : 'require', text });
        }
      }
    }
  }
  const doc = joinDocs(docs);
  db.addRequirement({
    name,
    constraints,
    ...(shortName ? { shortName } : {}),
    ...(doc ? { doc } : {}),
    ...(subject ? { subject } : {}),
    ...(frame ? { frame } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectSatisfaction(parser: SysMLv2Parser, ctx: ParserRuleContext, db: SysmlDB): void {
  const requirement = descendant(parser, ctx, 'ownedReferenceSubsetting', NESTED_BODY)?.getText() ?? '';
  const by = descendant(parser, ctx, 'featureChainMember', NESTED_BODY)?.getText() ?? '';
  if (!requirement) {
    return;
  }
  db.addSatisfaction({ requirement, by });
}

function collectEnumerationDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const declaration = childNamed(parser, ctx, 'definitionDeclaration');
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = childNamed(parser, ctx, 'enumerationBody');
  const literals: string[] = [];
  const docs: string[] = [];
  if (body) {
    for (const member of childRules(body)) {
      const kind = ruleName(parser, member);
      if (kind === 'annotatingMember') {
        const doc = documentationText(parser, member);
        if (doc) {
          docs.push(doc);
        }
        continue;
      }
      if (kind !== 'enumerationUsageMember') {
        continue;
      }
      const literal = featureOf(parser, member).name;
      if (literal) {
        literals.push(literal);
      }
    }
  }
  const doc = joinDocs(docs);
  db.addEnumDef({
    name,
    literals,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectImport(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const visibilityText = descendant(parser, ctx, 'visibilityIndicator')?.getText();
  const visibility = visibilityText === 'private' || visibilityText === 'public' ? visibilityText : undefined;
  const path = childNamed(parser, ctx, 'importDeclaration')?.getText() ?? '';
  db.addImport({
    path,
    ...(visibility ? { visibility } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function walkDefinitionBody(
  parser: SysMLv2Parser,
  body: ParserRuleContext,
  sink: UsageSink,
  db: SysmlDB,
  packageName: string | undefined,
  docs: string[],
): void {
  for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
    const imported = childNamed(parser, item, 'importRule');
    if (imported) {
      collectImport(parser, imported, db, packageName);
      continue;
    }
    const content = childNamed(parser, item, 'definitionBodyItemContent');
    const definition = content ? childNamed(parser, content, 'definitionElement') : undefined;
    if (definition) {
      collectDefinition(parser, definition, db, packageName, docs);
      continue;
    }
    const usage =
      childNamed(parser, item, 'occurrenceUsageElement') ??
      (content ? childNamed(parser, content, 'nonOccurrenceUsageElement') : undefined);
    if (usage) {
      dispatchUsage(parser, usage, sink, db, packageName);
    }
  }
}

function dispatchUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  sink: UsageSink,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  switch (ruleName(parser, ctx)) {
    case 'partUsage':
      sink.addPart(buildPartUsage(parser, ctx, db, packageName));
      return;
    case 'portUsage':
      sink.addPort(buildPortUsage(parser, ctx));
      return;
    case 'attributeUsage':
      sink.addAttribute(buildAttribute(parser, ctx));
      return;
    case 'connectionUsage': {
      const connection = connectionFrom(parser, ctx, 'connectorPart', 'connectorEndMember');
      if (connection) {
        sink.addConnection(connection);
      }
      return;
    }
    case 'interfaceUsage': {
      const connection = interfaceConnectionFrom(parser, ctx);
      if (connection) {
        sink.addConnection(connection);
      }
      return;
    }
    case 'requirementUsage':
      collectRequirement(parser, ctx, db, packageName);
      return;
    case 'satisfyRequirementUsage':
      collectSatisfaction(parser, ctx, db);
      return;
    default:
      for (const child of childRules(ctx)) {
        dispatchUsage(parser, child, sink, db, packageName);
      }
  }
}

function buildPartUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): SysmlPartUsage {
  const feature = featureOf(parser, ctx);
  const usage: SysmlPartUsage = {
    kind: 'part',
    name: feature.name,
    typeName: feature.typeName ?? '',
  };
  if (feature.multiplicity) {
    usage.multiplicity = feature.multiplicity;
  }
  if (feature.subsets) {
    usage.subsets = feature.subsets;
  }
  const body = usageDefinitionBody(parser, ctx);
  if (body) {
    walkDefinitionBody(parser, body, nestedSink(usage), db, packageName, []);
  }
  return usage;
}

function buildPortUsage(parser: SysMLv2Parser, ctx: ParserRuleContext): SysmlPortUsage {
  const feature = featureOf(parser, ctx);
  const usage: SysmlPortUsage = {
    kind: 'port',
    name: feature.name,
    conjugate: feature.conjugate,
  };
  if (feature.typeName) {
    usage.typeName = feature.typeName;
  }
  if (feature.multiplicity) {
    usage.multiplicity = feature.multiplicity;
  }
  return usage;
}

function buildAttribute(parser: SysMLv2Parser, ctx: ParserRuleContext): SysmlAttributeUsage {
  const feature = featureOf(parser, ctx);
  const usage: SysmlAttributeUsage = { kind: 'attribute', name: feature.name };
  if (feature.typeName) {
    usage.typeName = feature.typeName;
  }
  if (feature.subsets) {
    usage.subsets = feature.subsets;
  }
  if (feature.redefines) {
    usage.redefines = feature.redefines;
  }
  if (feature.value) {
    usage.value = feature.value;
  }
  if (feature.unit) {
    usage.unit = feature.unit;
  }
  if (feature.multiplicity) {
    usage.multiplicity = feature.multiplicity;
  }
  return usage;
}

function connectionFrom(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  partRule: 'connectorPart' | 'interfacePart',
  endRule: 'connectorEndMember' | 'interfaceEndMember',
): SysmlConnection | undefined {
  const part = descendant(parser, ctx, partRule, NESTED_BODY);
  if (!part) {
    return undefined;
  }
  const binaryName = partRule === 'connectorPart' ? 'binaryConnectorPart' : 'binaryInterfacePart';
  const naryName = partRule === 'connectorPart' ? 'naryConnectorPart' : 'naryInterfacePart';
  const host = childNamed(parser, part, binaryName) ?? childNamed(parser, part, naryName) ?? part;
  const ends = childrenNamed(parser, host, endRule)
    .map((member) => referenceText(parser, member))
    .filter((endpoint) => endpoint.length > 0);
  if (!ends[0] || !ends[1]) {
    return undefined;
  }
  const declaration = childNamed(parser, ctx, 'usageDeclaration');
  const declared = declaration ? featureOf(parser, declaration) : undefined;
  const name = declared?.name ?? '';
  return {
    source: ends[0],
    target: ends[1],
    ...(name ? { name } : {}),
    ...(declared?.typeName ? { typeName: declared.typeName } : {}),
  };
}

function interfaceConnectionFrom(parser: SysMLv2Parser, ctx: ParserRuleContext): SysmlConnection | undefined {
  const connection = connectionFrom(parser, ctx, 'interfacePart', 'interfaceEndMember');
  if (!connection) {
    return undefined;
  }
  const declaration = descendant(parser, ctx, 'usageDeclaration', new Set(['interfaceBody', 'interfacePart']));
  const feature = declaration ? featureOf(parser, declaration) : undefined;
  if (feature?.name) {
    connection.name = feature.name;
  }
  if (feature?.typeName) {
    connection.interfaceDef = feature.typeName;
  }
  return connection;
}

function featureOf(parser: SysMLv2Parser, ctx: ParserRuleContext): FeatureInfo {
  const declaration =
    ruleName(parser, ctx) === 'usageDeclaration' ? ctx : descendant(parser, ctx, 'usageDeclaration', NESTED_BODY);
  const searchRoot = declaration ?? ctx;
  const conjugated = descendant(parser, searchRoot, 'conjugatedPortTyping', NESTED_BODY);
  const typing = descendant(parser, searchRoot, 'ownedFeatureTyping', NESTED_BODY);
  const subsetting = descendant(parser, searchRoot, 'ownedSubsetting', NESTED_BODY);
  const redefinition = descendant(parser, searchRoot, 'ownedRedefinition', NESTED_BODY);
  const bounds = descendant(parser, searchRoot, 'multiplicityBounds', NESTED_BODY);
  const expression = descendant(parser, ctx, 'ownedExpression', NESTED_BODY);
  const literal = splitLiteral(expression?.getText());
  let typeName = nonempty(typing?.getText());
  let conjugate = false;
  if (conjugated) {
    typeName = nonempty(childNamed(parser, conjugated, 'qualifiedName')?.getText());
    conjugate = true;
  }
  return {
    name: identificationName(parser, declaration),
    conjugate,
    ...(typeName ? { typeName } : {}),
    ...(nonempty(subsetting?.getText()) ? { subsets: subsetting?.getText() } : {}),
    ...(nonempty(redefinition?.getText()) ? { redefines: redefinition?.getText() } : {}),
    ...(multiplicityText(bounds?.getText()) ? { multiplicity: multiplicityText(bounds?.getText()) } : {}),
    ...literal,
  };
}

function usageDefinitionBody(parser: SysMLv2Parser, usage: ParserRuleContext): ParserRuleContext | undefined {
  // `partUsage` is `PART usage`, so the body is nested under the inner `usage` rule.
  // The first `definitionBody` is this usage's own body; nested parts sit inside it.
  return descendant(parser, usage, 'definitionBody');
}

function identificationNames(parser: SysMLv2Parser, declaration: ParserRuleContext | undefined): string[] {
  if (!declaration) {
    return [];
  }
  const identification = childNamed(parser, declaration, 'identification');
  if (!identification) {
    return [];
  }
  return childrenNamed(parser, identification, 'name').map((name) => stripQuotes(name.getText()));
}

function identificationName(parser: SysMLv2Parser, declaration: ParserRuleContext | undefined): string {
  const names = identificationNames(parser, declaration);
  return names[names.length - 1] ?? '';
}

function shortNameOf(parser: SysMLv2Parser, declaration: ParserRuleContext | undefined): string | undefined {
  const names = identificationNames(parser, declaration);
  return names.length > 1 ? names[0] : undefined;
}

function stripQuotes(text: string): string {
  return text.length >= 2 && text.startsWith("'") && text.endsWith("'") ? text.slice(1, -1) : text;
}

function spacedText(parser: SysMLv2Parser, ctx: ParserRuleContext): string {
  const interval = ctx.getSourceInterval();
  let text = '';
  for (let index = interval.start; index <= interval.stop; index += 1) {
    const token = parser.tokenStream.get(index);
    const piece = token.text ?? '';
    if (!piece || token.channel !== 0) {
      continue;
    }
    if (text.length === 0) {
      text = piece;
      continue;
    }
    const tightLeft = /[([.]$/.test(text);
    const tightRight = /^[.,;)\]]/.test(piece);
    text += tightLeft || tightRight ? piece : ` ${piece}`;
  }
  return text;
}

function specializesOf(parser: SysMLv2Parser, declaration: ParserRuleContext | undefined): string[] | undefined {
  if (!declaration) {
    return undefined;
  }
  const part = childNamed(parser, declaration, 'subclassificationPart');
  if (!part) {
    return undefined;
  }
  const names = childrenNamed(parser, part, 'ownedSubclassification')
    .map((node) => node.getText())
    .filter((name) => name.length > 0);
  return names.length > 0 ? names : undefined;
}

function directionOf(parser: SysMLv2Parser, ctx: ParserRuleContext): 'in' | 'out' | 'inout' | undefined {
  const text = descendant(parser, ctx, 'featureDirection', NESTED_BODY)?.getText();
  if (text === 'in' || text === 'out' || text === 'inout') {
    return text;
  }
  return undefined;
}

function documentationText(parser: SysMLv2Parser, ctx: ParserRuleContext): string | undefined {
  const doc = ruleName(parser, ctx) === 'documentation' ? ctx : descendant(parser, ctx, 'documentation');
  if (!doc) {
    return undefined;
  }
  const comment = findTerminal(doc, SysMLv2Lexer.REGULAR_COMMENT);
  if (!comment) {
    return undefined;
  }
  const text = docText(comment.getText());
  return text.length > 0 ? text : undefined;
}

function referenceText(parser: SysMLv2Parser, member: ParserRuleContext): string {
  const nested =
    childNamed(parser, member, 'connectorEnd') ??
    childNamed(parser, member, 'interfaceEnd') ??
    member;
  return (
    childNamed(parser, nested, 'ownedReferenceSubsetting')?.getText() ??
    descendant(parser, nested, 'ownedReferenceSubsetting')?.getText() ??
    ''
  );
}

function dbSink(db: SysmlDB, owner: string | undefined, packageName?: string): UsageSink {
  return {
    addPart(part) {
      if (owner) {
        part.owner = owner;
      } else if (packageName) {
        part.packageName = packageName;
      }
      db.addUsage(part);
    },
    addPort(port) {
      if (owner) {
        port.owner = owner;
      }
      db.addUsage(port);
    },
    addAttribute(attribute) {
      if (owner) {
        attribute.owner = owner;
      }
      db.addUsage(attribute);
    },
    addConnection(connection) {
      db.addConnection(connection);
    },
  };
}

function nestedSink(usage: SysmlPartUsage): UsageSink {
  return {
    addPart(part) {
      part.owner = usage.name;
      usage.children = [...(usage.children ?? []), part];
    },
    addPort(port) {
      port.owner = usage.name;
      usage.ports = [...(usage.ports ?? []), port];
    },
    addAttribute(attribute) {
      attribute.owner = usage.name;
      usage.attributes = [...(usage.attributes ?? []), attribute];
    },
    addConnection(connection) {
      usage.connections = [...(usage.connections ?? []), connection];
    },
  };
}

function ruleName(parser: SysMLv2Parser, ctx: ParserRuleContext): string {
  return parser.ruleNames[ctx.ruleIndex] ?? '';
}

function childRules(ctx: ParserRuleContext): ParserRuleContext[] {
  return (ctx.children ?? []).filter((child): child is ParserRuleContext => child instanceof ParserRuleContext);
}

function childrenNamed(parser: SysMLv2Parser, ctx: ParserRuleContext, name: string): ParserRuleContext[] {
  return childRules(ctx).filter((child) => ruleName(parser, child) === name);
}

function childNamed(parser: SysMLv2Parser, ctx: ParserRuleContext, name: string): ParserRuleContext | undefined {
  return childrenNamed(parser, ctx, name)[0];
}

function descendant(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  name: string,
  stop: ReadonlySet<string> = new Set(),
): ParserRuleContext | undefined {
  for (const child of childRules(ctx)) {
    const childName = ruleName(parser, child);
    if (childName === name) {
      return child;
    }
    if (stop.has(childName)) {
      continue;
    }
    const found = descendant(parser, child, name, stop);
    if (found) {
      return found;
    }
  }
  return undefined;
}

function descendants(parser: SysMLv2Parser, ctx: ParserRuleContext, name: string): ParserRuleContext[] {
  const found: ParserRuleContext[] = [];
  for (const child of childRules(ctx)) {
    const childName = ruleName(parser, child);
    if (childName === name) {
      found.push(child);
    } else if (!NESTED_BODY.has(childName)) {
      found.push(...descendants(parser, child, name));
    }
  }
  return found;
}

function findTerminal(ctx: ParserRuleContext, tokenType: number): TerminalNode | undefined {
  for (const child of ctx.children ?? []) {
    if (child instanceof TerminalNode && child.symbol.type === tokenType) {
      return child;
    }
    if (child instanceof ParserRuleContext) {
      const found = findTerminal(child, tokenType);
      if (found) {
        return found;
      }
    }
  }
  return undefined;
}

function docText(image: string): string {
  const inner = image.replace(/^\/\*+/, '').replace(/\*+\/$/, '');
  return inner
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/, '').trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .trim();
}

function splitLiteral(expression: string | undefined): { value?: string; unit?: string } {
  if (!expression) {
    return {};
  }
  const withUnit = /^(.+?)\[([A-Za-z_][A-Za-z0-9_]*)\]$/.exec(expression);
  if (withUnit?.[1] && withUnit[2]) {
    return { value: withUnit[1], unit: withUnit[2] };
  }
  return { value: expression };
}

function multiplicityText(bounds: string | undefined): string | undefined {
  if (!bounds) {
    return undefined;
  }
  const inner = bounds.startsWith('[') && bounds.endsWith(']') ? bounds.slice(1, -1) : bounds;
  return inner.length > 0 ? inner : undefined;
}

function nonempty(value: string | undefined): string | undefined {
  return value && value.length > 0 ? value : undefined;
}

function joinDocs(docs: string[]): string | undefined {
  return docs.length > 0 ? docs.join('\n') : undefined;
}
