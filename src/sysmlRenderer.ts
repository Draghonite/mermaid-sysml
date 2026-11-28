import { select } from 'd3';
import type { ElkEdgeSection, ElkExtendedEdge, ElkNode, ElkPoint, ElkPort } from 'elkjs';
import Elk from 'elkjs/lib/elk.bundled.js';
import type { DiagramRenderer } from 'mermaid/dist/diagram-api/types.js';
import {
  SysmlDB,
  type SysmlAttributeUsage,
  type SysmlDefinition,
  type SysmlPartUsage,
  type SysmlPortUsage,
  type SysmlRelationship,
  type SysmlUsage,
} from './sysmlDb.js';

const HEADER_HEIGHT = 46;
const ROW_HEIGHT = 18;
const COMPARTMENT_PAD = 8;
const PORT_SIZE = 12;
const MARKER_SIZE = 14;

interface BoxModel {
  id: string;
  definition: SysmlDefinition;
  width: number;
  height: number;
  parts: string[];
  attributes: string[];
  values: string[];
  ports: SysmlPortUsage[];
}

interface LayoutEdge {
  id: string;
  kind: SysmlRelationship['kind'];
  label?: string;
  sources: string[];
  targets: string[];
}

function featureText(name: string, typeName: string, multiplicity: string | undefined): string {
  const mult = multiplicity ? ` [${multiplicity}]` : '';
  return `${name} : ${typeName}${mult}`;
}

function portLabel(port: SysmlPortUsage): string {
  const mult = port.multiplicity ? ` [${port.multiplicity}]` : '';
  if (!port.typeName) {
    return `${port.name}${mult}`;
  }
  const typeName = `${port.conjugate ? '~' : ''}${port.typeName}`;
  return `${port.name}: ${typeName}${mult}`;
}

function textWidth(text: string): number {
  return Math.ceil(text.length * 7.2 + 28);
}

function compartmentHeight(lines: string[]): number {
  if (lines.length === 0) {
    return 0;
  }
  return COMPARTMENT_PAD + (lines.length + 1) * ROW_HEIGHT;
}

