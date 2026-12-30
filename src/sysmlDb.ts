import type { DiagramDB } from 'mermaid/dist/diagram-api/types.js';
/** A `part def` or `port def` in source order, used to order specialization edges. */
export interface SysmlDefinition {
  kind: 'part' | 'port' | 'enum' | 'action' | 'item' | 'allocation' | 'metadata' | 'calc' | 'analysis' | 'requirement' | 'constraint' | 'case' | 'verification' | 'use case' | 'view' | 'viewpoint' | 'rendering' | 'concern' | 'occurrence' | 'flow' | 'individual' | 'attribute' | 'extended' | 'state';
  name: string;
  specializes?: string[];
  packageName?: string;
}

/** Prefixes drawn inside the guillemets, before the kind (8.2.3.6). */
export interface SysmlPrefixed {
  /** `abstract` or `variation`, then `ref`. */
  prefixes?: string[];
  /** Metadata prefixes as written, such as `#Safety` or `#Safety #Critical`. */
  metadataKeyword?: string;
}

export interface SysmlPackage {
  name: string;
  doc?: string;
  parent?: string;
  /** Drawn for a namespace that is imported and not declared in the model (8.2.3.5). */
  imported?: boolean;
}

export interface SysmlImport {
  path: string;
  visibility?: 'private' | 'public';
  packageName?: string;
}

export interface SysmlPartDef extends SysmlPrefixed {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  /** Short name inside `<'…'>`, part of the identification (8.2.3.2). */
  shortName?: string;
  /** `variant` members of a variation, drawn in a `variants` compartment (8.2.3.6). */
  variants?: string[];
  /** `state` members, drawn in a `states` compartment (8.2.3.18). */
  states?: string[];
  /** Unnamed and negated assertions, drawn in an `assert constraints` compartment (8.2.3.20). */
  assertConstraints?: string[];
}

/** `alias Name for Element`. Drawn as `«alias» Name` under that element's name (8.2.3.6). */
export interface SysmlAlias {
  name: string;
  target: string;
  packageName?: string;
}

export interface SysmlFlowFeature {
  direction: 'in' | 'out' | 'inout';
  name: string;
  typeName?: string;
  subsets?: string;
  multiplicity?: string;
  value?: string;
}

export interface SysmlPortDef extends SysmlPrefixed {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  flows: SysmlFlowFeature[];
}

export interface SysmlEnumDef extends SysmlPrefixed {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  literals: string[];
}

export interface SysmlInterfaceEnd {
  name: string;
  typeName: string;
  /** Set when the end is typed `~Port` (8.2.3.12, 8.2.3.14). */
  conjugate?: boolean;
}

export interface SysmlConnectionEnd {
  name: string;
  typeName: string;
  /** Feature the end references, written `::> mainSwitch` (7.13.2). */
  references?: string;
}

/** A `connection def`, including its `end` features. */
export interface SysmlConnectionDef extends SysmlPrefixed {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  ends: SysmlConnectionEnd[];
  attributes?: SysmlAttributeUsage[];
}

export interface SysmlRequirementConstraint {
  kind: 'require' | 'assume';
  text: string;
}

/** The `subject` parameter of a requirement or case (7.21.2). */
export interface SysmlSubject {
  /** Declared name, or `:>> name` when the subject only redefines another one. */
  name: string;
  typeName?: string;
  multiplicity?: string;
  value?: string;
}

/** A `requirement` usage, including its short name, type, parameters, frames, and constraints. */
export interface SysmlRequirement extends SysmlPrefixed {
  name: string;
  shortName?: string;
  doc?: string;
  packageName?: string;
  typeName?: string;
  subsets?: string;
  subject?: SysmlSubject;
  attributes?: SysmlAttributeUsage[];
  actors?: string[];
  stakeholders?: string[];
  /** Concerns named or declared by `frame` (8.2.3.21). */
  frames?: string[];
  constraints: SysmlRequirementConstraint[];
}

/** A `rep` note owned by one element (8.2.3.4). */
export interface SysmlRepresentation {
  name?: string;
  language: string;
  body: string;
  /** Definition or usage this note annotates. */
  owner?: string;
  packageName?: string;
}

/** A `metadata` feature drawn as a folded `«metadata»` note (8.2.3.27). */
export interface SysmlMetadataFeature {
  /** Feature name, or `name : Type` when the feature is typed. */
  decl?: string;
  /** `name = expression` lines from the metadata body. */
  values: string[];
  /** Elements named by `about`, plus the owning element when the feature is nested. */
  about: string[];
  packageName?: string;
}

/** A comment note. A bare block comment has `keyword` false (8.2.3.4). */
export interface SysmlComment {
  name?: string;
  locale?: string;
  body: string;
  /** Elements named by `about`. A comment may name none. */
  about: string[];
  keyword: boolean;
  packageName?: string;
}

/** A `flow`, `message`, or `succession flow` edge (8.2.3.16). */
export interface SysmlFlowEdge {
  kind: 'flow' | 'message' | 'succession';
  name?: string;
  payload?: string;
  source: string;
  target: string;
  packageName?: string;
  /** Action, case, or part definition whose body declares the flow. */
  owner?: string;
}

/** An `allocation` usage and the optional `allocate A to B` relationship (8.2.3.15). */
export interface SysmlAllocation extends SysmlPrefixed {
  name?: string;
  source?: string;
  target?: string;
  packageName?: string;
}

/** A `dependency` from one or more clients to one or more suppliers (8.2.3.3). */
export interface SysmlDependency {
  /** Declared name drawn on the arrow, or above the dot when the dependency is n-ary. */
  name?: string;
  shortName?: string;
  clients: string[];
  suppliers: string[];
  packageName?: string;
}

/** A `satisfy Requirement by feature` dependency. */
export interface SysmlSatisfaction {
  requirement: string;
  /** Satisfying feature. Empty when a package-level usage names none. */
  by: string;
  /** Set by `not satisfy` (7.21.4). */
  negated?: boolean;
  /** Usage declared by `satisfy requirement name : Type`, which is a requirement of its own (7.21.4). */
  usage?: SysmlRequirement;
}

/** An `in` / `out` / `inout item` parameter of an action definition. */
export interface SysmlActionParameter {
  direction?: 'in' | 'out' | 'inout';
  /** Empty for an unnamed `return` (7.19.2). */
  name: string;
  typeName?: string;
  multiplicity?: string;
  value?: string;
}

