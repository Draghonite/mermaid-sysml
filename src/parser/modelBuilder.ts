import { ParserRuleContext, TerminalNode } from 'antlr4ng';
import type {
  SysmlActionControl,
  SysmlActionParameter,
  SysmlStateMember,
  SysmlStateTransition,
  SysmlExpose,
  SysmlViewUsage,
  SysmlConstructUsage,
  SysmlAttributeUsage,
  SysmlConnection,
  SysmlConnectionEnd,
  SysmlFlowFeature,
  SysmlFlowEdge,
  SysmlBinding,
  SysmlInterfaceDef,
  SysmlPartUsage,
  SysmlOccurrenceMember,
  SysmlPortUsage,
  SysmlPrefixed,
  SysmlRequirement,
  SysmlRequirementConstraint,
  SysmlSubject,
} from '../sysmlDb.js';
import { SysmlDB } from '../sysmlDb.js';
import type { SysMLv2Parser } from './generated/SysMLv2Parser.js';
import { SysMLv2Lexer } from './generated/SysMLv2Lexer.js';

const NESTED_BODY = new Set(['usageBody', 'definitionBody', 'interfaceBody', 'enumerationBody', 'calculationBody']);
const STEP_BODY = new Set([...NESTED_BODY, 'actionBody']);
const USAGE_BODY = new Set([...STEP_BODY, 'requirementBody', 'caseBody', 'viewBody', 'stateDefBody', 'stateUsageBody']);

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
  addFlow(flow: SysmlFlowEdge): void;
  addBinding(binding: SysmlBinding): void;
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
  const alias = childNamed(parser, element, 'aliasMember');
  if (alias) {
    collectAlias(parser, alias, db, packageName);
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
  if (body) {
    collectActionFlows(parser, body, db, packageName, name);
  }
  const doc = joinDocs(collected.docs);
  db.addActionDef({
    name,
    parameters: collected.parameters,
    actions: collected.actions,
    successions: collected.successions,
    ...(collected.controls.length > 0 ? { controls: collected.controls } : {}),
    ...(collected.performs.length > 0 ? { performs: collected.performs } : {}),
    ...(collected.stepPrefixes ? { stepPrefixes: collected.stepPrefixes } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...prefixesOf(parser, ctx),
    ...(packageName ? { packageName } : {}),
  });
}

interface ActionBodyCollected {
  parameters: SysmlActionParameter[];
  actions: string[];
  successions: { source: string; target: string; label?: string }[];
  controls: SysmlActionControl[];
  docs: string[];
  performs: string[];
  stepPrefixes?: Record<string, SysmlPrefixed>;
  /** Source of the next `then`. */
  previous?: string;
}

function emptyActionBody(): ActionBodyCollected {
  return { parameters: [], actions: [], successions: [], controls: [], docs: [], performs: [] };
}

function readActionBodyItem(
  parser: SysMLv2Parser,
  item: ParserRuleContext,
  into: ActionBodyCollected,
  used: Set<string>,
  stop: Set<string>,
): void {
  const doc = documentationText(parser, item);
  if (doc) {
    into.docs.push(doc);
  }
  const direction = directionOf(parser, item, USAGE_BODY);
  const itemUsage = direction ? item : descendant(parser, item, 'itemUsage', stop);
  const parameter = itemUsage ? calculationParameter(parser, itemUsage, direction) : undefined;
  if (parameter) {
    into.parameters.push(parameter);
  }
  const actionUsage = direction ? undefined : descendant(parser, item, 'actionUsage', stop);
  if (actionUsage) {
    const feature = featureOf(parser, actionUsage);
    if (feature.name && !into.actions.includes(feature.name)) {
      into.actions.push(feature.name);
      const prefixed = prefixesOf(parser, actionUsage);
      if (Object.keys(prefixed).length > 0) {
        into.stepPrefixes = { ...into.stepPrefixes, [feature.name]: prefixed };
      }
    }
  }
  const performUsage = descendant(parser, item, 'performActionUsage', stop);
  if (performUsage) {
    const perform = performFrom(parser, performUsage);
    if (perform.name && !into.actions.includes(perform.name)) {
      into.actions.push(perform.name);
    }
    if (perform.name && !into.performs.includes(perform.name)) {
      into.performs.push(perform.name);
    }
  }
  let controlName: string | undefined;
  const actionNode = descendant(parser, item, 'actionNode', stop);
  const actionChild = actionNode ? childRules(actionNode)[0] : undefined;
  const controlNode = actionChild && ruleName(parser, actionChild) === 'controlNode' ? childRules(actionChild)[0] : actionChild;
  if (controlNode) {
    const control = controlFrom(parser, controlNode, used);
    if (control) {
      into.controls.push(control);
      controlName = control.name;
    }
  }
  const succession = descendant(parser, item, 'successionAsUsage', stop);
  if (succession) {
    const ends = childrenNamed(parser, succession, 'connectorEndMember')
      .map((member) => successionEnd(referenceText(parser, member)))
      .filter((endpoint) => endpoint.length > 0);
    if (ends[0] && ends[1] && ends[0] !== ends[1]) {
      into.successions.push({ source: ends[0], target: ends[1] });
    }
  }
  const guarded = descendant(parser, item, 'guardedSuccession', stop);
  if (guarded) {
    const source = successionEnd(descendant(parser, guarded, 'featureChainMember', stop)?.getText() ?? '');
    const target = successionEnd(
      descendant(parser, guarded, 'transitionSuccessionMember', stop)?.getText() ??
        descendant(parser, guarded, 'connectorEndMember', stop)?.getText() ??
        '',
    );
    const guardNode = descendant(parser, guarded, 'ownedExpression', stop);
    const guard = guardNode ? spacedText(parser, guardNode) : '';
    if (source && target && source !== target) {
      into.successions.push({ source, target, ...(guard ? { label: `[${guard}]` } : {}) });
    }
  }
  const initial = childNamed(parser, item, 'initialNodeMember');
  const occurrence = initial
    ? successionEnd(descendant(parser, initial, 'qualifiedName', stop)?.getText() ?? '')
    : bodyOccurrence(parser, item, controlName);
  if (occurrence === undefined) {
    return;
  }
  if (descendant(parser, item, 'sourceSuccessionMember', stop)) {
    addSuccession(into, into.previous, occurrence);
  }
  into.previous = occurrence;
  for (const step of childrenNamed(parser, item, 'actionTargetSuccessionMember')) {
    const end = descendant(parser, step, 'connectorEndMember', stop);
    const guardNode = descendant(parser, step, 'guardExpressionMember', stop);
    const label = guardNode
      ? `[${spacedText(parser, descendant(parser, guardNode, 'ownedExpression', stop) ?? guardNode)}]`
      : descendant(parser, step, 'defaultTargetSuccession', stop)
        ? 'else'
        : undefined;
    addSuccession(into, occurrence, end ? successionEnd(referenceText(parser, end)) : '', label);
  }
}

function addSuccession(into: ActionBodyCollected, source: string | undefined, target: string, label?: string): void {
  if (source && target && source !== target) {
    into.successions.push({ source, target, ...(label ? { label } : {}) });
  }
}

/**
 * Name of the occurrence an item declares, which is the source of a following `then` (7.17.4).
 * An occurrence that is not a step has an empty name. An item without an occurrence has none.
 */
function bodyOccurrence(
  parser: SysMLv2Parser,
  item: ParserRuleContext,
  controlName: string | undefined,
): string | undefined {
  const behavior = childNamed(parser, item, 'actionBehaviorMember');
  if (!behavior) {
    const other = childNamed(parser, item, 'nonBehaviorBodyItem');
    return other && childNamed(parser, other, 'structureUsageMember') ? '' : undefined;
  }
  const member = childNamed(parser, behavior, 'behaviorUsageMember');
  const element = member ? childNamed(parser, member, 'behaviorUsageElement') : undefined;
  const usage = element ? childRules(element)[0] : undefined;
  if (!usage) {
    return controlName ?? '';
  }
  if (ruleName(parser, usage) === 'actionUsage') {
    return featureOf(parser, usage).name;
  }
  return ruleName(parser, usage) === 'performActionUsage' ? performFrom(parser, usage).name : '';
}

/** Action items of an action body or a case body. */
function actionItems(parser: SysMLv2Parser, body: ParserRuleContext): ParserRuleContext[] {
  return [
    ...childrenNamed(parser, body, 'actionBodyItem'),
    ...childrenNamed(parser, body, 'caseBodyItem').flatMap((item) => childrenNamed(parser, item, 'actionBodyItem')),
  ];
}

function collectActionBody(parser: SysMLv2Parser, body: ParserRuleContext): ActionBodyCollected {
  const into = emptyActionBody();
  const used = new Set<string>();
  const stop = new Set(['actionBody', 'caseBody', 'ifNode', 'whileLoopNode', 'forLoopNode']);
  for (const item of childrenNamed(parser, body, 'actionBodyItem')) {
    readActionBodyItem(parser, item, into, used, stop);
  }
  return into;
}

/** Flows written in an action body, including `succession flow` (8.2.3.16, 8.2.3.17). */
function collectActionFlows(
  parser: SysMLv2Parser,
  body: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string,
): void {
  const stop = new Set(['actionBody', 'caseBody']);
  for (const item of actionItems(parser, body)) {
    const succession = descendant(parser, item, 'successionFlowUsage', stop);
    if (succession) {
      collectFlowEdge(parser, succession, db, packageName, 'succession', owner);
    }
    const flow = descendant(parser, item, 'flowUsage', stop);
    if (flow) {
      collectFlowEdge(parser, flow, db, packageName, 'flow', owner);
    }
  }
}

/** An `action` usage is a rounded action flow (8.2.3.17). */
function collectActionUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner?: string,
): void {
  const feature = featureOf(parser, ctx);
  if (!feature.name) {
    return;
  }
  const body = childNamed(parser, ctx, 'actionBody');
  const collected = body ? collectActionBody(parser, body) : { parameters: [], actions: [], successions: [], controls: [], docs: [], performs: [] };
  if (body) {
    collectActionFlows(parser, body, db, packageName, feature.name);
  }
  const doc = joinDocs(collected.docs);
  db.addActionUsage({
    name: feature.name,
    parameters: collected.parameters,
    actions: collected.actions,
    successions: collected.successions,
    usage: true,
    ...(owner ? { owner } : {}),
    ...(collected.controls.length > 0 ? { controls: collected.controls } : {}),
    ...(collected.performs.length > 0 ? { performs: collected.performs } : {}),
    ...(collected.stepPrefixes ? { stepPrefixes: collected.stepPrefixes } : {}),
    ...(feature.typeName ? { typeName: feature.typeName } : {}),
    ...(doc ? { doc } : {}),
    ...prefixesOf(parser, ctx),
    ...(packageName ? { packageName } : {}),
  });
  if (body) {
    collectNestedActionUsages(parser, body, db, packageName, feature.name);
  }
}

