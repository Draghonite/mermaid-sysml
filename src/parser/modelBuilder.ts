import { ParserRuleContext, TerminalNode } from 'antlr4ng';
import type {
  SysmlActionControl,
  SysmlStateMember,
  SysmlStateTransition,
  SysmlExpose,
  SysmlViewUsage,
  SysmlConstructUsage,
  SysmlAttributeUsage,
  SysmlConnection,
  SysmlConnectionEnd,
  SysmlFlowFeature,
  SysmlInterfaceDef,
  SysmlPartUsage,
  SysmlOccurrenceMember,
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
let unrestrictedDb: SysmlDB | undefined;

export function populateModel(tree: ParserRuleContext, parser: SysMLv2Parser, db: SysmlDB): void {
  unrestrictedDb = db;
  try {
    for (const element of childrenNamed(parser, tree, 'packageBodyElement')) {
      collectPackageElement(parser, element, db, undefined, undefined);
    }
  } finally {
    unrestrictedDb = undefined;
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
  owner?: string,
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
    case 'actionDefinition':
      collectActionDefinition(parser, child, db, packageName);
      return;
    case 'itemDefinition':
      collectSimpleDefinition(parser, child, db, packageName, 'item');
      return;
    case 'allocationDefinition':
      collectSimpleDefinition(parser, child, db, packageName, 'allocation');
      return;
    case 'metadataDefinition':
      collectSimpleDefinition(parser, child, db, packageName, 'metadata');
      return;
    case 'renderingDefinition':
      collectSimpleDefinition(parser, child, db, packageName, 'rendering');
      return;
    case 'occurrenceDefinition':
      collectSimpleDefinition(parser, child, db, packageName, 'occurrence');
      return;
    case 'flowDefinition':
      collectSimpleDefinition(parser, child, db, packageName, 'flow');
      return;
    case 'individualDefinition':
      collectSimpleDefinition(parser, child, db, packageName, 'individual');
      return;
    case 'attributeDefinition':
      collectSimpleDefinition(parser, child, db, packageName, 'attribute');
      return;
    case 'extendedDefinition':
      collectExtendedDefinition(parser, child, db, packageName);
      return;
    case 'calculationDefinition':
      collectCalculationDefinition(parser, child, db, packageName);
      return;
    case 'constraintDefinition':
      collectConstraintDefinition(parser, child, db, packageName);
      return;
    case 'requirementDefinition':
      collectRequirementLike(parser, child, db, packageName, 'requirement');
      return;
    case 'viewpointDefinition':
      collectRequirementLike(parser, child, db, packageName, 'viewpoint');
      return;
    case 'concernDefinition':
      collectRequirementLike(parser, child, db, packageName, 'concern');
      return;
    case 'analysisCaseDefinition':
      collectCaseLike(parser, child, db, packageName, 'analysis');
      return;
    case 'caseDefinition':
      collectCaseLike(parser, child, db, packageName, 'case');
      return;
    case 'verificationCaseDefinition':
      collectCaseLike(parser, child, db, packageName, 'verification');
      return;
    case 'useCaseDefinition':
      collectCaseLike(parser, child, db, packageName, 'use case');
      return;
    case 'viewDefinition':
      collectViewDefinition(parser, child, db, packageName);
      return;
    case 'stateDefinition':
      collectStateDefinition(parser, child, db, packageName);
      return;
    case 'dependency':
      collectDependency(parser, child, db, packageName);
      return;
    case 'annotatingElement': {
      const doc = documentationText(parser, child);
      if (doc && docs) {
        docs.push(doc);
      }
      const comment = childNamed(parser, child, 'comment');
      if (comment) {
        collectComment(parser, comment, db, packageName);
      }
      const representation = childNamed(parser, child, 'textualRepresentation');
      if (representation) {
        collectTextualRepresentation(parser, representation, db, packageName, owner);
      }
      const metadata = childNamed(parser, child, 'metadataFeature');
      if (metadata) {
        collectMetadataFeature(parser, metadata, db, packageName, owner);
      }
      return;
    }
    default:
      return;
  }
}

function collectActionDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const declaration = childNamed(parser, ctx, 'definitionDeclaration');
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = childNamed(parser, ctx, 'actionBody');
  const collected = body ? collectActionBody(parser, body) : { parameters: [], actions: [], successions: [], controls: [], docs: [], performs: [] };
  const doc = joinDocs(collected.docs);
  db.addActionDef({
    name,
    parameters: collected.parameters,
    actions: collected.actions,
    successions: collected.successions,
    ...(collected.controls.length > 0 ? { controls: collected.controls } : {}),
    ...(collected.performs.length > 0 ? { performs: collected.performs } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectActionBody(parser: SysMLv2Parser, body: ParserRuleContext): {
  parameters: { direction?: 'in' | 'out' | 'inout'; name: string; typeName?: string }[];
  actions: string[];
  successions: { source: string; target: string }[];
  controls: SysmlActionControl[];
  docs: string[];
  performs: string[];
} {
  const parameters: { direction?: 'in' | 'out' | 'inout'; name: string; typeName?: string }[] = [];
  const actions: string[] = [];
  const successions: { source: string; target: string }[] = [];
  const controls: SysmlActionControl[] = [];
  const docs: string[] = [];
  const performs: string[] = [];
  const used = new Set<string>();
  const stop = new Set(['actionBody', 'ifNode', 'whileLoopNode', 'forLoopNode']);
  for (const item of childrenNamed(parser, body, 'actionBodyItem')) {
    const doc = documentationText(parser, item);
    if (doc) {
      docs.push(doc);
    }
    const itemUsage = descendant(parser, item, 'itemUsage', stop);
    if (itemUsage) {
      const feature = featureOf(parser, itemUsage);
      const direction = directionOf(parser, itemUsage);
      if (feature.name) {
        parameters.push({
          name: feature.name,
          ...(direction ? { direction } : {}),
          ...(feature.typeName ? { typeName: feature.typeName } : {}),
          ...(feature.multiplicity ? { multiplicity: feature.multiplicity } : {}),
        });
      }
    }
    const actionUsage = descendant(parser, item, 'actionUsage', stop);
    if (actionUsage) {
      const feature = featureOf(parser, actionUsage);
      if (feature.name && !actions.includes(feature.name)) {
        actions.push(feature.name);
      }
    }
    const performUsage = descendant(parser, item, 'performActionUsage', stop);
    if (performUsage) {
      const perform = performFrom(parser, performUsage);
      if (perform.name && !actions.includes(perform.name)) {
        actions.push(perform.name);
      }
      if (perform.name && !performs.includes(perform.name)) {
        performs.push(perform.name);
      }
    }
    const actionNode = descendant(parser, item, 'actionNode', new Set(['actionBody']));
    const actionChild = actionNode ? childRules(actionNode)[0] : undefined;
    const controlNode = actionChild && ruleName(parser, actionChild) === 'controlNode' ? childRules(actionChild)[0] : actionChild;
    if (controlNode) {
      const control = controlFrom(parser, controlNode, used);
      if (control) {
        controls.push(control);
      }
    }
    const initial = childNamed(parser, item, 'initialNodeMember');
    if (!initial) {
      continue;
    }
    let previous = bareQualifiedName(descendant(parser, initial, 'qualifiedName', stop)?.getText() ?? '');
    for (const step of childrenNamed(parser, item, 'actionTargetSuccessionMember')) {
      const next = bareQualifiedName(descendant(parser, step, 'qualifiedName', stop)?.getText() ?? '');
      if (previous && next && previous !== next) {
        successions.push({ source: previous, target: next });
      }
      if (next) {
        previous = next;
      }
    }
  }
  return { parameters, actions, successions, controls, docs, performs };
}

function freshName(base: string, used: Set<string>): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let index = 2;
  while (used.has(`${base}-${index}`)) {
    index += 1;
  }
  const name = `${base}-${index}`;
  used.add(name);
  return name;
}

function controlFrom(
  parser: SysMLv2Parser,
  node: ParserRuleContext,
  used: Set<string>,
): SysmlActionControl | undefined {
  const kind = ruleName(parser, node);
  const claim = (fallback: string): string => {
    const declared = identificationName(parser, descendant(parser, node, 'usageDeclaration', NESTED_BODY));
    const name = declared || fallback;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
    return freshName(fallback, used);
  };
  if (kind === 'forkNode' || kind === 'joinNode' || kind === 'decisionNode' || kind === 'mergeNode') {
    const controlKind = kind === 'decisionNode' ? 'decide' : kind === 'forkNode' ? 'fork' : kind === 'joinNode' ? 'join' : 'merge';
    return { kind: controlKind, name: claim(controlKind) };
  }
  if (kind === 'terminateNode') {
    return { kind: 'terminate', name: claim('terminate') };
  }
  if (kind === 'sendNode') {
    const params = descendants(parser, node, 'nodeParameter')
      .map((parameter) => parameter.getText())
      .filter((text) => text.length > 0);
    const text = params.length > 1 ? `${params[0]} to ${params[1]}` : params[0];
    return { kind: 'send', name: claim('send'), ...(text ? { text } : {}) };
  }
  if (kind === 'acceptNode') {
    const text = descendant(parser, node, 'acceptParameterPart', NESTED_BODY)?.getText();
    return { kind: 'accept', name: claim('accept'), ...(text ? { text } : {}) };
  }
  if (kind === 'assignmentNode') {
    const target = descendant(parser, node, 'featureChainMember', NESTED_BODY)?.getText() ?? '';
    const value = descendants(parser, node, 'nodeParameter')[0]?.getText() ?? '';
    const text = target && value ? `${target} := ${value}` : target || value;
    return { kind: 'assign', name: claim('assign'), ...(text ? { text } : {}) };
  }
  if (kind === 'ifNode') {
    const condition = descendant(parser, node, 'ownedExpression', NESTED_BODY);
    const bodies = childrenNamed(parser, node, 'actionBodyParameterMember');
    const lines = [
      ...(condition ? [spacedText(parser, condition)] : []),
      ...bodies.map((body, index) => {
        const names = descendants(parser, body, 'actionUsage').map((usage) => featureOf(parser, usage).name).filter((step) => step.length > 0);
        const label = index === 0 ? 'then' : 'else';
        return names.length > 0 ? `${label} ${names.join(', ')}` : '';
      }),
    ].filter((line) => line.length > 0);
    return { kind: 'if', name: freshName('if', used), ...(lines.length > 0 ? { text: lines.join('\n') } : {}) };
  }
  if (kind === 'whileLoopNode') {
    const condition = descendant(parser, node, 'ownedExpression', NESTED_BODY);
    const body = childNamed(parser, node, 'actionBodyParameterMember');
    const names = body
      ? descendants(parser, body, 'actionUsage').map((usage) => featureOf(parser, usage).name).filter((step) => step.length > 0)
      : [];
    const lines = [...(condition ? [spacedText(parser, condition)] : []), ...names];
    return { kind: 'while', name: freshName('while', used), ...(lines.length > 0 ? { text: lines.join('\n') } : {}) };
  }
  if (kind === 'forLoopNode') {
    const variable = identificationName(parser, descendant(parser, node, 'usageDeclaration', NESTED_BODY));
    const collection = descendants(parser, node, 'nodeParameter')[0]?.getText() ?? '';
    const body = childNamed(parser, node, 'actionBodyParameterMember');
    const names = body
      ? descendants(parser, body, 'actionUsage').map((usage) => featureOf(parser, usage).name).filter((step) => step.length > 0)
      : [];
    const lines = [`${variable} in ${collection}`.trim(), ...names].filter((line) => line.length > 0 && line !== 'in');
    return { kind: 'for', name: freshName('for', used), ...(lines.length > 0 ? { text: lines.join('\n') } : {}) };
  }
  return undefined;
}

function collectSimpleDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  kind: 'item' | 'allocation' | 'metadata' | 'rendering' | 'occurrence' | 'flow' | 'individual' | 'attribute' | 'extended',
  keyword?: string,
): void {
  const definition = childNamed(parser, ctx, 'definition');
  const declaration = definition ? childNamed(parser, definition, 'definitionDeclaration') : undefined;
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = definition ? childNamed(parser, definition, 'definitionBody') : undefined;
  const attributes: SysmlAttributeUsage[] = [];
  const docs: string[] = [];
  if (body) {
    for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
      const doc = documentationText(parser, item);
      if (doc) {
        docs.push(doc);
      }
      const attribute = descendant(parser, item, 'attributeUsage', NESTED_BODY);
      if (attribute) {
        attributes.push(buildAttribute(parser, attribute));
      }
    }
  }
  const doc = joinDocs(docs);
  const members = kind === 'occurrence' && body ? collectOccurrenceMembers(parser, body) : [];
  db.addConstructDef({
    kind,
    name,
    ...(keyword ? { keyword } : {}),
    attributes,
    parameters: [],
    objectives: [],
    actors: [],
    verifies: [],
    includes: [],
    filters: [],
    renderings: [],
    stakeholders: [],
    calcs: [],
    requirements: [],
    constraints: [],
    ...(members.length > 0 ? { members } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

/** `#Metadata def` is a square definition whose keyword is the metadata name (8.2.3.6). */
function collectExtendedDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const keyword = childrenNamed(parser, ctx, 'definitionExtensionKeyword')
    .map((node) => descendant(parser, node, 'prefixMetadataFeature')?.getText() ?? '')
    .filter((name) => name.length > 0)
    .join(' ');
  collectSimpleDefinition(parser, ctx, db, packageName, 'extended', keyword);
}

/** Folded `«rep»` note. The dashed line runs to the element that owns the representation (8.2.3.4). */
function collectTextualRepresentation(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string | undefined,
): void {
  let language = '';
  let sawLanguage = false;
  for (const child of ctx.children ?? []) {
    if (child instanceof ParserRuleContext) {
      continue;
    }
    const text = child.getText();
    if (text === 'language') {
      sawLanguage = true;
    } else if (sawLanguage && text.startsWith('"') && text.endsWith('"')) {
      language = text.slice(1, -1);
      sawLanguage = false;
    }
  }
  const name = identificationName(parser, ctx);
  const body = docText(findTerminal(ctx, SysMLv2Lexer.REGULAR_COMMENT)?.getText() ?? '');
  db.addRepresentation({
    ...(name ? { name } : {}),
    language,
    body,
    ...(owner ? { owner } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

/** A folded `«metadata»` note. `about` and the owning element are joined by a dashed line (8.2.3.27). */
function collectMetadataFeature(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string | undefined,
): void {
  const declaration = childNamed(parser, ctx, 'metadataFeatureDeclaration');
  const name = declaration ? identificationName(parser, declaration) : '';
  const typing = declaration ? descendant(parser, declaration, 'ownedFeatureTyping', NESTED_BODY)?.getText() : undefined;
  const decl = name && typing ? `${name} : ${typing}` : name || typing;
  const about = childrenNamed(parser, ctx, 'annotation').map((node) => node.getText());
  if (owner && !about.includes(owner)) {
    about.unshift(owner);
  }
  const values: string[] = [];
  const body = childNamed(parser, ctx, 'metadataBody');
  if (body) {
    for (const feature of [...descendants(parser, body, 'metadataBodyFeature'), ...descendants(parser, body, 'metadataBodyUsage')]) {
      const featureName = descendant(parser, feature, 'ownedRedefinition', NESTED_BODY)?.getText() ?? '';
      const expression = descendant(parser, feature, 'ownedExpression', NESTED_BODY);
      const value = expression ? spacedText(parser, expression) : '';
      if (featureName && value) {
        values.push(`${featureName} = ${value}`);
      } else if (featureName) {
        values.push(featureName);
      }
    }
  }
  db.addMetadataFeature({
    ...(decl ? { decl } : {}),
    values,
    about,
    ...(packageName ? { packageName } : {}),
  });
}

/** A folded note. `about` names the elements joined to the note by a dashed line (8.2.3.4). */
function collectComment(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  let keyword = false;
  let locale: string | undefined;
  let sawLocale = false;
  for (const child of ctx.children ?? []) {
    if (child instanceof ParserRuleContext) {
      continue;
    }
    const text = child.getText();
    if (text === 'comment') {
      keyword = true;
    }
    if (text === 'locale') {
      sawLocale = true;
    } else if (sawLocale && text.startsWith('"') && text.endsWith('"')) {
      locale = text.slice(1, -1);
      sawLocale = false;
    }
  }
  const raw = findTerminal(ctx, SysMLv2Lexer.REGULAR_COMMENT)?.getText() ?? '';
  const body = docText(raw);
  const name = identificationName(parser, ctx);
  const about = childrenNamed(parser, ctx, 'annotation').map((node) => node.getText());
  db.addComment({
    ...(name ? { name } : {}),
    ...(locale ? { locale } : {}),
    body,
    about,
    keyword,
    ...(packageName ? { packageName } : {}),
  });
}

/** Dashed arrow from each client to each supplier, or a filled dot when either side has several (8.2.3.3). */
function collectDependency(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const declaration = childNamed(parser, ctx, 'dependencyDeclaration') ?? ctx;
  const name = identificationName(parser, declaration);
  const shortName = shortNameOf(parser, declaration);
  const clients: string[] = [];
  const suppliers: string[] = [];
  let suppliersSide = false;
  const visit = (node: ParserRuleContext): void => {
    for (const child of node.children ?? []) {
      if (!(child instanceof ParserRuleContext)) {
        if (child.getText() === 'to') {
          suppliersSide = true;
        }
        continue;
      }
      const nameOfRule = ruleName(parser, child);
      if (nameOfRule === 'relationshipBody' || nameOfRule === 'identification') {
        continue;
      }
      if (nameOfRule === 'qualifiedName') {
        const text = child.getText();
        if (text) {
          (suppliersSide ? suppliers : clients).push(text);
        }
        continue;
      }
      visit(child);
    }
  };
  visit(ctx);
  db.addDependency({
    ...(name ? { name } : {}),
    ...(shortName ? { shortName } : {}),
    clients,
    suppliers,
    ...(packageName ? { packageName } : {}),
  });
}

/** Timeslices, snapshots, and events declared in an occurrence body (8.2.3.9). */
function collectOccurrenceMembers(parser: SysMLv2Parser, body: ParserRuleContext): SysmlOccurrenceMember[] {
  const members: SysmlOccurrenceMember[] = [];
  for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
    const portion = descendant(parser, item, 'portionUsage', NESTED_BODY);
    if (portion) {
      const kindText = childNamed(parser, portion, 'portionKind')?.getText();
      const feature = featureOf(parser, portion);
      const nested = usageDefinitionBody(parser, portion);
      members.push({
        kind: kindText === 'snapshot' ? 'snapshot' : 'timeslice',
        name: feature.name,
        members: nested ? collectOccurrenceMembers(parser, nested) : [],
      });
      continue;
    }
    const event = descendant(parser, item, 'eventOccurrenceUsage', NESTED_BODY);
    if (!event) {
      continue;
    }
    const declaration = childNamed(parser, event, 'usageDeclaration');
    const reference = descendant(parser, event, 'ownedReferenceSubsetting', NESTED_BODY);
    const referenced = reference ? (descendant(parser, reference, 'qualifiedName')?.getText() ?? reference.getText()) : '';
    const declared = identificationName(parser, declaration);
    if (!declared && referenced) {
      const simple = referenced.includes('::') ? referenced.slice(referenced.lastIndexOf('::') + 2) : referenced;
      members.push({ kind: 'event', name: simple, members: [] });
      continue;
    }
    members.push({
      kind: 'event',
      name: declared,
      members: [],
      ...(referenced ? { eventer: referenced } : {}),
    });
  }
  return members;
}

function collectCalculationDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  collectCalculationLike(parser, ctx, db, packageName, 'calc');
}

function collectConstraintDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  collectCalculationLike(parser, ctx, db, packageName, 'constraint');
}

/**
 * `calc def` and `constraint def` share a calculation body (8.2.3.19, 8.2.3.20).
 * A constraint's result compartment is the Boolean result expression.
 */
function collectCalculationLike(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  kind: 'calc' | 'constraint',
): void {
  const declaration = childNamed(parser, ctx, 'definitionDeclaration');
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = childNamed(parser, ctx, 'calculationBody');
  const part = body ? childNamed(parser, body, 'calculationBodyPart') : undefined;
  const parameters: { direction?: 'in' | 'out' | 'inout'; name: string; typeName?: string; multiplicity?: string }[] = [];
  let result: string | undefined;
  const docs: string[] = [];
  if (part) {
    for (const item of childrenNamed(parser, part, 'calculationBodyItem')) {
      const doc = documentationText(parser, item);
      if (doc) {
        docs.push(doc);
      }
      const returned = descendant(parser, item, 'returnParameterMember');
      if (returned) {
        const feature = featureOf(parser, returned);
        if (feature.name) {
          const typeName = feature.typeName ? ` : ${feature.typeName}` : '';
          const multiplicity = feature.multiplicity ? ` [${feature.multiplicity}]` : '';
          result = `${feature.name}${typeName}${multiplicity}`;
        }
        continue;
      }
      const feature = featureOf(parser, item);
      const direction = directionOf(parser, item);
      if (!feature.name) {
        continue;
      }
      parameters.push({
        name: feature.name,
        ...(direction ? { direction } : {}),
        ...(feature.typeName ? { typeName: feature.typeName } : {}),
        ...(feature.multiplicity ? { multiplicity: feature.multiplicity } : {}),
      });
    }
    const expression = childNamed(parser, part, 'resultExpressionMember');
    const owned = expression ? childNamed(parser, expression, 'ownedExpression') : undefined;
    const text = owned ? spacedText(parser, owned) : '';
    if (kind === 'constraint' && text) {
      result = text;
    }
  }
  const doc = joinDocs(docs);
  db.addConstructDef({
    kind,
    name,
    attributes: [],
    parameters,
    objectives: [],
    actors: [],
    verifies: [],
    includes: [],
    filters: [],
    renderings: [],
    stakeholders: [],
    calcs: [],
    requirements: [],
    constraints: [],
    ...(result ? { result } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

/**
 * `requirement def`, `concern def`, and `viewpoint def` share a requirement body (8.2.3.21, 8.2.3.26).
 * A concern and a viewpoint draw their stakeholders.
 */
function collectRequirementLike(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  kind: 'requirement' | 'viewpoint' | 'concern',
): void {
  const declaration = childNamed(parser, ctx, 'definitionDeclaration');
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = childNamed(parser, ctx, 'requirementBody');
  const docs: string[] = [];
  const requirements: string[] = [];
  const stakeholders: string[] = [];
  const constraints: SysmlRequirementConstraint[] = [];
  let subject: { name: string; typeName?: string } | undefined;
  if (body) {
    for (const item of childrenNamed(parser, body, 'requirementBodyItem')) {
      const doc = documentationText(parser, item);
      if (doc) {
        docs.push(doc);
      }
      const nested = descendant(parser, item, 'requirementUsage');
      if (nested) {
        collectRequirement(parser, nested, db, packageName);
        const nestedName = identificationName(parser, descendant(parser, nested, 'usageDeclaration', NESTED_BODY));
        if (nestedName) {
          requirements.push(nestedName);
        }
        continue;
      }
      const subjectUsage = descendant(parser, item, 'subjectUsage');
      if (subjectUsage) {
        const feature = featureOf(parser, subjectUsage);
        subject = { name: feature.name, ...(feature.typeName ? { typeName: feature.typeName } : {}) };
      }
      const stakeholder = descendant(parser, item, 'stakeholderUsage');
      if (stakeholder && (kind === 'viewpoint' || kind === 'concern')) {
        const feature = featureOf(parser, stakeholder);
        if (feature.name) {
          stakeholders.push(feature.typeName ? `${feature.name} : ${feature.typeName}` : feature.name);
        }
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
  db.addConstructDef({
    kind,
    name,
    attributes: [],
    parameters: [],
    objectives: [],
    actors: [],
    verifies: [],
    includes: [],
    filters: [],
    renderings: [],
    stakeholders,
    calcs: [],
    requirements,
    constraints,
    ...(subject ? { subject } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

/**
 * `case def`, `analysis def`, `verification def`, and `use case def` share a case body
 * (8.2.3.22 through 8.2.3.25). A verification records `verify` targets. A use case records `include` targets.
 */
function collectCaseLike(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  kind: 'analysis' | 'case' | 'verification' | 'use case',
): void {
  const declaration = childNamed(parser, ctx, 'definitionDeclaration');
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = childNamed(parser, ctx, 'caseBody');
  const docs: string[] = [];
  const objectives: string[] = [];
  const actors: string[] = [];
  const verifies: string[] = [];
  const includes: string[] = [];
  const calcs: string[] = [];
  let subject: { name: string; typeName?: string } | undefined;
  if (body) {
    for (const item of childrenNamed(parser, body, 'caseBodyItem')) {
      const doc = documentationText(parser, item);
      if (doc) {
        docs.push(doc);
      }
      const subjectUsage = descendant(parser, item, 'subjectUsage');
      if (subjectUsage) {
        const feature = featureOf(parser, subjectUsage);
        subject = { name: feature.name, ...(feature.typeName ? { typeName: feature.typeName } : {}) };
      }
      const actor = descendant(parser, item, 'actorUsage');
      if (actor) {
        const feature = featureOf(parser, actor);
        if (feature.name) {
          actors.push(feature.typeName ? `${feature.name} : ${feature.typeName}` : feature.name);
        }
      }
      const objective = descendant(parser, item, 'objectiveRequirementUsage');
      if (objective) {
        const feature = featureOf(parser, objective);
        if (feature.name) {
          objectives.push(feature.name);
        }
        if (kind === 'verification') {
          for (const verified of descendants(parser, objective, 'requirementVerificationUsage')) {
            const reference = descendant(parser, verified, 'ownedReferenceSubsetting')?.getText();
            if (reference) {
              verifies.push(reference);
              continue;
            }
            const verifiedFeature = featureOf(parser, verified);
            if (verifiedFeature.name) {
              verifies.push(
                verifiedFeature.typeName ? `${verifiedFeature.name} : ${verifiedFeature.typeName}` : verifiedFeature.name,
              );
            }
          }
        }
      }
      if (kind === 'use case') {
        const included = descendant(parser, item, 'includeUseCaseUsage', new Set(['caseBody']));
        if (included) {
          const reference = descendant(parser, included, 'ownedReferenceSubsetting', new Set(['caseBody']))?.getText();
          if (reference) {
            includes.push(reference);
          } else {
            const includedFeature = featureOf(parser, included);
            if (includedFeature.name) {
              includes.push(
                includedFeature.typeName ? `${includedFeature.name} : ${includedFeature.typeName}` : includedFeature.name,
              );
            }
          }
        }
      }
      const calculation = descendant(parser, item, 'calculationUsage');
      if (calculation) {
        const feature = featureOf(parser, calculation);
        if (feature.name) {
          calcs.push(feature.typeName ? `${feature.name} : ${feature.typeName}` : feature.name);
        }
      }
    }
  }
  const doc = joinDocs(docs);
  db.addConstructDef({
    kind,
    name,
    attributes: [],
    parameters: [],
    objectives,
    actors,
    verifies,
    includes,
    filters: [],
    renderings: [],
    stakeholders: [],
    calcs,
    requirements: [],
    constraints: [],
    ...(subject ? { subject } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

/** A `view def` is a square definition. `filter` and `render` are compartments (8.2.3.26). */
function collectViewDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const declaration = childNamed(parser, ctx, 'definitionDeclaration');
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = childNamed(parser, ctx, 'viewDefinitionBody');
  const filters: string[] = [];
  const renderings: string[] = [];
  const docs: string[] = [];
  if (body) {
    for (const item of childrenNamed(parser, body, 'viewDefinitionBodyItem')) {
      const doc = documentationText(parser, item);
      if (doc) {
        docs.push(doc);
      }
      const filter = descendant(parser, item, 'elementFilterMember');
      const expression = filter ? descendant(parser, filter, 'ownedExpression') : undefined;
      const filterText = expression ? spacedText(parser, expression) : '';
      if (filterText) {
        filters.push(filterText);
      }
      const rendering = descendant(parser, item, 'viewRenderingUsage');
      if (rendering) {
        const reference = descendant(parser, rendering, 'ownedReferenceSubsetting')?.getText();
        if (reference) {
          renderings.push(reference);
        } else {
          const feature = featureOf(parser, rendering);
          if (feature.name) {
            renderings.push(feature.typeName ? `${feature.name} : ${feature.typeName}` : feature.name);
          }
        }
      }
    }
  }
  const doc = joinDocs(docs);
  db.addConstructDef({
    kind: 'view',
    name,
    attributes: [],
    parameters: [],
    objectives: [],
    actors: [],
    verifies: [],
    includes: [],
    filters,
    renderings,
    stakeholders: [],
    calcs: [],
    requirements: [],
    constraints: [],
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectStateDefinition(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const declaration = childNamed(parser, ctx, 'definitionDeclaration');
  const name = identificationName(parser, declaration);
  const specializes = specializesOf(parser, declaration);
  const body = childNamed(parser, ctx, 'stateDefBody');
  const contents = body ? collectStateContents(parser, body) : undefined;
  const doc = joinDocs(contents?.docs ?? []);
  db.addStateDef({
    name,
    states: contents?.states ?? [],
    transitions: contents?.transitions ?? [],
    ...(contents?.parallel ? { parallel: true } : {}),
    ...(contents?.entry ? { entry: contents.entry } : {}),
    ...(contents?.do ? { do: contents.do } : {}),
    ...(contents?.exit ? { exit: contents.exit } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

const STATE_NEST = new Set(['stateDefBody', 'stateUsageBody']);

function collectStateContents(parser: SysMLv2Parser, body: ParserRuleContext): {
  parallel: boolean;
  entry?: string;
  do?: string;
  exit?: string;
  states: SysmlStateMember[];
  transitions: SysmlStateTransition[];
  docs: string[];
} {
  const states: SysmlStateMember[] = [];
  const transitions: SysmlStateTransition[] = [];
  const docs: string[] = [];
  let entry: string | undefined;
  let doAction: string | undefined;
  let exit: string | undefined;
  const actionName = (member: ParserRuleContext | undefined): string | undefined => {
    if (!member) {
      return undefined;
    }
    const action = identificationName(parser, descendant(parser, member, 'usageDeclaration', NESTED_BODY));
    return action.length > 0 ? action : undefined;
  };
  for (const item of childrenNamed(parser, body, 'stateBodyItem')) {
    const doc = documentationText(parser, item);
    if (doc) {
      docs.push(doc);
    }
    entry = actionName(childNamed(parser, item, 'entryActionMember')) ?? entry;
    doAction = actionName(childNamed(parser, item, 'doActionMember')) ?? doAction;
    exit = actionName(childNamed(parser, item, 'exitActionMember')) ?? exit;
    const stateUsage = descendant(parser, item, 'stateUsage', STATE_NEST);
    if (stateUsage) {
      const member = stateMemberFrom(parser, stateUsage, false);
      if (member && !states.some((state) => state.name === member.name)) {
        states.push(member);
      }
    }
    const exhibit = descendant(parser, item, 'exhibitStateUsage', STATE_NEST);
    if (exhibit) {
      const member = stateMemberFrom(parser, exhibit, true);
      if (member && !states.some((state) => state.name === member.name)) {
        states.push(member);
      }
    }
    const transition = descendant(parser, item, 'transitionUsage', STATE_NEST);
    if (!transition) {
      continue;
    }
    const collected = transitionFrom(parser, transition);
    if (collected) {
      transitions.push(collected);
    }
  }
  return {
    parallel: (body.children ?? []).some((child) => child instanceof TerminalNode && child.symbol.type === SysMLv2Lexer.PARALLEL),
    ...(entry ? { entry } : {}),
    ...(doAction ? { do: doAction } : {}),
    ...(exit ? { exit } : {}),
    states,
    transitions,
    docs,
  };
}

function stateMemberFrom(parser: SysMLv2Parser, usage: ParserRuleContext, exhibit: boolean): SysmlStateMember | undefined {
  const feature = featureOf(parser, usage);
  if (!feature.name) {
    return undefined;
  }
  const body = childNamed(parser, usage, 'stateUsageBody');
  const nested = body ? collectStateContents(parser, body) : undefined;
  return {
    name: feature.name,
    ...(exhibit ? { exhibit: true } : {}),
    ...(nested?.parallel ? { parallel: true } : {}),
    ...(feature.typeName ? { ref: true } : {}),
    ...(nested?.entry ? { entry: nested.entry } : {}),
    ...(nested?.do ? { do: nested.do } : {}),
    ...(nested?.exit ? { exit: nested.exit } : {}),
    ...(nested && nested.states.length > 0 ? { states: nested.states } : {}),
    ...(nested && nested.transitions.length > 0 ? { transitions: nested.transitions } : {}),
  };
}

function transitionFrom(parser: SysMLv2Parser, transition: ParserRuleContext): SysmlStateTransition | undefined {
  const source = descendant(parser, transition, 'featureChainMember')?.getText();
  const target = descendant(parser, transition, 'transitionSuccession')?.getText();
  const trigger = descendant(parser, transition, 'acceptParameterPart')?.getText();
  const guardNode = descendant(parser, transition, 'guardExpressionMember');
  const expression = guardNode ? descendant(parser, guardNode, 'ownedExpression') : undefined;
  const guard = expression ? spacedText(parser, expression) : undefined;
  const effectNode = descendant(parser, transition, 'effectBehaviorMember');
  const effectName = effectNode ? identificationName(parser, descendant(parser, effectNode, 'usageDeclaration', NESTED_BODY)) : '';
  if (!source || !target) {
    return undefined;
  }
  return {
    source,
    target,
    ...(trigger ? { trigger } : {}),
    ...(guard ? { guard } : {}),
    ...(effectName ? { effect: effectName } : {}),
  };
}

function collectViewUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const feature = featureOf(parser, ctx);
  const view = feature.name || 'view';
  const body = childNamed(parser, ctx, 'viewBody');
  const renderings: string[] = [];
  if (body) {
    for (const item of childrenNamed(parser, body, 'viewBodyItem')) {
      const rendering = descendant(parser, item, 'viewRenderingUsage');
      if (rendering) {
        const reference = descendant(parser, rendering, 'ownedReferenceSubsetting')?.getText();
        if (reference) {
          renderings.push(reference);
        } else {
          const rendered = featureOf(parser, rendering);
          if (rendered.name) {
            renderings.push(rendered.typeName ? `${rendered.name} : ${rendered.typeName}` : rendered.name);
          }
        }
      }
      const expose = descendant(parser, item, 'expose');
      if (!expose) {
        continue;
      }
      const imported = descendant(parser, expose, 'membershipImport') ?? descendant(parser, expose, 'namespaceImport');
      const path = imported?.getText() ?? '';
      if (!path) {
        continue;
      }
      const kind: SysmlExpose['kind'] = path.endsWith('::**') ? 'recursive' : path.endsWith('::*') ? 'toplevel' : 'member';
      const target = path.replace(/::\*\*$/, '').replace(/::\*$/, '');
      db.addExpose({
        view,
        target,
        path,
        kind,
        ...(feature.typeName ? { viewType: feature.typeName } : {}),
        ...(packageName ? { packageName } : {}),
      });
    }
  }
  if (feature.name) {
    const usage: SysmlViewUsage = {
      name: feature.name,
      renderings,
      ...(feature.typeName ? { typeName: feature.typeName } : {}),
      ...(packageName ? { packageName } : {}),
    };
    db.addViewUsage(usage);
  }
}

function constructUsageKind(rule: string): SysmlConstructUsage['kind'] | undefined {
  switch (rule) {
    case 'itemUsage':
      return 'item';
    case 'occurrenceUsage':
      return 'occurrence';
    case 'individualUsage':
      return 'individual';
    case 'renderingUsage':
      return 'rendering';
    case 'calculationUsage':
      return 'calc';
    case 'constraintUsage':
      return 'constraint';
    case 'concernUsage':
      return 'concern';
    case 'caseUsage':
      return 'case';
    case 'analysisCaseUsage':
      return 'analysis';
    case 'verificationCaseUsage':
      return 'verification';
    case 'useCaseUsage':
      return 'use case';
    case 'viewpointUsage':
      return 'viewpoint';
    default:
      return undefined;
  }
}

function collectConstructUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  kind: SysmlConstructUsage['kind'],
): void {
  const feature = featureOf(parser, ctx);
  if (!feature.name) {
    return;
  }
  db.addConstructUsage({
    kind,
    name: feature.name,
    ...(feature.typeName ? { typeName: feature.typeName } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectExhibit(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string | undefined,
): void {
  if (!owner) {
    return;
  }
  const feature = featureOf(parser, ctx);
  const target = feature.typeName || feature.name;
  if (!target || target === owner) {
    return;
  }
  db.addExhibit({
    source: owner,
    target,
    ...(packageName ? { packageName } : {}),
  });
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
    walkDefinitionBody(parser, body, dbSink(db, name), db, packageName, docs, name);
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
  owner?: string,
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
      collectDefinition(parser, definition, db, packageName, docs, owner);
      continue;
    }
    const usage =
      childNamed(parser, item, 'occurrenceUsageElement') ??
      (content ? childNamed(parser, content, 'nonOccurrenceUsageElement') : undefined);
    if (usage) {
      dispatchUsage(parser, usage, sink, db, packageName, owner);
    }
  }
}

function dispatchUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  sink: UsageSink,
  db: SysmlDB,
  packageName: string | undefined,
  owner?: string,
): void {
  const usageKind = constructUsageKind(ruleName(parser, ctx));
  if (usageKind) {
    collectConstructUsage(parser, ctx, db, packageName, usageKind);
    return;
  }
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
    case 'flowUsage':
      collectFlowEdge(parser, ctx, db, packageName, 'flow');
      return;
    case 'successionFlowUsage':
      collectFlowEdge(parser, ctx, db, packageName, 'succession');
      return;
    case 'message':
      collectFlowEdge(parser, ctx, db, packageName, 'message');
      return;
    case 'allocationUsage':
      collectAllocation(parser, ctx, db, packageName);
      return;
    case 'exhibitStateUsage':
      collectExhibit(parser, ctx, db, packageName, owner);
      return;
    case 'performActionUsage':
      collectPerform(parser, ctx, db, packageName, owner);
      return;
    case 'viewUsage':
      collectViewUsage(parser, ctx, db, packageName);
      return;
    case 'requirementUsage':
      collectRequirement(parser, ctx, db, packageName);
      return;
    case 'satisfyRequirementUsage':
      collectSatisfaction(parser, ctx, db);
      return;
    default:
      for (const child of childRules(ctx)) {
        dispatchUsage(parser, child, sink, db, packageName, owner);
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
    walkDefinitionBody(parser, body, nestedSink(usage), db, packageName, [], usage.name);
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

/** `flow`, `message`, and `succession flow` from one end to another (8.2.3.16). */
function collectFlowEdge(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  kind: 'flow' | 'message' | 'succession',
): void {
  const declaration =
    descendant(parser, ctx, 'usageDeclaration', NESTED_BODY) ??
    descendant(parser, ctx, 'featureDeclaration', NESTED_BODY);
  const name = identificationName(parser, declaration);
  const payload = descendant(parser, ctx, 'payloadFeature', NESTED_BODY)?.getText() ?? '';
  const ends =
    kind === 'message'
      ? descendants(parser, ctx, 'messageEvent').map(
          (member) => descendant(parser, member, 'qualifiedName')?.getText() ?? '',
        )
      : descendants(parser, ctx, 'flowEnd').map((member) => member.getText());
  const source = ends[0] ?? '';
  const target = ends[1] ?? '';
  if (!source || !target) {
    if (kind === 'flow') {
      const identified = descendant(parser, ctx, 'featureIdentification', NESTED_BODY);
      const identifiedName = identified ? (childrenNamed(parser, identified, 'name').at(-1)?.getText() ?? '') : '';
      const usageName = name || identifiedName;
      const typing = descendant(parser, ctx, 'ownedFeatureTyping', NESTED_BODY)?.getText();
      if (usageName) {
        db.addConstructUsage({
          kind: 'flow',
          name: usageName,
          ...(typing ? { typeName: typing } : {}),
          ...(packageName ? { packageName } : {}),
        });
      }
    }
    return;
  }
  db.addFlowEdge({
    kind,
    ...(name ? { name } : {}),
    ...(payload ? { payload } : {}),
    source,
    target,
    ...(packageName ? { packageName } : {}),
  });
}

/** Rounded `«allocation»` node, plus `allocate source to target` when both ends are written (8.2.3.15). */
function collectAllocation(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const declaration = descendant(parser, ctx, 'usageDeclaration', NESTED_BODY);
  const name = identificationName(parser, declaration);
  const part = descendant(parser, ctx, 'connectorPart', NESTED_BODY);
  const host = part
    ? (childNamed(parser, part, 'binaryConnectorPart') ?? childNamed(parser, part, 'naryConnectorPart') ?? part)
    : undefined;
  const ends = host
    ? childrenNamed(parser, host, 'connectorEndMember')
        .map((member) => referenceText(parser, member))
        .filter((endpoint) => endpoint.length > 0)
    : [];
  if (!name && ends.length < 2) {
    return;
  }
  db.addAllocation({
    ...(name ? { name } : {}),
    ...(ends[0] ? { source: ends[0] } : {}),
    ...(ends[1] ? { target: ends[1] } : {}),
    ...(packageName ? { packageName } : {}),
  });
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
  if (typeName) {
    typeName = bareQualifiedName(typeName);
  }
  const subsets = nonempty(subsetting?.getText());
  const redefines = nonempty(redefinition?.getText());
  return {
    name: identificationName(parser, declaration),
    conjugate,
    ...(typeName ? { typeName } : {}),
    ...(subsets ? { subsets: bareQualifiedName(subsets) } : {}),
    ...(redefines ? { redefines: bareQualifiedName(redefines) } : {}),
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
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) {
    const name = text.slice(1, -1);
    unrestrictedDb?.addUnrestricted(name);
    return name;
  }
  return text;
}

function bareQualifiedName(text: string): string {
  return text
    .split('::')
    .map((part) => stripQuotes(part.trim()))
    .join('::');
}

function simpleName(name: string): string {
  const bare = name.includes('::') ? name.slice(name.lastIndexOf('::') + 2) : name;
  return bare.includes('.') ? bare.slice(bare.lastIndexOf('.') + 1) : bare;
}

function performFrom(parser: SysMLv2Parser, ctx: ParserRuleContext): { name: string; performed: string } {
  const declaration = descendant(parser, ctx, 'performActionUsageDeclaration') ?? ctx;
  const referenced = descendant(parser, declaration, 'ownedReferenceSubsetting')?.getText() ?? '';
  const performed = referenced
    .split('.')
    .map((part) => stripQuotes(part.includes('::') ? part.slice(part.lastIndexOf('::') + 2) : part))
    .join('.');
  const declared = identificationName(parser, descendant(parser, declaration, 'usageDeclaration'));
  const name = declared || simpleName(performed);
  return { name, performed: performed || name };
}

function collectPerform(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string | undefined,
): void {
  if (!owner) {
    return;
  }
  const perform = performFrom(parser, ctx);
  if (!perform.name) {
    return;
  }
  db.addPerform({
    performer: owner,
    performed: perform.performed,
    name: perform.name,
    ...(packageName ? { packageName } : {}),
  });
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
  const identification = childNamed(parser, doc, 'identification');
  const names = identification
    ? childrenNamed(parser, identification, 'name').map((name) => stripQuotes(name.getText()))
    : [];
  const label = names[names.length - 1] ?? '';
  if (label && text.length > 0) {
    return `${label}\n${text}`;
  }
  if (label) {
    return label;
  }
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
