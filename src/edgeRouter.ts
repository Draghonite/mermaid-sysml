/** Orthogonal routing for connectors that ELK does not route, such as those between packages. */

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Side = 'n' | 'e' | 's' | 'w';

export interface RouteEnd {
  bounds: Bounds;
  /** Fixed attachment, used for a port. Otherwise the router picks a point on the frame. */
  anchor?: { point: Point; side: Side };
  /** Width of a package tab. A connector does not attach to the top edge under it. */
  tab?: number;
}

export interface RouteRequest {
  source: RouteEnd;
  target: RouteEnd;
  /** Frames the connector may not cross. Neither end nor a container of an end belongs here. */
  obstacles: Bounds[];
  /** Text the connector goes around whenever a path exists. */
  labels?: Bounds[];
  /** Smallest frame that contains both ends. The connector stays inside it. */
  region: Bounds;
  /** Connectors that share a key may share a trunk. */
  trunk?: string;
}

interface Attachment {
  at: Point;
  stub: Point;
  /** Direction of travel away from the frame. */
  heading: number;
}

interface RoutedSegment {
  a: Point;
  b: Point;
  trunk?: string;
}

const STUB = 18;
const CLEARANCE = 8;
const LABEL_CLEARANCE = 2;
const LANE = 9;
const BEND_COST = 45;
const CROSSING_COST = 60;
const SHARED_FACTOR = 6;
const HEADINGS = [
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: -1 },
] as const;
const HEADING_OF: Record<Side, number> = { e: 0, s: 1, w: 2, n: 3 };

function contains(outer: Bounds, inner: Bounds): boolean {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.width >= inner.x + inner.width &&
    outer.y + outer.height >= inner.y + inner.height
  );
}

function grow(rect: Bounds, by: number): Bounds {
  return { x: rect.x - by, y: rect.y - by, width: rect.width + by * 2, height: rect.height + by * 2 };
}

function strictlyInside(point: Point, rect: Bounds): boolean {
  return (
    point.x > rect.x + 0.01 &&
    point.x < rect.x + rect.width - 0.01 &&
    point.y > rect.y + 0.01 &&
    point.y < rect.y + rect.height - 0.01
  );
}

/** Points along one side: the middle first, then others so parallel connectors can separate. */
function positions(start: number, length: number): number[] {
  const inset = Math.min(14, length / 4);
  const usable = length - inset * 2;
  const count = Math.min(7, Math.max(1, Math.floor(usable / 24)));
  const middle = start + length / 2;
  const spots = [middle];
  for (let index = 0; index <= count; index += 1) {
    spots.push(start + inset + (usable * index) / count);
  }
  return spots;
}

function attachments(end: RouteEnd, inward: boolean): Attachment[] {
  const { bounds } = end;
  const flip = inward ? -1 : 1;
  const make = (at: Point, side: Side): Attachment => {
    const heading = HEADING_OF[side];
    const { dx, dy } = HEADINGS[heading]!;
    return {
      at,
      stub: { x: at.x + dx * STUB * flip, y: at.y + dy * STUB * flip },
      heading: inward ? (heading + 2) % 4 : heading,
    };
  };
  if (end.anchor) {
    return [make(end.anchor.point, end.anchor.side)];
  }
  const right = bounds.x + bounds.width;
  const bottom = bounds.y + bounds.height;
  const top = end.tab ? bounds.y + 24 : bounds.y;
  return [
    ...positions(bounds.x, bounds.width)
      .filter((x) => !end.tab || x > bounds.x + end.tab + 8)
      .map((x) => make({ x, y: top }, 'n')),
    ...positions(bounds.x, bounds.width).map((x) => make({ x, y: bottom }, 's')),
    ...positions(top, bottom - top).flatMap((y) => [make({ x: bounds.x, y }, 'w'), make({ x: right, y }, 'e')]),
  ];
}

function sortedUnique(values: number[], min: number, max: number): number[] {
  const kept = values.filter((value) => value >= min && value <= max).sort((left, right) => left - right);
  return kept.filter((value, index) => index === 0 || value - (kept[index - 1] ?? 0) > 0.5);
}

