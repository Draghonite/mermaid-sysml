/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { styles } from '../src/styles.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

type Point = { x: number; y: number };

const dashedClasses = new Set(
  [...styles().matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /stroke-dasharray:\s*(?!none)/.test(body ?? ''))
    .flatMap(([, selectors]) => (selectors ?? '').split(','))
    .map((selector) => selector.trim().replace(/^\./, '')),
);

async function draw(body: string, check: (host: SVGSVGElement) => void): Promise<void> {
  const source = `sysml-beta\npackage Notation {\n${body}\n}`;
  const db = new SysmlDB();
  parseSysml(source, db);
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'notation';
  document.body.append(host);
  try {
    await renderer.draw(source, host.id, '11.0.0', { db } as never);
    check(host);
  } finally {
    host.remove();
  }
}

function edgesOf(host: SVGSVGElement, kind: string): SVGPathElement[] {
  return [...host.querySelectorAll<SVGPathElement>('path.sysml-edge')].filter((edge) =>
    edge.classList.contains(`sysml-edge-${kind}`),
  );
}

function onlyEdge(host: SVGSVGElement, kind: string): SVGPathElement {
  const edges = edgesOf(host, kind);
  expect(edges).toHaveLength(1);
  return edges[0] as SVGPathElement;
}

function lineOf(edge: Element): 'dashed' | 'solid' {
  return [...edge.classList].some((name) => dashedClasses.has(name)) ? 'dashed' : 'solid';
}

function headOf(host: SVGSVGElement, edge: Element): string | undefined {
  const id = /url\(#(.+)\)/.exec(edge.getAttribute('marker-end') ?? '')?.[1];
  return id ? host.querySelector(`[id="${id}"] path`)?.getAttribute('class') ?? undefined : undefined;
}

function pointsOf(edge: Element): Point[] {
  const numbers = (edge.getAttribute('d') ?? '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  return numbers.flatMap((x, index) => (index % 2 === 0 ? [{ x, y: numbers[index + 1] ?? 0 }] : []));
}

function polygonPoints(polygon: Element | null): Point[] {
  return (polygon?.getAttribute('points') ?? '').split(' ').map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return { x: x ?? 0, y: y ?? 0 };
  });
}