/** One part head in a sequence view, with the event occurrences on its lifeline (8.2.3.9). */
export interface SysmlSequenceLifeline {
  name: string;
  typeName?: string;
  events: string[];
}

/** A message or succession between event occurrences in a sequence view (8.2.3.9). */
export interface SysmlSequenceLink {
  source: string;
  target: string;
  name?: string;
  payload?: string;
}

/**
 * Lifelines and messages owned by an occurrence usage.
 * Sequence View (`sv`) is the default compartment for an occurrence (8.2.3.9, Table 34).
 */
export interface SysmlSequence {
  name: string;
  packageName?: string;
  lifelines: SysmlSequenceLifeline[];
  messages: SysmlSequenceLink[];
  successions: SysmlSequenceLink[];
}

/**
 * An exposed spatial item in Geometry View (9.2.20.2.4).
 * `shape` is the geometric item, such as `Cuboid`. `quantity` is a value drawn on it.
 */
export interface SysmlSpatialItem {
  name: string;
  shape: string;
  quantity?: string;
  packageName?: string;
}

/** A timeslice, snapshot, or event occurrence owned by an occurrence (8.2.3.9). */
export interface SysmlOccurrenceMember {
  kind: 'timeslice' | 'snapshot' | 'event';
  name: string;
  /** Occurrence the event references, when it is not the owner. */
  eventer?: string;
  members: SysmlOccurrenceMember[];
}

/**
 * A usage whose definition is already drawn as `«… def»`.
 * Clause 8.2.3 draws the usage rounded, with the usage keyword.
 */
export interface SysmlConstructUsage extends SysmlPrefixed {
  kind:
    | 'item'
    | 'occurrence'
    | 'individual'
    | 'flow'
    | 'rendering'
    | 'calc'
    | 'constraint'
    | 'concern'
    | 'case'
    | 'analysis'
    | 'verification'
    | 'use case'
    | 'viewpoint'
    | 'connection';
  name: string;
  /** Usage keyword when it is not the kind word, such as `assert constraint` (8.2.3.20). */
  keyword?: string;
  typeName?: string;
  packageName?: string;
  doc?: string;
  /** Subject of an analysis, verification, use-case, concern, or viewpoint usage. */
  subject?: SysmlSubject;
  /** Stakeholders of a concern or viewpoint usage (8.2.3.21, 8.2.3.26). */
  stakeholders?: string[];
  /** Concerns named by `frame` (8.2.3.21). */
  frames?: string[];
  constraints?: SysmlRequirementConstraint[];
  objectives?: string[];
  actors?: string[];
  verifies?: string[];
  includes?: string[];
  calcs?: string[];
  attributes?: SysmlAttributeUsage[];
  /** Parameters of a calculation or constraint usage (8.2.3.19, 8.2.3.20). */
  parameters?: SysmlActionParameter[];
  /** Final expression of a calculation or constraint usage (8.2.3.19). */
  result?: string;
  /** Ends of a connection usage that is drawn as a node (8.2.3.13). */
  ends?: SysmlConnectionEnd[];
  /** Action flow of a case body (8.2.3.22 through 8.2.3.25). */
  actions?: string[];
  successions?: SysmlSuccession[];
  controls?: SysmlActionControl[];
  performs?: string[];
  /** Prefixes of nested action steps, by step name. */
  stepPrefixes?: Record<string, SysmlPrefixed>;
}

/** A definition node beyond parts, ports, and actions. Drawn as a square `«… def»`. */
export interface SysmlConstructDef extends SysmlPrefixed {
  kind: 'item' | 'allocation' | 'metadata' | 'calc' | 'analysis' | 'requirement' | 'constraint' | 'case' | 'verification' | 'use case' | 'view' | 'viewpoint' | 'rendering' | 'concern' | 'occurrence' | 'flow' | 'individual' | 'attribute' | 'extended';
  name: string;
  /** Metadata keyword of an extended definition, such as `#Safety` for `#Safety def`. */
  keyword?: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  attributes: SysmlAttributeUsage[];
  parameters: SysmlActionParameter[];
  result?: string;
  subject?: SysmlSubject;
  objectives: string[];
  actors: string[];
  /** Requirement definitions named by `verify` inside a verification objective. */
  verifies: string[];
  /** Use cases named by `include` inside a `use case def`. */
  includes: string[];
  /** `filter` expressions of a `view def`. */
  filters: string[];
  /** `render` targets of a `view def`. */
  renderings: string[];
  /** `stakeholder` features of a `viewpoint def`. */
  stakeholders: string[];
  /** Concerns named or declared by `frame` (8.2.3.21). */
  frames?: string[];
  calcs: string[];
  requirements: string[];
  constraints: SysmlRequirementConstraint[];
  /** Timeslices, snapshots, and event occurrences nested in an `occurrence def`. */
  members?: SysmlOccurrenceMember[];
  /** Action flow of a case body (8.2.3.22 through 8.2.3.25). */
  actions?: string[];
  successions?: SysmlSuccession[];
  controls?: SysmlActionControl[];
  performs?: string[];
  /** Prefixes of nested action steps, by step name. */
  stepPrefixes?: Record<string, SysmlPrefixed>;
}

/** One step of `first a; then b;`. Names are action usages owned by the same definition. */
export interface SysmlSuccession {
  source: string;
  target: string;
  label?: string;
}

/**
 * An `action def`. Nested `action` usages and `first` / `then` successions are the
 * action flow drawn inside the definition (8.2.3.17).
 */
/** A transition between two states owned by the same state (8.2.3.18). */
export interface SysmlStateTransition {
  source: string;
  target: string;
  /** Accept signal, when the transition is `accept Name`. */
  trigger?: string;
  /** Guard expression, without brackets. */
  guard?: string;
  /** Effect action after `/` on the transition label. */
  effect?: string;
}

/** A state or exhibit-state usage, which may itself contain a transition view (8.2.3.18). */
export interface SysmlStateMember extends SysmlPrefixed {
  name: string;
  exhibit?: boolean;
  parallel?: boolean;
  entry?: string;
  do?: string;
  exit?: string;
  states?: SysmlStateMember[];
  transitions?: SysmlStateTransition[];
}

/** `exhibit` from a part to a state (8.2.3.18). */
export interface SysmlExhibit {
  source: string;
  target: string;
  packageName?: string;
}

/** `assert constraint` from an owning usage or definition to a constraint (8.2.3.20). */
export interface SysmlAssertion {
  source: string;
  target: string;
  packageName?: string;
}

