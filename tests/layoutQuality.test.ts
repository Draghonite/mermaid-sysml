/**
 * @vitest-environment happy-dom
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { EdgeRouter, type Bounds, type Point } from '../src/edgeRouter.js';
import { setPreviewTopPackage } from '../src/detailOptions.js';
import { bestPacking, packBlocks, type Link } from '../src/packageLayout.js';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

interface Frame extends Bounds {
  name: string;
  swimlane: boolean;
}

function boundsOf(element: Element, rect: Element): Bounds {
  const match = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(element.getAttribute('transform') ?? '');
  return {
    x: Number(match?.[1] ?? 0) + Number(rect.getAttribute('x') ?? 0),
    y: Number(match?.[2] ?? 0) + Number(rect.getAttribute('y') ?? 0),
    width: Number(rect.getAttribute('width') ?? 0),
    height: Number(rect.getAttribute('height') ?? 0),
  };
}

async function draw(source: string): Promise<{ frames: Frame[]; packages: (Bounds & { name: string })[]; paths: Point[][] }> {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  prototype.getBBox ??= () => ({ x: 0, y: 0, width: 320, height: 240 }) as DOMRect;
  const text = `sysml-beta\n${source}`;
  const db = new SysmlDB();
  parseSysml(text, db);
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'layout-quality';
  document.body.append(host);
  try {
    await renderer.draw(text, host.id, '12.0.0', { db } as never);
    const frames = [...host.querySelectorAll('.sysml-block')].flatMap((block) => {
      const rect = block.querySelector('.sysml-block-frame');
      const name = block.querySelector('.sysml-usage-name, .sysml-block-name')?.textContent ?? '';
      return rect
        ? [{ name, swimlane: rect.classList.contains('sysml-swimlane'), ...boundsOf(block, rect) }]
        : [];
    });
    const packages = [...host.querySelectorAll('.sysml-package')].map((group) => ({
      name: group.querySelector('.sysml-package-name')?.textContent ?? '',
      ...boundsOf(group, group.querySelector('.sysml-package-body')!),
    }));
    const paths = [...host.querySelectorAll('path.sysml-edge')].map((path) => corners(path.getAttribute('d') ?? ''));
    return { frames, packages, paths };
  } finally {
    host.remove();
  }
}

/** Corner points of a path, ignoring the rounding applied at each bend. */
function corners(d: string): Point[] {
  const points: Point[] = [];
  for (const [, args] of d.matchAll(/[MLQ]([^MLQ]*)/g)) {
    const [x = 0, y = 0] = (args ?? '').trim().split(/[\s,]+/).map(Number);
    points.push({ x, y });
  }
  return points;
}

const holds = (outer: Bounds, inner: Bounds): boolean =>
  outer.x <= inner.x + 1 &&
  outer.y <= inner.y + 1 &&
  outer.x + outer.width >= inner.x + inner.width - 1 &&
  outer.y + outer.height >= inner.y + inner.height - 1;

function overlaps<T extends Bounds>(rects: T[], label: (rect: T) => string): string[] {
  return rects.flatMap((a, index) =>
    rects.slice(index + 1).flatMap((b) => {
      const crossing =
        a.x + a.width > b.x + 1 && b.x + b.width > a.x + 1 && a.y + a.height > b.y + 1 && b.y + b.height > a.y + 1;
      return crossing && !holds(a, b) && !holds(b, a) ? [`${label(a)} <> ${label(b)}`] : [];
    }),
  );
}

