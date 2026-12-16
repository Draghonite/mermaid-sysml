import { select, type Selection } from 'd3';
import type { ElkEdgeSection, ElkExtendedEdge, ElkNode, ElkPoint, ElkPort } from 'elkjs';
import Elk from 'elkjs/lib/elk.bundled.js';
import type { DiagramRenderer } from 'mermaid/dist/diagram-api/types.js';
import {
  SysmlDB,
  type SysmlAttributeUsage,
  type SysmlFlowFeature,
  type SysmlConnectionDef,
  type SysmlInterfaceDef,
  type SysmlPackage,
  type SysmlRequirement,
  type SysmlPartDef,
  type SysmlPartUsage,
  type SysmlPortDef,
  type SysmlPortUsage,
  type SysmlRelationship,
  type SysmlEnumDef,
} from './sysmlDb.js';

const HEADER_PAD = 10;
const STEREOTYPE_SIZE = 11;
const NAME_SIZE = 14;
const HEADER_HEIGHT = HEADER_PAD + STEREOTYPE_SIZE + 4 + NAME_SIZE + HEADER_PAD;
const GUILLEMET_OPEN = '\u00AB';
const GUILLEMET_CLOSE = '\u00BB';
const ROW_HEIGHT = 18;
const COMPARTMENT_PAD = 8;
const PORT_SIZE = 12;
const MARKER_SIZE = 14;

interface BoxCompartment {
  caption: string;
  lines: string[];
}

interface BoxModel {
  id: string;
  kind: 'part' | 'port' | 'interface' | 'enum' | 'connection' | 'requirement';
  name: string;
  /** Header text when it differs from `name`, such as `<'R01'> reportedStatus`. */
  label?: string;
  specializes?: string[];
  packageName?: string;
  width: number;
  visualWidth: number;
  westPad: number;
  height: number;
  compartments: BoxCompartment[];
  ports: SysmlPortUsage[];
  /** Flow direction for port-def squares, keyed by feature name. */
  flowDirections: Record<string, SysmlFlowFeature['direction']>;
  headerHeight: number;
  eastPad: number;
  /** Underlined `name : Type` header used by internal block diagrams. */
  usage: boolean;
  /** Compound usage whose frame size comes from the ELK layout. */
  compound: boolean;
  typeName?: string;
  subsets?: string;
  multiplicity?: string;
}

interface LayoutEdge {
  id: string;
  kind: SysmlRelationship['kind'] | 'end';
  label?: string;
  /** Interface end role drawn beside the open arrow. */
  role?: string;
  sources: string[];
  targets: string[];
  /** Drawn across a usage box, so it contrasts with the box rather than the page. */
  onBox?: boolean;
}

function featureText(name: string, typeName: string | undefined, multiplicity: string | undefined, subsets?: string): string {
  const mult = multiplicity ? ` [${multiplicity}]` : '';
  const typed = typeName ? `${name} : ${typeName}` : name;
  return subsets ? `${typed} :> ${subsets}${mult}` : `${typed}${mult}`;
}

function usageHeading(box: Pick<BoxModel, 'name' | 'typeName' | 'subsets' | 'multiplicity'>): string {
  const subsets = box.subsets ? ` :> ${box.subsets}` : '';
  const multiplicity = box.multiplicity ? ` [${box.multiplicity}]` : '';
  return `${box.name}${box.typeName ? ` : ${box.typeName}` : ''}${subsets}${multiplicity}`;
}

function flowLine(flow: SysmlFlowFeature): string {
  return `${flow.direction} ${featureText(flow.name, flow.typeName, undefined, flow.subsets)}`;
}

function boundaryDirection(db: SysmlDB, port: SysmlPortUsage): SysmlFlowFeature['direction'] | undefined {
  if (!port.typeName) {
    return undefined;
  }
  const definition = db.resolvePortDef(port.typeName.replace(/^~/, ''));
  const first = definition?.flows[0]?.direction;
  if (!definition || !first) {
    return undefined;
  }
  return definition.flows.every((flow) => flow.direction === first) ? first : 'inout';
}

function portLabel(port: SysmlPortUsage): string {
  const mult = port.multiplicity ? ` [${port.multiplicity}]` : '';
  if (!port.typeName) {
    return `${port.name}${mult}`;
  }
  const typeName = `${port.conjugate ? '~' : ''}${port.typeName}`;
  return `${port.name} : ${typeName}${mult}`;
}

function textWidth(text: string): number {
  return Math.ceil(text.length * 7.2 + 28);
}

function labelWidth(text: string): number {
  return Math.ceil(text.length * 6.8) + 8;
}

function keywordOf(kind: BoxModel['kind']): string {
  if (kind === 'port') {
    return 'port def';
  }
  if (kind === 'enum') {
    return 'enum def';
  }
  if (kind === 'interface') {
    return 'interface def';
  }
  if (kind === 'connection') {
    return 'connection def';
  }
  if (kind === 'requirement') {
    return 'requirement';
  }
  return 'part def';
}

function guillemet(keyword: string): string {
  return `${GUILLEMET_OPEN}${keyword}${GUILLEMET_CLOSE}`;
}

function compartmentHeight(lines: string[]): number {
  if (lines.length === 0) {
    return 0;
  }
  return COMPARTMENT_PAD + (lines.length + 1) * ROW_HEIGHT;
}

