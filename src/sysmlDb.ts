import type { DiagramDB } from 'mermaid/dist/diagram-api/types.js';
/** A `part def` or `port def` in source order, used to order specialization edges. */
export interface SysmlDefinition {
  kind: 'part' | 'port' | 'enum' | 'action' | 'item' | 'allocation' | 'metadata' | 'calc' | 'analysis' | 'requirement' | 'constraint' | 'case' | 'verification' | 'use case' | 'view' | 'viewpoint' | 'rendering' | 'concern' | 'occurrence' | 'flow' | 'individual' | 'attribute' | 'extended' | 'state';
  name: string;
  specializes?: string[];
}

export interface SysmlPackage {
  name: string;
  doc?: string;
  parent?: string;
}

export interface SysmlImport {
  path: string;
  visibility?: 'private' | 'public';
  packageName?: string;
}

export interface SysmlPartDef {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
}

export interface SysmlFlowFeature {
  direction: 'in' | 'out' | 'inout';
  name: string;
  typeName?: string;
  subsets?: string;
}

export interface SysmlPortDef {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  flows: SysmlFlowFeature[];
}

export interface SysmlEnumDef {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  literals: string[];
}

export interface SysmlInterfaceEnd {
  name: string;
  typeName: string;
}

export interface SysmlConnectionEnd {
  name: string;
  typeName: string;
}

/** A `connection def`, including its `end part` features. */
export interface SysmlConnectionDef {
  name: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  ends: SysmlConnectionEnd[];
}

export interface SysmlRequirementConstraint {
  kind: 'require' | 'assume';
  text: string;
}

/** A `requirement` usage, including its short name, subject, frame, and constraints. */
export interface SysmlRequirement {
  name: string;
  shortName?: string;
  doc?: string;
  packageName?: string;
  subject?: { name: string; typeName?: string };
  frame?: string;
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
}

/** An `allocation` usage and the optional `allocate A to B` relationship (8.2.3.15). */
export interface SysmlAllocation {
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
  by: string;
}

/** An `in` / `out` / `inout item` parameter of an action definition. */
export interface SysmlActionParameter {
  direction?: 'in' | 'out' | 'inout';
  name: string;
  typeName?: string;
  multiplicity?: string;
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
export interface SysmlConstructUsage {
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
    | 'viewpoint';
  name: string;
  typeName?: string;
  packageName?: string;
}

/** A definition node beyond parts, ports, and actions. Drawn as a square `«… def»`. */
export interface SysmlConstructDef {
  kind: 'item' | 'allocation' | 'metadata' | 'calc' | 'analysis' | 'requirement' | 'constraint' | 'case' | 'verification' | 'use case' | 'view' | 'viewpoint' | 'rendering' | 'concern' | 'occurrence' | 'flow' | 'individual' | 'attribute' | 'extended';
  name: string;
  /** Metadata keyword of an extended definition, such as `Safety` for `#Safety def`. */
  keyword?: string;
  specializes?: string[];
  doc?: string;
  packageName?: string;
  attributes: SysmlAttributeUsage[];
  parameters: SysmlActionParameter[];
  result?: string;
  subject?: { name: string; typeName?: string };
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
  calcs: string[];
  requirements: string[];
  constraints: SysmlRequirementConstraint[];
  /** Timeslices, snapshots, and event occurrences nested in an `occurrence def`. */
  members?: SysmlOccurrenceMember[];
}

/** One step of `first a; then b;`. Names are action usages owned by the same definition. */
export interface SysmlSuccession {
  source: string;
  target: string;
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
export interface SysmlStateMember {
  name: string;
  exhibit?: boolean;
  parallel?: boolean;
  /** Typed state usage, drawn with a dashed frame. */
  ref?: boolean;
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

/** A `view` usage. `render` targets decide whether the preview draws a table (9.2.19). */
export interface SysmlViewUsage {
  name: string;
  typeName?: string;
  renderings: string[];
  packageName?: string;
}

/**
 * `expose` from an element into a view usage (8.2.3.26).
 * `member` is `«expose»`, `toplevel` is `«expose»*`, and `recursive` is `«expose»**`.
 */
export interface SysmlExpose {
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
export interface SysmlStateDef {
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
}

/** A control node drawn inside an action flow (8.2.3.17). */
export interface SysmlActionControl {
  kind: 'fork' | 'join' | 'decide' | 'merge' | 'send' | 'accept' | 'assign' | 'terminate' | 'if' | 'while' | 'for';
  name: string;
  text?: string;
}

export interface SysmlActionDef {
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
}

/** A `perform` owned by a part or an action. The performer is the swimlane when the owner is a part (8.2.3.17). */
export interface SysmlPerform {
  performer: string;
  performed: string;
  name: string;
  packageName?: string;
}

export interface SysmlInterfaceFlow {
  source: string;
  target: string;
}

export interface SysmlInterfaceDef {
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
export interface SysmlPartUsage extends SysmlFeature {
  kind: 'part';
  typeName: string;
  /** Feature this usage subsets, written `:> sensors`. */
  subsets?: string;
  packageName?: string;
  children?: SysmlPartUsage[];
  attributes?: SysmlAttributeUsage[];
  ports?: SysmlPortUsage[];
  connections?: SysmlConnectionUsage[];
}

/** A `port` usage. `conjugate` is set by the `~Type` form. */
export interface SysmlPortUsage extends SysmlFeature {
  kind: 'port';
  typeName?: string;
  conjugate: boolean;
}

/** An `attribute` usage. `subsets` is set by `:>`, `typeName` by `:`, `redefines` by `redefines`. */
export interface SysmlAttributeUsage extends SysmlFeature {
  kind: 'attribute';
  typeName?: string;
  subsets?: string;
  redefines?: string;
  value?: string;
  /** Unit identifier inside the value bracket, for example `kg` in `1750 [kg]`. */
  unit?: string;
}

export type SysmlUsage = SysmlPartUsage | SysmlPortUsage | SysmlAttributeUsage;

/** A `connect a to b` edge. Endpoints may be bare or dotted (`a.b.c`). */
export interface SysmlConnection {
  source: string;
  target: string;
  name?: string;
  interfaceDef?: string;
  /** Connection definition, rendered as `status : StatusLink`. */
  typeName?: string;
}

export interface SysmlRelationship {
  kind: 'composition' | 'specialization' | 'connect' | 'satisfy' | 'verify' | 'include';
  source: string;
  target: string;
  label?: string;
  multiplicity?: string;
}

/**
 * Per-render SysML model. Packages, imports, and the three definition kinds stay
 * in separate collections. Mermaid constructs a new instance for every render.
 */
export class SysmlDB implements DiagramDB {
  private packages: SysmlPackage[] = [];
  private imports: SysmlImport[] = [];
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
  private exhibits: SysmlExhibit[] = [];
  private exposes: SysmlExpose[] = [];
  private viewUsages: SysmlViewUsage[] = [];
  private enumDefs: SysmlEnumDef[] = [];
  private actionDefs: SysmlActionDef[] = [];
  private stateDefs: SysmlStateDef[] = [];
  private constructDefs: SysmlConstructDef[] = [];
  private constructUsages: SysmlConstructUsage[] = [];
  private orderedDefs: SysmlDefinition[] = [];
  private usages: SysmlUsage[] = [];
  private connections: SysmlConnection[] = [];
  private title = '';
  private showDocumentation = false;
  private performs: SysmlPerform[] = [];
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

