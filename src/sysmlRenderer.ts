import { select, type Selection } from 'd3';
import type { ElkEdgeSection, ElkExtendedEdge, ElkNode, ElkPoint, ElkPort } from 'elkjs';
import Elk from 'elkjs/lib/elk.bundled.js';
import type { DiagramRenderer } from 'mermaid/dist/diagram-api/types.js';
import {
  SysmlDB,
  type SysmlAttributeUsage,
  type SysmlFlowFeature,
  type SysmlInterfaceDef,
  type SysmlPackage,
  type SysmlPartDef,
  type SysmlPartUsage,
  type SysmlPortDef,
  type SysmlPortUsage,
  type SysmlRelationship,
} from './sysmlDb.js';

const HEADER_PAD = 10;
const STEREOTYPE_SIZE = 11;
const NAME_SIZE = 14;
const HEADER_HEIGHT = HEADER_PAD + STEREOTYPE_SIZE + 4 + NAME_SIZE + HEADER_PAD;
const GUILLEMET_OPEN = '\u00AB';
const GUILLEMET_CLOSE = '\u00BB';
const ROW_HEIGHT = 18;
const COMPARTMENT_PAD = 8;
const PORT_SIZE = 16;
const MARKER_SIZE = 14;

interface BoxCompartment {
  caption: string;
  lines: string[];
}

interface BoxModel {
  id: string;
  kind: 'part' | 'port' | 'interface';
  name: string;
  specializes?: string;
  packageName?: string;
  width: number;
  visualWidth: number;
  westPad: number;
  height: number;
  compartments: BoxCompartment[];
  ports: SysmlPortUsage[];
  /** Flow direction for port-def squares, keyed by feature name. */
  flowDirections: Record<string, SysmlFlowFeature['direction']>;
}

interface LayoutEdge {
  id: string;
  kind: SysmlRelationship['kind'] | 'end';
  label?: string;
  /** Interface end role drawn beside the open arrow. */
  role?: string;
  sources: string[];
  targets: string[];
}

function featureText(name: string, typeName: string | undefined, multiplicity: string | undefined, subsets?: string): string {
  const mult = multiplicity ? ` [${multiplicity}]` : '';
  if (subsets) {
    return `${name} :> ${subsets}${mult}`;
  }
  if (typeName) {
    return `${name} : ${typeName}${mult}`;
  }
  return `${name}${mult}`;
}

function flowLine(flow: SysmlFlowFeature): string {
  return `${flow.direction} ${featureText(flow.name, flow.typeName, undefined, flow.subsets)}`;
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
  if (kind === 'interface') {
    return 'interface def';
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
  specializes: string | undefined,
  packageName: string | undefined,
  compartments: BoxCompartment[],
  ports: SysmlPortUsage[],
  flowDirections: Record<string, SysmlFlowFeature['direction']> = {},
): BoxModel {
  const nameLine = specializes ? `${name} :> ${specializes}` : name;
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
  const visualWidth = Math.max(kind === 'interface' ? 280 : 168, ...lines.map(textWidth));
  const body = compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0);
  const portHeight = ports.length <= 2 ? HEADER_HEIGHT : 16 + ports.length * (PORT_SIZE + 10);
  return {
    id: name,
    kind,
    name,
    ...(specializes ? { specializes } : {}),
    ...(packageName ? { packageName } : {}),
    width: visualWidth + westPad + eastPad,
    visualWidth,
    westPad,
    height: Math.max(HEADER_HEIGHT + body, portHeight),
    compartments: compartments.filter((compartment) => compartment.lines.length > 0),
    ports,
    flowDirections,
  };
}

