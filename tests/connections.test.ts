/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { setPreviewScope, type PreviewScope } from '../src/previewView.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

function parse(source: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\n${source}`, db);
  return db;
}

async function draw(source: string, scope: PreviewScope = { kind: 'all' }) {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  prototype.getBBox ??= () => ({ x: 0, y: 0, width: 320, height: 240 }) as DOMRect;
  setPreviewScope(scope);
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'connections';
  document.body.append(host);
  try {
    await renderer.draw(source, host.id, '11.0.0', { db: parse(source) });
    const paths = [...host.querySelectorAll('.sysml-edge-connect')];
    return {
      lines: paths.map((path) => path.getAttribute('d') ?? ''),
      markers: paths.filter((path) => path.hasAttribute('marker-end')).length,
      dots: [...host.querySelectorAll('.sysml-dependency-dot')].map((dot) => `M${dot.getAttribute('cx')},${dot.getAttribute('cy')}`),
      labels: [...host.querySelectorAll('.sysml-edge-label')].map((label) => label.textContent),
      unresolved: host.querySelectorAll('.sysml-unresolved').length,
      frames: [...host.querySelectorAll('.sysml-block')].map((block) => {
        const [x = 0, y = 0] = (block.getAttribute('transform') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
        const frame = block.querySelector('.sysml-block-frame');
        return {
          name: block.querySelector('.sysml-usage-name, .sysml-block-name')?.textContent ?? '',
          x,
          y,
          right: x + Number(frame?.getAttribute('width')),
          bottom: y + Number(frame?.getAttribute('height')),
        };
      }),
    };
  } finally {
    host.remove();
  }
}

describe('connections between parts', () => {
  afterEach(() => setPreviewScope({ kind: 'all' }));

  it('draws plain labeled lines between parts of a package', async () => {
    const drawn = await draw(`package P {
      part def Link;
      part a { part inner; } part b;
      connect a to b;
      connection grip : Link connect a.inner to P::b;
    }`);
    expect(drawn.lines).toHaveLength(2);
    expect(drawn.markers).toBe(0);
    expect(drawn.labels).toContain('grip : Link');
  });

  it('ends on the closest drawn part when the named feature is not drawn', async () => {
    const drawn = await draw(`
      part def Wheel { part rim; port axle; }
      part car { part left : Wheel; part hub; connect left.rim to hub; connect left.rim to left.axle; }
      part spare : Wheel; part jack { port foot; }
      connect spare.rim to jack.foot;
    `);
    expect(drawn.lines).toHaveLength(3);
  });

  it('draws no line from a part to itself or to its own content', async () => {
    const source = 'part a { part b { part c; } connect b to b.c; connect b.x to b.y; } connect a to a.b;';
    expect((await draw(source)).lines).toHaveLength(0);
  });

  it('keeps every end of an n-ary connection', () => {
    const db = parse('package P { part a; part b; part c; connect (a, b, c); part d { part e; part f; part g; connect (e, f, g); } }');
    expect(db.getConnections()).toEqual([{ source: 'a', target: 'b', furtherEnds: ['c'], packageName: 'P' }]);
    expect(db.getRootPartUsages()[3]?.connections).toEqual([{ source: 'e', target: 'f', furtherEnds: ['g'] }]);
  });

  it.each([
    ['in a package', 'package P { part a; part b; part c; connection tri : Link connect (a, b, c); } part def Link;'],
    ['in a part', 'package P { part d { part a; part b; part c; connection tri : Link connect (a, b, c); } } part def Link;'],
  ])('joins an n-ary connection %s at one labeled dot', async (_where, source) => {
    for (const scope of [{ kind: 'all' }, { kind: 'package', name: 'P' }, { kind: 'standard', view: 'iv' }] as PreviewScope[]) {
      const drawn = await draw(source, scope);
      expect(drawn.dots).toHaveLength(1);
      expect(drawn.lines).toHaveLength(3);
      expect(drawn.lines.every((line) => line.startsWith(`${drawn.dots[0]} `))).toBe(true);
      expect(drawn.markers).toBe(0);
      expect(drawn.labels).toContain('tri : Link');
    }
  });

  it('marks a missing third end as unresolved', async () => {
    expect((await draw('part a; part b; connect (a, b, gone);')).unresolved).toBe(1);
  });

  it('does not tie the parts of a definition to package parts of the same name', async () => {
    const drawn = await draw('part def Car { part a; part b; part c; connect a to b; connect (a, b, c); } part a; part b; part c;');
    expect(drawn.lines).toHaveLength(0);
    expect(drawn.dots).toHaveLength(0);
  });

  it('stops at the frame of a nested part that was moved after routing', async () => {
    const drawn = await draw(`part rig {
      part a; part b; part c { part d; part e; }
      connection tri : Link connect (a, b, c.d);
      connect (a, b, c);
    } part def Link;`);
    const d = drawn.frames.find((frame) => frame.name === 'd');
    expect(d).toBeDefined();
    const inside = drawn.lines.flatMap((line) => {
      const numbers = (line.match(/-?[\d.]+/g) ?? []).map(Number);
      return numbers.flatMap((x, index) => (index % 2 === 0 ? [{ x, y: numbers[index + 1] ?? 0 }] : []));
    }).filter(({ x, y }) => d && x > d.x + 1 && x < d.right - 1 && y > d.y + 1 && y < d.bottom - 1);
    expect(inside).toEqual([]);
  });

  it('draws the reference model', async () => {
    const drawn = await draw(readFileSync(join(process.cwd(), 'dev/models/connection.sysml'), 'utf8'));
    expect(drawn.lines).toHaveLength(5);
    expect(drawn.dots).toHaveLength(1);
  });
});