/** A `view` usage. `render` targets decide whether the preview draws a table (9.2.19). */
export interface SysmlViewUsage extends SysmlPrefixed {
  name: string;
  typeName?: string;
  renderings: string[];
  packageName?: string;
}

/**
 * `expose` from an element into a view usage (8.2.3.26).
 * `member` is `«expose»`, `toplevel` is `«expose»*`, and `recursive` is `«expose»**`.
 */
export interface SysmlExpose extends SysmlPrefixed {
  view: string;
  viewType?: string;
  /** Element or package named by the expose, without the `::*` or `::**` suffix. */
  target: string;
  /** Expose path as written, for the `exposes` compartment. */
  path: string;
  kind: 'member' | 'toplevel' | 'recursive';
  packageName?: string;
}

/**
 * A `state def`. Nested `state` usages and `transition` edges are the state transition
 * view drawn inside the definition (8.2.3.18).
 */
export interface SysmlStateDef extends SysmlPrefixed {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  parallel?: boolean;
  entry?: string;
  do?: string;
  exit?: string;
  states: SysmlStateMember[];
  transitions: SysmlStateTransition[];
  /** State usage or exhibit-state usage, drawn rounded (8.2.3.18). */
  usage?: boolean;
  exhibit?: boolean;
  typeName?: string;
}

/** A control node drawn inside an action flow (8.2.3.17). */
export interface SysmlActionControl {
  kind: 'fork' | 'join' | 'decide' | 'merge' | 'send' | 'accept' | 'assign' | 'terminate' | 'if' | 'while' | 'for';
  name: string;
  text?: string;
  /** Condition, iterator, and body compartments of an `if` or a loop. */
  sections?: { caption: string; lines: string[] }[];
}

export interface SysmlActionDef extends SysmlPrefixed {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  parameters: SysmlActionParameter[];
  actions: string[];
  successions: SysmlSuccession[];
  controls?: SysmlActionControl[];
  /** Nested `perform` usages drawn as `«perform action»`. */
  performs?: string[];
  /** Prefixes of nested action steps, by step name. */
  stepPrefixes?: Record<string, SysmlPrefixed>;
  /** Action usage, drawn rounded with `«action»` (8.2.3.17). */
  usage?: boolean;
  typeName?: string;
  /** Owning action when this usage is nested inside another action body. */
  owner?: string;
}

/** A `perform` owned by a part or an action. The performer is the swimlane when the owner is a part (8.2.3.17). */
export interface SysmlPerform {
  performer: string;
  performed: string;
  name: string;
  packageName?: string;
}

/** An element that names another one with `perform`, `frame`, `assume`, or `require` (8.2.3.17, 8.2.3.20, 8.2.3.21). */
export interface SysmlUsageReference {
  kind: 'perform' | 'frame' | 'assume' | 'require';
  source: string;
  target: string;
  packageName?: string;
}

export interface SysmlInterfaceFlow {
  source: string;
  target: string;
}

export interface SysmlInterfaceDef extends SysmlPrefixed {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  ends: SysmlInterfaceEnd[];
  flows: SysmlInterfaceFlow[];
}

interface SysmlFeature {
  name: string;
  /** Definition that owns this usage, when it is nested in a `part def` or `port def`. */
  owner?: string;
  /** Multiplicity text without brackets, for example `1`, `0..1`, `1..*`, or `*`. */
  multiplicity?: string;
}

/** A `connect`, `connection ... connect`, or `interface ... connect` edge. Endpoints are dotted paths. */
export interface SysmlConnectionUsage {
  source: string;
  target: string;
  /** Third and later ends of `connect (a, b, c)`. */
  furtherEnds?: string[];
  name?: string;
  /** Interface definition, rendered as `: Mounting`. */
  interfaceDef?: string;
  /** Connection definition, rendered as `status : StatusLink`. */
  typeName?: string;
}

/**
 * A `part` usage. A body makes it a compound container; a semicolon leaves it a leaf.
 * Composition is inferred when `typeName` names a `part def`.
 */
export interface SysmlPartUsage extends SysmlFeature, SysmlPrefixed {
  kind: 'part';
  typeName: string;
  /** Feature this usage subsets, written `:> sensors`. */
  subsets?: string;
  /** Feature this usage redefines, written `:>> element`. */
  redefines?: string;
  /** Short name inside `<'…'>`, part of the identification (8.2.3.2). */
  shortName?: string;
  /** `variant` members of a variation, drawn in a `variants` compartment (8.2.3.6). */
  variants?: string[];
  /** `state` members, drawn in a `states` compartment (8.2.3.18). */
  states?: string[];
  /** Unnamed and negated assertions, drawn in an `assert constraints` compartment (8.2.3.20). */
  assertConstraints?: string[];
  packageName?: string;
  children?: SysmlPartUsage[];
  attributes?: SysmlAttributeUsage[];
  ports?: SysmlPortUsage[];
  connections?: SysmlConnectionUsage[];
  /** `flow` / `message` / `succession flow` between nested features (8.2.3.16). */
  flows?: SysmlFlowEdge[];
  /** `bind a = b` edges between nested usages (8.2.3.13). */
  bindings?: SysmlBinding[];
}

/** A `bind a = b` connection. The edge is labeled `=` (8.2.3.13). */
export interface SysmlBinding {
  source: string;
  target: string;
  name?: string;
  packageName?: string;
  /** Definition whose body declares the binding. */
  owner?: string;
}

/** A `port` usage. `conjugate` is set by the `~Type` form. */
export interface SysmlPortUsage extends SysmlFeature {
  kind: 'port';
  typeName?: string;
  conjugate: boolean;
}

/** An `attribute` usage. `subsets` is set by `:>`, `typeName` by `:`, `redefines` by `redefines`. */
export interface SysmlAttributeUsage extends SysmlFeature, SysmlPrefixed {
  kind: 'attribute';
  typeName?: string;
  subsets?: string;
  redefines?: string;
  value?: string;
  /** Unit identifier inside the value bracket, for example `kg` in `1750 [kg]`. */
  unit?: string;
  /** Set for an `enum` usage (8.2.3.8). */
  keyword?: 'enum';
  /** Package of a usage without an owner, which is drawn as its own node (8.2.3.7, 8.2.3.8). */
  packageName?: string;
  /** Nested attributes of a usage without an owner. */
  attributes?: SysmlAttributeUsage[];
}

export type SysmlUsage = SysmlPartUsage | SysmlPortUsage | SysmlAttributeUsage;

