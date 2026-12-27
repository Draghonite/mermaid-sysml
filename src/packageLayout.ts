import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';

const MEMBER_GAP = 32;
const PACKAGE_GAP = 76;
const MAX_ROW = 1680;
const TARGET_ASPECT = 1.4;
/** A connected group wider than this is folded, at the cost of ELK's routes inside it. */
const MAX_GROUP = 3000;
/** How strongly the average connector length counts against a compact packing. */
const LINK_WEIGHT = 0.5;
/** Upper bound on block placements tried while looking for a better order. */
const SEARCH_BUDGET = 400_000;

interface Block {
  members: ElkNode[];
  edges: ElkExtendedEdge[];
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A connector between two blocks. Its ends are offsets inside each block. */
export interface Link {
  from: { block: number; x: number; y: number };
  to: { block: number; x: number; y: number };
}

function isPackage(node: ElkNode): boolean {
  return node.id.startsWith('pkg:');
}

function shiftEdge(edge: ElkExtendedEdge, dx: number, dy: number): void {
  for (const section of edge.sections ?? []) {
    for (const point of [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]) {
      point.x += dx;
      point.y += dy;
    }
  }
  for (const label of edge.labels ?? []) {
    label.x = (label.x ?? 0) + dx;
    label.y = (label.y ?? 0) + dy;
  }
}

/** The entry for a connector end, or for the closest element that contains it. */
function nearest<T>(endpoint: string, entries: Map<string, T>): T | undefined {
  for (let id = endpoint; id; id = id.slice(0, Math.max(id.lastIndexOf('/'), id.lastIndexOf('.'), 0))) {
    if (entries.has(id)) {
      return entries.get(id);
    }
  }
  return undefined;
}

/** Members joined by connectors form one block. A nested package is always its own block. */
function connectedBlocks(node: ElkNode): Block[] {
  const children = node.children ?? [];
  const parent = new Map(children.map((child) => [child.id, child.id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) {
      root = parent.get(root) ?? root;
    }
    return root;
  };
  const members = new Map(children.map((child) => [child.id, child.id]));
  const placed: { edge: ElkExtendedEdge; member: string }[] = [];
  for (const edge of node.edges ?? []) {
    const source = nearest(edge.sources[0] ?? '', members);
    const target = nearest(edge.targets[0] ?? '', members);
    if (!source || !target || source.startsWith('pkg:') || target.startsWith('pkg:')) {
      delete edge.sections;
      continue;
    }
    parent.set(find(source), find(target));
    placed.push({ edge, member: source });
  }
  const groups = new Map<string, Block>();
  for (const child of children) {
    const root = find(child.id);
    const block = groups.get(root) ?? { members: [], edges: [], x: 0, y: 0, width: 0, height: 0 };
    block.members.push(child);
    groups.set(root, block);
  }
  for (const { edge, member } of placed) {
    groups.get(find(member))?.edges.push(edge);
  }
  return [...groups.values()];
}

/** Rebuild a block's rows when a member outgrew the place ELK gave it, or a row is too wide to read. */
function restackRows(block: Block): void {
  const ordered = [...block.members].sort((left, right) => (left.y ?? 0) - (right.y ?? 0));
  const rows: ElkNode[][] = [];
  let rowBottom = -Infinity;
  for (const member of ordered) {
    if ((member.y ?? 0) >= rowBottom || rows.length === 0) {
      rows.push([]);
      rowBottom = (member.y ?? 0) + 1;
    }
    rows[rows.length - 1]?.push(member);
    rowBottom = Math.max(rowBottom, (member.y ?? 0) + 24);
  }
  let y = 0;
  for (const row of rows) {
    row.sort((left, right) => (left.x ?? 0) - (right.x ?? 0));
    let x = 0;
    let height = 0;
    for (const member of row) {
      if (x > 0 && x + (member.width ?? 0) > MAX_ROW) {
        x = 0;
        y += height + 56;
        height = 0;
      }
      member.x = x;
      member.y = y;
      x += (member.width ?? 0) + 48;
      height = Math.max(height, member.height ?? 0);
    }
    y += height + 56;
  }
  for (const edge of block.edges) {
    delete edge.sections;
  }
}

/** Bounds of a block, including its routes and their labels. */
function measure(block: Block): void {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const include = (x: number, y: number, width = 0, height = 0): void => {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  };
  for (const member of block.members) {
    include(member.x ?? 0, member.y ?? 0, member.width ?? 0, member.height ?? 0);
  }
  for (const edge of block.edges) {
    for (const section of edge.sections ?? []) {
      for (const point of [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]) {
        include(point.x, point.y);
      }
      for (const label of edge.labels ?? []) {
        include(
          label.x ?? section.startPoint.x,
          label.y ?? section.startPoint.y,
          label.width ?? 0,
          label.height ?? 0,
        );
      }
    }
  }
  block.x = left;
  block.y = top;
  block.width = right - left;
  block.height = bottom - top;
}

interface Packing {
  spots: { x: number; y: number }[];
  width: number;
  height: number;
}

/** Skyline packing: each block goes to the lowest open position, then the leftmost. */
export function packBlocks(sizes: { width: number; height: number }[], limit: number, gap: number): Packing {
  let skyline = [{ x: 0, width: limit, y: 0 }];
  const spots: { x: number; y: number }[] = [];
  let width = 0;
  let height = 0;
  for (const size of sizes) {
    let best: { x: number; y: number } | undefined;
    for (const [index, start] of skyline.entries()) {
      if (index > 0 && start.x + size.width > limit) {
        continue;
      }
      let y = 0;
      for (const step of skyline.slice(index)) {
        if (step.x >= start.x + size.width + gap) {
          break;
        }
        y = Math.max(y, step.y);
      }
      if (!best || y < best.y) {
        best = { x: start.x, y };
      }
    }
    const spot = best ?? { x: 0, y: height + gap };
    spots.push(spot);
    width = Math.max(width, spot.x + size.width);
    height = Math.max(height, spot.y + size.height);
    const left = spot.x;
    const right = spot.x + size.width + gap;
    const next: typeof skyline = [];
    for (const step of skyline) {
      const end = step.x + step.width;
      if (end <= left || step.x >= right) {
        next.push(step);
        continue;
      }
      if (step.x < left) {
        next.push({ x: step.x, width: left - step.x, y: step.y });
      }
      if (end > right) {
        next.push({ x: right, width: end - right, y: step.y });
      }
    }
    next.push({ x: left, width: right - left, y: spot.y + size.height + gap });
    skyline = next.sort((a, b) => a.x - b.x);
  }
  return { spots, width, height };
}

/** Connectors that join different blocks. Everything nested in a block is already in its final place. */
function linksBetween(edges: ElkExtendedEdge[], blocks: Block[]): Link[] {
  const centers = new Map<string, Link['from']>();
  const collect = (node: ElkNode, block: number, left: number, top: number): void => {
    const x = left + (node.x ?? 0);
    const y = top + (node.y ?? 0);
    centers.set(node.id, { block, x: x + (node.width ?? 0) / 2, y: y + (node.height ?? 0) / 2 });
    for (const child of node.children ?? []) {
      collect(child, block, x, y);
    }
  };
  blocks.forEach((block, index) => {
    for (const member of block.members) {
      collect(member, index, -block.x, -block.y);
    }
  });
  return edges.flatMap((edge) => {
    const from = nearest(edge.sources[0] ?? '', centers);
    const to = nearest(edge.targets[0] ?? '', centers);
    return from && to && from.block !== to.block ? [{ from, to }] : [];
  });
}

/** Orders that start at one linked block and keep adding the block with the most connectors to those before it. */
function linkedOrders(count: number, links: Link[]): number[][] {
  const linked = [...new Set(links.flatMap(({ from, to }) => [from.block, to.block]))].sort((a, b) => a - b);
  return linked.map((start) => {
    const pull = new Array<number>(count).fill(0);
    const waiting = new Set(Array.from({ length: count }, (_, index) => index));
    const order: number[] = [];
    for (let next = start; order.length < count; ) {
      order.push(next);
      waiting.delete(next);
      for (const { from, to } of links) {
        if (from.block === next) {
          pull[to.block]! += 1;
        } else if (to.block === next) {
          pull[from.block]! += 1;
        }
      }
      next = [...waiting].reduce((best, index) => (pull[index]! > pull[best]! ? index : best), [...waiting][0] ?? 0);
    }
    return order;
  });
}

/**
 * Try several row limits and keep the densest packing near the target proportions. Connectors between
 * blocks add their average length to the score, and other block orders are tried to shorten them.
 */
export function bestPacking(
  blocks: { width: number; height: number }[],
  gap: number,
  links: Link[] = [],
  budget = SEARCH_BUDGET,
): Packing {
  const widest = Math.max(...blocks.map((block) => block.width));
  const area = blocks.reduce((total, block) => total + (block.width + gap) * (block.height + gap), 0);
  const ideal = Math.sqrt(area * TARGET_ASPECT);
  const limits = [widest, ...[0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5].map((scale) => Math.max(widest, ideal * scale))];
  let placements = 0;
  const attempt = (order: number[], limit: number) => {
    placements += order.length;
    const packed = packBlocks(order.map((index) => blocks[index]!), limit, gap);
    const spots: Packing['spots'] = [];
    order.forEach((index, position) => {
      spots[index] = packed.spots[position]!;
    });
    const aspect = packed.width / Math.max(1, packed.height);
    let score = packed.width * packed.height * (1 + 0.5 * Math.abs(Math.log(aspect / TARGET_ASPECT)));
    if (links.length > 0) {
      const length = links.reduce((total, { from, to }) => {
        const start = spots[from.block]!;
        const end = spots[to.block]!;
        return total + Math.abs(start.x + from.x - end.x - to.x) + Math.abs(start.y + from.y - end.y - to.y);
      }, 0);
      score *= 1 + (LINK_WEIGHT * length) / links.length / Math.sqrt(area);
    }
    return { packing: { ...packed, spots }, score, order, limit };
  };
  const byHeight = blocks.map((_, index) => index);
  let best = attempt(byHeight, widest);
  const consider = (order: number[], limit: number): void => {
    const candidate = attempt(order, limit);
    if (candidate.score < best.score) {
      best = candidate;
    }
  };
  limits.slice(1).forEach((limit) => consider(byHeight, limit));
  const orders = linkedOrders(blocks.length, links);
  for (const order of orders) {
    if (placements >= budget) {
      break;
    }
    limits.forEach((limit) => consider(order, limit));
  }
  const linked = orders.map((order) => order[0]!);
  for (let previous; previous !== best && placements < budget; ) {
    previous = best;
    const { order, limit } = best;
    for (const block of linked) {
      const others = order.filter((index) => index !== block);
      for (let position = 0; position < blocks.length && placements < budget; position++) {
        consider([...others.slice(0, position), block, ...others.slice(position)], limit);
      }
    }
  }
  return best.packing;
}

/**
 * Settle packages from the innermost outward. ELK's placement and routes are kept inside every
 * connected group. Groups and nested packages are packed when a member changed size after ELK or
 * the package is wider than one readable row.
 */
export function settlePackages(node: ElkNode, grown: Set<string>, minimumWidth: (id: string) => number): void {
  const children = node.children ?? [];
  for (const child of children) {
    if (isPackage(child)) {
      settlePackages(child, grown, minimumWidth);
    }
  }
  if (children.length === 0) {
    return;
  }
  const content = Math.max(...children.map((child) => (child.x ?? 0) + (child.width ?? 0)));
  if (content <= MAX_ROW && !children.some((child) => grown.has(child.id))) {
    return;
  }
  const root = !isPackage(node);
  const left = root ? 16 : 28;
  const top = Math.min(...children.map((child) => child.y ?? 0));
  const blocks = connectedBlocks(node);
  for (const block of blocks) {
    measure(block);
    if (block.members.length > 1 && (block.width > MAX_GROUP || block.members.some((member) => grown.has(member.id)))) {
      restackRows(block);
      measure(block);
    }
  }
  blocks.sort((a, b) => b.height - a.height || b.width - a.width);
  const packing = bestPacking(
    blocks,
    children.some(isPackage) ? PACKAGE_GAP : MEMBER_GAP,
    linksBetween(node.edges ?? [], blocks),
  );
  blocks.forEach((block, index) => {
    const spot = packing.spots[index] ?? { x: 0, y: 0 };
    const dx = left + spot.x - block.x;
    const dy = top + spot.y - block.y;
    for (const member of block.members) {
      member.x = (member.x ?? 0) + dx;
      member.y = (member.y ?? 0) + dy;
    }
    for (const edge of block.edges) {
      shiftEdge(edge, dx, dy);
    }
  });
  node.width = Math.max(left * 2 + packing.width, minimumWidth(node.id));
  node.height = top + packing.height + (root ? 12 : 28);
  grown.add(node.id);
}
