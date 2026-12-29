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
      ports: [...host.querySelectorAll('.sysml-port')].map((port) => {
        const [x = 0, y = 0] = (port.parentElement?.getAttribute('transform') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? [];
        return { x: x + Number(port.getAttribute('x')) + 6, y: y + Number(port.getAttribute('y')) + 6 };
      }),
      rows: [...host.querySelectorAll('.sysml-item')].map((row) => row.textContent),
      kinds: [...host.querySelectorAll('.sysml-edge')].map((edge) => edge.getAttribute('class') ?? ''),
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

  it.each([{ kind: 'all' }, { kind: 'package', name: 'P' }, { kind: 'standard', view: 'iv' }] as PreviewScope[])(
    'draws the connections of a definition inside its frame, not to package parts of the same name (%o)',
    async (scope) => {
      const drawn = await draw(
        `package P {
          part def Car { part a; part b; part c; part spare; connect a to b; connection tri : Link connect (a, b, c); }
          part a; part b; part c;
        } package Q { part def Link; }`,
        scope,
      );
      expect(drawn.lines).toHaveLength(4);
      expect(drawn.dots).toHaveLength(1);
      expect(drawn.labels).toContain('tri : Link');
      const car = drawn.frames.find((frame) => frame.name === 'Car');
      for (const line of drawn.lines) {
        const numbers = (line.match(/-?[\d.]+/g) ?? []).map(Number);
        numbers.forEach((value, index) => {
          const [low, high] = index % 2 === 0 ? [car?.x, car?.right] : [car?.y, car?.bottom];
          expect(value).toBeGreaterThanOrEqual(low ?? Infinity);
          expect(value).toBeLessThanOrEqual(high ?? -Infinity);
        });
      }
      expect(drawn.frames.filter((frame) => frame.name === 'a')).toHaveLength(2);
      expect(drawn.frames.filter((frame) => frame.name === 'spare')).toHaveLength(0);
      expect(drawn.rows).toEqual(['spare']);
    },
  );

  it('keeps same-named parts, flows, and bindings with the definition that declares them', () => {
    const db = parse(`
      part def Cpu { port bus; }
      part def First { part cpu : Cpu; part radio : Cpu; connect cpu.bus to radio.bus; }
      part def Second {
        part cpu : Cpu; part radio : Cpu;
        connect cpu.bus to radio.bus; flow cpu.bus to radio.bus; bind cpu.bus = radio.bus;
      }
    `);
    const [first, second] = db.getPartDefInteriors();
    expect(first?.children?.map((part) => [part.name, part.ports?.map((port) => port.name)])).toEqual([['cpu', ['bus']], ['radio', ['bus']]]);
    expect([first?.flows, first?.bindings]).toEqual([undefined, undefined]);
    expect(second?.flows).toHaveLength(1);
    expect(second?.bindings).toHaveLength(1);
  });

  it('draws a flow or binding between boxed parts once, in its own definition', async () => {
    const drawn = await draw(`
      part def Cpu { port bus; }
      part def First { part cpu : Cpu; part radio : Cpu; flow cpu.bus to radio.bus; bind cpu.bus = radio.bus; }
      part def Second {
        part cpu : Cpu; part radio : Cpu;
        connect cpu.bus to radio.bus; flow cpu.bus to radio.bus; bind cpu.bus = radio.bus;
      }
    `);
    expect(drawn.lines).toHaveLength(1);
    expect(drawn.kinds.filter((kind) => kind.includes('sysml-edge-flow'))).toHaveLength(1);
    expect(drawn.kinds.filter((kind) => kind.includes('sysml-edge-bind'))).toHaveLength(1);
  });

  it('ends on the port symbols of boxed parts, past their labels', async () => {
    const drawn = await draw(`
      part def Cpu { port spi : SomeLongPortTypeName; port bus : SomeLongPortTypeName; port wake : SomeLongPortTypeName; }
      part def Sensor { port bus : SomeLongPortTypeName; port alarm : SomeLongPortTypeName; }
      part def Radio { port spi : SomeLongPortTypeName; }
      part def Unit {
        part cpu : Cpu; part sensor : Sensor; part radio : Radio;
        connect cpu.bus to sensor.bus; connect cpu.spi to radio.spi; connect sensor.alarm to cpu.wake;
        flow of Wake from sensor.alarm to cpu.wake;
      }
      port def SomeLongPortTypeName;
    `);
    expect(drawn.lines).toHaveLength(3);
    for (const line of drawn.lines) {
      const stops = (line.match(/[MLQ][^MLQ]+/g) ?? []).map((command) => ({
        straight: command.startsWith('L'),
        at: (command.match(/-?[\d.]+/g) ?? []).slice(-2).map(Number),
      }));
      stops.forEach(({ straight, at }, index) => {
        const before = stops[index - 1]?.at ?? at;
        expect(!straight || Math.min(Math.abs(at[0]! - before[0]!), Math.abs(at[1]! - before[1]!)) < 0.01).toBe(true);
      });
      const numbers = (line.match(/-?[\d.]+/g) ?? []).map(Number);
      for (const [x = 0, y = 0] of [numbers.slice(0, 2), numbers.slice(-2)]) {
        expect(drawn.ports.some((port) => Math.hypot(port.x - x, port.y - y) <= 8)).toBe(true);
      }
    }
  });

  it('keeps rows when a connection joins no other part of the definition', async () => {
    const drawn = await draw(`
      part def Radio { port rf; port aux; }
      part def Base { port link; part radio : Radio; connect radio.rf to link; connect radio.rf to radio.aux; }
    `);
    expect(drawn.lines).toHaveLength(0);
    expect(drawn.rows).toContain('radio : Radio');
  });

  it('still joins two ports of a definition that also has boxed parts', async () => {
    const source = 'part def Base { port near; port far; connect Base.near to Base.far; PARTS }';
    const plain = await draw(source.replace('PARTS', ''));
    const boxed = await draw(source.replace('PARTS', 'part a; part b; connect a to b;'));
    expect(boxed.lines).toHaveLength(plain.lines.length + 1);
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
    expect(drawn.lines).toHaveLength(9);
    expect(drawn.dots).toHaveLength(2);
  });
});

