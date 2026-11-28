import type { DiagramDB } from 'mermaid/dist/diagram-api/types.js';

/** A `part def` or `port def`. Definitions are the classifiers a BDD draws as blocks. */
export interface SysmlDefinition {
  kind: 'part' | 'port';
  name: string;
  specializes?: string;
}

interface SysmlFeature {
  name: string;
  /** Definition that owns this usage, when it is nested in a `part def` or `port def`. */
  owner?: string;
  /** Multiplicity text without brackets, for example `1`, `0..1`, `1..*`, or `*`. */
  multiplicity?: string;
}

/** A `part` usage. Composition is inferred when `typeName` names a `part def`. */
export interface SysmlPartUsage extends SysmlFeature {
  kind: 'part';
  typeName: string;
}

/** A `port` usage. `conjugate` is set by the `~Type` form. */
export interface SysmlPortUsage extends SysmlFeature {
  kind: 'port';
  typeName?: string;
  conjugate: boolean;
}

/** An `attribute` usage. `value` is the optional initializer shown in the values compartment. */
export interface SysmlAttributeUsage extends SysmlFeature {
  kind: 'attribute';
  typeName: string;
  value?: string;
}

export type SysmlUsage = SysmlPartUsage | SysmlPortUsage | SysmlAttributeUsage;

/** A `connect a to b` edge. Endpoints may be bare or qualified (`Owner.port`). */
export interface SysmlConnection {
  source: string;
  target: string;
}

export interface SysmlRelationship {
  kind: 'composition' | 'specialization' | 'connect';
  source: string;
  target: string;
  label?: string;
  multiplicity?: string;
}

/**
 * Per-render SysML model. Definitions and usages stay in separate collections so a
 * later IBD view can reuse the same database. Mermaid constructs a new instance
 * for every render.
 */
export class SysmlDB implements DiagramDB {
  private definitions: SysmlDefinition[] = [];
  private usages: SysmlUsage[] = [];
  private connections: SysmlConnection[] = [];
  private title = '';

  addDefinition(definition: SysmlDefinition): void {
    this.definitions.push(copyDefinition(definition));
  }

  getDefinitions(): SysmlDefinition[] {
    return this.definitions.map(copyDefinition);
  }

  addUsage(usage: SysmlUsage): void {
    this.usages.push(copyUsage(usage));
  }

  getUsages(): SysmlUsage[] {
    return this.usages.map(copyUsage);
  }

  addConnection(connection: SysmlConnection): void {
    this.connections.push({ source: connection.source, target: connection.target });
  }

  getConnections(): SysmlConnection[] {
    return this.connections.map((connection) => ({ ...connection }));
  }

  /**
   * Specialization from `:>`, `connect` edges, and composition inferred when a
   * part usage's type is a part definition owned by another part definition.
   */
  getRelationships(): SysmlRelationship[] {
    const partDefs = new Set(
      this.definitions.filter((definition) => definition.kind === 'part').map((definition) => definition.name),
    );
    const relationships: SysmlRelationship[] = [];

    for (const definition of this.definitions) {
      if (!definition.specializes) {
        continue;
      }
      relationships.push({
        kind: 'specialization',
        source: definition.name,
        target: definition.specializes,
      });
    }

    for (const usage of this.usages) {
      if (usage.kind !== 'part' || !usage.owner || !partDefs.has(usage.typeName)) {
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

    return relationships;
  }

  setDiagramTitle(title: string): void {
    this.title = title;
  }

  getDiagramTitle(): string {
    return this.title;
  }

  clear(): void {
    this.definitions = [];
    this.usages = [];
    this.connections = [];
    this.title = '';
  }
}

function copyDefinition(definition: SysmlDefinition): SysmlDefinition {
  return {
    kind: definition.kind,
    name: definition.name,
    ...(definition.specializes ? { specializes: definition.specializes } : {}),
  };
}

function copyUsage(usage: SysmlUsage): SysmlUsage {
  const feature: SysmlFeature = {
    name: usage.name,
    ...(usage.owner ? { owner: usage.owner } : {}),
    ...(usage.multiplicity ? { multiplicity: usage.multiplicity } : {}),
  };
  if (usage.kind === 'part') {
    return { ...feature, kind: 'part', typeName: usage.typeName };
  }
  if (usage.kind === 'port') {
    return {
      ...feature,
      kind: 'port',
      conjugate: usage.conjugate,
      ...(usage.typeName ? { typeName: usage.typeName } : {}),
    };
  }
  return {
    ...feature,
    kind: 'attribute',
    typeName: usage.typeName,
    ...(usage.value ? { value: usage.value } : {}),
  };
}
