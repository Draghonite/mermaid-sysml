import type { DiagramDB } from 'mermaid/dist/diagram-api/types.js';
/** A `part def` or `port def` in source order, used to order specialization edges. */
export interface SysmlDefinition {
  kind: 'part' | 'port' | 'enum';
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

/** A `satisfy Requirement by feature` dependency. */
export interface SysmlSatisfaction {
  requirement: string;
  by: string;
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
  kind: 'composition' | 'specialization' | 'connect' | 'satisfy';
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
  private enumDefs: SysmlEnumDef[] = [];
  private orderedDefs: SysmlDefinition[] = [];
  private usages: SysmlUsage[] = [];
  private connections: SysmlConnection[] = [];
  private title = '';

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

  clear(): void {
    this.packages = [];
    this.imports = [];
    this.partDefs = [];
    this.portDefs = [];
    this.interfaceDefs = [];
    this.connectionDefs = [];
    this.requirements = [];
    this.satisfactions = [];
    this.enumDefs = [];
    this.orderedDefs = [];
    this.usages = [];
    this.connections = [];
    this.title = '';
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

function toOrdered(definition: { name: string; specializes?: string[] }, kind: 'part' | 'port' | 'enum'): SysmlDefinition {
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
