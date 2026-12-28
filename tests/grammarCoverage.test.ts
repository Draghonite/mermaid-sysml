/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { extractDiagramHeader } from '../src/parser/diagramHeader.js';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

describe('diagram header', () => {
  it('blanks frontmatter, comments, and a title', () => {
    const header = extractDiagramHeader(`\uFEFF---
title: Ignored frontmatter
---
%% notation: sysmlv2
sysml-beta // heading
/* between */
// trailing note
title   Coverage Diagram  
part def Axle;
`);

    expect(header.title).toBe('Coverage Diagram');
    expect(header.source).toContain('part def Axle;');
    expect(header.source).not.toMatch(/sysml/);
    expect(header.source).not.toMatch(/%%/);
  });

  it('keeps a title inside a package and ignores strings and a dangling brace', () => {
    const header = extractDiagramHeader(`sysml
title First
package P {
  title NotADirective
  attribute msg : String = "a\\"b";
  attribute flag : String = 'yes';
}
title Second
}
attribute open = "unterminated
`);

    expect(header.title).toBe('Second');
    expect(header.source).toContain('title NotADirective');
    expect(header.source).toContain('"a\\"b"');
  });

  it('leaves SysML text unchanged when there is no diagram keyword', () => {
    const header = extractDiagramHeader('part def Lone;');
    expect(header.title).toBeUndefined();
    expect(header.docs).toBeUndefined();
    expect(header.source).toContain('part def Lone;');
  });

  it('blanks a top-level docs directive and leaves a package doc alone', () => {
    const header = extractDiagramHeader(`sysml-beta
docs
package P {
  doc /* Kept. */
}
`);
    expect(header.docs).toBe(true);
    expect(header.source).not.toMatch(/^\s*docs\s*$/m);
    expect(header.source).toContain('doc /* Kept. */');
  });

  it('blanks top-level constraints and metadata directives', () => {
    const header = extractDiagramHeader(`sysml-beta
constraints
metadata
package P {
  doc /* Kept. */
}
`);
    expect(header.constraints).toBe(true);
    expect(header.metadata).toBe(true);
    expect(header.source).not.toMatch(/^\s*constraints\s*$/m);
    expect(header.source).not.toMatch(/^\s*metadata\s*$/m);
    expect(header.source).toContain('package P {');
  });

  it('sets showConstraints and showMetadata on SysmlDB from diagram header and supports first as identifier', () => {
    const db = new SysmlDB();
    parseSysml(
      `sysml-beta
constraints
metadata
package P {
  part first;
  action first;
}
`,
      db,
    );
    expect(db.getShowConstraints()).toBe(true);
    expect(db.getShowMetadata()).toBe(true);
    const usages = db.getUsages();
    expect(usages.some((u) => u.name === 'first')).toBe(true);
    expect(db.getActionUsages().some((u) => u.name === 'first')).toBe(true);
  });
});