function boxFrom(
  kind: BoxModel['kind'],
  name: string,
  specializes: string[] | undefined,
  packageName: string | undefined,
  compartments: BoxCompartment[],
  ports: SysmlPortUsage[],
  label?: string,
): BoxModel {
  const nameLine = label ?? (specializes && specializes.length > 0 ? `${name} :> ${specializes.join(', ')}` : name);
  const lines = [guillemet(keywordOf(kind)), nameLine, ...compartments.flatMap((compartment) => [compartment.caption, ...compartment.lines])];
  let westPad = 0;
  let eastPad = 0;
  ports.forEach((port, index) => {
    const span = labelWidth(portLabel(port)) + PORT_SIZE;
    if (index % 2 === 0) {
      eastPad = Math.max(eastPad, span);
    } else {
      westPad = Math.max(westPad, span);
    }
  });
  const visualWidth = Math.max(kind === 'interface' || kind === 'connection' || kind === 'requirement' ? 280 : 168, ...lines.map(textWidth));
  const body = compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0);
  const portHeight = ports.length <= 2 ? HEADER_HEIGHT : 16 + ports.length * (PORT_SIZE + 10);
  return {
    id: name,
    kind,
    name,
    ...(label ? { label } : {}),
    ...(specializes && specializes.length > 0 ? { specializes } : {}),
    ...(packageName ? { packageName } : {}),
    width: visualWidth + westPad + eastPad,
    visualWidth,
    westPad,
    eastPad,
    height: Math.max(HEADER_HEIGHT + body, portHeight),
    headerHeight: HEADER_HEIGHT,
    usage: false,
    compound: false,
    compartments: compartments.filter((compartment) => compartment.lines.length > 0),
    ports,
    flowDirections: {},
  };
}

function buildBoxes(
  partDefs: SysmlPartDef[],
  portDefs: SysmlPortDef[],
  interfaceDefs: SysmlInterfaceDef[],
  enumDefs: SysmlEnumDef[],
  connectionDefs: SysmlConnectionDef[],
  requirements: SysmlRequirement[],
  partUsages: SysmlPartUsage[],
  attributeUsages: SysmlAttributeUsage[],
  portUsages: SysmlPortUsage[],
): BoxModel[] {
  const boxes: BoxModel[] = [];
  for (const definition of partDefs) {
    const owned = <T extends { owner?: string }>(items: T[]): T[] => items.filter((item) => item.owner === definition.name);
    boxes.push(
      boxFrom(
        'part',
        definition.name,
        definition.specializes,
        definition.packageName,
        [
          {
            caption: 'parts',
            lines: owned(partUsages).map((part) => featureText(part.name, part.typeName, part.multiplicity, part.subsets)),
          },
          {
            caption: 'attributes',
            lines: owned(attributeUsages).map((attribute) =>
              attribute.redefines && !attribute.name
                ? attributeLine(attribute)
                : featureText(attribute.name, attribute.typeName, attribute.multiplicity, attribute.subsets),
            ),
          },
          {
            caption: 'values',
            lines: owned(attributeUsages)
              .filter((attribute) => attribute.name && attribute.value)
              .map((attribute) => `${attribute.name} = ${attribute.value ?? ''}`),
          },
        ],
        owned(portUsages),
      ),
    );
  }
  for (const definition of portDefs) {
    boxes.push(
      boxFrom(
        'port',
        definition.name,
        definition.specializes,
        definition.packageName,
        [{ caption: 'flows', lines: definition.flows.map(flowLine) }],
        [],
      ),
    );
  }
  for (const definition of interfaceDefs) {
    boxes.push(
      boxFrom(
        'interface',
        definition.name,
        definition.specializes,
        definition.packageName,
        [
          ...(definition.doc ? [{ caption: 'doc', lines: [definition.doc] }] : []),
          { caption: 'ends', lines: definition.ends.map((end) => `${end.name} : ${end.typeName}`) },
          {
            caption: 'flows',
            lines: definition.flows.map((flow) => `${flow.source} → ${flow.target}`),
          },
        ],
        [],
      ),
    );
  }
  for (const definition of enumDefs) {
    boxes.push(
      boxFrom(
        'enum',
        definition.name,
        definition.specializes,
        definition.packageName,
        [
          ...(definition.doc ? [{ caption: 'doc', lines: [definition.doc] }] : []),
          { caption: 'literals', lines: definition.literals },
        ],
        [],
      ),
    );
  }
  for (const definition of connectionDefs) {
    boxes.push(
      boxFrom(
        'connection',
        definition.name,
        definition.specializes,
        definition.packageName,
        [
          ...(definition.doc ? [{ caption: 'doc', lines: [definition.doc] }] : []),
          { caption: 'ends', lines: definition.ends.map((end) => `${end.name} : ${end.typeName}`) },
        ],
        [],
      ),
    );
  }
  for (const requirement of requirements) {
    const groups = new Map<string, string[]>();
    for (const constraint of requirement.constraints) {
      groups.set(constraint.kind, [...(groups.get(constraint.kind) ?? []), constraint.text]);
    }
    boxes.push(
      boxFrom(
        'requirement',
        requirement.name,
        undefined,
        requirement.packageName,
        [
          ...(requirement.doc ? [{ caption: 'doc', lines: [requirement.doc] }] : []),
          ...(requirement.subject
            ? [
                {
                  caption: 'subject',
                  lines: [
                    featureText(requirement.subject.name, requirement.subject.typeName, undefined),
                  ],
                },
              ]
            : []),
          ...(requirement.frame ? [{ caption: 'frame', lines: [requirement.frame] }] : []),
          ...[...groups].map(([caption, lines]) => ({ caption, lines })),
        ],
        [],
        requirement.shortName ? `<'${requirement.shortName}'> ${requirement.name}` : undefined,
      ),
    );
  }
  return boxes;
}

const USAGE_HEADER_HEIGHT = HEADER_PAD + NAME_SIZE + HEADER_PAD;

function attributeLine(attribute: SysmlAttributeUsage): string {
  const value = attribute.value ? ` = ${attribute.value}` : '';
  const unit = attribute.unit ? ` [${attribute.unit}]` : '';
  if (!attribute.name && attribute.redefines) {
    return `:>> ${attribute.redefines}${value}${unit}`;
  }
  const type = attribute.subsets ? ` :> ${attribute.subsets}` : attribute.typeName ? ` : ${attribute.typeName}` : '';
  const redefines = attribute.redefines ? ` redefines ${attribute.redefines}` : '';
  return `${attribute.name}${type}${redefines}${value}${unit}`;
}