function collectNestedActionUsages(
  parser: SysMLv2Parser,
  body: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string,
): void {
  const stop = new Set(['actionBody', 'caseBody']);
  for (const item of actionItems(parser, body)) {
    const nested = descendant(parser, item, 'actionUsage', stop);
    if (nested && !directionOf(parser, item, USAGE_BODY) && childNamed(parser, nested, 'actionBody')) {
      collectActionUsage(parser, nested, db, packageName, owner);
    }
  }
}

function successionEnd(text: string): string {
  const bare = bareQualifiedName(text.replace(/;$/, '').trim());
  const dot = bare.indexOf('.');
  return stripQuotes(dot > 0 ? bare.slice(0, dot) : bare);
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

/** Conditions of an `if` or a loop, without those of nested nodes. */
function conditions(parser: SysMLv2Parser, node: ParserRuleContext): string[] {
  return childrenNamed(parser, node, 'expressionParameterMember').map((member) => spacedText(parser, member));
}

/** Statements of an `if` or loop body in textual notation (8.2.3.17). */
function bodyLines(parser: SysMLv2Parser, member: ParserRuleContext | undefined): string[] {
  const body = member ? childNamed(parser, member, 'actionBodyParameter') : undefined;
  return (body ? childrenNamed(parser, body, 'actionBodyItem') : [])
    .filter((item) => !documentationText(parser, item))
    .map((item) => statementText(parser, item))
    .filter((line) => line.length > 0);
}

/** One statement on one line, with each nested block shortened. */
function statementText(parser: SysMLv2Parser, statement: ParserRuleContext): string {
  let text = spacedText(parser, statement);
  let shorter = text;
  do {
    text = shorter;
    shorter = text.replace(/\{[^{}]*\}/g, '…');
  } while (shorter !== text);
  return text.replace(/;$/, '');
}

function controlFrom(
  parser: SysMLv2Parser,
  node: ParserRuleContext,
  used: Set<string>,
): SysmlActionControl | undefined {
  const kind = ruleName(parser, node);
  const claim = (fallback: string): string => {
    const scope = childNamed(parser, node, 'actionNodePrefix') ?? node;
    const declared = identificationName(parser, descendant(parser, scope, 'usageDeclaration', NESTED_BODY));
    const name = declared || fallback;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
    return freshName(fallback, used);
  };
  const structured = (
    controlKind: 'if' | 'while' | 'for',
    sections: { caption: string; lines: string[] }[],
  ): SysmlActionControl => {
    const drawn = sections.filter((section) => section.lines.length > 0);
    return { kind: controlKind, name: claim(controlKind), ...(drawn.length > 0 ? { sections: drawn } : {}) };
  };
  if (kind === 'forkNode' || kind === 'joinNode' || kind === 'decisionNode' || kind === 'mergeNode') {
    const controlKind = kind === 'decisionNode' ? 'decide' : kind === 'forkNode' ? 'fork' : kind === 'joinNode' ? 'join' : 'merge';
    return { kind: controlKind, name: claim(controlKind) };
  }
  if (kind === 'terminateNode') {
    return { kind: 'terminate', name: claim('terminate') };
  }
  if (kind === 'sendNode') {
    const text = ['nodeParameterMember', 'senderReceiverPart']
      .map((part) => writtenText(parser, childNamed(parser, node, part)))
      .filter((part) => part.length > 0)
      .join(' ');
    return { kind: 'send', name: claim('send'), ...(text ? { text } : {}) };
  }
  if (kind === 'acceptNode') {
    const text = writtenText(parser, descendant(parser, node, 'acceptParameterPart', NESTED_BODY));
    return { kind: 'accept', name: claim('accept'), ...(text ? { text } : {}) };
  }
  if (kind === 'assignmentNode') {
    const declaration = childNamed(parser, node, 'assignmentNodeDeclaration') ?? node;
    const target = ['assignmentTargetMember', 'featureChainMember']
      .map((part) => writtenText(parser, childNamed(parser, declaration, part)))
      .join('');
    const value = writtenText(parser, childNamed(parser, declaration, 'nodeParameterMember'));
    const text = target && value ? `${target} := ${value}` : target || value;
    return { kind: 'assign', name: claim('assign'), ...(text ? { text } : {}) };
  }
  if (kind === 'ifNode') {
    const [thenBody, elseBody] = childrenNamed(parser, node, 'actionBodyParameterMember');
    const elseIf = childNamed(parser, node, 'ifNodeParameterMember');
    return structured('if', [
      { caption: 'if condition', lines: conditions(parser, node) },
      { caption: 'then body', lines: bodyLines(parser, thenBody) },
      { caption: 'else body', lines: elseIf ? [statementText(parser, elseIf)] : bodyLines(parser, elseBody) },
    ]);
  }
  if (kind === 'whileLoopNode') {
    const expressions = conditions(parser, node);
    const whileLines = hasKeyword(node, SysMLv2Lexer.WHILE) ? expressions.slice(0, 1) : [];
    return structured('while', [
      { caption: 'while condition', lines: whileLines },
      { caption: 'loop body', lines: bodyLines(parser, childNamed(parser, node, 'actionBodyParameterMember')) },
      { caption: 'until condition', lines: expressions.slice(whileLines.length) },
    ]);
  }
  if (kind === 'forLoopNode') {
    const variable = childNamed(parser, node, 'forVariableDeclarationMember');
    const collection = childNamed(parser, node, 'nodeParameterMember')?.getText() ?? '';
    return structured('for', [
      { caption: 'for iterator', lines: [`${variable ? spacedText(parser, variable) : ''} in ${collection}`.trim()] },
      { caption: 'loop body', lines: bodyLines(parser, childNamed(parser, node, 'actionBodyParameterMember')) },
    ]);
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
    ...(keyword ? { prefixes: prefixesOf(parser, ctx).prefixes } : prefixesOf(parser, ctx)),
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
  const keyword = prefixesOf(parser, ctx).metadataKeyword;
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

interface CalculationBody {
  attributes: SysmlAttributeUsage[];
  parameters: SysmlActionParameter[];
  calcs: string[];
  docs: string[];
  result?: string;
}

/**
 * Body shared by calculations and constraints. The result is the final expression (8.2.3.19).
 * A `return` feature is an `out` parameter (7.19.2).
 */
function readCalculationBody(parser: SysMLv2Parser, ctx: ParserRuleContext): CalculationBody {
  const collected: CalculationBody = { attributes: [], parameters: [], calcs: [], docs: [] };
  const body = childNamed(parser, ctx, 'calculationBody');
  const part = body ? childNamed(parser, body, 'calculationBodyPart') : undefined;
  if (!part) {
    return collected;
  }
  for (const item of childrenNamed(parser, part, 'calculationBodyItem')) {
    const doc = documentationText(parser, item);
    if (doc) {
      collected.docs.push(doc);
    }
    const returned = childNamed(parser, item, 'returnParameterMember');
    const direction = returned ? 'out' : directionOf(parser, item, STEP_BODY);
    if (direction) {
      const parameter = calculationParameter(parser, item, direction);
      if (parameter) {
        collected.parameters.push(parameter);
      }
      continue;
    }
    if (descendant(parser, item, 'actionBehaviorMember', NESTED_BODY)) {
      const calculation = descendant(parser, item, 'calculationUsage', STEP_BODY);
      const feature = calculation ? featureOf(parser, calculation) : undefined;
      if (feature?.name) {
        collected.calcs.push(feature.typeName ? `${feature.name} : ${feature.typeName}` : feature.name);
      }
      continue;
    }
    const attribute = descendant(parser, item, 'attributeUsage', NESTED_BODY);
    if (attribute) {
      collected.attributes.push(buildAttribute(parser, attribute));
      continue;
    }
    const parameter = calculationParameter(parser, item);
    if (parameter) {
      collected.parameters.push(parameter);
    }
  }
  const expression = childNamed(parser, part, 'resultExpressionMember');
  const owned = expression ? childNamed(parser, expression, 'ownedExpression') : undefined;
  const result = owned ? spacedText(parser, owned) : '';
  return { ...collected, ...(result ? { result } : {}) };
}

/** An unnamed parameter is kept when it is a return, or when it redefines another one. */
function calculationParameter(
  parser: SysMLv2Parser,
  item: ParserRuleContext,
  direction?: SysmlActionParameter['direction'],
): SysmlActionParameter | undefined {
  const feature = featureOf(parser, item);
  const name = feature.name || (feature.redefines ? `:>> ${feature.redefines}` : '');
  const value = valueText(parser, item);
  if (!name && !(direction === 'out' && (feature.typeName || value))) {
    return undefined;
  }
  return {
    ...(direction ? { direction } : {}),
    name,
    ...(feature.typeName ? { typeName: feature.typeName } : {}),
    ...(feature.multiplicity ? { multiplicity: feature.multiplicity } : {}),
    ...(value ? { value } : {}),
  };
}

/** Compartments of a `calc`, `constraint`, or `assert constraint` usage (8.2.3.19, 8.2.3.20). */
function calculationUsageBody(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
): Pick<SysmlConstructUsage, 'attributes' | 'parameters' | 'calcs' | 'result' | 'doc'> {
  const { attributes, parameters, calcs, docs, result } = readCalculationBody(parser, ctx);
  const doc = joinDocs(docs);
  return {
    ...(attributes.length > 0 ? { attributes } : {}),
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(calcs.length > 0 ? { calcs } : {}),
    ...(result ? { result } : {}),
    ...(doc ? { doc } : {}),
  };
}

/** `calc def` and `constraint def` share a calculation body (8.2.3.19, 8.2.3.20). */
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
  const { attributes, parameters, calcs, docs, result } = readCalculationBody(parser, ctx);
  const doc = joinDocs(docs);
  db.addConstructDef({
    kind,
    name,
    attributes,
    parameters,
    objectives: [],
    actors: [],
    verifies: [],
    includes: [],
    filters: [],
    renderings: [],
    stakeholders: [],
    calcs,
    requirements: [],
    constraints: [],
    ...(result ? { result } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...prefixesOf(parser, ctx),
    ...(packageName ? { packageName } : {}),
  });
}

interface RequirementBody {
  docs: string[];
  subject?: SysmlSubject;
  attributes: SysmlAttributeUsage[];
  actors: string[];
  stakeholders: string[];
  frames: string[];
  constraints: SysmlRequirementConstraint[];
}

/** Compartments of a requirement, concern, or viewpoint, definition or usage (8.2.3.21, 8.2.3.26). */
function readRequirementBody(parser: SysMLv2Parser, body: ParserRuleContext | undefined): RequirementBody {
  const collected: RequirementBody = { docs: [], attributes: [], actors: [], stakeholders: [], frames: [], constraints: [] };
  for (const item of body ? childrenNamed(parser, body, 'requirementBodyItem') : []) {
    const doc = documentationText(parser, item, USAGE_BODY);
    if (doc) {
      collected.docs.push(doc);
    }
    const subject = descendant(parser, item, 'subjectUsage', USAGE_BODY);
    if (subject) {
      collected.subject = subjectFrom(parser, subject);
    }
    const attribute = descendant(parser, item, 'attributeUsage', USAGE_BODY);
    if (attribute) {
      collected.attributes.push(buildAttribute(parser, attribute));
    }
    const actor = descendant(parser, item, 'actorUsage', USAGE_BODY);
    if (actor) {
      collected.actors.push(declarationRow(parser, actor));
    }
    const stakeholder = descendant(parser, item, 'stakeholderUsage', USAGE_BODY);
    if (stakeholder) {
      collected.stakeholders.push(declarationRow(parser, stakeholder));
    }
    const framed = descendant(parser, item, 'framedConcernUsage', USAGE_BODY);
    if (framed) {
      const reference = bareQualifiedName(childNamed(parser, framed, 'ownedReferenceSubsetting')?.getText() ?? '');
      collected.frames.push(reference || declaredRow(parser, framed));
    }
    const constraint = descendant(parser, item, 'requirementConstraintMember', USAGE_BODY);
    const constraintUsage = constraint ? childNamed(parser, constraint, 'requirementConstraintUsage') : undefined;
    if (constraint && constraintUsage && !childNamed(parser, constraintUsage, 'ownedReferenceSubsetting')) {
      const assumed = childNamed(parser, constraint, 'requirementKind')?.getText() === 'assume';
      const text = readCalculationBody(parser, constraintUsage).result ?? declaredRow(parser, constraintUsage);
      if (text) {
        collected.constraints.push({ kind: assumed ? 'assume' : 'require', text });
      }
    }
  }
  return {
    ...collected,
    actors: collected.actors.filter(Boolean),
    stakeholders: collected.stakeholders.filter(Boolean),
    frames: collected.frames.filter(Boolean),
  };
}

/** Non-empty compartments of a requirement body. */
function requirementContents(
  body: RequirementBody,
): Pick<SysmlConstructUsage, 'doc' | 'subject' | 'attributes' | 'actors' | 'stakeholders' | 'frames'> {
  const doc = joinDocs(body.docs);
  return {
    ...(doc ? { doc } : {}),
    ...(body.subject ? { subject: body.subject } : {}),
    ...(body.attributes.length > 0 ? { attributes: body.attributes } : {}),
    ...(body.actors.length > 0 ? { actors: body.actors } : {}),
    ...(body.stakeholders.length > 0 ? { stakeholders: body.stakeholders } : {}),
    ...(body.frames.length > 0 ? { frames: body.frames } : {}),
  };
}

function subjectFrom(parser: SysMLv2Parser, usage: ParserRuleContext): SysmlSubject {
  const value = valueText(parser, usage);
  return { name: '', ...(value ? { value } : {}), ...calculationParameter(parser, usage) };
}

/** `name : Type [multiplicity] = value`, or `:>> feature` for a nameless redefinition. */
function declarationRow(parser: SysMLv2Parser, usage: ParserRuleContext): string {
  const feature = featureOf(parser, usage);
  const value = valueText(parser, usage);
  return [
    feature.name || (feature.redefines ? `:>> ${feature.redefines}` : ''),
    feature.typeName ? `: ${feature.typeName}` : '',
    feature.multiplicity ? `[${feature.multiplicity}]` : '',
    value ? `= ${value}` : '',
  ]
    .filter((word) => word.length > 0)
    .join(' ');
}

/** Row of a `constraint` or `concern` declared by `require`, `assume`, or `frame`. */
function declaredRow(parser: SysMLv2Parser, usage: ParserRuleContext): string {
  const declaration = childNamed(parser, usage, 'constraintUsageDeclaration');
  return declaration ? declarationRow(parser, declaration) : '';
}

function valueText(parser: SysMLv2Parser, usage: ParserRuleContext): string {
  const valuePart = descendant(parser, usage, 'valuePart', USAGE_BODY);
  const expression = valuePart ? descendant(parser, valuePart, 'ownedExpression') : undefined;
  return expression ? spacedText(parser, expression) : '';
}

/**
 * `frame`, `assume`, and `require` of an element declared elsewhere (8.2.3.20, 8.2.3.21).
 * A concern is not a framer or an assumer, and a viewpoint is not an assumer.
 */
function collectRequirementReferences(
  parser: SysMLv2Parser,
  body: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string,
  ownerKind: 'requirement' | 'viewpoint' | 'concern',
): void {
  const stop = new Set(['requirementBody']);
  for (const item of childrenNamed(parser, body, 'requirementBodyItem')) {
    const framed = descendant(parser, item, 'framedConcernUsage', stop);
    const constraint = descendant(parser, item, 'requirementConstraintMember', stop);
    const usage = framed ?? (constraint ? childNamed(parser, constraint, 'requirementConstraintUsage') : undefined);
    const target = bareQualifiedName((usage ? childNamed(parser, usage, 'ownedReferenceSubsetting') : undefined)?.getText() ?? '');
    if (!owner || !target) {
      continue;
    }
    const assumed = constraint ? childNamed(parser, constraint, 'requirementKind')?.getText() === 'assume' : false;
    const kind = framed ? 'frame' : assumed ? 'assume' : 'require';
    if ((kind === 'frame' && ownerKind === 'concern') || (kind === 'assume' && ownerKind !== 'requirement')) {
      continue;
    }
    db.addUsageReference({ kind, source: owner, target, ...(packageName ? { packageName } : {}) });
  }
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
  const requirements: string[] = [];
  if (body) {
    collectRequirementReferences(parser, body, db, packageName, name, kind);
    for (const item of childrenNamed(parser, body, 'requirementBodyItem')) {
      const nested = descendant(parser, item, 'requirementUsage');
      if (nested) {
        collectRequirement(parser, nested, db, packageName);
        const nestedName = identificationName(parser, descendant(parser, nested, 'usageDeclaration', NESTED_BODY));
        if (nestedName) {
          requirements.push(nestedName);
        }
      }
    }
  }
  const collected = readRequirementBody(parser, body);
  db.addConstructDef({
    kind,
    name,
    attributes: [],
    actors: [],
    stakeholders: [],
    ...requirementContents(collected),
    parameters: [],
    objectives: [],
    verifies: [],
    includes: [],
    filters: [],
    renderings: [],
    calcs: [],
    requirements,
    constraints: collected.constraints,
    ...(specializes ? { specializes } : {}),
    ...prefixesOf(parser, ctx),
    ...(packageName ? { packageName } : {}),
  });
}

/**
 * `case def`, `analysis def`, `verification def`, and `use case def` share a case body
 * (8.2.3.22 through 8.2.3.25). A verification records `verify` targets. A use case records `include` targets.
 */
interface CaseBodyCollected extends ActionBodyCollected {
  subject?: { name: string; typeName?: string };
  objectives: string[];
  actors: string[];
  verifies: string[];
  includes: string[];
  calcs: string[];
}

function readCaseBody(
  parser: SysMLv2Parser,
  body: ParserRuleContext,
  kind: 'analysis' | 'case' | 'verification' | 'use case',
): CaseBodyCollected {
  const collected: CaseBodyCollected = { ...emptyActionBody(), objectives: [], actors: [], verifies: [], includes: [], calcs: [] };
  const used = new Set<string>();
  const stop = new Set(['caseBody', 'actionBody', 'requirementBody', 'ifNode', 'whileLoopNode', 'forLoopNode']);
  for (const item of childrenNamed(parser, body, 'caseBodyItem')) {
    const actionItem = childNamed(parser, item, 'actionBodyItem');
    if (actionItem) {
      readActionBodyItem(parser, actionItem, collected, used, stop);
    }
    const returned = childNamed(parser, item, 'returnParameterMember');
    const result = returned ? calculationParameter(parser, returned, 'out') : undefined;
    if (result) {
      collected.parameters.push(result);
    }
    const subjectUsage = descendant(parser, item, 'subjectUsage', stop);
    if (subjectUsage) {
      collected.subject = subjectFrom(parser, subjectUsage);
    }
    const actor = descendant(parser, item, 'actorUsage', stop);
    if (actor) {
      const feature = featureOf(parser, actor);
      if (feature.name) {
        collected.actors.push(feature.typeName ? `${feature.name} : ${feature.typeName}` : feature.name);
      }
    }
    const objective = descendant(parser, item, 'objectiveRequirementUsage', stop);
    if (objective) {
      const feature = featureOf(parser, objective);
      if (feature.name) {
        collected.objectives.push(feature.name);
      }
      if (kind === 'verification') {
        for (const verified of descendants(parser, objective, 'requirementVerificationUsage')) {
          const reference = descendant(parser, verified, 'ownedReferenceSubsetting')?.getText();
          if (reference) {
            collected.verifies.push(reference);
            continue;
          }
          const verifiedFeature = featureOf(parser, verified);
          if (verifiedFeature.name) {
            collected.verifies.push(
              verifiedFeature.typeName ? `${verifiedFeature.name} : ${verifiedFeature.typeName}` : verifiedFeature.name,
            );
          }
        }
      }
    }
    if (kind === 'use case') {
      const included = descendant(parser, item, 'includeUseCaseUsage', stop);
      if (included) {
        const reference = descendant(parser, included, 'ownedReferenceSubsetting', stop)?.getText();
        if (reference) {
          collected.includes.push(reference);
        } else {
          const includedFeature = featureOf(parser, included);
          if (includedFeature.name) {
            collected.includes.push(
              includedFeature.typeName ? `${includedFeature.name} : ${includedFeature.typeName}` : includedFeature.name,
            );
          }
        }
      }
    }
    const calculation = descendant(parser, item, 'calculationUsage', stop);
    if (calculation) {
      const feature = featureOf(parser, calculation);
      if (feature.name) {
        collected.calcs.push(feature.typeName ? `${feature.name} : ${feature.typeName}` : feature.name);
      }
    }
  }
  return collected;
}

/** Only directed features of a case body are parameters (7.17.2). */
function directedParameters(collected: ActionBodyCollected): SysmlActionParameter[] {
  return collected.parameters.filter((parameter) => parameter.direction);
}

function actionFlowOf(
  collected: ActionBodyCollected,
): Pick<SysmlConstructUsage, 'actions' | 'successions' | 'controls' | 'performs' | 'stepPrefixes'> {
  return {
    ...(collected.actions.length > 0 ? { actions: collected.actions } : {}),
    ...(collected.successions.length > 0 ? { successions: collected.successions } : {}),
    ...(collected.controls.length > 0 ? { controls: collected.controls } : {}),
    ...(collected.performs.length > 0 ? { performs: collected.performs } : {}),
    ...(collected.stepPrefixes ? { stepPrefixes: collected.stepPrefixes } : {}),
  };
}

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
  const collected = body
    ? readCaseBody(parser, body, kind)
    : { ...emptyActionBody(), objectives: [], actors: [], verifies: [], includes: [], calcs: [] };
  const { objectives, actors, verifies, includes, calcs } = collected;
  const subject = collected.subject;
  const doc = joinDocs(collected.docs);
  if (body) {
    collectActionFlows(parser, body, db, packageName, name);
    collectNestedActionUsages(parser, body, db, packageName, name);
  }
  db.addConstructDef({
    kind,
    name,
    attributes: [],
    parameters: directedParameters(collected),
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
    ...actionFlowOf(collected),
    ...(subject ? { subject } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...prefixesOf(parser, ctx),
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
    ...prefixesOf(parser, ctx),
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
    ...prefixesOf(parser, ctx),
    ...(packageName ? { packageName } : {}),
  });
}

const STATE_NEST = new Set(['stateDefBody', 'stateUsageBody']);
const STATE_SUCCESSION_STOP = new Set([...STATE_NEST, ...STEP_BODY]);

interface StateContents {
  parallel: boolean;
  entry?: string;
  do?: string;
  exit?: string;
  states: SysmlStateMember[];
  transitions: SysmlStateTransition[];
  docs: string[];
}

function collectStateContents(parser: SysMLv2Parser, body: ParserRuleContext): StateContents {
  const states: SysmlStateMember[] = [];
  const transitions: SysmlStateTransition[] = [];
  const docs: string[] = [];
  let entry: string | undefined;
  let entryName: string | undefined;
  let doAction: string | undefined;
  let exit: string | undefined;
  let previous: string | undefined;
  let previousState: string | undefined;
  for (const item of childrenNamed(parser, body, 'stateBodyItem')) {
    const doc = documentationText(parser, item);
    if (doc) {
      docs.push(doc);
    }
    const entryMember = childNamed(parser, item, 'entryActionMember');
    if (entryMember) {
      entry = subactionText(parser, entryMember) ?? entry;
      entryName = subactionName(parser, entryMember) || entryName;
      previous = 'entry';
    }
    doAction = subactionText(parser, childNamed(parser, item, 'doActionMember')) ?? doAction;
    exit = subactionText(parser, childNamed(parser, item, 'exitActionMember')) ?? exit;
    for (const step of childrenNamed(parser, item, 'entryTransitionMember')) {
      const guarded = childNamed(parser, step, 'guardedTargetSuccession');
      const target = successionEnd(descendant(parser, step, 'transitionSuccessionMember')?.getText() ?? '');
      const guard = guarded ? guardText(parser, guarded) : undefined;
      if (target) {
        transitions.push({ source: 'entry', target, ...(guard ? { guard } : {}) });
      }
    }
    const stateUsage = descendant(parser, item, 'stateUsage', STATE_NEST);
    const exhibit = descendant(parser, item, 'exhibitStateUsage', STATE_NEST);
    const usage = stateUsage ?? exhibit;
    const member = usage ? stateMemberFrom(parser, usage, !stateUsage) : undefined;
    if (member && !states.some((state) => state.name === member.name)) {
      states.push(member);
    }
    if (usage || childNamed(parser, item, 'behaviorUsageMember')) {
      if (member && previous && childNamed(parser, item, 'sourceSuccessionMember')) {
        transitions.push({ source: previous, target: member.name });
      }
      previous = member?.name;
      previousState = usage ? member?.name : previousState;
    }
    for (const next of childrenNamed(parser, item, 'targetTransitionUsageMember')) {
      const shorthand = childNamed(parser, next, 'targetTransitionUsage');
      const collected = shorthand ? transitionFrom(parser, shorthand, previousState) : undefined;
      if (collected) {
        transitions.push(collected);
      }
    }
    const succession = descendant(parser, item, 'successionAsUsage', STATE_SUCCESSION_STOP);
    const [source, target] = succession
      ? childrenNamed(parser, succession, 'connectorEndMember').map((end) => stateEnd(descendant(parser, end, 'ownedReferenceSubsetting')))
      : [];
    if (source && target) {
      transitions.push({ source, target });
    }
    const transition = descendant(parser, item, 'transitionUsage', STATE_NEST);
    const collected = transition
      ? transitionFrom(parser, transition, stateEnd(childNamed(parser, transition, 'featureChainMember')))
      : undefined;
    if (collected) {
      transitions.push(collected);
    }
  }
  const fromEntry = (source: string): boolean => source === entryName && !states.some((state) => state.name === source);
  return {
    parallel: (body.children ?? []).some((child) => child instanceof TerminalNode && child.symbol.type === SysMLv2Lexer.PARALLEL),
    ...(entry ? { entry } : {}),
    ...(doAction ? { do: doAction } : {}),
    ...(exit ? { exit } : {}),
    states,
    transitions: transitions.map((step) => (fromEntry(step.source) ? { ...step, source: 'entry' } : step)),
    docs,
  };
}

function stateEnd(end: ParserRuleContext | undefined): string {
  return bareQualifiedName(end?.getText() ?? '');
}

/** An `entry`, `do`, `exit`, or effect action as written, with its body shortened to `…` only when it has no declaration (8.2.3.18). */
function subactionText(parser: SysMLv2Parser, member: ParserRuleContext | undefined): string | undefined {
  const usage = member && childRules(member).find((child) => /^(stateActionUsage|effectBehaviorUsage)$/.test(ruleName(parser, child)));
  const action = usage && childRules(usage)[0];
  const declaration = action && childRules(action)[0];
  if (!declaration) {
    return undefined;
  }
  const text = writtenText(parser, declaration).replace(/^action\b\s*/, '');
  return text || '…';
}

function subactionName(parser: SysMLv2Parser, member: ParserRuleContext): string {
  return (
    identificationName(parser, descendant(parser, member, 'usageDeclaration', STEP_BODY)) ||
    simpleName(bareQualifiedName(descendant(parser, member, 'ownedReferenceSubsetting', STEP_BODY)?.getText() ?? ''))
  );
}

function guardText(parser: SysMLv2Parser, ctx: ParserRuleContext): string | undefined {
  const guard = childNamed(parser, ctx, 'guardExpressionMember');
  const expression = guard ? descendant(parser, guard, 'ownedExpression') : undefined;
  return expression ? spacedText(parser, expression) : undefined;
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
    ...prefixesOf(parser, usage),
    ...(nested?.entry ? { entry: nested.entry } : {}),
    ...(nested?.do ? { do: nested.do } : {}),
    ...(nested?.exit ? { exit: nested.exit } : {}),
    ...(nested && nested.states.length > 0 ? { states: nested.states } : {}),
    ...(nested && nested.transitions.length > 0 ? { transitions: nested.transitions } : {}),
  };
}

function transitionFrom(
  parser: SysMLv2Parser,
  transition: ParserRuleContext,
  source: string | undefined,
): SysmlStateTransition | undefined {
  const target = stateEnd(childNamed(parser, transition, 'transitionSuccessionMember'));
  const accepter = childNamed(parser, transition, 'triggerActionMember');
  const trigger = writtenText(parser, accepter && descendant(parser, accepter, 'acceptParameterPart'));
  const guard = guardText(parser, transition);
  const effect = subactionText(parser, childNamed(parser, transition, 'effectBehaviorMember'));
  if (!source || !target) {
    return undefined;
  }
  return {
    source,
    target,
    ...(trigger ? { trigger } : {}),
    ...(guard ? { guard } : {}),
    ...(effect ? { effect } : {}),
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
      const satisfy = descendant(parser, item, 'satisfyRequirementUsage', new Set(['viewBody']));
      if (satisfy && feature.name) {
        collectSatisfaction(parser, satisfy, db, packageName, feature.name);
      }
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
        ...prefixesOf(parser, ctx),
        ...(feature.typeName ? { viewType: feature.typeName } : {}),
        ...(packageName ? { packageName } : {}),
      });
    }
  }
  if (feature.name) {
    const usage: SysmlViewUsage = {
      name: feature.name,
      renderings,
      ...prefixesOf(parser, ctx),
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
  const caseKind = kind === 'case' || kind === 'analysis' || kind === 'verification' || kind === 'use case' ? kind : undefined;
  const body = caseKind ? childNamed(parser, ctx, 'caseBody') : undefined;
  const collected = body && caseKind ? readCaseBody(parser, body, caseKind) : undefined;
  if (body) {
    collectActionFlows(parser, body, db, packageName, feature.name);
    collectNestedActionUsages(parser, body, db, packageName, feature.name);
  }
  const requirementKind = kind === 'concern' || kind === 'viewpoint' ? kind : undefined;
  const requirementBody = requirementKind ? childNamed(parser, ctx, 'requirementBody') : undefined;
  const requirement = requirementBody ? readRequirementBody(parser, requirementBody) : undefined;
  if (requirementKind && requirementBody) {
    collectRequirementReferences(parser, requirementBody, db, packageName, feature.name, requirementKind);
  }
  const doc = collected ? joinDocs(collected.docs) : undefined;
  const parameters = collected ? directedParameters(collected) : [];
  if (kind === 'occurrence') {
    const sequence = sequenceOf(parser, ctx, db, feature.name, packageName);
    if (sequence) {
      db.addSequence(sequence);
    }
  }
  if (kind === 'item') {
    const spatial = spatialUsage(parser, ctx, db, feature.name, feature.typeName, packageName);
    if (spatial) {
      db.addSpatialItem(spatial);
    }
  }
  db.addConstructUsage({
    kind,
    name: feature.name,
    ...prefixesOf(parser, ctx),
    ...(feature.typeName ? { typeName: feature.typeName } : {}),
    ...(packageName ? { packageName } : {}),
    ...(doc ? { doc } : {}),
    ...(collected?.subject ? { subject: collected.subject } : {}),
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(requirement ? requirementContents(requirement) : {}),
    ...(requirement && requirement.constraints.length > 0 ? { constraints: requirement.constraints } : {}),
    ...(collected && collected.objectives.length > 0 ? { objectives: collected.objectives } : {}),
    ...(collected && collected.actors.length > 0 ? { actors: collected.actors } : {}),
    ...(collected && collected.verifies.length > 0 ? { verifies: collected.verifies } : {}),
    ...(collected && collected.includes.length > 0 ? { includes: collected.includes } : {}),
    ...(collected && collected.calcs.length > 0 ? { calcs: collected.calcs } : {}),
    ...(collected ? actionFlowOf(collected) : {}),
    ...(kind === 'calc' || kind === 'constraint' ? calculationUsageBody(parser, ctx) : {}),
  });
}

/**
 * Parts, event occurrences, messages, and successions inside an occurrence usage.
 * These are the lifelines of Sequence View (8.2.3.9).
 */
function sequenceOf(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  name: string,
  packageName: string | undefined,
): {
  name: string;
  packageName?: string;
  lifelines: { name: string; typeName?: string; events: string[] }[];
  messages: { source: string; target: string; name?: string; payload?: string }[];
  successions: { source: string; target: string }[];
} | undefined {
  const body = usageDefinitionBody(parser, ctx);
  if (!body) {
    return undefined;
  }
  const lifelines: { name: string; typeName?: string; events: string[] }[] = [];
  const messages: { source: string; target: string; name?: string; payload?: string }[] = [];
  const successions: { source: string; target: string }[] = [];
  for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
    const usage = bodyStatement(parser, item);
    if (!usage) {
      continue;
    }
    const rule = ruleName(parser, usage);
    if (rule === 'partUsage') {
      const feature = featureOf(parser, usage);
      if (!feature.name) {
        continue;
      }
      const events: string[] = [];
      const partBody = usageDefinitionBody(parser, usage);
      if (partBody) {
        for (const nested of childrenNamed(parser, partBody, 'definitionBodyItem')) {
          const event = bodyStatement(parser, nested);
          if (!event || ruleName(parser, event) !== 'eventOccurrenceUsage') {
            continue;
          }
          const declared = identificationName(parser, childNamed(parser, event, 'usageDeclaration'));
          if (declared) {
            events.push(declared);
          }
        }
      }
      lifelines.push({
        name: feature.name,
        ...(feature.typeName ? { typeName: feature.typeName } : {}),
        events,
      });
      continue;
    }
    if (rule === 'message') {
      const edge = flowEdgeFrom(parser, usage, db, packageName, 'message');
      if (!edge) {
        continue;
      }
      messages.push({
        source: edge.source,
        target: edge.target,
        ...(edge.name ? { name: edge.name } : {}),
        ...(edge.payload ? { payload: edge.payload } : {}),
      });
      continue;
    }
    if (rule === 'successionAsUsage') {
      const ends = childrenNamed(parser, usage, 'connectorEndMember')
        .map((member) => referenceText(parser, member))
        .filter((endpoint) => endpoint.length > 0);
      if (ends[0] && ends[1]) {
        successions.push({ source: ends[0], target: ends[1] });
      }
    }
  }
  if (lifelines.length === 0) {
    return undefined;
  }
  return {
    name,
    ...(packageName ? { packageName } : {}),
    lifelines,
    messages,
    successions,
  };
}