/** A `connect a to b` edge. Endpoints may be bare or dotted (`a.b.c`). */
export interface SysmlConnection {
  source: string;
  target: string;
  /** Third and later ends of `connect (a, b, c)`. */
  furtherEnds?: string[];
  name?: string;
  interfaceDef?: string;
  /** Connection definition, rendered as `status : StatusLink`. */
  typeName?: string;
  /** Definition whose body declares the connection. */
  owner?: string;
  packageName?: string;
}

export interface SysmlRelationship {
  kind: 'composition' | 'specialization' | 'connect' | 'satisfy' | 'verify' | 'include';
  source: string;
  target: string;
  label?: string;
  multiplicity?: string;
  /** Set on a `satisfy` that is asserted to be false. */
  negated?: boolean;
  /** Index of the satisfaction that declares the target, which may share its name with another element. */
  satisfaction?: number;
}

/**
 * Per-render SysML model. Packages, imports, and the three definition kinds stay
 * in separate collections. Mermaid constructs a new instance for every render.
 */
export class SysmlDB implements DiagramDB {
  private packages: SysmlPackage[] = [];
  private imports: SysmlImport[] = [];
  private aliases: SysmlAlias[] = [];
  private partDefs: SysmlPartDef[] = [];
  private portDefs: SysmlPortDef[] = [];
  private interfaceDefs: SysmlInterfaceDef[] = [];
  private connectionDefs: SysmlConnectionDef[] = [];
  private requirements: SysmlRequirement[] = [];
  private satisfactions: SysmlSatisfaction[] = [];
  private dependencies: SysmlDependency[] = [];
  private comments: SysmlComment[] = [];
  private metadataFeatures: SysmlMetadataFeature[] = [];
  private representations: SysmlRepresentation[] = [];
  private allocations: SysmlAllocation[] = [];
  private flowEdges: SysmlFlowEdge[] = [];
  private sequences: SysmlSequence[] = [];
  private spatialItems: SysmlSpatialItem[] = [];
  private bindings: SysmlBinding[] = [];
  private exhibits: SysmlExhibit[] = [];
  private assertions: SysmlAssertion[] = [];
  private exposes: SysmlExpose[] = [];
  private viewUsages: SysmlViewUsage[] = [];
  private enumDefs: SysmlEnumDef[] = [];
  private actionDefs: SysmlActionDef[] = [];
  private actionUsages: SysmlActionDef[] = [];
  private stateDefs: SysmlStateDef[] = [];
  private stateUsages: SysmlStateDef[] = [];
  private constructDefs: SysmlConstructDef[] = [];
  private constructUsages: SysmlConstructUsage[] = [];
  private orderedDefs: SysmlDefinition[] = [];
  private usages: SysmlUsage[] = [];
  private connections: SysmlConnection[] = [];
  private title = '';
  private showDocumentation = false;
  private showConstraints = false;
  private showMetadata = false;
  private performs: SysmlPerform[] = [];
  private usageReferences: SysmlUsageReference[] = [];
  private unrestricted = new Set<string>();

  addPackage(pkg: SysmlPackage): void {
    this.packages.push(copyPackage(pkg));
  }

  getPackages(): SysmlPackage[] {
    return this.packages.map(copyPackage);
  }

  addImport(statement: SysmlImport): void {
    this.imports.push(copyImport(statement));
  }

  getImports(): SysmlImport[] {
    return this.imports.map(copyImport);
  }

  addAlias(alias: SysmlAlias): void {
    this.aliases.push(defined({ ...alias }));
  }

  getAliases(): SysmlAlias[] {
    return this.aliases.map((alias) => defined({ ...alias }));
  }

  addPartDef(definition: SysmlPartDef): void {
    this.partDefs.push(copyPartDef(definition));
    this.orderedDefs.push(toOrdered(definition, 'part'));
  }

  getPartDefs(): SysmlPartDef[] {
    return this.partDefs.map(copyPartDef);
  }

  addPortDef(definition: SysmlPortDef): void {
    this.portDefs.push(copyPortDef(definition));
    this.orderedDefs.push(toOrdered(definition, 'port'));
  }

  getPortDefs(): SysmlPortDef[] {
    return this.portDefs.map(copyPortDef);
  }

  addInterfaceDef(definition: SysmlInterfaceDef): void {
    this.interfaceDefs.push(copyInterfaceDef(definition));
  }

  getInterfaceDefs(): SysmlInterfaceDef[] {
    return this.interfaceDefs.map(copyInterfaceDef);
  }

  addConnectionDef(definition: SysmlConnectionDef): void {
    this.connectionDefs.push(copyConnectionDef(definition));
  }

  getConnectionDefs(): SysmlConnectionDef[] {
    return this.connectionDefs.map(copyConnectionDef);
  }

  addRequirement(requirement: SysmlRequirement): void {
    this.requirements.push(copyRequirement(requirement));
  }

  getRequirements(): SysmlRequirement[] {
    return this.requirements.map(copyRequirement);
  }

  addViewUsage(usage: SysmlViewUsage): void {
    this.viewUsages.push(defined({ ...usage, renderings: [...usage.renderings] }));
  }

  getViewUsages(): SysmlViewUsage[] {
    return this.viewUsages.map((usage) => defined({ ...usage, renderings: [...usage.renderings] }));
  }

  addExpose(expose: SysmlExpose): void {
    this.exposes.push(defined({ ...expose }));
  }

  getExposes(): SysmlExpose[] {
    return this.exposes.map((expose) => defined({ ...expose }));
  }

  addExhibit(exhibit: SysmlExhibit): void {
    this.exhibits.push(defined({ ...exhibit }));
  }

  getExhibits(): SysmlExhibit[] {
    return this.exhibits.map((exhibit) => defined({ ...exhibit }));
  }

  addAssertion(assertion: SysmlAssertion): void {
    this.assertions.push(defined({ ...assertion }));
  }

  getAssertions(): SysmlAssertion[] {
    return this.assertions.map((assertion) => defined({ ...assertion }));
  }

  addFlowEdge(edge: SysmlFlowEdge): void {
    this.flowEdges.push(copyFlowEdge(edge));
  }

  addSequence(sequence: SysmlSequence): void {
    this.sequences.push(copySequence(sequence));
  }

  getSequences(): SysmlSequence[] {
    return this.sequences.map(copySequence);
  }

  addSpatialItem(item: SysmlSpatialItem): void {
    this.spatialItems.push(defined({ ...item }));
  }