describe('SysML grammar forms outside the original diagram subset', () => {
  it('records library packages, nested definitions, imports, and ignored elements', () => {
    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta
      package Outer {
        doc note /* Named documentation. */
        doc /* Second documentation line. */
        doc /* */
        alias Short for Other;
        filter true;
        protected import ScalarValues::*;
        action def IgnoredAction;
        attribute def Mass;
        part def Holder {
          private import ISQ::*;
          part def Nested;
          attribute msg : String = "a\\"b";
        }
        port def Signal {
          doc /* Port flows. */
          attribute skipped : Real;
          in torque : Real;
          ref spare : Real;
        }
        interface def Link {
          end port hub : Signal;
        }
        interface mount : Link;
        connection wire;
        connection named connect left to right;
        connect (left, right, extra);
        part : Engine;
        part ;
      }
      library package Lib {
        package Inner {
          part def Item;
        }
      }
      `,
      db,
    );

    expect(db.getPackages()).toEqual([
      {
        name: 'Outer',
        doc: 'note\nNamed documentation.\nSecond documentation line.',
      },
      { name: 'Inner', parent: 'Lib' },
      { name: 'Lib' },
    ]);
    expect(db.getImports()).toEqual([
      { path: 'ScalarValues::*', packageName: 'Outer' },
      { path: 'ISQ::*', visibility: 'private', packageName: 'Outer' },
    ]);
    expect(db.getPartDefs().map((definition) => definition.name)).toEqual(['Nested', 'Holder', 'Item']);
    expect(db.getPartDefs()[0]).toMatchObject({ name: 'Nested', packageName: 'Outer' });
    expect(db.getPortDefs()[0]).toMatchObject({
      name: 'Signal',
      packageName: 'Outer',
      doc: 'Port flows.',
      flows: [{ direction: 'in', name: 'torque', typeName: 'Real' }],
    });
    expect(db.getInterfaceDefs()[0]).toMatchObject({
      name: 'Link',
      ends: [{ name: 'hub', typeName: 'Signal' }],
    });
    expect(db.getConnections()).toEqual([
      { source: 'left', target: 'right', name: 'named', packageName: 'Outer' },
      { source: 'left', target: 'right', furtherEnds: ['extra'], packageName: 'Outer' },
    ]);
    expect(db.getUsages()).toContainEqual({
      kind: 'attribute',
      name: 'msg',
      typeName: 'String',
      owner: 'Holder',
      value: '"a\\"b"',
    });
    expect(db.getUsages()).toContainEqual({
      kind: 'part',
      name: '',
      typeName: 'Engine',
      packageName: 'Outer',
    });
    expect(db.getUsages()).toContainEqual({
      kind: 'part',
      name: '',
      typeName: '',
      packageName: 'Outer',
    });
    expect(db.getActionDefs()).toContainEqual({
      name: 'IgnoredAction',
      packageName: 'Outer',
      parameters: [],
      actions: [],
      successions: [],
    });
    expect(db.getConstructDefs()).toContainEqual(
      expect.objectContaining({ kind: 'attribute', name: 'Mass', packageName: 'Outer' }),
    );
  });

  it('copies multiplicity onto a boundary port synthesized from a part definition', () => {
    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta
      part def Axle {
        port hub : Signal[2];
      }
      part vehicle : Vehicle {
        part axle : Axle;
        connect axle.hub to axle.hub;
      }
      `,
      db,
    );

    const vehicle = db.getRootPartUsages().find((usage) => usage.name === 'vehicle');
    const axle = vehicle?.children?.find((child) => child.name === 'axle');
    expect(axle?.ports).toEqual([
      {
        kind: 'port',
        name: 'hub',
        typeName: 'Signal',
        conjugate: false,
        multiplicity: '2',
        owner: 'axle',
      },
    ]);
  });

  it('resolves qualified port names and skips boundary ports it cannot place', () => {
    const db = new SysmlDB();
    parseSysml(
      `
      sysml
      package Outer {
        port def Signal;
      }
      `,
      db,
    );
    expect(db.resolvePortDef('Outer::Signal')?.packageName).toBe('Outer');
    expect(db.resolvePortDef('Nope')).toBeUndefined();

    const manual = new SysmlDB();
    manual.addPartDef({ name: 'Axle' });
    manual.addUsage({ kind: 'port', name: 'bare', owner: 'Axle', conjugate: false });
    manual.addUsage({
      kind: 'part',
      name: 'vehicle',
      typeName: 'Vehicle',
      children: [
        {
          kind: 'part',
          name: 'axle',
          typeName: 'Axle',
          ports: [{ kind: 'port', name: 'hub', conjugate: false }],
        },
      ],
      connections: [
        { source: 'hub', target: 'bare' },
        { source: 'axle.', target: 'gone.hub' },
        { source: 'axle.hub', target: 'axle.bare' },
      ],
    });
    manual.finalize();
    const axle = manual.getRootPartUsages()[0]?.children?.[0];
    expect(axle?.ports?.map((port) => port.name)).toEqual(['hub', 'bare']);
    expect(axle?.ports?.find((port) => port.name === 'bare')?.typeName).toBeUndefined();
  });

  it('renders untyped features and interface flows', async () => {
    const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
    prototype.getBBox ??= () =>
      ({
        x: 0,
        y: 0,
        width: 320,
        height: 240,
        top: 0,
        left: 0,
        right: 320,
        bottom: 240,
        toJSON() {
          return this;
        },
      }) as DOMRect;

    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta
      part def Box {
        attribute bare;
      }
      port def BareIF {
        in torque;
      }
      interface def Link {
        doc /* linked */
        end a : BareIF;
        end b : BareIF;
        flow a.torque to b.torque;
      }
      `,
      db,
    );
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'coverage-render';
    document.body.append(host);
    try {
      await renderer.draw('sysml-beta', host.id, '1', { db });
      expect(host.textContent).toContain('bare');
      expect(host.textContent).toContain('in torque');
      expect(host.textContent).toContain('a.torque → b.torque');
      expect(host.textContent).not.toContain('linked');
    } finally {
      host.remove();
    }
  });
});