/** Frames a path passes through without starting or ending on them or inside them. */
function crossed(path: Point[], frames: Frame[]): string[] {
  const near = (point: Point | undefined, rect: Bounds): boolean =>
    Boolean(point) &&
    point!.x >= rect.x - 16 &&
    point!.x <= rect.x + rect.width + 16 &&
    point!.y >= rect.y - 16 &&
    point!.y <= rect.y + rect.height + 16;
  return frames
    .filter((rect) => !near(path[0], rect) && !near(path[path.length - 1], rect))
    .filter((rect) =>
      path.some((to, index) => {
        const from = path[index - 1];
        return (
          from !== undefined &&
          Math.max(from.x, to.x) > rect.x + 1 &&
          Math.min(from.x, to.x) < rect.x + rect.width - 1 &&
          Math.max(from.y, to.y) > rect.y + 1 &&
          Math.min(from.y, to.y) < rect.y + rect.height - 1
        );
      }),
    )
    .map((rect) => rect.name);
}

/** Nested packages, cross-package edges, a cyclic state machine with an isolated state, and swimlanes. */
const SYSTEM = `
package Monitor {
  package Structure {
    private import Behavior::*;
    part def Radio;
    part def Powered;
    part def Node :> Radio { attribute frequency : Real; }
    part def Sensor :> Node, Powered {
      attribute threshold : Real;
      attribute interval : Real;
      exhibit state sensorStates {
        entry; then pairing;
        state pairing;
        state unpaired;
        state sleeping;
        state alerting;
        state shutdown;
        transition paired first pairing accept Paired then sleeping;
        transition expired first pairing accept Expired then unpaired;
        transition retry first unpaired accept Inserted then pairing;
        transition motion first sleeping accept Motion then alerting;
        transition sent first alerting accept Sent then sleeping;
      }
      perform Behavior::raiseAlert.detect;
      perform Behavior::raiseAlert.transmit;
    }
    part def Station :> Node { perform Behavior::raiseAlert.receive; }
    part def App;
    connection def AlertPath { end part rod : Sensor; end part base : Station; end part app : App; }
  }
  package Behavior {
    attribute def Motion;
    attribute def Sent;
    action raiseAlert {
      action detect;
      action transmit;
      action receive;
      first detect then transmit;
      first transmit then receive;
    }
  }
  package Views {
    private import Structure::*;
    view stateView { expose Structure::Sensor::sensorStates::**; }
  }
  package Designs {
    private import Structure::*;
    part def SensorB :> Sensor { attribute :>> threshold = 0.5; }
    part def StationB :> Station;
  }
}
`;

describe('layout quality', () => {
  it('keeps frames apart and connectors off other blocks across packages', async () => {
    const { frames, packages, paths } = await draw(SYSTEM);
    expect(frames.length).toBeGreaterThan(15);
    expect(overlaps(frames, (frame) => frame.name)).toEqual([]);
    expect(overlaps(packages, (pkg) => pkg.name)).toEqual([]);
    expect(paths.flatMap((path) => crossed(path, frames))).toEqual([]);
    for (const frame of frames) {
      expect(packages.some((pkg) => holds(pkg, frame)), frame.name).toBe(true);
    }
  });

  it('gives swimlanes shared edges inside their action', async () => {
    const { frames } = await draw(SYSTEM);
    const lanes = frames.filter((frame) => frame.swimlane).sort((left, right) => left.x - right.x);
    const owner = frames.find((frame) => frame.name === 'raiseAlert');
    expect(lanes).toHaveLength(2);
    expect(lanes[0]!.y).toBe(lanes[1]!.y);
    expect(lanes[0]!.height).toBe(lanes[1]!.height);
    expect(lanes[0]!.x + lanes[0]!.width).toBeCloseTo(lanes[1]!.x);
    expect(lanes.every((lane) => holds(owner!, lane))).toBe(true);
  });

  it('keeps a compound at least as wide as its title', async () => {
    const { frames } = await draw(`
      part def Leaf;
      part def AssemblyDefinitionWithAVeryLongDescriptiveName;
      part assemblyUsageWithAVeryLongName : AssemblyDefinitionWithAVeryLongDescriptiveName { part a : Leaf; }
    `);
    const assembly = frames.find((frame) => frame.name.startsWith('assemblyUsage'));
    expect(assembly!.width).toBeGreaterThan(assembly!.name.length * 6);
  });

  const models = readdirSync(join(process.cwd(), 'dev/models'))
    // Invalid SysML: its `if ... then` does not directly follow the decide, and it names a state `analysis`.
    .filter((name) => name.endsWith('.sysml') && name !== 'rover-system.sysml');
  it.each(models)('draws %s without collisions', async (name) => {
    const { frames, paths } = await draw(readFileSync(join(process.cwd(), 'dev/models', name), 'utf8'));
    expect(overlaps(frames, (frame) => frame.name)).toEqual([]);
    expect(paths.flatMap((path) => crossed(path, frames))).toEqual([]);
  });
});