  getSpatialItems(): SysmlSpatialItem[] {
    return this.spatialItems.map((item) => defined({ ...item }));
  }

  addBinding(binding: SysmlBinding): void {
    this.bindings.push(copyBinding(binding));
  }

  getBindings(): SysmlBinding[] {
    return this.bindings.map(copyBinding);
  }

  getFlowEdges(): SysmlFlowEdge[] {
    return this.flowEdges.map(copyFlowEdge);
  }

  addAllocation(allocation: SysmlAllocation): void {
    this.allocations.push(copyAllocation(allocation));
  }

  getAllocations(): SysmlAllocation[] {
    return this.allocations.map(copyAllocation);
  }

  addRepresentation(representation: SysmlRepresentation): void {
    this.representations.push(copyRepresentation(representation));
  }

  getRepresentations(): SysmlRepresentation[] {
    return this.representations.map(copyRepresentation);
  }

  addMetadataFeature(feature: SysmlMetadataFeature): void {
    this.metadataFeatures.push(defined({
      decl: feature.decl,
      values: [...feature.values],
      about: [...feature.about],
      packageName: feature.packageName,
    }));
  }

  getMetadataFeatures(): SysmlMetadataFeature[] {
    return this.metadataFeatures.map((feature) => defined({
      decl: feature.decl,
      values: [...feature.values],
      about: [...feature.about],
      packageName: feature.packageName,
    }));
  }

  addComment(comment: SysmlComment): void {
    this.comments.push(copyComment(comment));
  }

  getComments(): SysmlComment[] {
    return this.comments.map(copyComment);
  }

  addDependency(dependency: SysmlDependency): void {
    this.dependencies.push(copyDependency(dependency));
  }

  getDependencies(): SysmlDependency[] {
    return this.dependencies.map(copyDependency);
  }

  addSatisfaction(satisfaction: SysmlSatisfaction): void {
    this.satisfactions.push(copySatisfaction(satisfaction));
  }

  getSatisfactions(): SysmlSatisfaction[] {
    return this.satisfactions.map(copySatisfaction);
  }

  addEnumDef(definition: SysmlEnumDef): void {
    this.enumDefs.push(copyEnumDef(definition));
    this.orderedDefs.push(toOrdered(definition, 'enum'));
  }

  getEnumDefs(): SysmlEnumDef[] {
    return this.enumDefs.map(copyEnumDef);
  }

  addActionDef(definition: SysmlActionDef): void {
    this.actionDefs.push(copyActionDef(definition));
    this.orderedDefs.push(toOrdered(definition, 'action'));
  }

  getActionDefs(): SysmlActionDef[] {
    return this.actionDefs.map(copyActionDef);
  }

  addActionUsage(usage: SysmlActionDef): void {
    this.actionUsages.push(copyActionDef({ ...usage, usage: true }));
  }

  getActionUsages(): SysmlActionDef[] {
    return this.actionUsages.map(copyActionDef);
  }

  addUsageReference(reference: SysmlUsageReference): void {
    this.usageReferences.push({ ...reference });
  }

  getUsageReferences(): SysmlUsageReference[] {
    return this.usageReferences.map((reference) => ({ ...reference }));
  }

  addPerform(perform: SysmlPerform): void {
    this.performs.push({ ...perform });
  }

  getPerforms(): SysmlPerform[] {
    return this.performs.map((perform) => ({ ...perform }));
  }

  addUnrestricted(name: string): void {
    if (name) {
      this.unrestricted.add(name);
    }
  }

  isUnrestricted(name: string): boolean {
    return this.unrestricted.has(name);
  }

  getUnrestrictedNames(): string[] {
    return [...this.unrestricted];
  }

  addStateDef(definition: SysmlStateDef): void {
    this.stateDefs.push(copyStateDef(definition));
    this.orderedDefs.push(toOrdered(definition, 'state'));
  }

  getStateDefs(): SysmlStateDef[] {
    return this.stateDefs.map(copyStateDef);
  }

  addStateUsage(usage: SysmlStateDef): void {
    this.stateUsages.push(copyStateDef({ ...usage, usage: true }));
  }

  getStateUsages(): SysmlStateDef[] {
    return this.stateUsages.map(copyStateDef);
  }

  addConstructDef(definition: SysmlConstructDef): void {
    this.constructDefs.push(copyConstructDef(definition));
    this.orderedDefs.push(toOrdered(definition, definition.kind));
  }

  getConstructDefs(): SysmlConstructDef[] {
    return this.constructDefs.map(copyConstructDef);
  }

  addConstructUsage(usage: SysmlConstructUsage): void {
    this.constructUsages.push(defined({ ...usage }));
  }

  getConstructUsages(): SysmlConstructUsage[] {
    return this.constructUsages.map((usage) => defined({ ...usage }));
  }

  /** Part and port definitions in source order. */
  getDefinitions(): SysmlDefinition[] {
    return this.orderedDefs.map((definition) => ({
      ...definition,
      ...(definition.specializes ? { specializes: [...definition.specializes] } : {}),
    }));
  }

  /**
   * Find a port definition by simple or qualified name. Safe to call after the
   * whole text is parsed, so a usage may appear before its definition.
   */
  resolvePortDef(reference: string): SysmlPortDef | undefined {
    const simple = reference.includes('::') ? reference.slice(reference.lastIndexOf('::') + 2) : reference;
    const found = this.portDefs.find(
      (definition) =>
        definition.name === reference ||
        definition.name === simple ||
        (definition.packageName ? `${definition.packageName}::${definition.name}` === reference : false),
    );
    return found ? copyPortDef(found) : undefined;
  }

  addUsage(usage: SysmlUsage): void {
    this.usages.push(copyUsage(usage));
  }

  getUsages(): SysmlUsage[] {
    return this.usages.map(copyUsage);
  }

  addConnection(connection: SysmlConnection): void {
    this.connections.push(copyConnection(connection));
  }

  getConnections(): SysmlConnection[] {
    return this.connections.map(copyConnection);
  }

  /** Package-level part usages, including nested children and synthesized ports. */
  getRootPartUsages(): SysmlPartUsage[] {
    return this.usages
      .filter((usage): usage is SysmlPartUsage => usage.kind === 'part' && usage.owner === undefined)
      .map(copyPartUsage);
  }