function usageBox(usage: SysmlPartUsage, id: string): BoxModel {
  const title = usageHeading({
    name: usage.name,
    typeName: usage.typeName,
    subsets: usage.subsets,
    multiplicity: usage.multiplicity,
  });
  const attributeLines = (usage.attributes ?? []).map(attributeLine);
  const compartments = attributeLines.length > 0 ? [{ caption: 'attributes', lines: attributeLines }] : [];
  const ports = usage.ports ?? [];
  let westPad = 0;
  let eastPad = 0;
  ports.forEach((port, index) => {
    const span = labelWidth(portLabel(port)) + PORT_SIZE;
    if (index % 2 === 0) {
      eastPad = Math.max(eastPad, span);
    } else {
      westPad = Math.max(westPad, span);
    }
  });
  const lines = [title, ...compartments.flatMap((compartment) => [compartment.caption, ...compartment.lines])];
  const visualWidth = Math.max(168, ...lines.map(textWidth));
  const body = compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0);
  const compound = (usage.children?.length ?? 0) > 0;
  const portHeight = ports.length <= 2 ? USAGE_HEADER_HEIGHT : 16 + ports.length * (PORT_SIZE + 10);
  return {
    id,
    kind: 'part',
    name: usage.name,
    typeName: usage.typeName,
    ...(usage.subsets ? { subsets: usage.subsets } : {}),
    ...(usage.multiplicity ? { multiplicity: usage.multiplicity } : {}),
    ...(usage.packageName ? { packageName: usage.packageName } : {}),
    usage: true,
    compound,
    headerHeight: USAGE_HEADER_HEIGHT,
    width: visualWidth + westPad + eastPad,
    visualWidth,
    westPad,
    eastPad,
    height: Math.max(USAGE_HEADER_HEIGHT + body, portHeight),
    compartments,
    ports,
    flowDirections: {},
  };
}

function nestedEndpointId(usage: SysmlPartUsage, path: string, id: string): string | undefined {
  const port = nestedPortId(usage, path, id);
  if (port) {
    return port;
  }
  if (!path.includes('.')) {
    const child = usage.children?.find((candidate) => candidate.name === path);
    return child ? `${id}/${child.name}` : undefined;
  }
  return undefined;
}

function nestedPortId(usage: SysmlPartUsage, path: string, id: string): string | undefined {
  const segments = path.split('.');
  if (segments.length < 2) {
    return undefined;
  }
  let current = usage;
  let currentId = id;
  for (const segment of segments.slice(0, -1)) {
    const next = current.children?.find((child) => child.name === segment);
    if (!next) {
      return undefined;
    }
    current = next;
    currentId = `${currentId}/${segment}`;
  }
  const portName = segments[segments.length - 1] ?? '';
  if (!current.ports?.some((port) => port.name === portName)) {
    return undefined;
  }
  return portElementId(currentId, portName);
}

function usageNode(usage: SysmlPartUsage, parentId: string | undefined, boxes: BoxModel[], edges: LayoutEdge[]): ElkNode {
  const id = parentId ? `${parentId}/${usage.name}` : usage.name;
  const box = usageBox(usage, id);
  boxes.push(box);
  const children = (usage.children ?? []).map((child) => usageNode(child, id, boxes, edges));
  const owned: LayoutEdge[] = [];
  (usage.connections ?? []).forEach((connection, index) => {
    const source = nestedEndpointId(usage, connection.source, id);
    const target = nestedEndpointId(usage, connection.target, id);
    if (!source || !target) {
      return;
    }
    const label = connection.interfaceDef
      ? `: ${connection.interfaceDef}`
      : connection.typeName
        ? connection.name
          ? `${connection.name} : ${connection.typeName}`
          : `: ${connection.typeName}`
        : connection.name;
    const edge: LayoutEdge = {
      id: `${id}.wire.${index}`,
      kind: 'connect',
      onBox: true,
      sources: [source],
      targets: [target],
      ...(label ? { label } : {}),
    };
    owned.push(edge);
    edges.push(edge);
  });
  const padTop =
    box.headerHeight + box.compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0) + 12;
  const node: ElkNode = {
    id,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.portConstraints': 'FIXED_SIDE',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.padding': `[top=${padTop},left=${box.westPad + 20},bottom=18,right=${box.eastPad + 20}]`,
      'elk.spacing.nodeNode': '40',
      'elk.layered.spacing.nodeNodeBetweenLayers': '56',
      'elk.spacing.edgeNode': '24',
    },
    ports: box.ports.map((port, index) => ({
      id: portElementId(id, port.name),
      width: PORT_SIZE,
      height: PORT_SIZE,
      layoutOptions: { 'elk.port.side': index % 2 === 0 ? 'EAST' : 'WEST' },
    })),
    ...(children.length > 0 ? { children } : {}),
    ...(owned.length > 0 ? { edges: owned.map(elkEdge) } : {}),
  };
  if (!box.compound) {
    node.width = box.width;
    node.height = box.height;
  }
  return node;
}

function portElementId(owner: string, name: string): string {
  return `${owner}.${name}`;
}

function resolvePort(ref: string, ports: SysmlPortUsage[]): string | undefined {
  const dot = ref.lastIndexOf('.');
  if (dot > 0) {
    const owner = ref.slice(0, dot);
    const name = ref.slice(dot + 1);
    const match = ports.find((port) => port.owner === owner && port.name === name);
    return match?.owner ? portElementId(match.owner, match.name) : undefined;
  }
  const match = ports.find((port) => port.name === ref && port.owner);
  return match?.owner ? portElementId(match.owner, match.name) : undefined;
}

