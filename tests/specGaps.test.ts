/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { choiceForElement, previewChoices, setPreviewScope } from '../src/previewView.js';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

function parse(source: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\n${source}`, db);
  return db;
}

/** Text of each drawn block, by row. */
async function draw(source: string) {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  prototype.getBBox ??= () => ({ x: 0, y: 0, width: 320, height: 240 }) as DOMRect;
  const db = parse(source);
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'spec-gaps';
  document.body.append(host);
  try {
    await renderer.draw(source, host.id, '11.0.0', { db });
    return [...host.querySelectorAll('.sysml-block')].map((block) => ({
      rows: [...block.querySelectorAll('text')].map((row) => row.textContent ?? ''),
      radius: Number(block.querySelector('.sysml-block-frame')?.getAttribute('rx') ?? 0),
    }));
  } finally {
    host.remove();
  }
}

const action = (body: string): string => `package Flow { action def Run { ${body} } }`;
const control = (body: string) => parse(action(body)).getActionDefs()[0]?.controls?.[0];

afterEach(() => setPreviewScope({ kind: 'all' }));

describe('if and loop compartments (8.2.3.17)', () => {
  it.each([
    [
      'if x > 1 { action a; then action b; } else { action c; }',
      [
        ['if condition', 'x > 1'],
        ['then body', 'action a', 'then action b'],
        ['else body', 'action c'],
      ],
    ],
    [
      'if x > 1 { action a; } else if x > 0 { action b; }',
      [
        ['if condition', 'x > 1'],
        ['then body', 'action a'],
        ['else body', 'if x > 0 …'],
      ],
    ],
    [
      'while x < 9 { assign x := x + 1; } until done > 2;',
      [
        ['while condition', 'x < 9'],
        ['loop body', 'assign x := x + 1'],
        ['until condition', 'done > 2'],
      ],
    ],
    [
      'loop { while y < 2 { action a; } } until x > 1;',
      [
        ['loop body', 'while y < 2 …'],
        ['until condition', 'x > 1'],
      ],
    ],
    [
      'action each for i : Integer in 1..n { doc /* Sum. */ assign y := y + i; }',
      [
        ['for iterator', 'i : Integer in 1..n'],
        ['loop body', 'assign y := y + i'],
      ],
    ],
  ])('%s', (source, expected) => {
    expect(control(source)?.sections?.map(({ caption, lines }) => [caption, ...lines])).toEqual(expected);
  });

  it('draws each compartment under its caption', async () => {
    const blocks = await draw(action('action pick if x > 1 { action a; } else { action b; }'));
    expect(blocks.map(({ rows }) => rows)).toContainEqual([
      '«if»',
      'pick',
      'if condition',
      'x > 1',
      'then body',
      'action a',
      'else body',
      'action b',
    ]);
  });

  it('keeps the name of a loop so a succession reaches it', () => {
    const run = parse(action('action a; then action again while x < 9 { action b; } then done;')).getActionDefs()[0];
    expect(run?.controls?.[0]).toMatchObject({ kind: 'while', name: 'again' });
    expect(run?.successions).toEqual([
      { source: 'a', target: 'again' },
      { source: 'again', target: 'done' },
    ]);
  });
});

describe('states of a part def (8.2.3.18)', () => {
  it('lists each state in a states compartment', async () => {
    const blocks = await draw(`package Kit {
      state def Mode;
      part def Oven {
        attribute size : Real;
        state idle { state cold; state warm; }
        state heating : Mode [1];
        ref state mode : Mode;
        exhibit state cycle { state off; }
      }
      part def Tray;
    }`);
    const oven = blocks.find(({ rows }) => rows[1] === 'Oven')?.rows ?? [];
    expect(oven.slice(oven.indexOf('states'))).toEqual(['states', 'idle', 'heating : Mode [1]', 'ref mode : Mode']);
    expect(blocks.find(({ rows }) => rows[1] === 'Tray')?.rows).toEqual(['«part def»', 'Tray']);
    expect(blocks.some(({ rows }) => rows[0] === '«state»' && rows[1] === 'idle')).toBe(false);
  });
});

describe('package-level attribute and enum usages (8.2.3.7, 8.2.3.8)', () => {
  const source = `package Kit {
    package Values {
      enum def Shade { enum light; enum dark; }
      attribute mass : Real = 5 [kg];
      attribute timing { attribute warmUp : Real; }
      ref attribute limit : Integer [2];
      enum shade : Shade = Shade::light;
    }
    package Parts {
      part def Oven { attribute size : Real; enum tone : Shade; }
      part oven : Oven { attribute load : Real; }
    }
  }`;

  it('draws them as rounded nodes', async () => {
    const blocks = await draw(source);
    const nodes = blocks.filter(({ rows }) => /^«(ref )?(attribute|enum)»$/.test(rows[0] ?? ''));
    expect(nodes.map(({ rows }) => rows)).toEqual([
      ['«attribute»', 'mass : Real = 5 [kg]'],
      ['«attribute»', 'timing', 'attributes', 'warmUp : Real'],
      ['«ref attribute»', 'limit : Integer [2]'],
      ['«enum»', 'shade : Shade = Shade::light'],
    ]);
    expect(nodes.every(({ radius }) => radius > 0)).toBe(true);
    expect(blocks.some(({ rows }) => rows[0] === '«unresolved»')).toBe(false);
  });

  it.each([
    ['standard view', { kind: 'standard', view: 'gv' } as const, true],
    ['own package', { kind: 'package', name: 'Values' } as const, true],
    ['other package', { kind: 'package', name: 'Parts' } as const, false],
    ['interconnection view', { kind: 'standard', view: 'iv' } as const, false],
  ])('scopes them to the %s', async (_, scope, shown) => {
    setPreviewScope(scope);
    const blocks = await draw(source);
    expect(blocks.some(({ rows }) => rows[0] === '«enum»')).toBe(shown);
  });

  it('keeps them in a view that exposes their package', async () => {
    setPreviewScope({ kind: 'view', name: 'values' });
    const blocks = await draw(`${source} package Views { view values { expose Kit::Values::*; } view other; }`);
    expect(blocks.some(({ rows }) => rows[1] === 'mass : Real = 5 [kg]')).toBe(true);
  });

  it('opens the package of the declaration at the cursor', () => {
    const db = parse(source);
    expect(choiceForElement(previewChoices(db), db, 'mass')?.id).toBe('package:Values');
  });
});