describe('top package option', () => {
  afterEach(() => setPreviewTopPackage(true));

  it('drops a wrapping package and keeps everything inside it', async () => {
    const shown = await draw(SYSTEM);
    setPreviewTopPackage(false);
    const hidden = await draw(SYSTEM);
    expect(shown.packages.map((pkg) => pkg.name)).toContain('Monitor');
    expect(hidden.packages.map((pkg) => pkg.name).sort()).toEqual(['Behavior', 'Designs', 'Structure', 'Views']);
    expect(hidden.frames.map((frame) => frame.name).sort()).toEqual(shown.frames.map((frame) => frame.name).sort());
    expect(hidden.paths).toHaveLength(shown.paths.length);
    expect(overlaps(hidden.frames, (frame) => frame.name)).toEqual([]);
    expect(hidden.paths.flatMap((path) => crossed(path, hidden.frames))).toEqual([]);
  });

  it('drops the only package but keeps a sibling that holds its members directly', async () => {
    setPreviewTopPackage(false);
    const only = await draw('package Solo { part def A; part a : A; }');
    expect(only.packages).toEqual([]);
    expect(only.frames).toHaveLength(2);
    const siblings = await draw('package Wrap { package Inner { part def A; } part def B; } package Beside { part def C; }');
    expect(siblings.packages.map((pkg) => pkg.name).sort()).toEqual(['Beside', 'Inner']);
    expect(siblings.frames).toHaveLength(3);
  });

  it('draws each flow of an unpackaged action once', async () => {
    setPreviewTopPackage(false);
    const model = readFileSync(join(process.cwd(), 'dev/models/feature-flow.sysml'), 'utf8');
    const hidden = await draw(model);
    setPreviewTopPackage(true);
    expect(hidden.paths).toHaveLength((await draw(model)).paths.length);
  });
});

describe('edge router', () => {
  const box = (x: number, y: number, width = 100, height = 60): Bounds => ({ x, y, width, height });
  const region = box(-200, -200, 1000, 1000);

  it('goes around an obstacle with orthogonal segments', () => {
    const wall = box(150, -100, 40, 300);
    const path = new EdgeRouter().route({ source: { bounds: box(0, 0) }, target: { bounds: box(300, 0) }, obstacles: [wall], region });
    path.slice(1).forEach((to, index) => {
      const from = path[index]!;
      expect(Math.min(Math.abs(from.x - to.x), Math.abs(from.y - to.y))).toBeLessThan(0.5);
    });
    expect(crossed(path, [{ ...wall, name: 'wall', swimlane: false }])).toEqual([]);
  });

  it('separates parallel connectors and lets a shared trunk overlap', () => {
    const request = { source: { bounds: box(0, 0) }, target: { bounds: box(300, 0) }, obstacles: [], region };
    const apart = new EdgeRouter();
    expect(apart.route(request)).not.toEqual(apart.route(request));
    const together = new EdgeRouter();
    expect(together.route({ ...request, trunk: 't' })).toEqual(together.route({ ...request, trunk: 't' }));
  });

  it('starts at a port and reaches an enclosing frame from inside', () => {
    const outer = box(-100, -100, 500, 500);
    const port = { x: 100, y: 30 };
    const path = new EdgeRouter().route({
      source: { bounds: box(0, 0), anchor: { point: port, side: 'e' } },
      target: { bounds: outer, tab: 96 },
      obstacles: [],
      region: outer,
    });
    expect(path[0]).toEqual(port);
    expect(path.every((point) => point.x >= outer.x && point.x <= outer.x + outer.width)).toBe(true);
  });

  it('still connects ends that are walled in', () => {
    const path = new EdgeRouter().route({
      source: { bounds: box(0, 0) },
      target: { bounds: box(300, 200) },
      obstacles: [box(-60, -60, 220, 180)],
      region: box(-50, -50, 600, 400),
    });
    expect(path[0]).toEqual({ x: 50, y: 30 });
    expect(path[path.length - 1]).toEqual({ x: 350, y: 230 });
  });
});

