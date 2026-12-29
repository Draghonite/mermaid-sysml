import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { SysmlDB } from '../src/sysmlDb.js';

function parse(source: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\n${source}`, db);
  return db;
}

const run = (body: string) => parse(`package Flow { action def Run { ${body} } }`).getActionDefs()[0];

describe('action bodies', () => {
  it('numbers unnamed and repeated control nodes', () => {
    const names = run('fork; fork; fork; action send1 send a; then send b; action x accept c; action x accept d;')?.controls?.map(
      (control) => control.name,
    );
    expect(names).toEqual(['fork', 'fork-2', 'fork-3', 'send1', 'send', 'x', 'accept']);
  });

  it('reads parameters with and without a direction, type, or multiplicity', () => {
    expect(run('in item a : Bread[1..2]; out item b; item c;')?.parameters).toEqual([
      { name: 'a', direction: 'in', typeName: 'Bread', multiplicity: '1..2' },
      { name: 'b', direction: 'out' },
      { name: 'c' },
    ]);
  });

  it('labels guarded successions and ignores a succession to itself', () => {
    const definition = run(`
      action a; action b;
      first a if ready then b;
      first a then b;
      first a then a;
      succession first b then a;
    `);
    expect(definition?.successions).toEqual([
      { source: 'a', target: 'b', label: '[ready]' },
      { source: 'a', target: 'b' },
      { source: 'b', target: 'a' },
    ]);
  });

  it('labels the branches after a decision', () => {
    expect(run('action a; action b; decide d; if x > 1 then a; else b;')?.successions).toEqual([
      { source: 'd', target: 'a', label: '[x > 1]' },
      { source: 'd', target: 'b', label: 'else' },
    ]);
  });

  it('shows the receiver of a send and the value of an assignment', () => {
    expect(run('send toast to user; assign heat := 4;')?.controls).toEqual([
      { kind: 'send', name: 'send', text: 'toast to user' },
      { kind: 'assign', name: 'assign', text: 'heat := 4' },
    ]);
  });

  it('keeps performed steps, prefixes, and documentation of an action usage', () => {
    const usage = parse(`package Flow {
      action toast : Toast {
        doc /* Browns bread. */
        ref action warm;
        perform heater.heat;
      }
    }`).getActionUsages()[0];
    expect(usage).toMatchObject({
      name: 'toast',
      typeName: 'Toast',
      doc: 'Browns bread.',
      actions: ['warm', 'heat'],
      performs: ['heat'],
      stepPrefixes: { warm: { prefixes: ['ref'] } },
    });
  });

  it('skips an action usage without a name', () => {
    expect(parse('package Flow { action; action a; }').getActionUsages().map((usage) => usage.name)).toEqual(['a']);
  });

  it('keeps performs and prefixes of steps in a case', () => {
    const usage = parse(`package Flow {
      use case make { ref action warm; perform heater.heat; }
    }`).getConstructUsages()[0];
    expect(usage).toMatchObject({ actions: ['warm', 'heat'], performs: ['heat'], stepPrefixes: { warm: { prefixes: ['ref'] } } });
  });
});

describe('constraints, requirements, and cases', () => {
  it('reads the result and parameters of a calculation', () => {
    const definitions = parse(`package Calc {
      calc def Mean { in a : Real[2]; b; return m : Real[1]; }
      calc def Bare { return m; }
      calc def Empty;
    }`).getConstructDefs();
    expect(definitions[0]).toMatchObject({
      parameters: [
        { name: 'a', direction: 'in', typeName: 'Real', multiplicity: '2' },
        { name: 'b' },
        { name: 'm', direction: 'out', typeName: 'Real', multiplicity: '1' },
      ],
    });
    expect(definitions[1]).toMatchObject({ parameters: [{ name: 'm', direction: 'out' }] });
    expect(definitions.map((definition) => definition.result)).toEqual([undefined, undefined, undefined]);
  });

  it.each([
    ['an unnamed return', 'return : Real;', [{ direction: 'out', name: '', typeName: 'Real' }], undefined],
    ['a return with a value', 'return r : Real = s * 2;', [{ direction: 'out', name: 'r', typeName: 'Real', value: 's * 2' }], undefined],
    ['a result expression', 'in s : Real; s * 2', [{ direction: 'in', name: 's', typeName: 'Real' }], 's * 2'],
    ['a redefined parameter', 'in :>> s = 3;', [{ direction: 'in', name: ':>> s', value: '3' }], undefined],
  ])('reads %s in a definition and a usage', (_form, body, parameters, result) => {
    const db = parse(`package Calc { calc def D { ${body} } calc u { ${body} } constraint c { ${body} } }`);
    for (const calculation of [...db.getConstructDefs(), ...db.getConstructUsages()]) {
      expect(calculation.parameters).toEqual(parameters);
      expect(calculation.result).toBe(result);
    }
    expect(db.getConstructUsages()).toHaveLength(2);
  });

  it('keeps attributes, nested calculations, and steps out of the parameters', () => {
    const [definition] = parse(`package Calc {
      calc def D { doc /* Mean. */ in s : Real; attribute t : Real; calc sub : W; calc bare; action step { in x; } return r; }
    }`).getConstructDefs();
    expect(definition).toMatchObject({ calcs: ['sub : W', 'bare'], doc: 'Mean.', attributes: [{ name: 't', typeName: 'Real' }] });
    expect(definition?.parameters.map((parameter) => parameter.name)).toEqual(['s', 'r']);
  });

  it('does not name a nameless calculation or constraint after its parameter', () => {
    const db = parse('package Calc { calc { in a : Real; return m; } constraint { in x : Real; x < 1 } }');
    expect(db.getConstructUsages()).toEqual([]);
  });

  it('separates assumed from required constraints of a concern and a viewpoint', () => {
    const db = parse(`package Views {
      concern def Safety {
        subject s;
        stakeholder cook : Person;
        stakeholder owner;
        assume constraint { heat < 5 }
        require constraint { mass < 9 }
      }
      viewpoint safe {
        subject s;
        stakeholder cook : Person;
        stakeholder owner;
        frame concern Safety;
        assume constraint { heat < 5 }
        require constraint { mass < 9 }
      }
    }`);
    const constraints = [
      { kind: 'assume', text: 'heat < 5' },
      { kind: 'require', text: 'mass < 9' },
    ];
    const shared = { subject: { name: 's' }, stakeholders: ['cook : Person', 'owner'], constraints };
    expect(db.getConstructDefs()[0]).toMatchObject(shared);
    expect(db.getConstructUsages()[0]).toMatchObject(shared);
  });

  it('reads verified requirements and included use cases by reference and by declaration', () => {
    const definitions = parse(`package Cases {
      verification def Test {
        subject unit;
        objective goal {
          verify limitHeat;
          verify requirement ownLimit : Limit;
          verify requirement bare;
        }
      }
      use case def Use {
        subject unit : Toaster;
        actor cook : Person;
        actor guest;
        include toast;
        include use case clean : Clean;
        include use case rest;
      }
      analysis def Study { calc mean : Mean; calc sum; }
    }`).getConstructDefs();
    expect(definitions[0]).toMatchObject({
      subject: { name: 'unit' },
      objectives: ['goal'],
      verifies: ['limitHeat', 'ownLimit : Limit', 'bare'],
    });
    expect(definitions[1]).toMatchObject({
      subject: { name: 'unit', typeName: 'Toaster' },
      actors: ['cook : Person', 'guest'],
      includes: ['toast', 'clean : Clean', 'rest'],
    });
    expect(definitions[2]).toMatchObject({ calcs: ['mean : Mean', 'sum'] });
  });

  it('records an assertion by reference and by declaration', () => {
    const db = parse(`package Rules {
      part def Toaster {
        assert Limits::cool;
        assert constraint warm : Warm;
      }
      assert constraint { 1 < 2 }
    }`);
    expect(db.getAssertions().map(({ source, target }) => `${source} -> ${target}`)).toEqual(['Toaster -> cool', 'Toaster -> warm']);
    expect(db.getConstructUsages()).toHaveLength(1);
    expect(db.getConstructUsages()[0]).toMatchObject({ name: 'warm', typeName: 'Warm', keyword: 'assert constraint' });
  });

  it('lists unnamed and negated assertions on their owner', () => {
    const body = `
      assert constraint { t < 1 }
      assert constraint : C;
      assert constraint;
      assert not constraint { t > 9 }
      assert not constraint cold : C;
      assert not Limits::k;
      assert constraint warm : C { in a = 3; }`;
    const rows = [
      '{t < 1}',
      ': C',
      'not {t > 9}',
      'not cold : C',
      'not Limits::k',
    ];
    const db = parse(`package Rules { part def P { ${body} } part p { ${body} } assert not constraint alone : C; }`);
    expect(db.getPartDefs()[0]?.assertConstraints).toEqual(rows);
    expect(db.getUsages()[0]).toMatchObject({ name: 'p', assertConstraints: rows });
    expect(db.getAssertions().map(({ source, target }) => `${source} -> ${target}`)).toEqual(['P -> warm', 'p -> warm']);
    expect(db.getConstructUsages().map(({ name, keyword }) => `${keyword} ${name}`)).toEqual([
      'assert constraint warm',
      'assert constraint warm',
      'assert not constraint alone',
    ]);
    expect(db.getConstructUsages()[0]?.parameters).toEqual([{ direction: 'in', name: 'a', value: '3' }]);
  });
});

describe('states', () => {
  it('reads nested regions, entry steps, and unnamed members', () => {
    const definition = parse(`package States {
      state def Heating :> Base {
        doc /* Warms up. */
        entry; then cold;
        state cold;
        state cold;
        state;
        state hot parallel {
          entry action start;
          do action burn;
          exit action stop;
          state inner;
          state other;
        }
        exhibit state shown;
        transition first cold accept go if ready do action ping then hot;
      }
    }`).getStateDefs()[0];
    expect(definition).toMatchObject({ specializes: ['Base'], doc: 'Warms up.' });
    expect(definition?.states.map((state) => state.name)).toEqual(['cold', 'hot', 'shown']);
    expect(definition?.states[1]).toMatchObject({ parallel: true, entry: 'start', do: 'burn', exit: 'stop' });
    expect(definition?.states[2]).toMatchObject({ exhibit: true });
    expect(definition?.transitions).toEqual([
      { source: 'entry', target: 'cold' },
      { source: 'cold', target: 'hot', trigger: 'go', guard: 'ready', effect: 'ping' },
    ]);
  });

  it('keeps the behavior of an exhibited state with its own body', () => {
    const db = parse(`package States {
      part def Toaster {
        exhibit state modes : Modes parallel {
          entry action start;
          do action burn;
          exit action stop;
          state off;
        }
      }
    }`);
    expect(db.getExhibits()).toMatchObject([{ source: 'Toaster', target: 'modes' }]);
    expect(db.getStateUsages()[0]).toMatchObject({
      name: 'modes', typeName: 'Modes', exhibit: true, parallel: true, entry: 'start', do: 'burn', exit: 'stop',
    });
  });
});

describe('annotations and names', () => {
  it('joins an owned metadata feature to its owner and keeps typed and untyped forms', () => {
    const db = parse(`package Notes {
      metadata safety : Safety about Toaster { level = 2; }
      part def Toaster { metadata Review { approved; } }
    }`);
    expect(db.getMetadataFeatures()).toMatchObject([
      { decl: 'safety : Safety', values: ['level = 2'], about: ['Toaster'] },
      { decl: 'Review', values: ['approved'], about: ['Toaster'] },
    ]);
  });

  it('keeps the name of a documentation comment', () => {
    const definitions = parse(`package Notes {
      part def A { doc Purpose /* Heats bread. */ }
      part def B { doc Purpose /* */ }
      part def C { doc /* */ }
    }`).getPartDefs();
    expect(definitions.map((definition) => definition.doc)).toEqual(['Purpose\nHeats bread.', 'Purpose', undefined]);
  });

  it('reads dependency ends inside a body and its names', () => {
    expect(
      parse('package Links { dependency <d> uses from A::a, b to c { doc /* Why. */ } dependency a to c; }').getDependencies(),
    ).toMatchObject([
      { name: 'uses', shortName: 'd', clients: ['A::a', 'b'], suppliers: ['c'] },
      { clients: ['a'], suppliers: ['c'] },
    ]);
  });

  it('reads an unnamed representation', () => {
    expect(parse('package Notes { language "ocl" /* true */ rep r language "alf" /* a */ }').getRepresentations()).toMatchObject([
      { language: 'ocl', body: 'true' },
      { name: 'r', language: 'alf', body: 'a' },
    ]);
  });

  it('keeps documentation out of the literals of an enumeration', () => {
    expect(parse('package E { enum def Level { doc /* Heat. */ low; enum high; } }').getEnumDefs()[0]).toMatchObject({
      doc: 'Heat.',
      literals: ['low', 'high'],
    });
  });
});

describe('connections, flows, and views', () => {
  it('names a binding and keeps an unnamed allocation with two ends', () => {
    const db = parse(`package Links {
      part a; part b;
      binding same bind a = b;
      bind Links::a = b;
      allocate a to b;
      allocation named;
      allocation;
    }`);
    expect(db.getBindings()).toMatchObject([
      { name: 'same', source: 'a', target: 'b' },
      { source: 'Links::a', target: 'b' },
    ]);
    expect(db.getAllocations()).toMatchObject([{ source: 'a', target: 'b' }, { name: 'named' }]);
  });

  it('keeps a flow without ends as a usage', () => {
    expect(parse('package Links { flow heat : Heat; flow bare; }').getConstructUsages()).toMatchObject([
      { kind: 'flow', name: 'heat', typeName: 'Heat' },
      { kind: 'flow', name: 'bare' },
    ]);
  });

  it('reads renderings and exposed elements of a view', () => {
    const db = parse(`package Views {
      view def Tree { render rendering plain; render rendering tree : asTree; filter @Safety; }
      view tree : Tree {
        expose Views::Toaster;
        expose Views::*;
        expose Views::**;
        satisfy readable;
        render rendering plain;
        render rendering drawn : asTree;
      }
      view { expose Views::Toaster; }
    }`);
    expect(db.getConstructDefs()[0]).toMatchObject({ renderings: ['plain', 'tree : asTree'], filters: ['@ Safety'] });
    expect(db.getViewUsages()).toHaveLength(1);
    expect(db.getViewUsages()[0]).toMatchObject({ name: 'tree', renderings: ['plain', 'drawn : asTree'] });
    expect(db.getExposes().map(({ view, target, kind }) => `${view} ${kind} ${target}`)).toEqual([
      'tree member Views::Toaster',
      'tree toplevel Views',
      'tree recursive Views',
      'view member Views::Toaster',
    ]);
    expect(db.getSatisfactions()).toMatchObject([{ requirement: 'readable', by: 'tree' }]);
  });

  it('reads lifelines, messages, and successions of an occurrence', () => {
    const sequence = parse(`package Timing {
      occurrence toasting {
        doc /* One slice. */
        part lever : Lever { event occurrence pressed; attribute force; }
        part element;
        attribute time;
        message start of Signal from lever.pressed to element.heated;
        message lever.pressed to element.heated;
        first lever.pressed then element.heated;
      }
    }`).getSequences()[0];
    expect(sequence?.lifelines).toEqual([
      { name: 'lever', typeName: 'Lever', events: ['pressed'] },
      { name: 'element', events: [] },
    ]);
    expect(sequence?.messages).toEqual([
      { source: 'lever.pressed', target: 'element.heated', name: 'start', payload: 'Signal' },
      { source: 'lever.pressed', target: 'element.heated' },
    ]);
    expect(sequence?.successions).toEqual([{ source: 'lever.pressed', target: 'element.heated' }]);
  });

  it('finds the shape of a spatial item from its type, its definition, or its redefined shape', () => {
    const items = parse(`package Shapes {
      item def Tray :> ShapeItems::Box;
      item ball : ShapeItems::Sphere { attribute mass = 4 [kg]; attribute heat = 9; }
      item tray : Tray;
      item odd { item :>> shape : Blob; part inner; }
      item cone { item :>> shape : Cone; }
      item plain : Bread;
    }`).getSpatialItems();
    expect(items).toMatchObject([
      { name: 'ball', shape: 'Sphere', quantity: 'mass = 4 [kg]' },
      { name: 'tray', shape: 'Box' },
      { name: 'odd', shape: 'Blob' },
      { name: 'cone', shape: 'Cone' },
    ]);
  });

  it('lists variants and states with their prefixes', () => {
    const definition = parse(`package Parts {
      variation part def Color {
        variant part red : Red;
        variant ref part blue;
        variant part;
        #fresh state glow : Glow :> base [2];
        state;
      }
    }`).getPartDefs()[0];
    expect(definition).toMatchObject({ variants: ['red : Red', 'ref blue'], states: ['#fresh glow : Glow :> base [2]'] });
  });
});

describe('text as the author wrote it', () => {
  it('names the receiver and the port of send and accept actions', () => {
    const texts = run(`
      action a send S(1, 2) via p to q; action b send s to q; action c send s via p; action d send x;
      action e accept m : M via a.p; action f accept when x > 5; action g accept after 5 [s];
      action h accept m   :
        M;
    `)?.controls?.map((control) => control.text);
    expect(texts).toEqual([
      'S(1, 2) via p to q',
      's to q',
      's via p',
      'x',
      'm : M via a.p',
      'when x > 5',
      'after 5 [s]',
      'm : M',
    ]);
  });

  it('keeps the whole path and value of an assignment', () => {
    const texts = run('assign x := y + 1; assign a.b.c := f(1, 2); assign x:=y+1;')?.controls?.map((control) => control.text);
    expect(texts).toEqual(['x := y + 1', 'a.b.c := f(1, 2)', 'x := y+1']);
  });

  it('keeps the spacing of a transition trigger', () => {
    const definition = parse(`state def S { state a; state b;
      transition first a accept m : M via p then b;
      transition first b accept when x > 5 then a;
    }`).getStateDefs()[0];
    expect(definition?.transitions.map((transition) => transition.trigger)).toEqual(['m : M via p', 'when x > 5']);
  });
});

describe('a nameless redefinition', () => {
  it('takes the name of what it redefines when it is nested', () => {
    const db = parse(`
      part def B :> A { part :>> A::w { part :>> u; } port :>> q; }
      part b : B { part :>> w; part named :>> w; port :>> q : ~Q; }
      part :>> b;
    `);
    const nested = db.getUsages().filter((usage) => usage.owner === 'B');
    expect(nested.map((usage) => usage.name)).toEqual(['w', 'q']);
    expect(nested[0]).toMatchObject({ redefines: 'A::w', children: [{ name: 'u', owner: 'w' }] });
    const [first, second] = db.getRootPartUsages();
    expect(first?.children?.map((child) => child.name)).toEqual(['w', 'named']);
    expect(first?.ports?.map((port) => port.name)).toEqual(['q']);
    expect(second?.name).toBe('');
  });
});

describe('bodies that are not drawn yet', () => {
  it.each(['state s { BODY }', '#Safety k { BODY }', 'part a { ref r { BODY } }', 'part a { timeslice t { BODY } }'])(
    'keeps the content of %s out of its owner',
    (source) => {
      const db = parse(source.replace('BODY', 'part leak; attribute leak2; port leak3;'));
      expect(JSON.stringify([db.getUsages(), db.getRootPartUsages()])).not.toContain('leak');
    },
  );
});