/** First index whose value is at least `value`. */
function lowerBound(values: number[], value: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((values[middle] ?? 0) < value) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

function nearestIndex(values: number[], value: number): number {
  const index = lowerBound(values, value);
  const before = values[index - 1];
  const after = values[index];
  if (before === undefined) {
    return index;
  }
  return after === undefined || value - before < after - value ? index - 1 : index;
}

class MinHeap {
  private readonly keys: number[] = [];
  private readonly items: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(key: number, item: number): void {
    let index = this.items.length;
    this.keys.push(key);
    this.items.push(item);
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if ((this.keys[parent] ?? 0) <= key) {
        break;
      }
      this.keys[index] = this.keys[parent]!;
      this.items[index] = this.items[parent]!;
      index = parent;
    }
    this.keys[index] = key;
    this.items[index] = item;
  }

  pop(): number {
    const top = this.items[0]!;
    const key = this.keys.pop()!;
    const item = this.items.pop()!;
    const length = this.items.length;
    if (length > 0) {
      let index = 0;
      for (;;) {
        let child = index * 2 + 1;
        if (child >= length) {
          break;
        }
        if (child + 1 < length && this.keys[child + 1]! < this.keys[child]!) {
          child += 1;
        }
        if (this.keys[child]! >= key) {
          break;
        }
        this.keys[index] = this.keys[child]!;
        this.items[index] = this.items[child]!;
        index = child;
      }
      this.keys[index] = key;
      this.items[index] = item;
    }
    return top;
  }
}

/** Drop repeated points and merge straight runs. */
export function simplifyPath(points: Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    const last = kept[kept.length - 1];
    if (last && Math.abs(last.x - point.x) < 0.5 && Math.abs(last.y - point.y) < 0.5) {
      continue;
    }
    const before = kept[kept.length - 2];
    if (
      last &&
      before &&
      ((Math.abs(before.x - last.x) < 0.5 && Math.abs(last.x - point.x) < 0.5) ||
        (Math.abs(before.y - last.y) < 0.5 && Math.abs(last.y - point.y) < 0.5))
    ) {
      kept[kept.length - 1] = point;
      continue;
    }
    kept.push(point);
  }
  return kept;
}

/**
 * Routes connectors one at a time over a grid derived from the frames. Each finished route makes
 * its own track more expensive, so later connectors take a neighboring lane.
 */
export class EdgeRouter {
  private readonly segments: RoutedSegment[] = [];

  /** Record a route that was drawn by ELK so later connectors avoid riding along it. */
  occupy(points: Point[], trunk?: string): void {
    for (let index = 1; index < points.length; index += 1) {
      this.segments.push({ a: points[index - 1]!, b: points[index]!, ...(trunk ? { trunk } : {}) });
    }
  }

  route(request: RouteRequest): Point[] {
    const points =
      this.find(request) ??
      (request.labels?.length ? this.find({ ...request, labels: [] }) : undefined) ??
      this.direct(request);
    this.occupy(points, request.trunk);
    return points;
  }

  private find(request: RouteRequest): Point[] | undefined {
    return (
      this.search(request, CLEARANCE) ??
      this.search(request, 1) ??
      this.search({ ...request, region: grow(request.region, 80) }, 1)
    );
  }

  /** Last resort when both ends are walled in. */
  private direct({ source, target }: RouteRequest): Point[] {
    const center = (end: RouteEnd): Point =>
      end.anchor?.point ?? { x: end.bounds.x + end.bounds.width / 2, y: end.bounds.y + end.bounds.height / 2 };
    const from = center(source);
    const to = center(target);
    return simplifyPath([from, { x: to.x, y: from.y }, to]);
  }