function buildBoxes(
  partDefs: SysmlPartDef[],
  portDefs: SysmlPortDef[],
  interfaceDefs: SysmlInterfaceDef[],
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
            lines: owned(partUsages).map((part) => featureText(part.name, part.typeName, part.multiplicity)),
          },
          {
            caption: 'attributes',
            lines: owned(attributeUsages).map((attribute) =>
              featureText(attribute.name, attribute.typeName, attribute.multiplicity, attribute.subsets),
            ),
          },
          {
            caption: 'values',
            lines: owned(attributeUsages)
              .filter((attribute) => attribute.value)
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
        definition.flows.map((flow) => ({
          kind: 'port' as const,
          name: flow.name,
          conjugate: false,
          ...(flow.subsets || flow.typeName ? { typeName: flow.subsets ?? flow.typeName } : {}),
        })),
        Object.fromEntries(definition.flows.map((flow) => [flow.name, flow.direction])),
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
  return boxes;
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
    if (relationship.kind === 'specialization' && nodes.has(relationship.source) && nodes.has(relationship.target)) {
      edges.push({
        id: `specialization-${index}`,
        kind: 'specialization',
        sources: [relationship.target],
        targets: [relationship.source],
      });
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

function packageNode(pkg: SysmlPackage, boxes: BoxModel[], edges: LayoutEdge[], packages: SysmlPackage[]): ElkNode {
  const children = [
    ...boxes.filter((box) => box.packageName === pkg.name).map(defNode),
    ...packages.filter((child) => child.parent === pkg.name).map((child) => packageNode(child, boxes, edges, packages)),
  ];
  const ids = new Set(children.map((child) => child.id));
  const docLines = pkg.doc ? pkg.doc.split('\n').length : 0;
  const topPad = HEADER_HEIGHT + 14 + docLines * 16;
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
      .filter((edge) => edge.sources.every((source) => ids.has(source)) && edge.targets.every((target) => ids.has(target)))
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

/** Open arrowhead whose tip is `tip` and whose wings trail back toward `away`. */
function openArrow(tip: ElkPoint, away: ElkPoint, size: number): string {
  const { ux, uy, vx, vy } = axis(tip, away);
  const base = { x: tip.x + ux * size, y: tip.y + uy * size };
  const left = { x: base.x + vx * size * 0.45, y: base.y + vy * size * 0.45 };
  const right = { x: base.x - vx * size * 0.45, y: base.y - vy * size * 0.45 };
  return `M${left.x},${left.y} L${tip.x},${tip.y} L${right.x},${right.y}`;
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
  const x = side === 'e' ? (node.x ?? 0) + box.westPad + box.visualWidth : (node.x ?? 0) + box.westPad;
  return { x, y };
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

/** Lay blocks out with ELK and draw a block definition diagram. */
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
    host.querySelectorAll(':scope > g').forEach((node) => node.remove());

    const usages = db.getUsages();
    const boxes = buildBoxes(
      db.getPartDefs(),
      db.getPortDefs(),
      db.getInterfaceDefs(),
      usages.filter((usage): usage is SysmlPartUsage => usage.kind === 'part'),
      usages.filter((usage): usage is SysmlAttributeUsage => usage.kind === 'attribute'),
      usages.filter((usage): usage is SysmlPortUsage => usage.kind === 'port'),
    );
    const ports = usages.filter((usage): usage is SysmlPortUsage => usage.kind === 'port');
    const edges = layoutEdges(db.getRelationships(), boxes, ports, db.getInterfaceDefs(), (reference) =>
      db.resolvePortDef(reference),
    );
    const packages = db.getPackages();
    const title = db.getDiagramTitle();
    const titleHeight = title ? 36 : 0;
    const loose = boxes.filter((box) => !box.packageName);
    const looseIds = new Set(loose.map((box) => box.id));
    const graph: ElkNode = {
      id: 'sysml-bdd',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'DOWN',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.spacing.nodeNode': '48',
        'elk.layered.spacing.nodeNodeBetweenLayers': '72',
        'elk.spacing.edgeNode': '28',
        'elk.spacing.edgeEdge': '20',
        'elk.padding': '[top=12,left=16,bottom=12,right=16]',
      },
      children: [
        ...packages.filter((pkg) => !pkg.parent).map((pkg) => packageNode(pkg, boxes, edges, packages)),
        ...loose.map(defNode),
      ],
      edges: edges
        .filter((edge) => edge.sources.every((source) => looseIds.has(source)) && edge.targets.every((target) => looseIds.has(target)))
        .map(elkEdge),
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
    const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
    const portAnchors = new Map<string, ElkPoint>();
    const portNodes = new Map<string, ElkNode>();
    for (const placedNode of placed.nodes) {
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

    const root = svg.append('g').attr('class', 'sysml-root');
    if (title) {
      root.append('text').attr('class', 'sysml-diagram-title').attr('x', 16).attr('y', 24).text(title);
      svg.attr('aria-label', title);
    }
    svg.attr('role', 'img');
    const canvas = root.append('g').attr('transform', `translate(0,${titleHeight})`);
    const packageLayer = canvas.append('g').attr('class', 'sysml-packages');
    for (const pkg of placed.packages) {
      const tabWidth = Math.min(
        Math.max(textWidth(pkg.name), textWidth(guillemet('package')), 120),
        Math.max(pkg.width, 120),
      );
      const tabHeight = HEADER_HEIGHT;
      const mid = pkg.x + tabWidth / 2;
      packageLayer
        .append('rect')
        .attr('class', 'sysml-package')
        .attr('x', pkg.x)
        .attr('y', pkg.y + tabHeight - 1)
        .attr('width', pkg.width)
        .attr('height', Math.max(pkg.height - tabHeight, 8))
        .attr('rx', 4);
      packageLayer
        .append('rect')
        .attr('class', 'sysml-package-tab')
        .attr('x', pkg.x)
        .attr('y', pkg.y)
        .attr('width', tabWidth)
        .attr('height', tabHeight)
        .attr('rx', 4);
      packageLayer
        .append('text')
        .attr('class', 'sysml-package-stereotype')
        .attr('x', mid)
        .attr('y', pkg.y + HEADER_PAD + STEREOTYPE_SIZE)
        .attr('text-anchor', 'middle')
        .text(guillemet('package'));
      packageLayer
        .append('text')
        .attr('class', 'sysml-package-name')
        .attr('x', mid)
        .attr('y', pkg.y + HEADER_PAD + STEREOTYPE_SIZE + 4 + NAME_SIZE)
        .attr('text-anchor', 'middle')
        .text(pkg.name);
      pkg.doc?.split('\n').forEach((line, index) => {
        packageLayer
          .append('text')
          .attr('class', 'sysml-package-doc')
          .attr('x', pkg.x + 16)
          .attr('y', pkg.y + tabHeight + 16 + index * 16)
          .text(line);
      });
    }
    const nodeById = new Map(placed.nodes.map((placedNode) => [placedNode.box.id, placedNode]));
    const edgeLayer = canvas.append('g').attr('class', 'sysml-edges');
    const nodeLayer = canvas.append('g').attr('class', 'sysml-nodes');
    const markerLayer = canvas.append('g').attr('class', 'sysml-markers');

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
          const neck = moveToward(tip, prev, 16);
          drawn = [...points.slice(0, -1), neck];
          markerLayer.append('path').attr('class', 'sysml-open-arrow').attr('d', openArrow(tip, prev, 16));
          if (meta.role) {
            const { vx, vy } = axis(prev, tip);
            markerLayer
              .append('text')
              .attr('class', 'sysml-edge-label')
              .attr('x', tip.x + vx * 10 + 6)
              .attr('y', tip.y + vy * 10 - 4)
              .text(meta.role);
          }
        }
      }
      edgeLayer.append('path').attr('class', `sysml-edge sysml-edge-${meta.kind}`).attr('d', pathOf(drawn));
      const label = laidEdge.labels?.[0];
      if (meta.label) {
        const fallback = drawn[Math.floor(drawn.length / 2)] ?? origin;
        markerLayer
          .append('text')
          .attr('class', 'sysml-edge-label')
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
      const framed = box.compartments.length > 0;
      const visualX = box.westPad;
      const visualWidth = box.visualWidth;
      body
        .append('rect')
        .attr('class', framed ? 'sysml-block-frame' : 'sysml-block-frame sysml-block-empty')
        .attr('x', visualX)
        .attr('width', visualWidth)
        .attr('height', nodeHeight)
        .attr('rx', 4);
      if (framed) {
        body
          .append('rect')
          .attr('class', 'sysml-block-header')
          .attr('x', visualX + 1.5)
          .attr('y', 1.5)
          .attr('width', Math.max(visualWidth - 3, 0))
          .attr('height', HEADER_HEIGHT - 1.5)
          .attr('rx', 3);
      }
      const centerX = visualX + visualWidth / 2;
      const title = box.specializes ? `${box.name} :> ${box.specializes}` : box.name;
      appendClassifierHeader(body, centerX, guillemet(keywordOf(box.kind)), title, false);
      if (box.compartments.length > 0) {
        body
          .append('line')
          .attr('class', 'sysml-compartment-divider')
          .attr('x1', visualX)
          .attr('x2', visualX + visualWidth)
          .attr('y1', HEADER_HEIGHT)
          .attr('y2', HEADER_HEIGHT);
      }

      let cursor = HEADER_HEIGHT;
      const drawCompartment = (caption: string, lines: string[]): void => {
        if (lines.length === 0) {
          return;
        }
        if (cursor !== HEADER_HEIGHT) {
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
          .attr('x', visualX + 10)
          .attr('y', cursor + 13)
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

      for (const port of node.ports ?? []) {
        const usage = box.ports.find((candidate) => portElementId(box.id, candidate.name) === port.id);
        if (!usage) {
          continue;
        }
        const index = box.ports.findIndex((candidate) => portElementId(box.id, candidate.name) === port.id);
        const side = index % 2 === 0 ? 'e' : 'w';
        const cy = (port.y ?? 0) + (port.height ?? PORT_SIZE) / 2;
        const cx = side === 'e' ? visualX + visualWidth : visualX;
        block
          .append('rect')
          .attr('class', 'sysml-port')
          .attr('x', cx - PORT_SIZE / 2)
          .attr('y', cy - PORT_SIZE / 2)
          .attr('width', PORT_SIZE)
          .attr('height', PORT_SIZE);
        const direction = box.flowDirections[usage.name];
        if (direction) {
          block.append('path').attr('class', 'sysml-port-arrow').attr('d', directionGlyph(cx, cy, direction, side));
        }
        block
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
      svg.attr('width', width).attr('height', height + titleHeight).attr('viewBox', `0 0 ${width} ${height + titleHeight}`);
    }
  },
};