function layoutEdges(
  relationships: SysmlRelationship[],
  boxes: BoxModel[],
  ports: SysmlPortUsage[],
  interfaceDefs: SysmlInterfaceDef[],
  connectionDefs: SysmlConnectionDef[],
  resolvePortDef: SysmlDB['resolvePortDef'],
): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  relationships.forEach((relationship, index) => {
    if (relationship.kind === 'composition' && nodes.has(relationship.source) && nodes.has(relationship.target)) {
      const multiplicity = relationship.multiplicity ? ` [${relationship.multiplicity}]` : '';
      edges.push({
        id: `composition-${index}`,
        kind: 'composition',
        label: `${relationship.label ?? ''}${multiplicity}`.trim(),
        sources: [relationship.source],
        targets: [relationship.target],
      });
      return;
    }
    if (relationship.kind === 'specialization') {
      const targetId = relationship.target.includes('::')
        ? relationship.target.slice(relationship.target.lastIndexOf('::') + 2)
        : relationship.target;
      if (nodes.has(relationship.source) && nodes.has(targetId)) {
        edges.push({
          id: `specialization-${index}`,
          kind: 'specialization',
          sources: [targetId],
          targets: [relationship.source],
        });
      }
      return;
    }
    if (relationship.kind === 'connect') {
      const source = resolvePort(relationship.source, ports);
      const target = resolvePort(relationship.target, ports);
      if (source && target) {
        edges.push({
          id: `connect-${index}`,
          kind: 'connect',
          sources: [source],
          targets: [target],
        });
      }
      return;
    }
    if (relationship.kind === 'satisfy' && nodes.has(relationship.source) && nodes.has(relationship.target)) {
      const feature = relationship.label ? ` ${relationship.label}` : '';
      edges.push({
        id: `satisfy-${index}`,
        kind: 'satisfy',
        label: `${guillemet('satisfy')}${feature}`,
        sources: [relationship.source],
        targets: [relationship.target],
      });
    }
  });
  for (const definition of interfaceDefs) {
    for (const end of definition.ends) {
      const portDef = resolvePortDef(end.typeName);
      if (!portDef || !nodes.has(definition.name) || !nodes.has(portDef.name)) {
        continue;
      }
      edges.push({
        id: `end-${definition.name}-${end.name}`,
        kind: 'end',
        role: end.name,
        sources: [definition.name],
        targets: [portDef.name],
      });
    }
  }
  for (const definition of connectionDefs) {
    for (const end of definition.ends) {
      if (!end.typeName || !nodes.has(definition.name) || !nodes.has(end.typeName)) {
        continue;
      }
      edges.push({
        id: `end-${definition.name}-${end.name}`,
        kind: 'end',
        role: end.name,
        sources: [definition.name],
        targets: [end.typeName],
      });
    }
  }
  return edges;
}

function elkEdge(edge: LayoutEdge): ElkExtendedEdge {
  return {
    id: edge.id,
    sources: edge.sources,
    targets: edge.targets,
    ...(edge.label ? { labels: [{ text: edge.label, width: textWidth(edge.label), height: 16 }] } : {}),
  };
}

function defNode(box: BoxModel): ElkNode {
  return {
    id: box.id,
    width: box.width,
    height: box.height,
    layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE' },
    ports: box.ports.map((port, index) => ({
      id: portElementId(box.id, port.name),
      width: PORT_SIZE,
      height: PORT_SIZE,
      layoutOptions: { 'elk.port.side': index % 2 === 0 ? 'EAST' : 'WEST' },
    })),
  };
}

function packageNode(
  pkg: SysmlPackage,
  boxes: BoxModel[],
  edges: LayoutEdge[],
  packages: SysmlPackage[],
  rootUsages: SysmlPartUsage[],
  usageNodes: Map<string, ElkNode>,
): ElkNode {
  const memberBoxes = boxes.filter((box) => box.packageName === pkg.name && !box.usage);
  const children = [
    ...memberBoxes.map(defNode),
    ...rootUsages
      .filter((usage) => usage.packageName === pkg.name)
      .flatMap((usage) => {
        const node = usageNodes.get(usage.name);
        return node ? [node] : [];
      }),
    ...packages
      .filter((child) => child.parent === pkg.name)
      .map((child) => packageNode(child, boxes, edges, packages, rootUsages, usageNodes)),
  ];
  const memberIds = new Set([
    ...memberBoxes.map((box) => box.id),
    ...packages.filter((child) => child.parent === pkg.name).map((child) => `pkg:${child.name}`),
  ]);
  const topPad = 40;
  return {
    id: `pkg:${pkg.name}`,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.padding': `[top=${topPad},left=28,bottom=22,right=36]`,
      'elk.spacing.nodeNode': '48',
      'elk.layered.spacing.nodeNodeBetweenLayers': '70',
      'elk.spacing.edgeNode': '24',
    },
    children,
    edges: edges
      .filter(
        (edge) =>
          edge.sources.every((source) => memberIds.has(source)) && edge.targets.every((target) => memberIds.has(target)),
      )
      .map(elkEdge),
  };
}