function distanceToBlock(host: SVGSVGElement, name: string, point: Point | undefined): number {
  const block = [...host.querySelectorAll('.sysml-block')].find((candidate) =>
    [...candidate.querySelectorAll('.sysml-block-name, .sysml-usage-name')].some((title) => title.textContent === name),
  );
  const [x = 0, y = 0] = (block?.getAttribute('transform') ?? '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const frame = block?.querySelector('.sysml-block-frame');
  const left = x + Number(frame?.getAttribute('x') ?? 0);
  const top = y + Number(frame?.getAttribute('y') ?? 0);
  const right = left + Number(frame?.getAttribute('width'));
  const bottom = top + Number(frame?.getAttribute('height'));
  if (!block || !point) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.hypot(Math.max(left - point.x, 0, point.x - right), Math.max(top - point.y, 0, point.y - bottom));
}

const OPEN = 'sysml-arrowhead';
const FILLED = 'sysml-arrowhead-filled';
const NOTCHED = 'sysml-arrowhead-message';
const ACTION_STEPS = 'action def D { action a; action b; first start then a; first a then b; first b then done; }';

describe('relationship notation (8.2.3)', () => {
  it.each([
    ['satisfy', 'solid', OPEN, 'requirement r1; part p; satisfy r1 by p;'],
    ['verify', 'solid', OPEN, 'requirement r1; verification v { objective { verify r1; } }'],
    ['include', 'solid', OPEN, 'use case u1; use case u2 { include use case u1; }'],
    ['assert', 'solid', OPEN, 'constraint def Limit; part def P { assert constraint withinLimit : Limit; }'],
    ['allocate', 'solid', OPEN, 'part a; part b; allocate a to b;'],
    ['dependency', 'dashed', OPEN, 'part a; part b; dependency from a to b;'],
    ['expose', 'dashed', OPEN, 'part p; view v { expose p; }'],
    ['transition', 'solid', OPEN, 'state def S { state a; state b; transition first a accept go then b; }'],
    ['flow', 'solid', FILLED, 'part a; part b; flow f from a to b;'],
    ['succession-flow', 'dashed', FILLED, 'part a; part b; succession flow f from a to b;'],
    ['message', 'solid', NOTCHED, 'part a; part b; message m from a to b;'],
  ])('draws %s as a %s line with a %s head', async (kind, line, head, body) => {
    await draw(body, (host) => {
      const edge = onlyEdge(host, kind);
      expect(lineOf(edge)).toBe(line);
      expect(headOf(host, edge)).toBe(head);
    });
  });

  it('dashes action successions and keeps state transitions solid', async () => {
    await draw(
      `${ACTION_STEPS} state def S { state x; state y; transition first x accept go then y; }`,
      (host) => {
        const successions = edgesOf(host, 'succession');
        const transitions = edgesOf(host, 'transition');
        expect(successions).toHaveLength(3);
        expect(transitions).toHaveLength(1);
        for (const succession of successions) {
          expect(lineOf(succession)).toBe('dashed');
          expect(succession.classList.contains('sysml-edge-transition')).toBe(false);
        }
        for (const transition of transitions) {
          expect(lineOf(transition)).toBe('solid');
          expect(transition.classList.contains('sysml-edge-succession')).toBe(false);
        }
        for (const edge of [...successions, ...transitions]) {
          expect(headOf(host, edge)).toBe(OPEN);
        }
      },
    );
  });

  it('gives each arrowhead its own shape and fill', async () => {
    await draw('part a; part b; message m from a to b;', (host) => {
      const outline = (name: string) => host.querySelector(`marker path.${name}`)?.getAttribute('d') ?? '';
      expect(outline(OPEN)).not.toMatch(/Z$/);
      expect(outline(FILLED)).toMatch(/^M0,0 L10,5 L0,10 Z$/);
      expect(outline(NOTCHED).match(/L/g)).toHaveLength(3);
    });
    const rule = (name: string) => new RegExp(`\\.${name} \\{([^}]*)\\}`).exec(styles())?.[1] ?? '';
    expect(rule(OPEN)).toContain('fill: none');
    expect(rule(FILLED)).toContain('fill: #64748b');
    expect(rule(NOTCHED)).toContain('fill: #ffffff');
    expect(rule(NOTCHED)).toContain('stroke: #64748b');
  });

  it('labels an include arrow «include»', async () => {
    await draw('use case u1; use case u2 { include use case u1; }', (host) => {
      const labels = [...host.querySelectorAll('.sysml-edge-label')].map((label) => label.textContent);
      expect(labels).toEqual(['«include»']);
    });
  });

  it('points expose from the view to the element', async () => {
    await draw('part tray; view v { expose tray; }', (host) => {
      const points = pointsOf(onlyEdge(host, 'expose'));
      expect(distanceToBlock(host, 'v', points[0])).toBeLessThan(2);
      expect(distanceToBlock(host, 'tray', points[points.length - 1])).toBeLessThan(2);
    });
  });

  it.each([
    ['subset', 'part a; part b subsets a;', 0],
    ['redefine', 'part a; part b redefines a;', 1],
  ])('draws %s as a hollow triangle on the general end', async (kind, body, bars) => {
    await draw(body, (host) => {
      const edge = onlyEdge(host, kind);
      expect(lineOf(edge)).toBe('solid');
      expect(edge.getAttribute('marker-end')).toBeNull();
      const triangles = host.querySelectorAll(`.sysml-${kind}-triangle`);
      expect(triangles).toHaveLength(1);
      const [tip, left, right] = polygonPoints(triangles[0] ?? null);
      expect(distanceToBlock(host, 'a', tip)).toBeLessThan(2);
      const drawnBars = host.querySelectorAll('.sysml-redefine-bar');
      expect(drawnBars).toHaveLength(bars);
      if (tip && left && right && drawnBars[0]) {
        const base = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
        const at = (name: string) => Number(drawnBars[0]?.getAttribute(name));
        const middle = { x: (at('x1') + at('x2')) / 2, y: (at('y1') + at('y2')) / 2 };
        expect(Math.hypot(middle.x - tip.x, middle.y - tip.y)).toBeGreaterThan(Math.hypot(base.x - tip.x, base.y - tip.y));
      }
    });
    expect(styles()).toMatch(new RegExp(`\\.sysml-${kind}-triangle[^{}]*\\{\\s*fill: #ffffff`));
  });

  it('draws done as a ringed dot and terminate as a crossed circle', async () => {
    await draw(ACTION_STEPS, (host) => {
      const done = host.querySelectorAll('.sysml-control-done');
      expect(done).toHaveLength(1);
      expect(done[0]?.querySelectorAll('circle')).toHaveLength(2);
      expect(done[0]?.querySelectorAll('line')).toHaveLength(0);
      expect(host.querySelectorAll('.sysml-control-terminate')).toHaveLength(0);
    });
    await draw('action def D { action a; terminate; }', (host) => {
      expect(host.querySelectorAll('.sysml-control-terminate line')).toHaveLength(2);
      expect(host.querySelectorAll('.sysml-control-done')).toHaveLength(0);
    });
  });

  it('dashes a sequence succession and draws a notched message', async () => {
    await draw(
      `occurrence toasting {
        part user { event occurrence press; event occurrence take; }
        part toaster { event occurrence start; }
        message m from user.press to toaster.start;
        succession first user.press then user.take;
      }`,
      (host) => {
        const message = onlyEdge(host, 'message');
        const succession = onlyEdge(host, 'succession');
        expect([lineOf(message), headOf(host, message)]).toEqual(['solid', NOTCHED]);
        expect([lineOf(succession), headOf(host, succession)]).toEqual(['dashed', OPEN]);
      },
    );
  });
});