function buildBoxes(definitions: SysmlDefinition[], usages: SysmlUsage[]): BoxModel[] {
  const seen = new Map<string, number>();
  return definitions.map((definition) => {
    const count = seen.get(definition.name) ?? 0;
    seen.set(definition.name, count + 1);
    const id = count === 0 ? definition.name : `${definition.name}#${count}`;
    const owned = usages.filter((usage) => usage.owner === definition.name);
    const parts = owned
      .filter((usage): usage is SysmlPartUsage => usage.kind === 'part')
      .map((part) => featureText(part.name, part.typeName, part.multiplicity));
    const attributes = owned
      .filter((usage): usage is SysmlAttributeUsage => usage.kind === 'attribute')
      .map((attribute) => featureText(attribute.name, attribute.typeName, attribute.multiplicity));
    const values = owned
      .filter((usage): usage is SysmlAttributeUsage => usage.kind === 'attribute' && Boolean(usage.value))
      .map((attribute) => `${attribute.name} = ${attribute.value ?? ''}`);
    const ports = owned.filter((usage): usage is SysmlPortUsage => usage.kind === 'port');
    const nameLine = definition.specializes ? `${definition.name} :> ${definition.specializes}` : definition.name;
    const stereotype = definition.kind === 'port' ? '«port def»' : '«part def»';
    const lines = [stereotype, nameLine, 'parts', 'attributes', 'values', ...parts, ...attributes, ...values, ...ports.map(portLabel)];
    const width = Math.max(200, ...lines.map(textWidth));
    const compartment = compartmentHeight(parts) + compartmentHeight(attributes) + compartmentHeight(values);
    const portSlack = Math.max(0, ports.length - 1) * (PORT_SIZE + 8);
    const height = HEADER_HEIGHT + compartment + portSlack;
    return { id, definition, width, height, parts, attributes, values, ports };
  });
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

function layoutEdges(relationships: SysmlRelationship[], boxes: BoxModel[], ports: SysmlPortUsage[]): LayoutEdge[] {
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
  return edges;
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

function pathOf(points: ElkPoint[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
}

function portAnchor(node: ElkNode, port: ElkPort): ElkPoint {
  const side = portSide(port, node);
  const nodeX = node.x ?? 0;
  const nodeY = node.y ?? 0;
  let x = nodeX + (port.x ?? 0) + (port.width ?? PORT_SIZE) / 2;
  let y = nodeY + (port.y ?? 0) + (port.height ?? PORT_SIZE) / 2;
  if (side === 'w') {
    x = nodeX;
  } else if (side === 'e') {
    x = nodeX + (node.width ?? 0);
  } else if (side === 'n') {
    y = nodeY;
  } else {
    y = nodeY + (node.height ?? 0);
  }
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

function portSide(port: ElkPort, node: ElkNode): 'n' | 'e' | 's' | 'w' {
  const x = port.x ?? 0;
  const y = port.y ?? 0;
  const width = node.width ?? 0;
  const height = node.height ?? 0;
  const portWidth = port.width ?? PORT_SIZE;
  const portHeight = port.height ?? PORT_SIZE;
  const distances = {
    w: x,
    e: width - (x + portWidth),
    n: y,
    s: height - (y + portHeight),
  };
  return (Object.entries(distances) as ['n' | 'e' | 's' | 'w', number][]).sort((left, right) => left[1] - right[1])[0]?.[0] ?? 'e';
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

    const boxes = buildBoxes(db.getDefinitions(), db.getUsages());
    const ports = db.getUsages().filter((usage): usage is SysmlPortUsage => usage.kind === 'port');
    const edges = layoutEdges(db.getRelationships(), boxes, ports);
    const title = db.getDiagramTitle();
    const titleHeight = title ? 36 : 0;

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
      children: boxes.map((box) => ({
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
      })),
      edges: edges.map((edge) => ({
        id: edge.id,
        sources: edge.sources,
        targets: edge.targets,
        ...(edge.label
          ? { labels: [{ text: edge.label, width: textWidth(edge.label), height: 16 }] }
          : {}),
      })),
    };

    const elk = new Elk();
    const laidOut = await elk.layout(graph);
    const children = laidOut.children ?? [];
    const laidEdges = (laidOut.edges ?? []) as ElkExtendedEdge[];
    const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
    const portAnchors = new Map<string, ElkPoint>();
    const portNodes = new Map<string, ElkNode>();
    for (const node of children) {
      for (const port of node.ports ?? []) {
        portAnchors.set(port.id, portAnchor(node, port));
        portNodes.set(port.id, node);
      }
    }

    let width = laidOut.width ?? 0;
    let height = laidOut.height ?? 0;
    for (const edge of laidEdges) {
      for (const section of edge.sections ?? []) {
        for (const point of sectionPoints(section)) {
          width = Math.max(width, point.x + MARKER_SIZE);
          height = Math.max(height, point.y + MARKER_SIZE);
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
    const edgeLayer = canvas.append('g').attr('class', 'sysml-edges');
    const nodeLayer = canvas.append('g').attr('class', 'sysml-nodes');
    const markerLayer = canvas.append('g').attr('class', 'sysml-markers');

    for (const laidEdge of laidEdges) {
      const meta = edgeById.get(laidEdge.id);
      const section = laidEdge.sections?.[0];
      if (!meta || !section) {
        continue;
      }
      let points = sectionPoints(section);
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
      }
      edgeLayer.append('path').attr('class', `sysml-edge sysml-edge-${meta.kind}`).attr('d', pathOf(drawn));
      const label = laidEdge.labels?.[0];
      if (meta.label) {
        const fallback = drawn[Math.floor(drawn.length / 2)] ?? origin;
        markerLayer
          .append('text')
          .attr('class', 'sysml-edge-label')
          .attr('x', (label?.x ?? fallback.x) + 4)
          .attr('y', (label?.y ?? fallback.y) + (label?.height ?? 14))
          .text(meta.label);
      }
    }

    const boxById = new Map(boxes.map((box) => [box.id, box]));
    for (const node of children) {
      const box = boxById.get(node.id);
      if (!box) {
        continue;
      }
      const x = node.x ?? 0;
      const y = node.y ?? 0;
      const nodeWidth = node.width ?? box.width;
      const nodeHeight = node.height ?? box.height;
      const block = nodeLayer.append('g').attr('class', 'sysml-block').attr('transform', `translate(${x},${y})`);
      const body = block.append('g');
      body
        .append('rect')
        .attr('class', 'sysml-block-frame')
        .attr('width', nodeWidth)
        .attr('height', nodeHeight)
        .attr('rx', 4);
      body
        .append('rect')
        .attr('class', 'sysml-block-header')
        .attr('width', nodeWidth)
        .attr('height', HEADER_HEIGHT);
      body
        .append('text')
        .attr('class', 'sysml-block-stereotype')
        .attr('x', 12)
        .attr('y', 16)
        .text(box.definition.kind === 'port' ? '«port def»' : '«part def»');
      body
        .append('text')
        .attr('class', 'sysml-block-name')
        .attr('x', 12)
        .attr('y', 34)
        .text(box.definition.specializes ? `${box.definition.name} :> ${box.definition.specializes}` : box.definition.name);
      if (box.parts.length + box.attributes.length + box.values.length > 0) {
        body
          .append('line')
          .attr('class', 'sysml-compartment-divider')
          .attr('x1', 0)
          .attr('x2', nodeWidth)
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
            .attr('x1', 0)
            .attr('x2', nodeWidth)
            .attr('y1', cursor)
            .attr('y2', cursor);
        }
        body
          .append('text')
          .attr('class', 'sysml-compartment-label')
          .attr('x', 12)
          .attr('y', cursor + 14)
          .text(caption);
        lines.forEach((line, index) => {
          body
            .append('text')
            .attr('class', 'sysml-item')
            .attr('x', 12)
            .attr('y', cursor + 14 + (index + 1) * ROW_HEIGHT)
            .text(line);
        });
        cursor += compartmentHeight(lines);
      };
      drawCompartment('parts', box.parts);
      drawCompartment('attributes', box.attributes);
      drawCompartment('values', box.values);

      for (const port of node.ports ?? []) {
        const usage = box.ports.find((candidate) => portElementId(box.id, candidate.name) === port.id);
        if (!usage) {
          continue;
        }
        const side = portSide(port, node);
        const anchorPoint = portAnchor(node, port);
        const cx = anchorPoint.x - x;
        const cy = anchorPoint.y - y;
        block
          .append('rect')
          .attr('class', 'sysml-port')
          .attr('x', cx - PORT_SIZE / 2)
          .attr('y', cy - PORT_SIZE / 2)
          .attr('width', PORT_SIZE)
          .attr('height', PORT_SIZE);
        const anchor = side === 'w' ? 'end' : side === 'e' ? 'start' : 'middle';
        const labelX = side === 'w' ? cx - 8 : side === 'e' ? cx + 8 : cx;
        const labelY = side === 'n' ? cy - 6 : side === 's' ? cy + 16 : cy + 4;
        block
          .append('text')
          .attr('class', 'sysml-port-label')
          .attr('x', labelX)
          .attr('y', labelY)
          .attr('text-anchor', anchor)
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