  addFlowEdge(edge: SysmlFlowEdge): void {
    this.flowEdges.push(copyFlowEdge(edge));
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
    this.satisfactions.push({ ...satisfaction });
  }

  getSatisfactions(): SysmlSatisfaction[] {
    return this.satisfactions.map((satisfaction) => ({ ...satisfaction }));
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
   * Add boundary ports that a connector names but the usage body does not redeclare,
   * when that port is declared on the referenced part definition.
   */
  finalize(): void {
    for (const usage of this.usages) {
      if (usage.kind === 'part') {
        synthesizeBoundaryPorts(usage, this.usages);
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
          const typed = included.includes(' : ') ? included.slice(included.lastIndexOf(' : ') + 3) : included;
          relationships.push({
            kind: 'include',
            source: definition.name,
            target: typed,
          });
        }
      }
    }

    for (const satisfaction of this.satisfactions) {
      const source = satisfaction.by.split('.')[0];
      if (!source || !satisfaction.requirement) {
        continue;
      }
      const feature = satisfaction.by.includes('.')
        ? satisfaction.by.slice(satisfaction.by.indexOf('.') + 1)
        : undefined;
      relationships.push({
        kind: 'satisfy',
        source,
        target: satisfaction.requirement,
        ...(feature ? { label: feature } : {}),
      });
    }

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

  clear(): void {
    this.packages = [];
    this.imports = [];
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
    this.exhibits = [];
    this.exposes = [];
    this.viewUsages = [];
    this.enumDefs = [];
    this.actionDefs = [];
    this.stateDefs = [];
    this.constructDefs = [];
    this.constructUsages = [];
    this.orderedDefs = [];
    this.usages = [];
    this.connections = [];
    this.title = '';
    this.showDocumentation = false;
    this.performs = [];
    this.unrestricted = new Set();
  }
}

function synthesizeBoundaryPorts(part: SysmlPartUsage, usages: SysmlUsage[]): void {
  for (const child of part.children ?? []) {
    synthesizeBoundaryPorts(child, usages);
  }
  for (const connection of part.connections ?? []) {
    ensureBoundaryPort(part, connection.source, usages);
    ensureBoundaryPort(part, connection.target, usages);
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

function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter((entry) => entry[1] !== undefined)) as T;
}

function copyFlowEdge(edge: SysmlFlowEdge): SysmlFlowEdge {
  return defined({
    kind: edge.kind,
    name: edge.name,
    payload: edge.payload,
    source: edge.source,
    target: edge.target,
    packageName: edge.packageName,
  });
}

function copyAllocation(allocation: SysmlAllocation): SysmlAllocation {
  return defined({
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
  return defined({ name: pkg.name, doc: pkg.doc, parent: pkg.parent });
}

function copyImport(statement: SysmlImport): SysmlImport {
  return defined({
    path: statement.path,
    visibility: statement.visibility,
    packageName: statement.packageName,
  });
}

function copyPartDef(definition: SysmlPartDef): SysmlPartDef {
  return defined({
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
  });
}

function copyFlow(flow: SysmlFlowFeature): SysmlFlowFeature {
  return defined({
    direction: flow.direction,
    name: flow.name,
    typeName: flow.typeName,
    subsets: flow.subsets,
  });
}

function copyPortDef(definition: SysmlPortDef): SysmlPortDef {
  return defined({
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    flows: definition.flows.map(copyFlow),
  });
}

function copyConnectionDef(definition: SysmlConnectionDef): SysmlConnectionDef {
  return defined({
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    ends: definition.ends.map((end) => ({ ...end })),
  });
}

function copyRequirement(requirement: SysmlRequirement): SysmlRequirement {
  return defined({
    name: requirement.name,
    shortName: requirement.shortName,
    doc: requirement.doc,
    packageName: requirement.packageName,
    subject: requirement.subject ? { ...requirement.subject } : undefined,
    frame: requirement.frame,
    constraints: requirement.constraints.map((constraint) => ({ ...constraint })),
  });
}

function copyInterfaceDef(definition: SysmlInterfaceDef): SysmlInterfaceDef {
  return defined({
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
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    literals: [...definition.literals],
  });
}

function copyConstructDef(definition: SysmlConstructDef): SysmlConstructDef {
  return defined({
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
    calcs: [...definition.calcs],
    requirements: [...definition.requirements],
    constraints: definition.constraints.map((constraint) => ({ ...constraint })),
    members: definition.members && definition.members.length > 0 ? definition.members.map(copyOccurrenceMember) : undefined,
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
    name: member.name,
    exhibit: member.exhibit,
    parallel: member.parallel,
    ref: member.ref,
    entry: member.entry,
    do: member.do,
    exit: member.exit,
    states: member.states && member.states.length > 0 ? member.states.map(copyStateMember) : undefined,
    transitions: member.transitions && member.transitions.length > 0 ? member.transitions.map((transition) => ({ ...transition })) : undefined,
  });
}

function copyStateDef(definition: SysmlStateDef): SysmlStateDef {
  return defined({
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
  });
}

function copyActionDef(definition: SysmlActionDef): SysmlActionDef {
  return defined({
    name: definition.name,
    specializes: copySpecializes(definition.specializes),
    doc: definition.doc,
    packageName: definition.packageName,
    parameters: definition.parameters.map((parameter) => ({ ...parameter })),
    actions: [...definition.actions],
    successions: definition.successions.map((step) => ({ ...step })),
    controls: definition.controls && definition.controls.length > 0 ? definition.controls.map((control) => ({ ...control })) : undefined,
    performs: definition.performs && definition.performs.length > 0 ? [...definition.performs] : undefined,
  });
}

function toOrdered(
  definition: { name: string; specializes?: string[] },
  kind: SysmlDefinition['kind'],
): SysmlDefinition {
  return defined({ kind, name: definition.name, specializes: copySpecializes(definition.specializes) });
}

function copyConnection(connection: SysmlConnection): SysmlConnection {
  return defined({
    source: connection.source,
    target: connection.target,
    name: connection.name,
    interfaceDef: connection.interfaceDef,
    typeName: connection.typeName,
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
    kind: 'attribute',
    name: usage.name,
    owner: usage.owner,
    multiplicity: usage.multiplicity,
    typeName: usage.typeName,
    subsets: usage.subsets,
    redefines: usage.redefines,
    value: usage.value,
    unit: usage.unit,
  });
}

function present<T>(items: T[] | undefined): T[] | undefined {
  return items && items.length > 0 ? items : undefined;
}

function copyPartUsage(usage: SysmlPartUsage): SysmlPartUsage {
  return defined({
    kind: 'part',
    name: usage.name,
    typeName: usage.typeName,
    subsets: usage.subsets,
    owner: usage.owner,
    multiplicity: usage.multiplicity,
    packageName: usage.packageName,
    children: present(usage.children?.map(copyPartUsage)),
    attributes: present(usage.attributes?.map(copyAttribute)),
    ports: present(usage.ports?.map(copyPort)),
    connections: present(usage.connections?.map(copyConnection)),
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