describe('connections that declare their ends', () => {
  afterEach(() => setPreviewScope({ kind: 'all' }));

  it.each([
    ['a kind keyword', 'end part x ::> a; end part y ::> b;'],
    ['the references keyword', 'end part x references a; end part y references b;'],
    ['no kind keyword', 'end x ::> a; end y ::> b;'],
    ['no name', 'end ::> a; end ::> b;'],
    ['ref', 'end ref x ::> a; end ref y ::> b;'],
    ['a redefinition', 'end part :>> x ::> a; end part :>> y ::> b;'],
    ['multiplicities', 'end [1] part x ::> a[1]; end [0..4] ordered part y ::> b[1];'],
  ])('joins the referenced parts of ends with %s', async (_form, ends) => {
    const source = `part a; part b; connection def L; connection c : L { ${ends} }`;
    expect(parse(source).getConnections()).toEqual([{ source: 'a', target: 'b', name: 'c', typeName: 'L' }]);
    const drawn = await draw(source);
    expect(drawn.lines).toHaveLength(1);
    expect(drawn.labels).toContain('c : L');
  });

  it('joins three ends at a dot, and boxes the connected parts of a definition', async () => {
    const ternary = await draw('part a; part b; part c; connection t { end x ::> a; end y ::> b; end z ::> c; }');
    expect(ternary.dots).toHaveLength(1);
    expect(ternary.lines).toHaveLength(3);
    const interior = await draw('part def P { part a; part b; connection c { end x ::> a; end y ::> b; } }');
    expect(interior.lines).toHaveLength(1);
    expect(interior.frames.map((frame) => frame.name)).toEqual(expect.arrayContaining(['a', 'b']));
  });

  it('draws a node for a connection that joins nothing', async () => {
    const source = 'part def A; part a : A; connection def L; connection c : L { doc /* Loose. */ end x : A; end y ::> a; attribute w : Real; } connection : L;';
    expect(parse(source).getConnections()).toEqual([]);
    expect(parse(source).getConstructUsages()).toMatchObject([
      { kind: 'connection', name: 'c', typeName: 'L', doc: 'Loose.', attributes: [{ name: 'w' }] },
    ]);
    const drawn = await draw(source);
    expect(drawn.lines).toHaveLength(0);
    expect(drawn.rows).toEqual(expect.arrayContaining(['x : A', 'y ::> a', 'w : Real']));
  });

  it('reads every form of end and the attributes of a definition', () => {
    const [definition] = parse(`connection def L {
      end x : A;
      end near [0..1] ordered nonunique part y : B;
      end [1..*] nonunique ordered part z : C;
      attribute w : Real;
    }`).getConnectionDefs();
    expect(definition?.ends).toEqual([
      { name: 'x', typeName: 'A' },
      { name: 'y', typeName: 'B' },
      { name: 'z', typeName: 'C' },
    ]);
    expect(definition?.attributes).toMatchObject([{ name: 'w', typeName: 'Real' }]);
  });
});

describe('assertions of a nested part', () => {
  it('starts the arrow at the nested part', async () => {
    const drawn = await draw('part p { part q { assert constraint c { x < 1 } } }');
    expect(drawn.kinds.filter((kind) => kind.includes('sysml-edge-assert'))).toHaveLength(1);
    expect(drawn.rows).toContain('x < 1');
  });
});

describe('edges between a container and its content', () => {
  it.each([
    ['allocate', 'part a { part b; } allocate a to b;'],
    ['allocate to the container', 'part a { part b; } allocate b to a;'],
    ['flow', 'part a { part b; } flow a to b;'],
    ['message', 'part a { part b; } message m from a to b;'],
    ['bind', 'part a { part b; } bind a = b;'],
    ['subset', 'part a { part b :> a; }'],
    ['redefine', 'part a { part b :>> a; }'],
    ['a nested port', 'part a { part b { port y; } } flow from a to a.b.y;'],
    ['a port two levels down', 'part a { port x; part b { part c { port z; } } } flow from a.x to a.b.c.z;'],
    ['actions', 'action a { action b { action c; } } allocate a to b;'],
    ['states', 'state def S { state a { state b; } } allocate S to a;'],
  ])('draws the blocks without the line: %s', async (_name, source) => {
    const drawn = await draw(source);
    expect(drawn.frames.length).toBeGreaterThan(1);
    expect(drawn.kinds).toEqual([]);
  });

  it('keeps the line from a port of the container to a direct child', async () => {
    const drawn = await draw('part a { port x; part b { port y; } } bind a.x = b.y;');
    expect(drawn.kinds).toHaveLength(1);
  });

  it('keeps the line from an occurrence to its portion', async () => {
    const drawn = await draw('occurrence def O { timeslice t; }');
    expect(drawn.kinds.filter((kind) => kind.includes('portion'))).toHaveLength(1);
  });

  it('joins parts and ports that are named by what they redefine', async () => {
    const drawn = await draw('part a { part :>> x; part y; connect x to y; }');
    expect(drawn.lines).toHaveLength(1);
    expect(drawn.frames.map((frame) => frame.name)).toContain('x');
    expect(drawn.kinds.filter((kind) => kind.includes('redefine'))).toEqual([]);
  });
});
