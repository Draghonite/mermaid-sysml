/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { standardViews } from '../src/previewView.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

function parse(source: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\n${source}`, db);
  return db;
}

async function draw(source: string) {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  prototype.getBBox ??= () => ({ x: 0, y: 0, width: 320, height: 240 }) as DOMRect;
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'missing-rows';
  document.body.append(host);
  try {
    await renderer.draw(source, host.id, '11.0.0', { db: parse(source) });
    return {
      blocks: [...host.querySelectorAll('.sysml-block')].map((block) =>
        [...block.querySelectorAll('text')].map((row) => row.textContent ?? ''),
      ),
      satisfied: [...host.querySelectorAll('.sysml-edge-label')]
        .map((label) => label.textContent ?? '')
        .filter((label) => label.includes('satisfy')),
      arrows: [...host.querySelectorAll('.sysml-port-arrow')].map((arrow) => arrow.getAttribute('d') ?? ''),
      unresolved: host.querySelectorAll('.sysml-unresolved').length,
    };
  } finally {
    host.remove();
  }
}

const rowsOf = (blocks: string[][], keyword: string) => blocks.find(([first]) => first === `«${keyword}»`)?.slice(1);

describe('parameters (7.17.2, 8.2.3.17)', () => {
  it('reads every directed feature with its type, multiplicity, and value', async () => {
    const { blocks } = await draw(`package Kit { action def A {
      in a : T; out attribute b = 3; inout item c : T; in ref d; out part e : T [2]; in action f { in inner = 1; } in :>> g = 5 [kg];
    } }`);
    expect(rowsOf(blocks, 'action def')).toEqual([
      'A', 'parameters', 'in a : T', 'out b = 3', 'inout c : T', 'in d', 'out e : T [2]', 'in f', 'in :>> g = 5 [kg]',
    ]);
    expect(blocks).toHaveLength(1);
  });

  it('ignores directions inside steps and nested usages', () => {
    const [action] = parse(`package Kit { action def A {
      action s { in q; } part w { in attribute y; } then action t; attribute z;
    } }`).getActionDefs();
    expect(action).toMatchObject({ parameters: [], actions: ['s', 't'] });
  });

  it.each(['analysis', 'case', 'verification', 'use case'])('keeps the parameters of a %s', async (kind) => {
    const body = '{ subject s : T; in attribute amb : T = 21.0 [K]; loose; return peak : T; }';
    const { blocks } = await draw(`package Kit { ${kind} def D ${body} ${kind} u ${body} }`);
    const rows = ['parameters', 'in amb : T = 21.0 [K]', 'out peak : T', 'subject', 's : T'];
    expect(rowsOf(blocks, `${kind} def`)).toEqual(['D', ...rows]);
    expect(rowsOf(blocks, kind)).toEqual(['u', ...rows]);
  });
});

describe('directed features of a port definition (8.2.3.12)', () => {
  it('lists every kind of directed feature and no undirected one', async () => {
    const { blocks } = await draw(`package Kit { port def P {
      out item f : F; out port z : ~Z; in attribute a : T [2] = 1; inout ref r; in d :> e; out item :>> h; item q; port own : Z;
    } }`);
    expect(rowsOf(blocks, 'port def')).toEqual([
      'P', 'directed features', 'out f : F', 'out z : ~Z', 'in a : T [2] = 1', 'inout r', 'in d :> e', 'out :>> h',
    ]);
  });

  it('reverses the arrow of a conjugated port (7.12.3)', async () => {
    const arrowOf = async (body: string, type: string) =>
      (await draw(`package Kit { port def P { ${body} } part a { port p : ${type}; } }`)).arrows;
    const [input] = await arrowOf('in item f;', 'P');
    const [output] = await arrowOf('out item f;', 'P');
    expect(input).not.toBe(output);
    expect(await arrowOf('in item f;', '~P')).toEqual([output]);
    expect(await arrowOf('out item f;', '~P')).toEqual([input]);
    const both = 'in item f; out item g;';
    expect(await arrowOf(both, '~P')).toEqual(await arrowOf(both, 'P'));
    expect(await arrowOf('inout item f;', '~P')).toEqual(await arrowOf('inout item f;', 'P'));
  });
});

describe('requirement contents (8.2.3.21)', () => {
  const body = `{
    subject v : V; attribute m : Mass = 5; actor a : Person [2]; stakeholder s : Person;
    frame known; frame concern c : C; assume constraint x : CC; require constraint { m < 5 } require limit;
  }`;
  const constraints = ['assume constraints', 'x : CC', 'require constraints', 'm < 5'];

  it('draws the type and every compartment of a usage', async () => {
    const { blocks } = await draw(`package Kit { requirement def RD; requirement <'1'> r : RD ${body} }`);
    expect(rowsOf(blocks, 'requirement')).toEqual([
      "<'1'> r : RD", 'attributes', 'm : Mass = 5', 'subject', 'v : V', 'actors', 'a : Person [2]',
      'stakeholders', 's : Person', 'frames', 'known', 'c : C', ...constraints,
    ]);
  });

  it.each(['requirement', 'concern', 'viewpoint'])('draws the same rows for a %s def', async (kind) => {
    const { blocks } = await draw(`package Kit { ${kind} def D ${body} }`);
    expect(rowsOf(blocks, `${kind} def`)).toEqual([
      'D', 'attributes', 'm : Mass = 5', 'subject', 'v : V', 'stakeholders', 's : Person',
      'frames', 'known', 'c : C', 'actors', 'a : Person [2]', ...constraints,
    ]);
  });

  it('keeps every frame', () => {
    expect(parse('package Kit { requirement r { frame a; frame b; } }').getRequirements()[0]?.frames).toEqual(['a', 'b']);
  });

  it('shows what a redefined subject is bound to', async () => {
    const { blocks } = await draw(`package Kit {
      requirement r { subject redefines s1 = unit; } concern c { subject = unit; }
    }`);
    expect(rowsOf(blocks, 'requirement')).toEqual(['r', 'subject', ':>> s1 = unit']);
    expect(rowsOf(blocks, 'concern')).toEqual(['c', 'subject', '= unit']);
  });

  it('does not mistake a parameter binding for the constraint', () => {
    const [requirement] = parse(`package Kit { requirement r {
      require constraint mass : MC { in actual = r.total; }
      require constraint { in t = 1; t < 2 }
      require limit { :>> mass = other; }
      require #Safety;
    } }`).getRequirements();
    expect(requirement?.constraints).toEqual([
      { kind: 'require', text: 'mass : MC' },
      { kind: 'require', text: 't < 2' },
    ]);
  });
});

describe('satisfy (7.21.4, 8.2.3.21)', () => {
  it.each([
    ['a part', 'part p { satisfy r; }'],
    ['a part def', 'part def P { satisfy r; }'],
    ['a nested part', 'part o { part p { satisfy r; } }'],
    ['a qualified name', "part p; satisfy Kit::r by Kit::p;"],
    ['a quoted name', "part 'my p'; satisfy 'Kit'::'r' by 'my p';"],
    ['an explicit reference', 'part p; satisfy requirement x references r by p;'],
  ])('draws an arrow for %s', async (_form, source) => {
    const { satisfied, unresolved, blocks } = await draw(`package Kit { requirement r; ${source} }`);
    expect(satisfied).toEqual(['«satisfy»']);
    expect(unresolved).toBe(0);
    expect(rowsOf(blocks, 'satisfy requirement')).toBeUndefined();
  });

  it('draws a declared requirement as a node of its own', async () => {
    const { satisfied, blocks, unresolved } = await draw(`package Kit {
      requirement def R; requirement def Group { requirement x : R; }
      part p { satisfy requirement x : R { doc /* Own. */ attribute :>> m = 3; } }
      part q; not satisfy requirement x : R by q; satisfy requirement : R by q;
    }`);
    expect(blocks.filter(([first]) => first === '«satisfy requirement»').map((rows) => rows.slice(1))).toEqual([
      ['x : R', 'attributes', ':>> m = 3'], ['x : R'], [': R'],
    ]);
    expect(rowsOf(blocks, 'requirement')).toEqual(['x : R']);
    expect(satisfied.sort()).toEqual(['«not satisfy»', '«satisfy»', '«satisfy»']);
    expect(unresolved).toBe(0);
  });

  it('gives each declared requirement its own documentation', async () => {
    const source = `docs
      package Kit {
        requirement x { doc /* Shared. */ } part p;
        satisfy requirement x { doc /* Own. */ }
        satisfy requirement y by p;
      }`;
    const { blocks, satisfied } = await draw(source);
    expect(rowsOf(blocks, 'requirement')).toEqual(['x', 'doc', 'Shared.']);
    expect(rowsOf(blocks, 'satisfy requirement')).toEqual(['x', 'doc', 'Own.']);
    expect(satisfied).toEqual(['«satisfy»']);
  });

  it('offers General View for a model with only a declared satisfaction', () => {
    expect(standardViews(parse('satisfy requirement x;'))).toContain('gv');
  });

  it('marks an implied satisfaction in Grid View', async () => {
    const { blocks } = await draw(`package Kit {
      requirement r; part p { satisfy Kit::r; } view v { expose r; expose p; render asElementTable; }
    }`);
    expect(blocks.some((rows) => rows.includes('×'))).toBe(true);
  });
});

describe('dev/models/missing-rows.sysml', () => {
  it('draws both satisfactions, the negated one, and no unresolved name', async () => {
    const source = readFileSync(join(process.cwd(), 'dev/models/missing-rows.sysml'), 'utf8');
    const { satisfied, unresolved } = await draw(source);
    expect(satisfied.sort()).toEqual(['«not satisfy»', '«satisfy»', '«satisfy»']);
    expect(unresolved).toBe(0);
  });
});
