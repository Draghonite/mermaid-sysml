import { describe, expect, it } from 'vitest';
import { sysmlDiagram } from '../src/index.js';
import { parser } from '../src/parser/sysmlParser.js';
import { SysmlDB } from '../src/sysmlDb.js';

const wrapped = `---
title: Ignored frontmatter
---
%% comment before the keyword
sysml-beta
title Vehicle Assembly
part def Vehicle {
  part engine : Engine;
  port fuelCmd;
}
part def Engine {
  port torque;
}
`;

const diagram = `sysml-beta
title Vehicle Assembly
part def Vehicle {
  part engine : Engine;
  port fuelCmd;
}
part def Engine {
  port torque;
}
`;

describe('sysml diagram plugin', () => {
  it('detects sysml-beta after frontmatter and comments are stripped', () => {
    expect(sysmlDiagram.id).toBe('sysml');
    expect(sysmlDiagram.detector(wrapped)).toBe(true);
    expect(sysmlDiagram.detector('sysml-beta')).toBe(true);
    expect(sysmlDiagram.detector('   sysml\npart def Vehicle {\n}')).toBe(true);
    expect(sysmlDiagram.detector('flowchart TD\nA-->B')).toBe(false);
    expect(sysmlDiagram.detector('sysmlv2')).toBe(false);
  });

  it('parses part defs, parts, and ports into an isolated SysmlDB', () => {
    const db = new SysmlDB();
    parser.parser!.yy = db;
    parser.parse(diagram);

    expect(db.getDiagramTitle()).toBe('Vehicle Assembly');
    expect(db.getBlocks()).toEqual([
      {
        name: 'Vehicle',
        parts: [{ name: 'engine', typeName: 'Engine' }],
        ports: [{ name: 'fuelCmd' }],
      },
      {
        name: 'Engine',
        parts: [],
        ports: [{ name: 'torque' }],
      },
    ]);

    db.clear();
    expect(db.getDiagramTitle()).toBe('');
    expect(db.getBlocks()).toEqual([]);

    const other = new SysmlDB();
    parser.parser!.yy = other;
    parser.parse('sysml\npart def Wheel {\n  port axle;\n}\n');
    expect(other.getBlocks()).toEqual([
      { name: 'Wheel', parts: [], ports: [{ name: 'axle' }] },
    ]);
    expect(db.getBlocks()).toEqual([]);
  });
});
