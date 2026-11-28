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

const bdd = `sysml-beta
port def FuelCmd;
port def FastFuel :> FuelCmd;
part def Vehicle {
  attribute mass : Real = 1400;
  attribute alias : String[0..1];
  part engine : Engine[1];
  part wheels : Wheel[4];
  part spare[1..*] : Wheel;
  part optional : Kit[*];
  part ghost : Missing;
  port fuelCmd : FuelCmd;
  port fuelReturn : ~FuelCmd[1];
}
part def Engine {
  port torque;
}
part def Wheel;
part def Kit;
part def SportsCar :> Vehicle;
connect fuelCmd to torque;
connect Vehicle.fuelReturn to Engine.torque;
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

  it('keeps definitions and usages separate and infers composition', () => {
    const db = new SysmlDB();
    parser.parser!.yy = db;
    parser.parse(diagram);

    expect(db.getDiagramTitle()).toBe('Vehicle Assembly');
    expect(db.getDefinitions()).toEqual([
      { kind: 'part', name: 'Vehicle' },
      { kind: 'part', name: 'Engine' },
    ]);
    expect(db.getUsages()).toEqual([
      { kind: 'part', name: 'engine', typeName: 'Engine', owner: 'Vehicle' },
      { kind: 'port', name: 'fuelCmd', owner: 'Vehicle', conjugate: false },
      { kind: 'port', name: 'torque', owner: 'Engine', conjugate: false },
    ]);
    expect(db.getRelationships()).toEqual([
      { kind: 'composition', source: 'Vehicle', target: 'Engine', label: 'engine' },
    ]);

    db.clear();
    expect(db.getDiagramTitle()).toBe('');
    expect(db.getDefinitions()).toEqual([]);
    expect(db.getUsages()).toEqual([]);
    expect(db.getConnections()).toEqual([]);
    expect(db.getRelationships()).toEqual([]);

    const other = new SysmlDB();
    parser.parser!.yy = other;
    parser.parse('sysml\npart def Wheel {\n  port axle;\n}\n');
    expect(other.getDefinitions()).toEqual([{ kind: 'part', name: 'Wheel' }]);
    expect(other.getUsages()).toEqual([{ kind: 'port', name: 'axle', owner: 'Wheel', conjugate: false }]);
    expect(db.getUsages()).toEqual([]);
  });

  it('parses specialization, multiplicities, conjugate ports, attributes, and connect', () => {
    const db = new SysmlDB();
    parser.parser!.yy = db;
    parser.parse(bdd);

    expect(db.getDefinitions()).toEqual([
      { kind: 'port', name: 'FuelCmd' },
      { kind: 'port', name: 'FastFuel', specializes: 'FuelCmd' },
      { kind: 'part', name: 'Vehicle' },
      { kind: 'part', name: 'Engine' },
      { kind: 'part', name: 'Wheel' },
      { kind: 'part', name: 'Kit' },
      { kind: 'part', name: 'SportsCar', specializes: 'Vehicle' },
    ]);
    expect(db.getUsages()).toEqual([
      { kind: 'attribute', name: 'mass', typeName: 'Real', owner: 'Vehicle', value: '1400' },
      { kind: 'attribute', name: 'alias', typeName: 'String', owner: 'Vehicle', multiplicity: '0..1' },
      { kind: 'part', name: 'engine', typeName: 'Engine', owner: 'Vehicle', multiplicity: '1' },
      { kind: 'part', name: 'wheels', typeName: 'Wheel', owner: 'Vehicle', multiplicity: '4' },
      { kind: 'part', name: 'spare', typeName: 'Wheel', owner: 'Vehicle', multiplicity: '1..*' },
      { kind: 'part', name: 'optional', typeName: 'Kit', owner: 'Vehicle', multiplicity: '*' },
      { kind: 'part', name: 'ghost', typeName: 'Missing', owner: 'Vehicle' },
      {
        kind: 'port',
        name: 'fuelCmd',
        owner: 'Vehicle',
        typeName: 'FuelCmd',
        conjugate: false,
      },
      {
        kind: 'port',
        name: 'fuelReturn',
        owner: 'Vehicle',
        typeName: 'FuelCmd',
        conjugate: true,
        multiplicity: '1',
      },
      { kind: 'port', name: 'torque', owner: 'Engine', conjugate: false },
    ]);
    expect(db.getConnections()).toEqual([
      { source: 'fuelCmd', target: 'torque' },
      { source: 'Vehicle.fuelReturn', target: 'Engine.torque' },
    ]);
    expect(db.getRelationships()).toEqual([
      { kind: 'specialization', source: 'FastFuel', target: 'FuelCmd' },
      { kind: 'specialization', source: 'SportsCar', target: 'Vehicle' },
      { kind: 'composition', source: 'Vehicle', target: 'Engine', label: 'engine', multiplicity: '1' },
      { kind: 'composition', source: 'Vehicle', target: 'Wheel', label: 'wheels', multiplicity: '4' },
      { kind: 'composition', source: 'Vehicle', target: 'Wheel', label: 'spare', multiplicity: '1..*' },
      { kind: 'composition', source: 'Vehicle', target: 'Kit', label: 'optional', multiplicity: '*' },
      { kind: 'connect', source: 'fuelCmd', target: 'torque' },
      { kind: 'connect', source: 'Vehicle.fuelReturn', target: 'Engine.torque' },
    ]);
  });
});
