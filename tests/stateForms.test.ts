/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { setPreviewScope } from '../src/previewView.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

function parse(source: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\n${source}`, db);
  return db;
}

const machine = (body: string) => parse(`package Kit { state def S { ${body} } }`).getStateDefs()[0];

async function draw(source: string) {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  prototype.getBBox ??= () => ({ x: 0, y: 0, width: 320, height: 240 }) as DOMRect;
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'state-forms';
  document.body.append(host);
  try {
    await renderer.draw(source, host.id, '11.0.0', { db: parse(source) });
    const count = (selector: string) => host.querySelectorAll(selector).length;
    return {
      blocks: [...host.querySelectorAll('.sysml-block')].map((block) =>
        [...block.querySelectorAll('text')].map((row) => row.textContent ?? ''),
      ),
      rounded: [...host.querySelectorAll('.sysml-block-frame')].filter((frame) => Number(frame.getAttribute('rx')) > 0).length,
      labels: [...host.querySelectorAll('.sysml-edge-label')].map((label) => label.textContent),
      transitions: count('.sysml-edge-transition'),
      exhibits: count('.sysml-edge-exhibit'),
      dots: count('.sysml-dependency-dot'),
      done: count('.sysml-control-done'),
      unresolved: count('.sysml-unresolved'),
    };
  } finally {
    host.remove();
  }
}

afterEach(() => setPreviewScope({ kind: 'all' }));

describe('state usages in a package (8.2.3.18)', () => {
  it('keeps the type, behavior, and prefixes', () => {
    const states = parse(`package Kit {
      state def Mode;
      state plain;
      ref state shared : Mode;
      state busy parallel { doc /* Runs. */ entry action go; state a; state b; }
      state : Mode;
    }`).getStateUsages();
    expect(states.map(({ name }) => name)).toEqual(['plain', 'shared', 'busy']);
    expect(states[1]).toMatchObject({ typeName: 'Mode', prefixes: ['ref'], packageName: 'Kit' });
    expect(states[2]).toMatchObject({ parallel: true, doc: 'Runs.', entry: 'go', states: [{ name: 'a' }, { name: 'b' }] });
    expect(states.some(({ exhibit }) => exhibit)).toBe(false);
  });

  it('draws a rounded node and its transitions', async () => {
    const drawn = await draw('package Kit { state def Mode; state s : Mode { state a; accept Go then b; state b; } }');
    expect(drawn.blocks).toContainEqual(['«state»', 's : Mode']);
    expect(drawn).toMatchObject({ rounded: 3, transitions: 1, labels: ['Go'] });
  });

  it('leaves a state of a part as a row', async () => {
    const drawn = await draw('package Kit { part def P { state s; } }');
    expect(drawn.blocks).toEqual([['«part def»', 'P', 'states', 's']]);
  });

  it('is offered in the State Transition View', async () => {
    setPreviewScope({ kind: 'standard', view: 'stv' });
    const drawn = await draw('package Kit { part def P; state s { state a; then done; } }');
    expect(drawn.blocks.map((rows) => rows[1])).toEqual(['s', 'a']);
    expect(drawn.done).toBe(1);
  });
});

describe('transition sources and targets (7.18.3)', () => {
  it('starts a shorthand transition at the nearest earlier state', () => {
    expect(
      machine('state a; accept X via p then b; if ready do go then c; state b; transition accept Y then b; then a; state c;')?.transitions,
    ).toEqual([
      { source: 'a', target: 'b', trigger: 'X via p' },
      { source: 'a', target: 'c', guard: 'ready', effect: 'go' },
      { source: 'b', target: 'b', trigger: 'Y' },
      { source: 'b', target: 'a' },
    ]);
  });

  it('keeps the shorthand inside a nested and an exhibited state', () => {
    const nested = machine('state outer { state a; accept X then b; state b; } accept Y then last; state last;');
    expect(nested?.transitions).toEqual([{ source: 'outer', target: 'last', trigger: 'Y' }]);
    expect(nested?.states[0]?.transitions).toEqual([{ source: 'a', target: 'b', trigger: 'X' }]);
    expect(
      parse('package Kit { part p { exhibit state e { state a; accept X then b; state b; } } }').getStateUsages()[0]?.transitions,
    ).toEqual([{ source: 'a', target: 'b', trigger: 'X' }]);
  });

  it.each([
    ['entry; if x then a; if y then b;', [{ source: 'entry', target: 'a', guard: 'x' }, { source: 'entry', target: 'b', guard: 'y' }]],
    ['entry action init; transition first init if x then a;', [{ source: 'entry', target: 'a', guard: 'x' }]],
    ['entry V::init; first init then a;', [{ source: 'entry', target: 'a' }]],
    ['entry; then state c;', [{ source: 'entry', target: 'c' }]],
  ])('starts at the entry dot for %s', (body, transitions) => {
    expect(machine(`${body} state a; state b;`)?.transitions).toEqual(transitions);
  });

  it('reads successions between states', () => {
    expect(machine('state a; then state b; state c; first b then c; succession s first [1] c then a;')?.transitions).toEqual([
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
      { source: 'c', target: 'a' },
    ]);
  });

  it('does not start a succession at a state when an action comes between', () => {
    expect(machine('state a; action q; then state b;')?.transitions).toEqual([]);
  });

  it('matches quoted names', async () => {
    const drawn = await draw("package Kit { state s { state 'cold start'; accept Go then 'warm up'; state 'warm up'; } }");
    expect(drawn.transitions).toBe(1);
  });

  it('draws start and done as dots', async () => {
    expect(await draw('package Kit { state def S { first start then a; state a; accept Go then done; } }')).toMatchObject({
      transitions: 2, dots: 1, done: 1, labels: ['Go'],
    });
  });

  it('prefers a state declared as done', async () => {
    expect(await draw("package Kit { state def S { state a; then done; state 'done'; } }")).toMatchObject({ transitions: 1, done: 0 });
  });
});

describe('state actions and effects (8.2.3.18)', () => {
  it.each([
    ['go;', 'go'],
    ['V::run;', 'V::run'],
    ['action p : P;', 'p : P'],
    ['action : P;', ': P'],
    ['action p { action q; }', 'p'],
    ['action { action q; }', '…'],
    ['send Sig() via a to b;', 'send Sig() via a to b'],
    ['accept Sig via p;', 'accept Sig via p'],
    ['assign x := 1;', 'assign x := 1'],
  ])('shows %s as written', (source, text) => {
    expect(machine(`entry ${source} do ${source} exit ${source}`)).toMatchObject({ entry: text, do: text, exit: text });
    const effect = source.replace(/;$/, '');
    expect(machine(`state a; transition first a do ${effect} then a;`)?.transitions).toEqual([{ source: 'a', target: 'a', effect: text }]);
  });

  it('shows no compartment for an empty entry action', () => {
    expect(machine('entry; do; exit;')).not.toHaveProperty('entry');
  });
});

describe('exhibit shorthand (7.18.4)', () => {
  it('points at the state it names', async () => {
    const drawn = await draw('package Kit { state s { state a; } part p { exhibit s; } part def Q { exhibit Kit::s; } }');
    expect(drawn).toMatchObject({ exhibits: 2, labels: ['«exhibit»', '«exhibit»'], unresolved: 0 });
    expect(drawn.blocks.filter((rows) => rows[1] === 's')).toHaveLength(1);
  });

  it('marks a missing state, but not one drawn as a row', async () => {
    expect((await draw('package Kit { part p { exhibit lost; } }')).unresolved).toBeGreaterThan(0);
    const rows = await draw('package Kit { part def P { state s; ref state m : M [1]; exhibit s; exhibit m; exhibit a.b; } }');
    expect(rows).toMatchObject({ unresolved: 0, exhibits: 0 });
    expect(rows.blocks).toHaveLength(1);
  });
});

it('draws the state-forms model', async () => {
  const drawn = await draw(readFileSync(join(process.cwd(), 'dev/models/state-forms.sysml'), 'utf8'));
  expect(drawn).toMatchObject({ transitions: 9, exhibits: 1, dots: 2, done: 1, unresolved: 0 });
  expect(drawn.labels).toEqual(expect.arrayContaining(['StartSignal / latch : Latch', '[tooHot] / send Alarm() to panel', 'after 90 [s]']));
});