const SPATIAL_SHAPES = new Set([
  'Box',
  'Circle',
  'Cone',
  'Cuboid',
  'Cylinder',
  'Disc',
  'Ellipse',
  'Line',
  'Rectangle',
  'Sphere',
  'Square',
  'Triangle',
]);

function spatialShape(names: string[] | undefined): string | undefined {
  for (const name of names ?? []) {
    const simple = name.includes('::') ? name.slice(name.lastIndexOf('::') + 2) : name;
    if (SPATIAL_SHAPES.has(simple)) {
      return simple;
    }
  }
  return undefined;
}

/** An item usage whose type or redefined `shape` is a geometric item (9.2.20.2.4). */
function spatialUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  name: string,
  typeName: string | undefined,
  packageName: string | undefined,
): { name: string; shape: string; quantity?: string; packageName?: string } | undefined {
  let shape = spatialShape(typeName ? [typeName] : undefined);
  let quantity: string | undefined;
  const body = usageDefinitionBody(parser, ctx);
  if (body) {
    for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
      const usage = bodyStatement(parser, item);
      if (!usage) {
        continue;
      }
      const rule = ruleName(parser, usage);
      if (rule === 'attributeUsage') {
        const attribute = buildAttribute(parser, usage);
        if (!quantity && attribute.name && attribute.value) {
          const unit = attribute.unit ? ` [${attribute.unit}]` : '';
          quantity = `${attribute.name} = ${attribute.value}${unit}`;
        }
        continue;
      }
      if (rule === 'itemUsage') {
        const nested = featureOf(parser, usage);
        if (nested.redefines === 'shape' && nested.typeName) {
          shape = spatialShape([nested.typeName]) ?? nested.typeName;
        }
      }
    }
  }
  if (!shape && typeName) {
    const definition = db.getConstructDefs().find((item) => item.kind === 'item' && item.name === typeName);
    shape = spatialShape(definition?.specializes);
  }
  if (!shape) {
    return undefined;
  }
  return {
    name,
    shape,
    ...(quantity ? { quantity } : {}),
    ...(packageName ? { packageName } : {}),
  };
}