  /**
   * Interconnection view inside a `part def` frame (8.2.3.11): the parts that its connections join,
   * with the connections, flows, and bindings its body declares. Other parts stay in the `parts` compartment.
   */
  getPartDefInteriors(): SysmlPartUsage[] {
    return this.partDefs.flatMap((definition) => {
      const owned = this.usages.filter(
        (usage): usage is SysmlPartUsage => usage.kind === 'part' && usage.owner === definition.name,
      );
      const names = new Set(owned.map((part) => part.name));
      const joinedParts = (connection: SysmlConnection): string[] =>
        connectionPaths(connection)
          .map((path) => path.split('.')[0] ?? '')
          .filter((name) => names.has(name));
      const connections = this.connections.filter(
        (connection) => connection.owner === definition.name && new Set(joinedParts(connection)).size > 1,
      );
      if (connections.length === 0) {
        return [];
      }
      const joined = new Set(connections.flatMap(joinedParts));
      const interior = copyPartUsage({
        kind: 'part',
        name: definition.name,
        typeName: '',
        children: owned.filter((part) => joined.has(part.name)),
        connections,
        flows: this.flowEdges.filter((flow) => flow.owner === definition.name),
        bindings: this.bindings.filter((binding) => binding.owner === definition.name),
      });
      synthesizeBoundaryPorts(interior, this.usages, []);
      return [interior];
    });
  }

  /**
   * Add boundary ports that a connector names but the usage body does not redeclare,
   * when that port is declared on the referenced part definition.
   */
  finalize(): void {
    for (const usage of this.usages) {
      if (usage.kind === 'part') {
        synthesizeBoundaryPorts(usage, this.usages, this.flowEdges);
      }
    }
  }

  /**
   * Specialization from `:>`, `connect` edges, and composition inferred when a
   * part usage's type is a part definition owned by another part definition.
   */
  getRelationships(): SysmlRelationship[] {
    const partDefNames = new Set(this.partDefs.map((definition) => definition.name));
    const relationships: SysmlRelationship[] = [];

    for (const definition of this.orderedDefs) {
      for (const supertype of definition.specializes ?? []) {
        relationships.push({
          kind: 'specialization',
          source: definition.name,
          target: supertype,
        });
      }
    }

    for (const definition of this.connectionDefs) {
      for (const supertype of definition.specializes ?? []) {
        relationships.push({
          kind: 'specialization',
          source: definition.name,
          target: supertype,
        });
      }
    }

    for (const usage of this.usages) {
      if (usage.kind !== 'part' || !usage.owner || !partDefNames.has(usage.typeName)) {
        continue;
      }
      relationships.push({
        kind: 'composition',
        source: usage.owner,
        target: usage.typeName,
        label: usage.name,
        ...(usage.multiplicity ? { multiplicity: usage.multiplicity } : {}),
      });
    }

    for (const connection of this.connections) {
      relationships.push({
        kind: 'connect',
        source: connection.source,
        target: connection.target,
      });
    }

    for (const definition of this.constructDefs) {
      if (definition.kind === 'verification') {
        for (const requirement of definition.verifies) {
          relationships.push({
            kind: 'verify',
            source: definition.name,
            target: requirement,
          });
        }
      }
      if (definition.kind === 'use case') {
        for (const included of definition.includes) {
          relationships.push({
            kind: 'include',
            source: definition.name,
            target: includeTarget(included),
          });
        }
      }
    }

    for (const usage of this.constructUsages) {
      if (usage.kind === 'verification') {
        for (const requirement of usage.verifies ?? []) {
          relationships.push({
            kind: 'verify',
            source: usage.name,
            target: requirement,
          });
        }
      }
      if (usage.kind === 'use case') {
        for (const included of usage.includes ?? []) {
          relationships.push({
            kind: 'include',
            source: usage.name,
            target: includeTarget(included),
          });
        }
      }
    }

    this.satisfactions.forEach((satisfaction, index) => {
      const source = satisfaction.by.split('.')[0];
      if (!source || !(satisfaction.requirement || satisfaction.usage)) {
        return;
      }
      const feature = satisfaction.by.includes('.')
        ? satisfaction.by.slice(satisfaction.by.indexOf('.') + 1)
        : undefined;
      relationships.push({
        kind: 'satisfy',
        source,
        target: satisfaction.requirement,
        ...(feature ? { label: feature } : {}),
        ...(satisfaction.negated ? { negated: true } : {}),
        ...(satisfaction.usage ? { satisfaction: index } : {}),
      });
    });

    return relationships;
  }

  setDiagramTitle(title: string): void {
    this.title = title;
  }

  getDiagramTitle(): string {
    return this.title;
  }

  setShowDocumentation(show: boolean): void {
    this.showDocumentation = show;
  }

  getShowDocumentation(): boolean {
    return this.showDocumentation;
  }

  setShowConstraints(show: boolean): void {
    this.showConstraints = show;
  }

  getShowConstraints(): boolean {
    return this.showConstraints;
  }

  setShowMetadata(show: boolean): void {
    this.showMetadata = show;
  }

  getShowMetadata(): boolean {
    return this.showMetadata;
  }

  clear(): void {
    this.packages = [];
    this.imports = [];
    this.aliases = [];
    this.partDefs = [];
    this.portDefs = [];
    this.interfaceDefs = [];
    this.connectionDefs = [];
    this.requirements = [];
    this.satisfactions = [];
    this.dependencies = [];
    this.comments = [];
    this.metadataFeatures = [];
    this.representations = [];
    this.allocations = [];
    this.flowEdges = [];
    this.sequences = [];
    this.spatialItems = [];
    this.bindings = [];
    this.exhibits = [];
    this.assertions = [];
    this.exposes = [];
    this.viewUsages = [];
    this.enumDefs = [];
    this.actionDefs = [];
    this.actionUsages = [];
    this.stateDefs = [];
    this.stateUsages = [];
    this.constructDefs = [];
    this.constructUsages = [];
    this.orderedDefs = [];
    this.usages = [];
    this.connections = [];
    this.title = '';
    this.showDocumentation = false;
    this.performs = [];
    this.usageReferences = [];
    this.unrestricted = new Set();
  }
}

function connectionPaths(connection: SysmlConnectionUsage): string[] {
  return [connection.source, connection.target, ...(connection.furtherEnds ?? [])];
}

function synthesizeBoundaryPorts(part: SysmlPartUsage, usages: SysmlUsage[], flows: SysmlFlowEdge[]): void {
  for (const child of part.children ?? []) {
    synthesizeBoundaryPorts(child, usages, flows);
  }
  const ends = [
    ...(part.connections ?? []).flatMap(connectionPaths),
    ...flows.flatMap((flow) => [flow.source, flow.target]),
    ...(part.flows ?? []).flatMap((flow) => [flow.source, flow.target]),
  ];
  for (const end of ends) {
    ensureBoundaryPort(part, end, usages);
  }
}