  private search(request: RouteRequest, clearance: number): Point[] | undefined {
    const { source, target, region } = request;
    const targetHolds = contains(target.bounds, source.bounds);
    const sourceHolds = !targetHolds && contains(source.bounds, target.bounds);
    const others = [
      ...request.obstacles.map((rect) => grow(rect, clearance)),
      ...(request.labels ?? []).map((rect) => grow(rect, LABEL_CLEARANCE)),
    ];
    const obstacles = [...others];
    if (!sourceHolds) {
      obstacles.push(grow(source.bounds, STUB - 0.5));
    }
    if (!targetHolds) {
      obstacles.push(grow(target.bounds, STUB - 0.5));
    }
    const ownSource = sourceHolds ? [] : [source.bounds];
    const ownTarget = targetHolds ? [] : [target.bounds];
    const open = (own: Bounds[]) => (candidate: Attachment): boolean =>
      ![...others, ...own].some((rect) => strictlyInside(candidate.stub, rect)) &&
      candidate.stub.x >= region.x &&
      candidate.stub.x <= region.x + region.width &&
      candidate.stub.y >= region.y &&
      candidate.stub.y <= region.y + region.height;
    const starts = attachments(source, sourceHolds).filter(open(ownTarget));
    const goals = attachments(target, targetHolds).filter(open(ownSource));
    if (starts.length === 0 || goals.length === 0) {
      return undefined;
    }

    const rawX = [...starts, ...goals].map((candidate) => candidate.stub.x);
    const rawY = [...starts, ...goals].map((candidate) => candidate.stub.y);
    for (const rect of obstacles) {
      for (let lane = 0; lane < 3; lane += 1) {
        const offset = lane * LANE;
        rawX.push(rect.x - offset, rect.x + rect.width + offset);
        rawY.push(rect.y - offset, rect.y + rect.height + offset);
      }
    }
    for (let lane = 1; lane < 4; lane += 1) {
      rawX.push(region.x + lane * LANE, region.x + region.width - lane * LANE);
      rawY.push(region.y + lane * LANE, region.y + region.height - lane * LANE);
    }
    const xs = sortedUnique(rawX, region.x, region.x + region.width);
    const ys = sortedUnique(rawY, region.y, region.y + region.height);
    const columns = xs.length;
    const rows = ys.length;
    const cells = columns * rows;

    /** Cost of the step from a cell to its right and lower neighbor. Infinity is a wall. */
    const stepRight = new Float64Array(cells);
    const stepDown = new Float64Array(cells);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const cell = row * columns + column;
        stepRight[cell] = column + 1 < columns ? xs[column + 1]! - xs[column]! : Infinity;
        stepDown[cell] = row + 1 < rows ? ys[row + 1]! - ys[row]! : Infinity;
      }
    }
    for (const rect of obstacles) {
      const right = rect.x + rect.width;
      const bottom = rect.y + rect.height;
      const firstColumn = lowerBound(xs, rect.x + 0.02);
      const firstRow = lowerBound(ys, rect.y + 0.02);
      for (let row = firstRow; row < rows && ys[row]! < bottom - 0.02; row += 1) {
        for (let column = Math.max(0, firstColumn - 1); column < columns && xs[column]! < right - 0.02; column += 1) {
          stepRight[row * columns + column] = Infinity;
        }
      }
      for (let column = firstColumn; column < columns && xs[column]! < right - 0.02; column += 1) {
        for (let row = Math.max(0, firstRow - 1); row < rows && ys[row]! < bottom - 0.02; row += 1) {
          stepDown[row * columns + column] = Infinity;
        }
      }
    }
    this.addTraffic(xs, ys, stepRight, stepDown, request.trunk);

    const goalAt = new Map<number, Attachment[]>();
    for (const goal of goals) {
      const cell = nearestIndex(ys, goal.stub.y) * columns + nearestIndex(xs, goal.stub.x);
      goalAt.set(cell, [...(goalAt.get(cell) ?? []), goal]);
    }
    const goalLeft = Math.min(...goals.map((goal) => goal.stub.x));
    const goalRight = Math.max(...goals.map((goal) => goal.stub.x));
    const goalTop = Math.min(...goals.map((goal) => goal.stub.y));
    const goalBottom = Math.max(...goals.map((goal) => goal.stub.y));
    const remaining = (cell: number): number => {
      const x = xs[cell % columns]!;
      const y = ys[(cell / columns) | 0]!;
      return Math.max(0, goalLeft - x, x - goalRight) + Math.max(0, goalTop - y, y - goalBottom);
    };

    const best = new Float64Array(cells * 4).fill(Infinity);
    const cameFrom = new Int32Array(cells * 4).fill(-1);
    const startOf = new Map<number, Attachment>();
    const heap = new MinHeap();
    for (const start of starts) {
      const cell = nearestIndex(ys, start.stub.y) * columns + nearestIndex(xs, start.stub.x);
      const state = cell * 4 + start.heading;
      const bias = this.attachCost(start, source);
      if (bias < best[state]!) {
        best[state] = bias;
        startOf.set(state, start);
        heap.push(bias + remaining(cell), state);
      }
    }
    let finish = -1;
    let finishCost = Infinity;
    let finishGoal: Attachment | undefined;
    const closed = new Uint8Array(cells * 4);
    while (heap.size > 0) {
      const state = heap.pop();
      if (closed[state]) {
        continue;
      }
      closed[state] = 1;
      const cell = state >> 2;
      const heading = state & 3;
      const cost = best[state]!;
      if (cost + remaining(cell) >= finishCost) {
        break;
      }
      for (const goal of goalAt.get(cell) ?? []) {
        const arrival = (goal.heading + 2) % 4;
        if (heading === goal.heading) {
          continue;
        }
        const total = cost + (heading === arrival ? 0 : BEND_COST) + this.attachCost(goal, target);
        if (total < finishCost) {
          finishCost = total;
          finish = state;
          finishGoal = goal;
        }
      }
      const column = cell % columns;
      const row = (cell / columns) | 0;
      for (let next = 0; next < 4; next += 1) {
        if (next === (heading + 2) % 4) {
          continue;
        }
        const { dx, dy } = HEADINGS[next]!;
        const toColumn = column + dx;
        const toRow = row + dy;
        if (toColumn < 0 || toRow < 0 || toColumn >= columns || toRow >= rows) {
          continue;
        }
        const toCell = toRow * columns + toColumn;
        const step = dx !== 0 ? stepRight[dx > 0 ? cell : toCell]! : stepDown[dy > 0 ? cell : toCell]!;
        if (step === Infinity) {
          continue;
        }
        const toState = toCell * 4 + next;
        const total = cost + step + (next === heading ? 0 : BEND_COST);
        if (total < best[toState]!) {
          best[toState] = total;
          cameFrom[toState] = state;
          heap.push(total + remaining(toCell), toState);
        }
      }
    }
    if (!finishGoal) {
      return undefined;
    }
    const middle: Point[] = [];
    let state = finish;
    let first = finish;
    while (state >= 0) {
      const cell = state >> 2;
      middle.unshift({ x: xs[cell % columns]!, y: ys[(cell / columns) | 0]! });
      first = state;
      state = cameFrom[state]!;
    }
    const start = startOf.get(first);
    return start ? simplifyPath([start.at, ...middle, finishGoal.at]) : undefined;
  }

  /** Prefer the middle of a side, and a spot no other connector already uses. */
  private attachCost(candidate: Attachment, end: RouteEnd): number {
    if (end.anchor) {
      return 0;
    }
    const horizontal = candidate.heading % 2 === 0;
    const offset = horizontal
      ? Math.abs(candidate.at.y - (end.bounds.y + end.bounds.height / 2))
      : Math.abs(candidate.at.x - (end.bounds.x + end.bounds.width / 2));
    return Math.min(20, offset * 0.1);
  }

  private addTraffic(xs: number[], ys: number[], stepRight: Float64Array, stepDown: Float64Array, trunk?: string): void {
    const columns = xs.length;
    const rows = ys.length;
    for (const { a, b, trunk: other } of this.segments) {
      const together = trunk !== undefined && trunk === other;
      const left = Math.min(a.x, b.x);
      const right = Math.max(a.x, b.x);
      const top = Math.min(a.y, b.y);
      const bottom = Math.max(a.y, b.y);
      const horizontal = bottom - top < 0.5;
      const along = horizontal ? xs : ys;
      const across = horizontal ? ys : xs;
      const low = horizontal ? left : top;
      const high = horizontal ? right : bottom;
      const track = horizontal ? top : left;
      const stepAlong = horizontal ? stepRight : stepDown;
      const stepAcross = horizontal ? stepDown : stepRight;
      const cellOf = (alongIndex: number, acrossIndex: number): number =>
        horizontal ? acrossIndex * columns + alongIndex : alongIndex * columns + acrossIndex;
      const alongCount = horizontal ? columns : rows;
      const acrossCount = horizontal ? rows : columns;
      if (!together) {
        for (let line = lowerBound(across, track - LANE + 1); line < acrossCount && across[line]! < track + LANE - 1; line += 1) {
          for (let index = Math.max(0, lowerBound(along, low) - 1); index + 1 < alongCount && along[index]! < high; index += 1) {
            const shared = Math.min(high, along[index + 1]!) - Math.max(low, along[index]!);
            if (shared > 0) {
              stepAlong[cellOf(index, line)]! += shared * SHARED_FACTOR;
            }
          }
        }
        const before = lowerBound(across, track) - 1;
        if (before >= 0 && before + 1 < acrossCount) {
          for (let index = lowerBound(along, low); index < alongCount && along[index]! <= high; index += 1) {
            stepAcross[cellOf(index, before)]! += CROSSING_COST;
          }
        }
      }
    }
  }
}