interface PlacedPackage {
  name: string;
  doc?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PlacedNode {
  box: BoxModel;
  elk: ElkNode;
  x: number;
  y: number;
}

interface PlacedEdge {
  edge: ElkExtendedEdge;
  ox: number;
  oy: number;
}

function collectLayout(
  node: ElkNode,
  ox: number,
  oy: number,
  boxes: Map<string, BoxModel>,
  packages: Map<string, SysmlPackage>,
  placed: { packages: PlacedPackage[]; nodes: PlacedNode[]; edges: PlacedEdge[] },
): void {
  const x = ox + (node.x ?? 0);
  const y = oy + (node.y ?? 0);
  if (node.id.startsWith('pkg:')) {
    const pkg = packages.get(node.id.slice(4));
    placed.packages.push({
      name: pkg?.name ?? node.id.slice(4),
      ...(pkg?.doc ? { doc: pkg.doc } : {}),
      x,
      y,
      width: node.width ?? 0,
      height: node.height ?? 0,
    });
    for (const edge of node.edges ?? []) {
      placed.edges.push({ edge: edge as ElkExtendedEdge, ox: x, oy: y });
    }
    for (const child of node.children ?? []) {
      collectLayout(child, x, y, boxes, packages, placed);
    }
    return;
  }
  const box = boxes.get(node.id);
  if (box) {
    placed.nodes.push({ box, elk: { ...node, x, y }, x, y });
    for (const edge of node.edges ?? []) {
      placed.edges.push({ edge: edge as ElkExtendedEdge, ox: x, oy: y });
    }
    for (const child of node.children ?? []) {
      collectLayout(child, x, y, boxes, packages, placed);
    }
  }
}

function sectionPoints(section: ElkEdgeSection): ElkPoint[] {
  return [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
}

function moveToward(from: ElkPoint, to: ElkPoint, distance: number): ElkPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const travel = Math.min(distance, length / 2);
  return { x: from.x + (dx / length) * travel, y: from.y + (dy / length) * travel };
}

function axis(from: ElkPoint, to: ElkPoint): { ux: number; uy: number; vx: number; vy: number } {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  return { ux, uy, vx: -uy, vy: ux };
}

/** Filled diamond sitting on `origin`, with the opposite vertex toward `toward`. */
function diamond(origin: ElkPoint, toward: ElkPoint, size: number): string {
  const { ux, uy, vx, vy } = axis(origin, toward);
  const tip = { x: origin.x + ux * size, y: origin.y + uy * size };
  const mid = { x: origin.x + ux * size * 0.5, y: origin.y + uy * size * 0.5 };
  const left = { x: mid.x + vx * size * 0.45, y: mid.y + vy * size * 0.45 };
  const right = { x: mid.x - vx * size * 0.45, y: mid.y - vy * size * 0.45 };
  return `${origin.x},${origin.y} ${left.x},${left.y} ${tip.x},${tip.y} ${right.x},${right.y}`;
}

/** Hollow triangle whose tip touches `tip` and whose base faces `away`. */
function generalizationTriangle(tip: ElkPoint, away: ElkPoint, size: number): string {
  const { ux, uy, vx, vy } = axis(tip, away);
  const base = { x: tip.x + ux * size, y: tip.y + uy * size };
  const left = { x: base.x + vx * size * 0.55, y: base.y + vy * size * 0.55 };
  const right = { x: base.x - vx * size * 0.55, y: base.y - vy * size * 0.55 };
  return `${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`;
}

function directionGlyph(cx: number, cy: number, direction: 'in' | 'out' | 'inout', side: 'e' | 'w'): string {
  const inward = side === 'e' ? { x: -1, y: 0 } : { x: 1, y: 0 };
  const sign = direction === 'out' ? -1 : 1;
  const dx = inward.x * sign;
  const dy = inward.y * sign;
  const tip = { x: cx + dx * 4.5, y: cy + dy * 4.5 };
  const tail = { x: cx - dx * 4.5, y: cy - dy * 4.5 };
  const head = (at: ElkPoint, towardX: number, towardY: number): string => {
    const base = { x: at.x - towardX * 2.6, y: at.y - towardY * 2.6 };
    const left = { x: base.x - towardY * 1.8, y: base.y + towardX * 1.8 };
    const right = { x: base.x + towardY * 1.8, y: base.y - towardX * 1.8 };
    return `M${left.x},${left.y} L${at.x},${at.y} L${right.x},${right.y}`;
  };
  const forward = head(tip, dx, dy);
  const back = direction === 'inout' ? head(tail, -dx, -dy) : '';
  return `M${tail.x},${tail.y} L${tip.x},${tip.y} ${forward} ${back}`;
}

function snapToVisual(point: ElkPoint, node: ElkNode, box: BoxModel): ElkPoint {
  const left = (node.x ?? 0) + box.westPad;
  const right = left + box.visualWidth;
  const top = node.y ?? 0;
  const bottom = top + (node.height ?? box.height);
  return {
    x: Math.min(Math.max(point.x, left), right),
    y: Math.min(Math.max(point.y, top), bottom),
  };
}

function pathOf(points: ElkPoint[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
}

function visualPortPoint(node: ElkNode, box: BoxModel, port: ElkPort): ElkPoint {
  const index = box.ports.findIndex((candidate) => portElementId(box.id, candidate.name) === port.id);
  const side = index % 2 === 0 ? 'e' : 'w';
  const y = (node.y ?? 0) + (port.y ?? 0) + (port.height ?? PORT_SIZE) / 2;
  const left = (node.x ?? 0) + (box.compound ? 0 : box.westPad);
  const right = left + (box.compound ? (node.width ?? box.visualWidth) : box.visualWidth);
  return { x: side === 'e' ? right : left, y };
}

function containsPoint(node: ElkNode, point: ElkPoint): boolean {
  const x = node.x ?? 0;
  const y = node.y ?? 0;
  return (
    point.x > x + 1 &&
    point.x < x + (node.width ?? 0) - 1 &&
    point.y > y + 1 &&
    point.y < y + (node.height ?? 0) - 1
  );
}

/** Centered classifier or usage header. Usages underline `name : Type [mult]`. */
function appendClassifierHeader(
  body: Selection<SVGGElement, unknown, null, undefined>,
  centerX: number,
  stereotype: string | undefined,
  title: string,
  usage: boolean,
): void {
  const nameY = stereotype ? HEADER_PAD + STEREOTYPE_SIZE + 4 + NAME_SIZE : HEADER_PAD + NAME_SIZE;
  if (stereotype) {
    body
      .append('text')
      .attr('class', 'sysml-block-stereotype')
      .attr('x', centerX)
      .attr('y', HEADER_PAD + STEREOTYPE_SIZE)
      .attr('text-anchor', 'middle')
      .text(stereotype);
  }
  body
    .append('text')
    .attr('class', usage ? 'sysml-usage-name' : 'sysml-block-name')
    .attr('x', centerX)
    .attr('y', nameY)
    .attr('text-anchor', 'middle')
    .text(title);
  if (usage) {
    const half = Math.max(28, labelWidth(title) / 2);
    body
      .append('line')
      .attr('class', 'sysml-usage-underline')
      .attr('x1', centerX - half)
      .attr('x2', centerX + half)
      .attr('y1', nameY + 3)
      .attr('y2', nameY + 3);
  }
}

/** Lay the model out with ELK and draw one SysML v2 diagram. */
export const renderer: DiagramRenderer = {
  async draw(_text, id, _version, diagram) {
    const db = diagram.db;
    if (!(db instanceof SysmlDB)) {
      throw new Error('sysml renderer expected a SysmlDB');
    }

    const host = document.getElementById(id);
    if (!host) {
      return;
    }

    const svg = select(host);
    svg.style('background-color', '#ffffff');
    host.querySelectorAll(':scope > g').forEach((node) => node.remove());

    const usages = db.getUsages();
    const rootUsages = db.getRootPartUsages();
    const packages = db.getPackages();
    const title = db.getDiagramTitle();
    const boxes = buildBoxes(
      db.getPartDefs(),
      db.getPortDefs(),
      db.getInterfaceDefs(),
      db.getEnumDefs(),
      db.getConnectionDefs(),
      db.getRequirements(),
      usages.filter((usage): usage is SysmlPartUsage => usage.kind === 'part'),
      usages.filter((usage): usage is SysmlAttributeUsage => usage.kind === 'attribute'),
      usages.filter((usage): usage is SysmlPortUsage => usage.kind === 'port'),
    );
    const usageEdges: LayoutEdge[] = [];
    const usageNodes = new Map(
      rootUsages.map((usage) => [usage.name, usageNode(usage, undefined, boxes, usageEdges)] as const),
    );
    const ports = usages.filter((usage): usage is SysmlPortUsage => usage.kind === 'port');
    const edges = layoutEdges(
      db.getRelationships(),
      boxes,
      ports,
      db.getInterfaceDefs(),
      db.getConnectionDefs(),
      (reference) => db.resolvePortDef(reference),
    );
    const loose = boxes.filter((box) => !box.packageName && !box.usage);
    const pkgEdgeIds = new Set(
      packages.flatMap((pkg) => {
        const members = new Set([
          ...boxes.filter((box) => box.packageName === pkg.name && !box.usage).map((box) => box.id),
          ...packages.filter((child) => child.parent === pkg.name).map((child) => `pkg:${child.name}`),
        ]);
        return edges
          .filter((edge) => edge.sources.every((s) => members.has(s)) && edge.targets.every((t) => members.has(t)))
          .map((edge) => edge.id);
      }),
    );
    const graph: ElkNode = {
      id: 'sysml',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'DOWN',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
        'elk.spacing.nodeNode': '48',
        'elk.layered.spacing.nodeNodeBetweenLayers': '72',
        'elk.spacing.edgeNode': '28',
        'elk.spacing.edgeEdge': '20',
        'elk.padding': '[top=12,left=16,bottom=12,right=16]',
      },
      children: [
        ...packages
          .filter((pkg) => !pkg.parent)
          .map((pkg) => packageNode(pkg, boxes, edges, packages, rootUsages, usageNodes)),
        ...loose.map(defNode),
        ...rootUsages
          .filter((usage) => !usage.packageName)
          .flatMap((usage) => {
            const node = usageNodes.get(usage.name);
            return node ? [node] : [];
          }),
      ],
      edges: edges.filter((edge) => !pkgEdgeIds.has(edge.id)).map(elkEdge),
    };

    const elk = new Elk();
    const laidOut = await elk.layout(graph);
    const boxById = new Map(boxes.map((box) => [box.id, box]));
    const packageByName = new Map(packages.map((pkg) => [pkg.name, pkg]));
    const placed: { packages: PlacedPackage[]; nodes: PlacedNode[]; edges: PlacedEdge[] } = {
      packages: [],
      nodes: [],
      edges: [],
    };
    for (const edge of laidOut.edges ?? []) {
      placed.edges.push({ edge: edge as ElkExtendedEdge, ox: 0, oy: 0 });
    }
    for (const child of laidOut.children ?? []) {
      collectLayout(child, 0, 0, boxById, packageByName, placed);
    }
    const edgeById = new Map([...edges, ...usageEdges].map((edge) => [edge.id, edge]));
    const portAnchors = new Map<string, ElkPoint>();
    const portNodes = new Map<string, ElkNode>();
    for (const placedNode of placed.nodes) {
      if (placedNode.box.compound) {
        placedNode.box.westPad = 0;
        placedNode.box.visualWidth = placedNode.elk.width ?? placedNode.box.visualWidth;
      }
      for (const port of placedNode.elk.ports ?? []) {
        portAnchors.set(port.id, visualPortPoint(placedNode.elk, placedNode.box, port));
        portNodes.set(port.id, placedNode.elk);
      }
    }

    let width = laidOut.width ?? 0;
    let height = laidOut.height ?? 0;
    for (const placedEdge of placed.edges) {
      for (const section of placedEdge.edge.sections ?? []) {
        for (const point of sectionPoints(section)) {
          width = Math.max(width, point.x + placedEdge.ox + MARKER_SIZE);
          height = Math.max(height, point.y + placedEdge.oy + MARKER_SIZE);
        }
      }
    }
    width = Math.max(width + 24, 80);
    height = Math.max(height + 16, 40);

    const titleOffset = title ? 28 : 0;
    const markerId = `${id}-sysml-end`;
    svg
      .append('defs')
      .append('marker')
      .attr('id', markerId)
      .attr('viewBox', '0 0 10 10')
      .attr('refX', 10)
      .attr('refY', 5)
      .attr('markerWidth', 9)
      .attr('markerHeight', 9)
      .attr('orient', 'auto')
      .attr('markerUnits', 'userSpaceOnUse')
      .append('path')
      .attr('class', 'sysml-arrowhead')
      .attr('d', 'M0,0 L10,5 L0,10 Z');

    const root = svg.append('g').attr('class', 'sysml-root');
    if (title) {
      svg.attr('aria-label', title);
      root.append('text').attr('class', 'sysml-diagram-title').attr('x', 0).attr('y', 16).text(title);
    }
    svg.attr('role', 'img');
    const canvas = root.append('g').attr('transform', titleOffset ? `translate(0,${titleOffset})` : null);
    const nodeById = new Map(placed.nodes.map((placedNode) => [placedNode.box.id, placedNode]));
    const packageLayer = canvas.append('g').attr('class', 'sysml-packages');
    for (const pkg of placed.packages) {
      const pkgGroup = packageLayer
        .append('g')
        .attr('class', 'sysml-package')
        .attr('transform', `translate(${pkg.x},${pkg.y})`);
      const pkgTabW = Math.max(96, labelWidth(pkg.name) + 24);
      const pkgTabH = 24;
      const pkgWidth = Math.max(pkg.width, pkgTabW);
      pkgGroup
        .append('rect')
        .attr('class', 'sysml-package-tab')
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', pkgTabW)
        .attr('height', pkgTabH);
      pkgGroup
        .append('text')
        .attr('class', 'sysml-package-name')
        .attr('x', 12)
        .attr('y', 17)
        .text(pkg.name);
      pkgGroup
        .append('rect')
        .attr('class', 'sysml-package-body')
        .attr('x', 0)
        .attr('y', pkgTabH)
        .attr('width', pkgWidth)
        .attr('height', Math.max(pkg.height - pkgTabH, 24));
    }
    const nodeLayer = canvas.append('g').attr('class', 'sysml-nodes');
    const edgeLayer = canvas.append('g').attr('class', 'sysml-edges');
    const markerLayer = canvas.append('g').attr('class', 'sysml-markers');
    const portLayer = canvas.append('g').attr('class', 'sysml-ports');

    for (const placedEdge of placed.edges) {
      const laidEdge = placedEdge.edge;
      const meta = edgeById.get(laidEdge.id);
      const section = laidEdge.sections?.[0];
      if (!meta || !section) {
        continue;
      }
      let points = sectionPoints(section).map((point) => ({ x: point.x + placedEdge.ox, y: point.y + placedEdge.oy }));
      if (meta.kind !== 'connect') {
        const sourceNode = nodeById.get(meta.sources[0] ?? '');
        const targetNode = nodeById.get(meta.targets[0] ?? '');
        if (sourceNode && points[0]) {
          points[0] = snapToVisual(points[0], sourceNode.elk, sourceNode.box);
        }
        const last = points.length - 1;
        if (targetNode && points[last]) {
          points[last] = snapToVisual(points[last], targetNode.elk, targetNode.box);
        }
      }
      if (meta.kind === 'connect') {
        const sourceId = meta.sources[0];
        const targetId = meta.targets[0];
        const source = sourceId ? portAnchors.get(sourceId) : undefined;
        const target = targetId ? portAnchors.get(targetId) : undefined;
        const sourceNode = sourceId ? portNodes.get(sourceId) : undefined;
        const targetNode = targetId ? portNodes.get(targetId) : undefined;
        if (source) {
          points[0] = source;
        }
        if (target && points.length > 0) {
          points[points.length - 1] = target;
        }
        points = points.filter((point, index) => {
          if (index === 0 || index === points.length - 1) {
            return true;
          }
          if (sourceNode && containsPoint(sourceNode, point)) {
            return false;
          }
          return !(targetNode && containsPoint(targetNode, point));
        });
      }
      const next = points[1] ?? points[0];
      const origin = points[0];
      if (!origin || !next) {
        continue;
      }
      let drawn = points;
      if (meta.kind === 'composition' && points.length > 1) {
        const tip = moveToward(origin, next, MARKER_SIZE);
        drawn = [tip, ...points.slice(1)];
        markerLayer
          .append('polygon')
          .attr('class', 'sysml-composition-diamond')
          .attr('points', diamond(origin, next, MARKER_SIZE));
      } else if (meta.kind === 'specialization' && points.length > 1) {
        const base = moveToward(origin, next, MARKER_SIZE);
        drawn = [base, ...points.slice(1)];
        markerLayer
          .append('polygon')
          .attr('class', 'sysml-specialization-triangle')
          .attr('points', generalizationTriangle(origin, next, MARKER_SIZE));
      } else if (meta.kind === 'end' && points.length > 1) {
        const tip = points[points.length - 1];
        const prev = points[points.length - 2];
        if (tip && prev) {
          const outside = moveToward(tip, prev, 2);
          points[points.length - 1] = outside;
          drawn = points;
          if (meta.role) {
            const { vx, vy } = axis(prev, tip);
            markerLayer
              .append('text')
              .attr('class', `sysml-edge-label${meta.onBox ? ' sysml-on-box' : ''}`)
              .attr('x', outside.x + vx * 12 + 4)
              .attr('y', outside.y + vy * 12 - 6)
              .text(meta.role);
          }
        }
      }
      const edgePath = edgeLayer.append('path').attr('class', `sysml-edge sysml-edge-${meta.kind}${meta.onBox ? ' sysml-on-box' : ''}`).attr('d', pathOf(drawn));
      if (meta.kind === 'end' || meta.kind === 'satisfy') {
        edgePath.attr('marker-end', `url(#${markerId})`);
      }
      const label = laidEdge.labels?.[0];
      if (meta.label) {
        const fallback = drawn[Math.floor(drawn.length / 2)] ?? origin;
        markerLayer
          .append('text')
          .attr('class', `sysml-edge-label${meta.onBox ? ' sysml-on-box' : ''}`)
          .attr('x', (label?.x !== undefined ? label.x + placedEdge.ox : fallback.x) + 4)
          .attr('y', (label?.y !== undefined ? label.y + placedEdge.oy : fallback.y) + (label?.height ?? 14))
          .text(meta.label);
      }
    }

    for (const placedNode of placed.nodes) {
      const box = placedNode.box;
      const node = placedNode.elk;
      const x = placedNode.x;
      const y = placedNode.y;
      const nodeHeight = node.height ?? box.height;
      const block = nodeLayer.append('g').attr('class', 'sysml-block').attr('transform', `translate(${x},${y})`);
      const body = block.append('g');
      const visualX = box.compound ? 0 : box.westPad;
      const visualWidth = box.compound ? (node.width ?? box.visualWidth) : box.visualWidth;
      body
        .append('rect')
        .attr('class', 'sysml-block-frame')
        .attr('x', visualX)
        .attr('width', visualWidth)
        .attr('height', nodeHeight)
        .attr('rx', 0);
      const centerX = visualX + visualWidth / 2;
      const blockTitle = box.usage
        ? usageHeading(box)
        : (box.label ??
          (box.specializes && box.specializes.length > 0 ? `${box.name} :> ${box.specializes.join(', ')}` : box.name));
      appendClassifierHeader(
        body,
        centerX,
        box.usage ? undefined : guillemet(keywordOf(box.kind)),
        blockTitle,
        box.usage,
      );
      if (box.compartments.length > 0) {
        body
          .append('line')
          .attr('class', 'sysml-compartment-divider')
          .attr('x1', visualX)
          .attr('x2', visualX + visualWidth)
          .attr('y1', box.headerHeight)
          .attr('y2', box.headerHeight);
      }

      let cursor = box.headerHeight;
      const drawCompartment = (caption: string, lines: string[]): void => {
        if (lines.length === 0) {
          return;
        }
        if (cursor !== box.headerHeight) {
          body
            .append('line')
            .attr('class', 'sysml-compartment-divider')
            .attr('x1', visualX)
            .attr('x2', visualX + visualWidth)
            .attr('y1', cursor)
            .attr('y2', cursor);
        }
        body
          .append('text')
          .attr('class', 'sysml-compartment-label')
          .attr('x', visualX + visualWidth / 2)
          .attr('y', cursor + 13)
          .attr('text-anchor', 'middle')
          .text(caption);
        lines.forEach((line, index) => {
          body
            .append('text')
            .attr('class', 'sysml-item')
            .attr('x', visualX + 10)
            .attr('y', cursor + 13 + (index + 1) * ROW_HEIGHT)
            .text(line);
        });
        cursor += compartmentHeight(lines);
      };
      for (const compartment of box.compartments) {
        drawCompartment(compartment.caption, compartment.lines);
      }

      if (box.kind !== 'part') {
        continue;
      }
      const portGroup = portLayer.append('g').attr('transform', `translate(${x},${y})`);
      for (const port of node.ports ?? []) {
        const usage = box.ports.find((candidate) => portElementId(box.id, candidate.name) === port.id);
        if (!usage) {
          continue;
        }
        const index = box.ports.findIndex((candidate) => portElementId(box.id, candidate.name) === port.id);
        const side = index % 2 === 0 ? 'e' : 'w';
        const cy = (port.y ?? 0) + (port.height ?? PORT_SIZE) / 2;
        const cx = side === 'e' ? visualX + visualWidth : visualX;
        portGroup
          .append('rect')
          .attr('class', 'sysml-port')
          .attr('x', cx - PORT_SIZE / 2)
          .attr('y', cy - PORT_SIZE / 2)
          .attr('width', PORT_SIZE)
          .attr('height', PORT_SIZE);
        const direction = boundaryDirection(db, usage);
        if (direction) {
          portGroup.append('path').attr('class', 'sysml-port-arrow').attr('d', directionGlyph(cx, cy, direction, side));
        }
        portGroup
          .append('text')
          .attr('class', 'sysml-port-label')
          .attr('x', side === 'e' ? cx + PORT_SIZE / 2 + 4 : cx - PORT_SIZE / 2 - 4)
          .attr('y', cy + 4)
          .attr('text-anchor', side === 'e' ? 'start' : 'end')
          .text(portLabel(usage));
      }
    }

    const drawn = root.node();
    if (drawn) {
      const bounds = drawn.getBBox();
      const pad = 12;
      const boxX = bounds.x - pad;
      const boxY = bounds.y - pad;
      const boxWidth = Math.max(bounds.width + pad * 2, 80);
      const boxHeight = Math.max(bounds.height + pad * 2, 40);
      svg.attr('width', boxWidth).attr('height', boxHeight).attr('viewBox', `${boxX} ${boxY} ${boxWidth} ${boxHeight}`);
    } else {
      const pad = 12;
      const boxWidth = Math.max(width + pad * 2, 80);
      const boxHeight = Math.max(height + titleOffset + pad * 2, 40);
      svg.attr('width', boxWidth).attr('height', boxHeight).attr('viewBox', `${-pad} ${-pad} ${boxWidth} ${boxHeight}`);
    }
  },
};