function ensureBoundaryPort(scope: SysmlPartUsage, path: string, usages: SysmlUsage[]): void {
  const segments = path.split('.');
  if (segments.length < 2) {
    return;
  }
  let current = scope;
  for (const segment of segments.slice(0, -1)) {
    const next = current.children?.find((child) => child.name === segment);
    if (!next) {
      return;
    }
    current = next;
  }
  const portName = segments[segments.length - 1] ?? '';
  if (!portName || current.ports?.some((port) => port.name === portName)) {
    return;
  }
  const declared = usages.find(
    (usage): usage is SysmlPortUsage =>
      usage.kind === 'port' && usage.owner === current.typeName && usage.name === portName,
  );
  if (!declared) {
    return;
  }
  const port: SysmlPortUsage = {
    kind: 'port',
    name: declared.name,
    conjugate: declared.conjugate,
    owner: current.name,
  };
  if (declared.typeName) {
    port.typeName = declared.typeName;
  }
  if (declared.multiplicity) {
    port.multiplicity = declared.multiplicity;
  }
  current.ports = [...(current.ports ?? []), port];
}

function includeTarget(included: string): string {
  return included.includes(' : ') ? included.slice(included.lastIndexOf(' : ') + 3) : included;
}

function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter((entry) => entry[1] !== undefined)) as T;
}

function copyPrefixes(element: SysmlPrefixed): SysmlPrefixed {
  return { prefixes: element.prefixes ? [...element.prefixes] : undefined, metadataKeyword: element.metadataKeyword };
}

function copyBinding(binding: SysmlBinding): SysmlBinding {
  return defined({
    source: binding.source,
    target: binding.target,
    name: binding.name,
    packageName: binding.packageName,
    owner: binding.owner,
  });
}

function copySequence(sequence: SysmlSequence): SysmlSequence {
  return defined({
    name: sequence.name,
    packageName: sequence.packageName,
    lifelines: sequence.lifelines.map((lifeline) =>
      defined({
        name: lifeline.name,
        typeName: lifeline.typeName,
        events: [...lifeline.events],
      }),
    ),
    messages: sequence.messages.map((message) => defined({ ...message })),
    successions: sequence.successions.map((succession) => defined({ ...succession })),
  });
}

function copyFlowEdge(edge: SysmlFlowEdge): SysmlFlowEdge {
  return defined({
    kind: edge.kind,
    name: edge.name,
    payload: edge.payload,
    source: edge.source,
    target: edge.target,
    packageName: edge.packageName,
    owner: edge.owner,
  });
}

function copyAllocation(allocation: SysmlAllocation): SysmlAllocation {
  return defined({
    ...copyPrefixes(allocation),
    name: allocation.name,
    source: allocation.source,
    target: allocation.target,
    packageName: allocation.packageName,
  });
}

function copyRepresentation(representation: SysmlRepresentation): SysmlRepresentation {
  return defined({
    name: representation.name,
    language: representation.language,
    body: representation.body,
    owner: representation.owner,
    packageName: representation.packageName,
  });
}

function copyComment(comment: SysmlComment): SysmlComment {
  return defined({
    name: comment.name,
    locale: comment.locale,
    body: comment.body,
    about: [...comment.about],
    keyword: comment.keyword,
    packageName: comment.packageName,
  });
}

function copyDependency(dependency: SysmlDependency): SysmlDependency {
  return defined({
    name: dependency.name,
    shortName: dependency.shortName,
    clients: [...dependency.clients],
    suppliers: [...dependency.suppliers],
    packageName: dependency.packageName,
  });
}

function copySpecializes(specializes: string[] | undefined): string[] | undefined {
  return specializes && specializes.length > 0 ? [...specializes] : undefined;
}

function copyPackage(pkg: SysmlPackage): SysmlPackage {
  return defined({ name: pkg.name, doc: pkg.doc, parent: pkg.parent, imported: pkg.imported });
}

function copyImport(statement: SysmlImport): SysmlImport {
  return defined({
    path: statement.path,
    visibility: statement.visibility,
    packageName: statement.packageName,
  });
}

function copyControl(control: SysmlActionControl): SysmlActionControl {
  return defined({
    ...control,
    sections: control.sections?.map((section) => ({ ...section, lines: [...section.lines] })),
  });
}

function copyPartDef(definition: SysmlPartDef): SysmlPartDef {
  return defined({
    ...copyPrefixes(definition),
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    shortName: definition.shortName,
    variants: present(definition.variants),
    states: present(definition.states),
    assertConstraints: present(definition.assertConstraints),
  });
}

function copyFlow(flow: SysmlFlowFeature): SysmlFlowFeature {
  return defined({
    direction: flow.direction,
    name: flow.name,
    typeName: flow.typeName,
    subsets: flow.subsets,
    multiplicity: flow.multiplicity,
    value: flow.value,
  });
}

function copyPortDef(definition: SysmlPortDef): SysmlPortDef {
  return defined({
    ...copyPrefixes(definition),
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    flows: definition.flows.map(copyFlow),
  });
}

function copyConnectionDef(definition: SysmlConnectionDef): SysmlConnectionDef {
  return defined({
    ...copyPrefixes(definition),
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    ends: definition.ends.map((end) => ({ ...end })),
    attributes: present(definition.attributes?.map(copyAttribute)),
  });
}

function copySatisfaction(satisfaction: SysmlSatisfaction): SysmlSatisfaction {
  return { ...satisfaction, ...(satisfaction.usage ? { usage: copyRequirement(satisfaction.usage) } : {}) };
}

function copyRequirement(requirement: SysmlRequirement): SysmlRequirement {
  return defined({
    ...copyPrefixes(requirement),
    name: requirement.name,
    shortName: requirement.shortName,
    doc: requirement.doc,
    packageName: requirement.packageName,
    typeName: requirement.typeName,
    subsets: requirement.subsets,
    subject: requirement.subject ? { ...requirement.subject } : undefined,
    attributes: requirement.attributes?.map(copyAttribute),
    actors: requirement.actors ? [...requirement.actors] : undefined,
    stakeholders: requirement.stakeholders ? [...requirement.stakeholders] : undefined,
    frames: requirement.frames ? [...requirement.frames] : undefined,
    constraints: requirement.constraints.map((constraint) => ({ ...constraint })),
  });
}

