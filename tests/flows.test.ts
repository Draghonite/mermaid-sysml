/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

interface Drawn {
  successions: number;
  flows: number;
  successionFlows: number;
  labels: string[];
  html: string;
}

function parse(body: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\npackage Flows {\n${body}\n}`, db);
  return db;
}

async function draw(db: SysmlDB): Promise<Drawn> {
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'flows';
  document.body.append(host);
  try {
    await renderer.draw('', host.id, '11.0.0', { db } as never);
    const count = (kind: string): number => host.querySelectorAll(`path.sysml-edge-${kind}`).length;
    return {
      successions: count('succession'),
      flows: count('flow'),
      successionFlows: count('succession-flow'),
      labels: [...host.querySelectorAll('text')].map((text) => text.textContent ?? ''),
      html: host.innerHTML,
    };
  } finally {
    host.remove();
  }
}

function arrows(steps: { source: string; target: string; label?: string }[] | undefined): string[] {
  return (steps ?? []).map((step) => `${step.source}>${step.target}${step.label ? ` ${step.label}` : ''}`);
}

function actionArrows(db: SysmlDB, name = 'Run'): string[] {
  return arrows(db.getActionDefs().find((definition) => definition.name === name)?.successions);
}

describe('decision branches', () => {
  it.each([
    ['a named decide', 'decide pick;', 'pick'],
    ['an unnamed decide', 'decide;', 'decide'],
    ['a first declaration', 'first a;', 'a'],
  ])('labels guarded and else branches after %s', async (_title, node, source) => {
    const db = parse(`action def Run { action a; action b; action c; ${node} if x > 1 then b; else c; }`);
    expect(actionArrows(db)).toEqual([`${source}>b [x > 1]`, `${source}>c else`]);
    const drawn = await draw(db);
    expect(drawn.successions).toBe(2);
    expect(drawn.labels).toContain('[x > 1]');
    expect(drawn.labels).toContain('else');
  });

  it('gives every guarded branch the same source', () => {
    const db = parse('action def Run { action a; action b; decide pick; if x then a; if y then b; else done; }');
    expect(actionArrows(db)).toEqual(['pick>a [x]', 'pick>b [y]', 'pick>done else']);
  });
});

describe('then shorthand', () => {
  it.each([
    ['first a;', 'a'],
    ['action a;', 'a'],
    ['fork split;', 'split'],
  ])('starts consecutive then lines at %s', async (node, source) => {
    const db = parse(`action def Run { ${node} then b; then c; action b; action c; ${node === 'first a;' ? 'action a;' : ''} }`);
    expect(actionArrows(db)).toEqual([`${source}>b`, `${source}>c`]);
    expect((await draw(db)).successions).toBe(2);
  });

  it('accepts a declaration after then and skips successions when finding the source', async () => {
    const db = parse(`action def Run {
      first start;
      then action a;
      first a then z;
      then action b;
      then decide pick;
      if x then a;
      then perform doIt;
      then done;
      action z;
    }`);
    expect(actionArrows(db)).toEqual([
      'start>a',
      'a>z',
      'a>b',
      'b>pick',
      'pick>a [x]',
      'pick>doIt',
      'doIt>done',
    ]);
    const drawn = await draw(db);
    expect(drawn.successions).toBe(7);
    expect(drawn.html).toContain('sysml-done-ring');
  });

  it('draws every arrow of a fork, join, decision, and merge flow', async () => {
    const db = parse(`action def Run {
      first start;
      then fork split; then left; then right;
      action left; then sync;
      action right; then sync;
      join sync;
      then decide pick; if hot then cool; if cold then warm;
      action cool; then meet;
      action warm; then meet;
      merge meet;
      then done;
    }`);
    expect(actionArrows(db)).toEqual([
      'start>split',
      'split>left',
      'split>right',
      'left>sync',
      'right>sync',
      'sync>pick',
      'pick>cool [hot]',
      'pick>warm [cold]',
      'cool>meet',
      'warm>meet',
      'meet>done',
    ]);
    expect((await draw(db)).successions).toBe(11);
  });

  it('does not attach a then after an undrawn occurrence to an earlier step', async () => {
    const db = parse('use case other; use case serve { action a; then include other; then action b; }');
    expect(db.getConstructUsages().find((usage) => usage.name === 'serve')).toMatchObject({ actions: ['a', 'b'] });
    expect((await draw(db)).successions).toBe(0);
  });
});

describe('case flows', () => {
  const body = `{
    subject toaster;
    first start;
    then action a { out o; }
    then action b { in i; out o; }
    then decide pick;
    if ready then c;
    else done;
    action c { in i; }
    then done;
    succession flow of Slice from a.o to b.i;
    flow of Toast from b.o to c.i;
  }`;
  const expected = ['start>a', 'a>b', 'b>pick', 'pick>c [ready]', 'pick>done else', 'c>done'];

  it.each(['use case', 'analysis', 'verification', 'case'])('draws the flow of a %s usage and definition', async (kind) => {
    const usage = parse(`${kind} serve ${body}`);
    const definition = parse(`${kind} def Serve ${body}`);
    expect(arrows(usage.getConstructUsages()[0]?.successions)).toEqual(expected);
    expect(arrows(definition.getConstructDefs()[0]?.successions)).toEqual(expected);
    expect(usage.getConstructUsages()[0]?.controls).toEqual([{ kind: 'decide', name: 'pick' }]);
    for (const db of [usage, definition]) {
      const drawn = await draw(db);
      expect(drawn).toMatchObject({ successions: 6, flows: 1, successionFlows: 1 });
      expect(drawn.labels).toEqual(expect.arrayContaining(['[ready]', 'else', 'pick']));
      expect(drawn.html).toContain('sysml-done-ring');
    }
  });

  it('attaches a flow to steps with quoted names', async () => {
    const db = parse(`use case serve {
      action 'Insert Bread' { out o; }
      action 'Toast Bread' { in i; }
      succession flow of Slice from 'Insert Bread'.o to 'Toast Bread'.i;
    }`);
    expect(db.getFlowEdges()[0]).toMatchObject({ source: 'Insert Bread.o', target: 'Toast Bread.i' });
    expect((await draw(db)).successionFlows).toBe(1);
  });

  it('keeps flows in the body that declares them when step names repeat', async () => {
    const steps = 'action a { out o; } action b { in i; }';
    const db = parse(`action def Run { ${steps} flow from a.o to b.i; } use case serve { ${steps} flow from a.o to b.i; }`);
    expect(db.getFlowEdges().map((flow) => flow.owner).sort()).toEqual(['Run', 'serve']);
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'flows-owned';
    document.body.append(host);
    try {
      await renderer.draw('', host.id, '11.0.0', { db } as never);
      const paths = [...host.querySelectorAll('path.sysml-edge-flow')].map((path) => path.getAttribute('d'));
      expect(new Set(paths).size).toBe(2);
    } finally {
      host.remove();
    }
  });
});
