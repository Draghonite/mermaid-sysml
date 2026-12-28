import { describe, expect, it } from 'vitest';
import { EdgeRouter, type Bounds, type Point, type RouteRequest } from '../src/edgeRouter.js';

const crosses = (path: Point[], rect: Bounds): boolean =>
  path.slice(1).some((to, index) => {
    const from = path[index] ?? to;
    return (
      Math.max(from.x, to.x) >= rect.x &&
      Math.min(from.x, to.x) <= rect.x + rect.width &&
      Math.max(from.y, to.y) >= rect.y &&
      Math.min(from.y, to.y) <= rect.y + rect.height
    );
  });

const upper: Bounds = { x: 100, y: 0, width: 100, height: 60 };
const lower: Bounds = { x: 100, y: 300, width: 100, height: 60 };
const label: Bounds = { x: 120, y: 160, width: 60, height: 12 };
const request: RouteRequest = {
  source: { bounds: upper },
  target: { bounds: lower },
  obstacles: [],
  region: { x: -100, y: -100, width: 500, height: 600 },
};

describe('EdgeRouter with labels', () => {
  it('runs a vertical connector straight through when no label is given', () => {
    const path = new EdgeRouter().route(request);
    expect(path).toHaveLength(2);
    expect(crosses(path, label)).toBe(true);
  });

  it('takes a vertical connector around a label without touching it', () => {
    const path = new EdgeRouter().route({ ...request, labels: [label] });
    expect(crosses(path, label)).toBe(false);
    expect(path[0]?.y).toBe(60);
    expect(path[path.length - 1]?.y).toBe(300);
  });

  it('lets a connector pass between labels that are closer than the clearance of a block', () => {
    const labels = [
      { x: 40, y: 160, width: 104, height: 12 },
      { x: 156, y: 160, width: 104, height: 12 },
    ];
    const path = new EdgeRouter().route({ ...request, labels });
    expect(path).toEqual([
      { x: 150, y: 60 },
      { x: 150, y: 300 },
    ]);
  });

  it('crosses a label before it crosses a block when no clear path exists', () => {
    const block: Bounds = { x: 120, y: 200, width: 60, height: 40 };
    const wall: Bounds = { x: -400, y: 160, width: 1200, height: 12 };
    const path = new EdgeRouter().route({ ...request, obstacles: [block], labels: [wall] });
    expect(crosses(path, wall)).toBe(true);
    expect(crosses(path, block)).toBe(false);
  });
});