/** The usage statement of a definition-body item, when it has one. */
function bodyStatement(parser: SysMLv2Parser, item: ParserRuleContext): ParserRuleContext | undefined {
  const direct = childNamed(parser, item, 'occurrenceUsageElement');
  const content = childNamed(parser, item, 'definitionBodyItemContent');
  const non = content ? childNamed(parser, content, 'nonOccurrenceUsageElement') : undefined;
  let node = direct ?? non;
  while (
    node &&
    (ruleName(parser, node) === 'occurrenceUsageElement' ||
      ruleName(parser, node) === 'nonOccurrenceUsageElement' ||
      ruleName(parser, node) === 'structureUsageElement' ||
      ruleName(parser, node) === 'behaviorUsageElement')
  ) {
    node = childRules(node)[0];
  }
  return node;
}

/**
 * `assert constraint` is a solid `«assert»` edge from the owner to the constraint (8.2.3.20).
 * An owned assertion that is unnamed or negated is a row of its owner instead; see `assertLines`.
 */
function collectAssert(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string | undefined,
): void {
  const declared = childNamed(parser, ctx, 'constraintUsageDeclaration');
  const reference = bareQualifiedName(childNamed(parser, ctx, 'ownedReferenceSubsetting')?.getText() ?? '');
  const specialization = childNamed(parser, ctx, 'featureSpecializationPart');
  const feature = featureOf(parser, declared ?? specialization ?? ctx);
  const name = (declared ? feature.name : '') || simpleName(reference);
  const negated = hasKeyword(ctx, SysMLv2Lexer.NOT);
  if (!name || (negated && owner)) {
    return;
  }
  const typed = Boolean(declared) || Boolean(feature.typeName && reference);
  if (owner) {
    db.addAssertion({
      source: owner,
      target: name,
      ...(packageName ? { packageName } : {}),
    });
  }
  if (!typed) {
    return;
  }
  db.addConstructUsage({
    kind: 'constraint',
    name,
    keyword: negated ? 'assert not constraint' : 'assert constraint',
    ...(feature.typeName ? { typeName: feature.typeName } : {}),
    ...calculationUsageBody(parser, ctx),
    ...prefixesOf(parser, ctx),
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
  const reference = bareQualifiedName(childNamed(parser, ctx, 'ownedReferenceSubsetting')?.getText() ?? '');
  if (reference) {
    if (owner && !reference.includes('.')) {
      db.addExhibit({ source: owner, target: simpleName(reference), ...(packageName ? { packageName } : {}) });
    }
    return;
  }
  const feature = featureOf(parser, ctx);
  const body = childNamed(parser, ctx, 'stateUsageBody');
  const contents = body ? collectStateContents(parser, body) : undefined;
  const owned = Boolean(contents && (contents.states.length > 0 || contents.transitions.length > 0 || contents.entry || contents.do || contents.exit));
  const target = owned ? feature.name || feature.typeName : feature.typeName || feature.name;
  if (!target || target === owner) {
    return;
  }
  if (owner) {
    db.addExhibit({
      source: owner,
      target,
      ...(packageName ? { packageName } : {}),
    });
  }
  if (!feature.name || (!owned && feature.typeName)) {
    return;
  }
  addStateUsage(parser, ctx, db, packageName, feature, contents, true);
}

function collectStateUsage(parser: SysMLv2Parser, ctx: ParserRuleContext, db: SysmlDB, packageName: string | undefined): void {
  const feature = featureOf(parser, ctx);
  if (!feature.name) {
    return;
  }
  const body = childNamed(parser, ctx, 'stateUsageBody');
  addStateUsage(parser, ctx, db, packageName, feature, body ? collectStateContents(parser, body) : undefined, false);
}

function addStateUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  feature: FeatureInfo,
  contents: StateContents | undefined,
  exhibit: boolean,
): void {
  const doc = joinDocs(contents?.docs ?? []);
  db.addStateUsage({
    name: feature.name,
    states: contents?.states ?? [],
    transitions: contents?.transitions ?? [],
    usage: true,
    ...(exhibit ? { exhibit: true } : {}),
    ...(contents?.parallel ? { parallel: true } : {}),
    ...(contents?.entry ? { entry: contents.entry } : {}),
    ...(contents?.do ? { do: contents.do } : {}),
    ...(contents?.exit ? { exit: contents.exit } : {}),
    ...(feature.typeName ? { typeName: feature.typeName } : {}),
    ...(doc ? { doc } : {}),
    ...prefixesOf(parser, ctx),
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
  const variants = body ? variantLines(parser, body) : [];
  const states = body ? stateLines(parser, body) : [];
  const assertConstraints = body ? assertLines(parser, body) : [];
  const shortName = shortNameOf(parser, declaration);
  db.addPartDef({
    name,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
    ...prefixesOf(parser, ctx),
    ...(shortName ? { shortName } : {}),
    ...(variants.length > 0 ? { variants } : {}),
    ...(states.length > 0 ? { states } : {}),
    ...(assertConstraints.length > 0 ? { assertConstraints } : {}),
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
    ...prefixesOf(parser, ctx),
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
    const direction = directionOf(parser, item, USAGE_BODY);
    if (!direction) {
      continue;
    }
    const feature = featureOf(parser, item);
    const value = valueText(parser, item);
    flows.push({
      direction,
      name: feature.name || (feature.redefines ? `:>> ${feature.redefines}` : ''),
      ...(feature.typeName ? { typeName: `${feature.conjugate ? '~' : ''}${feature.typeName}` } : {}),
      ...(feature.subsets ? { subsets: feature.subsets } : {}),
      ...(feature.multiplicity ? { multiplicity: feature.multiplicity } : {}),
      ...(value ? { value } : {}),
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
    ...prefixesOf(parser, ctx),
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
        definition.ends.push({
          name: feature.name,
          typeName: feature.typeName ?? '',
          ...(feature.conjugate ? { conjugate: true } : {}),
        });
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

interface ConnectionBody {
  ends: SysmlConnectionEnd[];
  attributes: SysmlAttributeUsage[];
  docs: string[];
}

function readConnectionBody(parser: SysMLv2Parser, body: ParserRuleContext | undefined): ConnectionBody {
  const collected: ConnectionBody = { ends: [], attributes: [], docs: [] };
  for (const item of body ? childrenNamed(parser, body, 'definitionBodyItem') : []) {
    const doc = documentationText(parser, item);
    if (doc) {
      collected.docs.push(doc);
    }
    const end = connectionEnd(parser, item);
    if (end) {
      collected.ends.push(end);
      continue;
    }
    const usage = bodyStatement(parser, item);
    if (usage && ruleName(parser, usage) === 'attributeUsage') {
      collected.attributes.push(buildAttribute(parser, usage));
    }
  }
  return collected;
}

/** An `end` feature with a kind keyword, with `ref`, or with neither (7.13.2). */
function connectionEnd(parser: SysMLv2Parser, item: ParserRuleContext): SysmlConnectionEnd | undefined {
  const statement = bodyStatement(parser, item);
  const end =
    childNamed(parser, item, 'endOccurrenceUsageElement') ??
    (statement && childNamed(parser, statement, 'endUsagePrefix') ? statement : undefined);
  if (!end) {
    return undefined;
  }
  const feature = featureOf(parser, end);
  const identified = descendant(parser, end, 'featureIdentification', NESTED_BODY);
  const kindless = identified ? stripQuotes(childrenNamed(parser, identified, 'name').at(-1)?.getText() ?? '') : '';
  const references = descendant(parser, end, 'ownedReferenceSubsetting', NESTED_BODY)?.getText();
  return {
    name: feature.name || kindless || (feature.redefines ?? ''),
    typeName: feature.typeName ?? '',
    ...(references ? { references } : {}),
  };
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
  const { ends, attributes, docs } = readConnectionBody(parser, body);
  const doc = joinDocs(docs);
  db.addConnectionDef({
    name,
    ends,
    ...(attributes.length > 0 ? { attributes } : {}),
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...prefixesOf(parser, ctx),
    ...(packageName ? { packageName } : {}),
  });
}

function collectRequirement(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const requirement = requirementFrom(parser, ctx, packageName);
  const body = childNamed(parser, ctx, 'requirementBody');
  if (body) {
    collectRequirementReferences(parser, body, db, packageName, requirement.name, 'requirement');
  }
  db.addRequirement(requirement);
}

function requirementFrom(parser: SysMLv2Parser, ctx: ParserRuleContext, packageName: string | undefined): SysmlRequirement {
  const declaration = descendant(parser, ctx, 'usageDeclaration', USAGE_BODY);
  const shortName = shortNameOf(parser, declaration);
  const feature = declaration ? featureOf(parser, declaration) : undefined;
  const body = readRequirementBody(parser, childNamed(parser, ctx, 'requirementBody'));
  return {
    name: feature?.name ?? '',
    constraints: body.constraints,
    ...(shortName ? { shortName } : {}),
    ...(feature?.typeName ? { typeName: feature.typeName } : {}),
    ...(feature?.subsets ? { subsets: feature.subsets } : {}),
    ...requirementContents(body),
    ...prefixesOf(parser, ctx),
    ...(packageName ? { packageName } : {}),
  };
}

/**
 * `satisfy r` names a requirement. `satisfy requirement x : R` declares one, unless it `references` another.
 * Without `by`, the containing definition or usage satisfies it (7.21.4).
 */
function collectSatisfaction(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string | undefined,
): void {
  const referenced = descendant(parser, ctx, 'ownedReferenceSubsetting', USAGE_BODY)?.getText() ?? '';
  const subject = childNamed(parser, ctx, 'satisfactionSubjectMember');
  const requirement = simpleQualified(referenced);
  const by = simpleQualified(subject?.getText() ?? '') || owner || '';
  const usage = requirement ? undefined : requirementFrom(parser, ctx, packageName);
  db.addSatisfaction({ requirement: requirement || usage?.name || '', by, ...(usage ? { usage } : {}), ...negationOf(ctx) });
}

/** Feature path without quotes or namespaces: `'my r'` from `Q::'my r'`, `p.q` from `Q::p.q`. */
function simpleQualified(text: string): string {
  return unquotedPath(text).split('::').pop() ?? '';
}

/** `not satisfy` and `assert not satisfy` state that the requirement is not satisfied (7.21.4). */
function negationOf(satisfy: ParserRuleContext): { negated?: true } {
  return hasKeyword(satisfy, SysMLv2Lexer.NOT) ? { negated: true } : {};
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
    ...prefixesOf(parser, ctx),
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
    if (content && findTerminal(content, SysMLv2Lexer.ALIAS)) {
      collectAlias(parser, content, db, packageName);
      continue;
    }
    if (content && childNamed(parser, content, 'variantUsageElement')) {
      continue;
    }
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
      sink.addPart(buildPartUsage(parser, ctx, db, packageName, owner));
      return;
    case 'portUsage':
      sink.addPort(buildPortUsage(parser, ctx, owner));
      return;
    case 'attributeUsage':
      sink.addAttribute(owner === undefined ? buildRootAttribute(parser, ctx) : buildAttribute(parser, ctx));
      return;
    case 'enumerationUsage':
      sink.addAttribute({
        ...(owner === undefined ? buildRootAttribute(parser, ctx) : buildAttribute(parser, ctx)),
        keyword: 'enum',
      });
      return;
    case 'connectionUsage': {
      const connection = connectionFrom(parser, ctx, 'connectorPart', 'connectorEndMember');
      if (connection) {
        sink.addConnection(connection);
      } else {
        collectConnectionNode(parser, ctx, db, packageName);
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
    case 'flowUsage': {
      const edge = flowEdgeFrom(parser, ctx, db, packageName, 'flow');
      if (edge) {
        sink.addFlow(edge);
      }
      return;
    }
    case 'successionFlowUsage': {
      const edge = flowEdgeFrom(parser, ctx, db, packageName, 'succession');
      if (edge) {
        sink.addFlow(edge);
      }
      return;
    }
    case 'message': {
      const edge = flowEdgeFrom(parser, ctx, db, packageName, 'message');
      if (edge) {
        sink.addFlow(edge);
      }
      return;
    }
    case 'bindingConnectorAsUsage': {
      const binding = bindingFrom(parser, ctx, packageName);
      if (binding) {
        sink.addBinding(binding);
      }
      return;
    }
    case 'allocationUsage':
      collectAllocation(parser, ctx, db, packageName);
      return;
    case 'exhibitStateUsage':
      collectExhibit(parser, ctx, db, packageName, owner);
      return;
    case 'stateUsage':
      if (owner === undefined) {
        collectStateUsage(parser, ctx, db, packageName);
      }
      return;
    case 'performActionUsage':
      collectPerform(parser, ctx, db, packageName, owner);
      return;
    case 'actionUsage':
      collectActionUsage(parser, ctx, db, packageName);
      return;
    case 'viewUsage':
      collectViewUsage(parser, ctx, db, packageName);
      return;
    case 'requirementUsage':
      collectRequirement(parser, ctx, db, packageName);
      return;
    case 'satisfyRequirementUsage':
      collectSatisfaction(parser, ctx, db, packageName, owner);
      return;
    case 'assertConstraintUsage':
      collectAssert(parser, ctx, db, packageName, owner);
      return;
    default:
      for (const child of childRules(ctx)) {
        if (!/Body$/.test(ruleName(parser, child))) {
          dispatchUsage(parser, child, sink, db, packageName, owner);
        }
      }
  }
}

/** A nameless nested feature takes the name of the one it redefines (7.6.5). */
function effectiveName(feature: FeatureInfo, owner: string | undefined): string {
  return feature.name || (owner && feature.redefines ? simpleName(feature.redefines) : '');
}

function buildPartUsage(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  owner: string | undefined,
): SysmlPartUsage {
  const feature = featureOf(parser, ctx);
  const usage: SysmlPartUsage = {
    kind: 'part',
    name: effectiveName(feature, owner),
    typeName: feature.typeName ?? '',
    ...prefixesOf(parser, ctx),
  };
  if (feature.multiplicity) {
    usage.multiplicity = feature.multiplicity;
  }
  if (feature.subsets) {
    usage.subsets = feature.subsets;
  }
  if (feature.redefines) {
    usage.redefines = feature.redefines;
  }
  const declaration = descendant(parser, ctx, 'usageDeclaration', NESTED_BODY);
  const shortName = shortNameOf(parser, declaration);
  if (shortName) {
    usage.shortName = shortName;
  }
  const body = usageDefinitionBody(parser, ctx);
  if (body) {
    walkDefinitionBody(parser, body, nestedSink(usage), db, packageName, [], usage.name);
    const variants = variantLines(parser, body);
    if (variants.length > 0) {
      usage.variants = variants;
    }
    const states = stateLines(parser, body);
    if (states.length > 0) {
      usage.states = states;
    }
    const assertConstraints = assertLines(parser, body);
    if (assertConstraints.length > 0) {
      usage.assertConstraints = assertConstraints;
    }
  }
  return usage;
}

const PREFIX_RULES = new Set([
  'definitionPrefix',
  'occurrenceDefinitionPrefix',
  'basicDefinitionPrefix',
  'usagePrefix',
  'unextendedUsagePrefix',
  'occurrenceUsagePrefix',
  'basicUsagePrefix',
  'refPrefix',
]);

const PREFIX_WORDS = new Set([SysMLv2Lexer.ABSTRACT, SysMLv2Lexer.VARIATION, SysMLv2Lexer.REF]);

/** `abstract`, `variation`, `ref`, and `#Name` before the kind of a definition or usage (8.2.3.6). */
function prefixesOf(parser: SysMLv2Parser, ctx: ParserRuleContext): SysmlPrefixed {
  const prefixes: string[] = [];
  const metadata: string[] = [];
  const read = (node: ParserRuleContext): void => {
    for (const child of node.children ?? []) {
      if (child instanceof TerminalNode) {
        if (PREFIX_WORDS.has(child.symbol.type)) {
          prefixes.push(child.getText());
        }
        continue;
      }
      if (!(child instanceof ParserRuleContext)) {
        continue;
      }
      const rule = ruleName(parser, child);
      if (rule === 'definitionExtensionKeyword' || rule === 'usageExtensionKeyword') {
        metadata.push(child.getText());
      } else if (PREFIX_RULES.has(rule)) {
        read(child);
      }
    }
  };
  read(ctx);
  return {
    ...(prefixes.length > 0 ? { prefixes } : {}),
    ...(metadata.length > 0 ? { metadataKeyword: metadata.join(' ') } : {}),
  };
}

/** `alias Name for Element` is drawn under that element's name (8.2.3.6). */
function collectAlias(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const names = childrenNamed(parser, ctx, 'name').map((name) => stripQuotes(name.getText()));
  const alias = names[names.length - 1] ?? '';
  const target = simpleName(bareQualifiedName(childNamed(parser, ctx, 'qualifiedName')?.getText() ?? ''));
  if (!alias || !target) {
    return;
  }
  db.addAlias({
    name: alias,
    target,
    ...(packageName ? { packageName } : {}),
  });
}

/** The usage inside wrapper rules such as `variantUsageElement`. */
function usageElement(parser: SysMLv2Parser, ctx: ParserRuleContext): ParserRuleContext {
  const child = ruleName(parser, ctx).endsWith('Element') ? childRules(ctx)[0] : undefined;
  return child ? usageElement(parser, child) : ctx;
}

/** `variant` members listed in a `variants` compartment (8.2.3.6). */
function variantLines(parser: SysMLv2Parser, body: ParserRuleContext): string[] {
  const lines: string[] = [];
  for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
    const content = childNamed(parser, item, 'definitionBodyItemContent');
    const variant = content ? childNamed(parser, content, 'variantUsageElement') : undefined;
    if (!variant) {
      continue;
    }
    const feature = featureOf(parser, variant);
    if (!feature.name) {
      continue;
    }
    const { prefixes = [], metadataKeyword } = prefixesOf(parser, usageElement(parser, variant));
    const typed = feature.typeName ? `${feature.name} : ${feature.typeName}` : feature.name;
    lines.push([...prefixes, ...(metadataKeyword ? [metadataKeyword] : []), typed].join(' '));
  }
  return lines;
}

/** Unnamed and negated assertions, which the `«assert»` node and arrow cannot express (8.2.3.20). */
function assertLines(parser: SysMLv2Parser, body: ParserRuleContext): string[] {
  const lines: string[] = [];
  for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
    const usage = bodyStatement(parser, item);
    if (!usage || ruleName(parser, usage) !== 'assertConstraintUsage') {
      continue;
    }
    const negated = hasKeyword(usage, SysMLv2Lexer.NOT);
    const reference = bareQualifiedName(childNamed(parser, usage, 'ownedReferenceSubsetting')?.getText() ?? '');
    const feature = featureOf(parser, usage);
    const name = reference || feature.name;
    if (name && !negated) {
      continue;
    }
    const { result } = readCalculationBody(parser, usage);
    const words = [
      negated ? 'not' : '',
      name,
      feature.typeName ? `: ${feature.typeName}` : '',
      result ? `{${result}}` : '',
    ].filter((word) => word.length > 0);
    if (words.length > (negated ? 1 : 0)) {
      lines.push(words.join(' '));
    }
  }
  return lines;
}

/** `state` members listed in a `states` compartment (8.2.3.18). */
function stateLines(parser: SysMLv2Parser, body: ParserRuleContext): string[] {
  const lines: string[] = [];
  for (const item of childrenNamed(parser, body, 'definitionBodyItem')) {
    const usage = bodyStatement(parser, item);
    if (!usage || ruleName(parser, usage) !== 'stateUsage') {
      continue;
    }
    const feature = featureOf(parser, usage);
    if (!feature.name) {
      continue;
    }
    const { prefixes = [], metadataKeyword } = prefixesOf(parser, usage);
    const type = feature.typeName ? ` : ${feature.typeName}` : '';
    const subsets = feature.subsets ? ` :> ${feature.subsets}` : '';
    const multiplicity = feature.multiplicity ? ` [${feature.multiplicity}]` : '';
    lines.push(
      [...prefixes, ...(metadataKeyword ? [metadataKeyword] : []), `${feature.name}${type}${subsets}${multiplicity}`].join(' '),
    );
  }
  return lines;
}

function buildPortUsage(parser: SysMLv2Parser, ctx: ParserRuleContext, owner: string | undefined): SysmlPortUsage {
  const feature = featureOf(parser, ctx);
  const usage: SysmlPortUsage = {
    kind: 'port',
    name: effectiveName(feature, owner),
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

/** An attribute or enumeration usage without an owner keeps its nested attributes. */
function buildRootAttribute(parser: SysMLv2Parser, ctx: ParserRuleContext): SysmlAttributeUsage {
  const body = usageDefinitionBody(parser, ctx);
  const attributes = (body ? childrenNamed(parser, body, 'definitionBodyItem') : [])
    .map((item) => bodyStatement(parser, item))
    .filter((usage): usage is ParserRuleContext => usage !== undefined && ruleName(parser, usage) === 'attributeUsage')
    .map((usage) => buildAttribute(parser, usage));
  return { ...buildAttribute(parser, ctx), ...(attributes.length > 0 ? { attributes } : {}) };
}

function buildAttribute(parser: SysMLv2Parser, ctx: ParserRuleContext): SysmlAttributeUsage {
  const feature = featureOf(parser, ctx);
  const usage: SysmlAttributeUsage = { kind: 'attribute', name: feature.name, ...prefixesOf(parser, ctx) };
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
  owner?: string,
): void {
  const edge = flowEdgeFrom(parser, ctx, db, packageName, kind);
  if (edge) {
    db.addFlowEdge({ ...edge, ...(owner ? { owner } : {}) });
  }
}

function flowEdgeFrom(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
  kind: 'flow' | 'message' | 'succession',
): SysmlFlowEdge | undefined {
  const declaration =
    descendant(parser, ctx, 'usageDeclaration', NESTED_BODY) ??
    descendant(parser, ctx, 'featureDeclaration', NESTED_BODY);
  const name = identificationName(parser, declaration);
  const payload = descendant(parser, ctx, 'payloadFeature', NESTED_BODY)?.getText() ?? '';
  const ends =
    kind === 'message'
      ? descendants(parser, ctx, 'messageEvent').map((member) => member.getText())
      : descendants(parser, ctx, 'flowEnd').map((member) => member.getText());
  const source = unquotedPath(ends[0] ?? '');
  const target = unquotedPath(ends[1] ?? '');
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
          ...prefixesOf(parser, ctx),
          ...(typing ? { typeName: typing } : {}),
          ...(packageName ? { packageName } : {}),
        });
      }
    }
    return;
  }
  return {
    kind,
    ...(name ? { name } : {}),
    ...(payload ? { payload } : {}),
    source,
    target,
    ...(packageName ? { packageName } : {}),
  };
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
    ...prefixesOf(parser, ctx),
    ...(packageName ? { packageName } : {}),
  });
}

/** `bind a = b` is the `=` edge between two usages (8.2.3.13). */
function bindingFrom(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  packageName: string | undefined,
): SysmlBinding | undefined {
  const ends = childrenNamed(parser, ctx, 'connectorEndMember')
    .map((member) => bareQualifiedName(referenceText(parser, member)))
    .filter((endpoint) => endpoint.length > 0);
  if (!ends[0] || !ends[1]) {
    return undefined;
  }
  const declaration = descendant(parser, ctx, 'usageDeclaration', NESTED_BODY);
  const name = declaration ? identificationName(parser, declaration) : '';
  return {
    source: ends[0],
    target: ends[1],
    ...(name ? { name } : {}),
    ...(packageName ? { packageName } : {}),
  };
}

function connectorPartEnds(
  parser: SysMLv2Parser,
  part: ParserRuleContext,
  partRule: 'connectorPart' | 'interfacePart',
  endRule: 'connectorEndMember' | 'interfaceEndMember',
): string[] {
  const binaryName = partRule === 'connectorPart' ? 'binaryConnectorPart' : 'binaryInterfacePart';
  const naryName = partRule === 'connectorPart' ? 'naryConnectorPart' : 'naryInterfacePart';
  const host = childNamed(parser, part, binaryName) ?? childNamed(parser, part, naryName) ?? part;
  return childrenNamed(parser, host, endRule)
    .map((member) => referenceText(parser, member))
    .filter((endpoint) => endpoint.length > 0);
}

/** `end a ::> x;` members of a connection usage name what `connect` would (7.13.2). */
function connectionBodyEnds(parser: SysMLv2Parser, ctx: ParserRuleContext): string[] {
  return readConnectionBody(parser, usageDefinitionBody(parser, ctx)).ends.flatMap((end) => end.references ?? []);
}

/** A connection usage that joins nothing is a rounded `«connection»` node (8.2.3.13). */
function collectConnectionNode(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  db: SysmlDB,
  packageName: string | undefined,
): void {
  const feature = featureOf(parser, ctx);
  if (!feature.name) {
    return;
  }
  const { ends, attributes, docs } = readConnectionBody(parser, usageDefinitionBody(parser, ctx));
  const doc = joinDocs(docs);
  db.addConstructUsage({
    kind: 'connection',
    name: feature.name,
    ...prefixesOf(parser, ctx),
    ...(feature.typeName ? { typeName: feature.typeName } : {}),
    ...(packageName ? { packageName } : {}),
    ...(doc ? { doc } : {}),
    ...(ends.length > 0 ? { ends } : {}),
    ...(attributes.length > 0 ? { attributes } : {}),
  });
}

function connectionFrom(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  partRule: 'connectorPart' | 'interfacePart',
  endRule: 'connectorEndMember' | 'interfaceEndMember',
): SysmlConnection | undefined {
  const part = descendant(parser, ctx, partRule, NESTED_BODY);
  const ends = part
    ? connectorPartEnds(parser, part, partRule, endRule)
    : partRule === 'connectorPart'
      ? connectionBodyEnds(parser, ctx)
      : [];
  if (!ends[0] || !ends[1]) {
    return undefined;
  }
  const declaration = childNamed(parser, ctx, 'usageDeclaration');
  const declared = declaration ? featureOf(parser, declaration) : undefined;
  const name = declared?.name ?? '';
  return {
    source: ends[0],
    target: ends[1],
    ...(ends.length > 2 ? { furtherEnds: ends.slice(2) } : {}),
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

function unquotedPath(text: string): string {
  return text.replace(/'(?:[^'\\]|\\.)*'/g, stripQuotes);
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
  const declaration = childNamed(parser, ctx, 'performActionUsageDeclaration');
  if (declaration && childNamed(parser, declaration, 'ownedReferenceSubsetting')) {
    db.addUsageReference({
      kind: 'perform',
      source: owner,
      target: perform.performed,
      ...(packageName ? { packageName } : {}),
    });
  }
}

/** Source text on one line, with a space only where the author left a gap. */
function writtenText(parser: SysMLv2Parser, ctx: ParserRuleContext | undefined): string {
  if (!ctx) {
    return '';
  }
  const interval = ctx.getSourceInterval();
  let text = '';
  let end = 0;
  for (let index = interval.start; index <= interval.stop; index += 1) {
    const token = parser.tokenStream.get(index);
    if (!token.text || token.channel !== 0) {
      continue;
    }
    text += text && token.start > end + 1 ? ` ${token.text}` : token.text;
    end = token.stop;
  }
  return text;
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

function directionOf(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  stop: ReadonlySet<string> = NESTED_BODY,
): 'in' | 'out' | 'inout' | undefined {
  const text = descendant(parser, ctx, 'featureDirection', stop)?.getText();
  if (text === 'in' || text === 'out' || text === 'inout') {
    return text;
  }
  return undefined;
}

function documentationText(
  parser: SysMLv2Parser,
  ctx: ParserRuleContext,
  stop?: ReadonlySet<string>,
): string | undefined {
  const doc = ruleName(parser, ctx) === 'documentation' ? ctx : descendant(parser, ctx, 'documentation', stop);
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
      if (owner !== undefined) {
        attribute.owner = owner;
      } else if (packageName) {
        attribute.packageName = packageName;
      }
      db.addUsage(attribute);
    },
    addConnection(connection) {
      if (owner) {
        connection.owner = owner;
      } else if (packageName) {
        connection.packageName = packageName;
      }
      db.addConnection(connection);
    },
    addFlow(flow) {
      if (owner) {
        flow.owner = owner;
      }
      db.addFlowEdge(flow);
    },
    addBinding(binding) {
      if (owner) {
        binding.owner = owner;
      }
      db.addBinding(binding);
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
    addFlow(flow) {
      usage.flows = [...(usage.flows ?? []), flow];
    },
    addBinding(binding) {
      usage.bindings = [...(usage.bindings ?? []), binding];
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

/** A keyword of this rule itself, not of a nested one. */
function hasKeyword(ctx: ParserRuleContext, tokenType: number): boolean {
  return (ctx.children ?? []).some((child) => child instanceof TerminalNode && child.symbol.type === tokenType);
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