function copyInterfaceDef(definition: SysmlInterfaceDef): SysmlInterfaceDef {
  return defined({
    ...copyPrefixes(definition),
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    ends: definition.ends.map((end) => ({ ...end })),
    flows: definition.flows.map((flow) => ({ ...flow })),
  });
}

function copyEnumDef(definition: SysmlEnumDef): SysmlEnumDef {
  return defined({
    ...copyPrefixes(definition),
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    literals: [...definition.literals],
  });
}

function copyConstructDef(definition: SysmlConstructDef): SysmlConstructDef {
  return defined({
    ...copyPrefixes(definition),
    kind: definition.kind,
    name: definition.name,
    keyword: definition.keyword,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    attributes: definition.attributes.map(copyAttribute),
    parameters: definition.parameters.map((parameter) => ({ ...parameter })),
    result: definition.result,
    subject: definition.subject ? { ...definition.subject } : undefined,
    objectives: [...definition.objectives],
    actors: [...definition.actors],
    verifies: [...definition.verifies],
    includes: [...definition.includes],
    filters: [...definition.filters],
    renderings: [...definition.renderings],
    stakeholders: [...definition.stakeholders],
    frames: definition.frames ? [...definition.frames] : undefined,
    calcs: [...definition.calcs],
    requirements: [...definition.requirements],
    constraints: definition.constraints.map((constraint) => ({ ...constraint })),
    members: definition.members && definition.members.length > 0 ? definition.members.map(copyOccurrenceMember) : undefined,
    actions: definition.actions ? [...definition.actions] : undefined,
    successions: definition.successions?.map((step) => ({ ...step })),
    controls: definition.controls?.map(copyControl),
    performs: definition.performs ? [...definition.performs] : undefined,
    stepPrefixes: definition.stepPrefixes,
  });
}

function copyOccurrenceMember(member: SysmlOccurrenceMember): SysmlOccurrenceMember {
  return defined({
    kind: member.kind,
    name: member.name,
    eventer: member.eventer,
    members: member.members.map(copyOccurrenceMember),
  });
}

function copyStateMember(member: SysmlStateMember): SysmlStateMember {
  return defined({
    ...copyPrefixes(member),
    name: member.name,
    exhibit: member.exhibit,
    parallel: member.parallel,
    entry: member.entry,
    do: member.do,
    exit: member.exit,
    states: member.states && member.states.length > 0 ? member.states.map(copyStateMember) : undefined,
    transitions: member.transitions && member.transitions.length > 0 ? member.transitions.map((transition) => ({ ...transition })) : undefined,
  });
}

function copyStateDef(definition: SysmlStateDef): SysmlStateDef {
  return defined({
    ...copyPrefixes(definition),
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    parallel: definition.parallel,
    entry: definition.entry,
    do: definition.do,
    exit: definition.exit,
    states: definition.states.map(copyStateMember),
    transitions: definition.transitions.map((transition) => ({ ...transition })),
    usage: definition.usage,
    exhibit: definition.exhibit,
    typeName: definition.typeName,
  });
}

function copyActionDef(definition: SysmlActionDef): SysmlActionDef {
  return defined({
    ...copyPrefixes(definition),
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    parameters: definition.parameters.map((parameter) => ({ ...parameter })),
    actions: [...definition.actions],
    successions: definition.successions.map((step) => ({ ...step })),
    controls: definition.controls && definition.controls.length > 0 ? definition.controls.map(copyControl) : undefined,
    performs: definition.performs && definition.performs.length > 0 ? [...definition.performs] : undefined,
    stepPrefixes: definition.stepPrefixes,
    usage: definition.usage,
    typeName: definition.typeName,
    owner: definition.owner,
  });
}

function toOrdered(
  definition: { name: string; specializes?: string[]; packageName?: string },
  kind: SysmlDefinition['kind'],
): SysmlDefinition {
  return defined({ kind, name: definition.name, specializes: copySpecializes(definition.specializes), packageName: definition.packageName });
}

function copyConnection(connection: SysmlConnection): SysmlConnection {
  return defined({
    source: connection.source,
    target: connection.target,
    furtherEnds: connection.furtherEnds ? [...connection.furtherEnds] : undefined,
    name: connection.name,
    interfaceDef: connection.interfaceDef,
    typeName: connection.typeName,
    owner: connection.owner,
    packageName: connection.packageName,
  });
}

function copyPort(usage: SysmlPortUsage): SysmlPortUsage {
  return defined({
    kind: 'port',
    name: usage.name,
    owner: usage.owner,
    multiplicity: usage.multiplicity,
    conjugate: usage.conjugate,
    typeName: usage.typeName,
  });
}

function copyAttribute(usage: SysmlAttributeUsage): SysmlAttributeUsage {
  return defined({
    ...copyPrefixes(usage),
    kind: 'attribute',
    name: usage.name,
    owner: usage.owner,
    multiplicity: usage.multiplicity,
    typeName: usage.typeName,
    subsets: usage.subsets,
    redefines: usage.redefines,
    value: usage.value,
    unit: usage.unit,
    keyword: usage.keyword,
    packageName: usage.packageName,
    attributes: present(usage.attributes)?.map(copyAttribute),
  });
}

function present<T>(items: T[] | undefined): T[] | undefined {
  return items && items.length > 0 ? items : undefined;
}

function copyPartUsage(usage: SysmlPartUsage): SysmlPartUsage {
  return defined({
    ...copyPrefixes(usage),
    kind: 'part',
    name: usage.name,
    typeName: usage.typeName,
    subsets: usage.subsets,
    redefines: usage.redefines,
    shortName: usage.shortName,
    variants: present(usage.variants),
    states: present(usage.states),
    assertConstraints: present(usage.assertConstraints),
    owner: usage.owner,
    multiplicity: usage.multiplicity,
    packageName: usage.packageName,
    children: present(usage.children?.map(copyPartUsage)),
    attributes: present(usage.attributes?.map(copyAttribute)),
    ports: present(usage.ports?.map(copyPort)),
    connections: present(usage.connections?.map(copyConnection)),
    flows: present(usage.flows?.map(copyFlowEdge)),
    bindings: present(usage.bindings?.map(copyBinding)),
  });
}

function copyUsage(usage: SysmlUsage): SysmlUsage {
  if (usage.kind === 'part') {
    return copyPartUsage(usage);
  }
  if (usage.kind === 'port') {
    return copyPort(usage);
  }
  return copyAttribute(usage);
}