describe('block packing', () => {
  it('fills rows up to the limit and leaves the gap between blocks', () => {
    const sizes = [
      { width: 300, height: 200 },
      { width: 100, height: 80 },
      { width: 100, height: 80 },
      { width: 420, height: 50 },
    ];
    const { spots, width } = packBlocks(sizes, 420, 20);
    const rects = spots.map((spot, index) => ({ ...spot, ...sizes[index]! }));
    expect(width).toBeLessThanOrEqual(420);
    expect(overlaps(rects.map((rect) => ({ ...rect, width: rect.width + 18, height: rect.height + 18 })), (rect) => `${rect.x}`)).toEqual([]);
    expect(spots[2]).toEqual({ x: 320, y: 100 });
  });

  it('keeps the gap beside a taller neighbor closed to later blocks', () => {
    const sizes = [
      { width: 100, height: 100 },
      { width: 100, height: 200 },
      { width: 110, height: 40 },
      { width: 125, height: 40 },
    ];
    const { spots } = packBlocks(sizes, 300, 20);
    const rects = spots.map((spot, index) => ({ ...spot, ...sizes[index]! }));
    expect(overlaps(rects.map((rect) => ({ ...rect, width: rect.width + 18, height: rect.height + 18 })), (rect) => `${rect.x}`)).toEqual([]);
  });
});

describe('connector-aware packing', () => {
  const GAP = 20;
  const blocks = Array.from({ length: 12 }, (_, index) => ({ width: 200, height: 210 - index * 10 }));
  const link = (from: number, to: number): Link => ({
    from: { block: from, x: 100, y: 50 },
    to: { block: to, x: 100, y: 50 },
  });
  const links = [link(0, 11), link(1, 10), link(0, 9)];
  const lengthOf = (spots: Point[]): number =>
    links.reduce((total, { from, to }) => {
      const start = spots[from.block]!;
      const end = spots[to.block]!;
      return total + Math.abs(start.x - end.x) + Math.abs(start.y - end.y);
    }, 0);

  it('places connected blocks closer together than the height order does', () => {
    const apart = lengthOf(bestPacking(blocks, GAP).spots);
    const together = lengthOf(bestPacking(blocks, GAP, links).spots);
    expect(together).toBeLessThan(apart * 0.75);
  });

  it('keeps the height order when no connector joins two blocks', () => {
    const packing = bestPacking(blocks, GAP);
    expect(bestPacking(blocks, GAP, [])).toEqual(packing);
    expect(packBlocks(blocks, packing.width, GAP).spots).toEqual(packing.spots);
  });

  it('leaves the gap between blocks in every order it picks', () => {
    const { spots } = bestPacking(blocks, GAP, links);
    const rects = spots.map((spot, index) => ({
      ...spot,
      width: blocks[index]!.width + GAP - 2,
      height: blocks[index]!.height + GAP - 2,
    }));
    expect(spots).toHaveLength(blocks.length);
    expect(overlaps(rects, (rect) => `${rect.x},${rect.y}`)).toEqual([]);
  });

  it('stops looking for a better order when the search limit is used up', () => {
    const limited = bestPacking(blocks, GAP, links, 0);
    expect(packBlocks(blocks, limited.width, GAP).spots).toEqual(limited.spots);
    expect(limited.spots).not.toEqual(bestPacking(blocks, GAP, links).spots);
  });
});
