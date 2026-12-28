/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { setPreviewScope } from '../src/previewView.js';
import { styles } from '../src/styles.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

const KINDS = ['perform', 'frame', 'assume', 'require'] as const;

function parse(source: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\n${source}`, db);
  return db;
}

function references(source: string): string[] {
  return parse(source).getUsageReferences().map(({ kind, source: from, target }) => `${from} ${kind} ${target}`);
}

interface Frame {
  name: string;
  x: number;
  y: number;
  right: number;
  bottom: number;
}

function frameAt(frames: Frame[], x: number, y: number): string | undefined {
  return frames
    .filter((frame) => x >= frame.x - 2 && x <= frame.right + 2 && y >= frame.y - 2 && y <= frame.bottom + 2)
    .sort((a, b) => (a.right - a.x) * (a.bottom - a.y) - (b.right - b.x) * (b.bottom - b.y))[0]?.name;
}

async function draw(source: string) {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  prototype.getBBox ??= () => ({ x: 0, y: 0, width: 320, height: 240 }) as DOMRect;
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'references';
  document.body.append(host);
  try {
    await renderer.draw(source, host.id, '11.0.0', { db: parse(source) });
    const frames = [...host.querySelectorAll('.sysml-block')].map((block): Frame => {
      const [x = 0, y = 0] = (block.getAttribute('transform') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
      const frame = block.querySelector('.sysml-block-frame');
      const left = x + Number(frame?.getAttribute('x') ?? 0);
      const top = y + Number(frame?.getAttribute('y') ?? 0);
      return {
        name: block.querySelector('.sysml-usage-name, .sysml-block-name')?.textContent ?? '',
        x: left,
        y: top,
        right: left + Number(frame?.getAttribute('width')),
        bottom: top + Number(frame?.getAttribute('height')),
      };
    });
    return {
      edges: KINDS.flatMap((kind) =>
        [...host.querySelectorAll(`.sysml-edge-${kind}`)].map((path) => {
          const at = (path.getAttribute('d') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
          const markerId = /url\(#(.+)\)/.exec(path.getAttribute('marker-end') ?? '')?.[1];
          return {
            kind,
            classes: path.getAttribute('class'),
            dash: path.getAttribute('stroke-dasharray'),
            start: path.getAttribute('marker-start'),
            head: host.querySelector(`[id="${markerId}"] path`),
            from: frameAt(frames, at[0] ?? NaN, at[1] ?? NaN),
            to: frameAt(frames, at.at(-2) ?? NaN, at.at(-1) ?? NaN),
          };
        }),
      ),
      labels: [...host.querySelectorAll('.sysml-edge-label')].map((label) => label.textContent),
      unresolved: [...host.querySelectorAll('.sysml-unresolved')].length,
    };
  } finally {
    host.remove();
  }
}

const drawnPairs = async (source: string) => (await draw(source)).edges.map(({ kind, from, to }) => `${from} ${kind} ${to}`);

describe('perform, frame, assume, and require edges', () => {
  afterEach(() => setPreviewScope({ kind: 'all' }));

  it.each([
    ['perform', 'part doer { perform goal; } action goal;'],
    ['perform', 'part def doer { perform goal; } action goal;'],
    ['frame', 'requirement doer { frame goal; } concern goal;'],
    ['frame', 'requirement def doer { frame goal; } concern goal;'],
    ['frame', 'viewpoint doer { frame goal; } concern goal;'],
    ['frame', 'viewpoint def doer { frame goal; } concern goal;'],
    ['assume', 'requirement doer { assume goal; } constraint goal;'],
    ['assume', 'requirement def doer { assume goal; } constraint goal;'],
    ['require', 'requirement doer { require goal; } constraint goal;'],
    ['require', 'requirement def doer { require goal; } requirement goal;'],
    ['require', 'viewpoint doer { require goal; } requirement goal;'],
  ])('draws «%s» as a solid open arrow to the named element: %s', async (kind, source) => {
    const { edges, labels, unresolved } = await draw(`package P { ${source} }`);
    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({ kind, from: 'doer', to: 'goal', dash: null, start: null, classes: `sysml-edge sysml-edge-${kind}` });
    expect(edges[0]?.head?.getAttribute('class')).toBe('sysml-arrowhead');
    expect(edges[0]?.head?.getAttribute('d')).not.toContain('Z');
    expect(labels).toEqual([`«${kind}»`]);
    expect(unresolved).toBe(0);
  });

  it('has a solid base line and an unfilled arrowhead in the stylesheet', () => {
    const rules = [...styles({}).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = '', body = '']) => ({
      selectors: selector.split(',').map((part) => part.trim()),
      body,
    }));
    const bodyOf = (name: string) => rules.filter((rule) => rule.selectors.includes(name)).map((rule) => rule.body).join('');
    for (const name of ['.sysml-edge', ...KINDS.map((kind) => `.sysml-edge-${kind}`)]) {
      expect(bodyOf(name)).not.toContain('stroke-dasharray');
    }
    expect(bodyOf('.sysml-arrowhead')).toMatch(/fill:\s*none/);
  });

  it('keeps every reference of one requirement', () => {
    expect(references('requirement r { frame a; frame P::b; assume c; require d; require \'e f\'; }')).toEqual([
      'r frame a',
      'r frame P::b',
      'r assume c',
      'r require d',
      'r require e f',
    ]);
  });

  it('records no reference for a usage declared in place', () => {
    expect(references(`
      part p { perform action act; }
      requirement r { frame concern c; assume constraint a { 1 < 2 } require constraint b { 1 < 2 } }
    `)).toEqual([]);
  });

  it('records only the sources the notation allows', () => {
    const body = '{ frame a; assume b; require c; }';
    expect(references(`concern k ${body} concern def K ${body} viewpoint v ${body} viewpoint def V ${body}`).sort()).toEqual([
      'K require c',
      'V frame a',
      'V require c',
      'k require c',
      'v frame a',
      'v require c',
    ]);
  });

  it('starts at a nested part and skips a name two nested parts share', async () => {
    expect(await drawnPairs('part car { part motor { perform spin; } } action spin;')).toEqual(['motor perform spin']);
    expect(await drawnPairs('part a { part x { perform spin; } } part b { part x; } action spin;')).toEqual([]);
  });

  it('leaves a performed step to its swimlane', async () => {
    const drawn = await draw('part cook { perform Toast.lower; } action def Toast { action lower; action raise; first lower then raise; }');
    expect(drawn.edges).toEqual([]);
    expect(drawn.unresolved).toBe(0);
  });

  it('points at an unresolved box when the model lacks the name', async () => {
    const drawn = await draw('viewpoint v { frame gone; } requirement r { frame gone; }');
    expect(drawn.unresolved).toBe(1);
    expect(drawn.edges.map(({ to }) => to)).toEqual(['gone', 'gone']);
  });

  it('draws a constraint definition that a requirement names', async () => {
    const drawn = await draw('constraint def Limit; requirement r { require Limit; }');
    expect(drawn.unresolved).toBe(0);
    expect(drawn.edges).toHaveLength(1);
  });

  it('draws the reference model', async () => {
    expect((await drawnPairs(readFileSync(join(process.cwd(), 'dev/models/usage-references.sysml'), 'utf8'))).sort()).toEqual([
      'Cleaner perform clearCrumbs',
      'breakfast frame evenBrowning',
      'breakfast frame safeTouch',
      'cook perform toastBread',
      'coolSurface assume mainsPower',
      'coolSurface frame safeTouch',
      'coolSurface require crumbTray',
      'coolSurface require surfaceLimit',
    ]);
  });
});
