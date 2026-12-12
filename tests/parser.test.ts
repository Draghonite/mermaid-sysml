import { describe, expect, it } from 'vitest';
import { parser, parseSysml } from '../src/parser/sysmlParser.js';
import { sysmlDiagram } from '../src/index.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { vehicleDefinitions } from './vehicleDefinitions.js';
import { bindMermaidConfig, sysmlNotation } from '../src/sysmlConfig.js';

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
  attribute label : String[0..1];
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
      { kind: 'port', name: 'FastFuel', specializes: ['FuelCmd'] },
      { kind: 'part', name: 'Vehicle' },
      { kind: 'part', name: 'Engine' },
      { kind: 'part', name: 'Wheel' },
      { kind: 'part', name: 'Kit' },
      { kind: 'part', name: 'SportsCar', specializes: ['Vehicle'] },
    ]);
    expect(db.getUsages()).toEqual([
      { kind: 'attribute', name: 'mass', typeName: 'Real', owner: 'Vehicle', value: '1400' },
      { kind: 'attribute', name: 'label', typeName: 'String', owner: 'Vehicle', multiplicity: '0..1' },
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

  it('parses specializes keyword and comma-separated multiple supertypes', () => {
    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta bdd
      part def GasVehicle;
      part def ElectricVehicle;
      part def Hybrid specializes GasVehicle, ElectricVehicle;
      `,
      db,
    );

    expect(db.getPartDefs()[2]).toEqual({
      name: 'Hybrid',
      specializes: ['GasVehicle', 'ElectricVehicle'],
    });
    expect(db.getRelationships()).toEqual([
      { kind: 'specialization', source: 'Hybrid', target: 'GasVehicle' },
      { kind: 'specialization', source: 'Hybrid', target: 'ElectricVehicle' },
    ]);
  });

  it('parses the VehicleDefinitions package from Mermaid issue 6317', () => {
    const db = new SysmlDB();
    parser.parser!.yy = db;
    expect(() => parser.parse(vehicleDefinitions)).not.toThrow();

    expect(db.getPackages()).toEqual([
      {
        name: 'VehicleDefinitions',
        doc: 'Example vehicle definitions model.',
      },
    ]);
    expect(db.getImports()).toEqual([
      { visibility: 'private', path: 'ScalarValues::*', packageName: 'VehicleDefinitions' },
      { visibility: 'private', path: 'Quantities::*', packageName: 'VehicleDefinitions' },
      { visibility: 'private', path: 'MeasurementReferences::*', packageName: 'VehicleDefinitions' },
      { visibility: 'private', path: 'ISQ::*', packageName: 'VehicleDefinitions' },
      { visibility: 'private', path: 'SI::*', packageName: 'VehicleDefinitions' },
    ]);
    expect(db.getPartDefs()).toEqual([
      {
        name: 'Vehicle',
        packageName: 'VehicleDefinitions',
      },
      { name: 'Transmission', packageName: 'VehicleDefinitions' },
      { name: 'AxleAssembly', packageName: 'VehicleDefinitions' },
      { name: 'Axle', packageName: 'VehicleDefinitions' },
      { name: 'Wheel', packageName: 'VehicleDefinitions' },
      { name: 'Lugbolt', packageName: 'VehicleDefinitions' },
    ]);
    expect(db.getPortDefs()).toEqual([
      {
        name: 'DriveIF',
        packageName: 'VehicleDefinitions',
        flows: [{ direction: 'in', name: 'driveTorque', subsets: 'ISQ::torque' }],
      },
      {
        name: 'AxleMountIF',
        packageName: 'VehicleDefinitions',
        flows: [{ direction: 'out', name: 'transferredTorque', subsets: 'ISQ::torque' }],
      },
      {
        name: 'WheelHubIF',
        packageName: 'VehicleDefinitions',
        flows: [{ direction: 'in', name: 'appliedTorque', subsets: 'ISQ::torque' }],
      },
    ]);
    expect(db.getInterfaceDefs()).toEqual([
      {
        name: 'Mounting',
        packageName: 'VehicleDefinitions',
        doc: 'The definition of the interface for mounting a Wheel to an Axle.',
        ends: [
          { name: 'axleMount', typeName: 'AxleMountIF' },
          { name: 'hub', typeName: 'WheelHubIF' },
        ],
        flows: [{ source: 'axleMount.transferredTorque', target: 'hub.appliedTorque' }],
      },
    ]);
    expect(db.getUsages()).toEqual([
      { kind: 'attribute', name: 'mass', subsets: 'ISQ::mass', owner: 'Vehicle' },
      {
        kind: 'port',
        name: 'leftMountingPoint',
        typeName: 'AxleMountIF',
        owner: 'Axle',
        conjugate: false,
      },
      {
        kind: 'port',
        name: 'rightMountingPoint',
        typeName: 'AxleMountIF',
        owner: 'Axle',
        conjugate: false,
      },
      { kind: 'port', name: 'hub', typeName: 'WheelHubIF', owner: 'Wheel', conjugate: false },
      { kind: 'attribute', name: 'tighteningTorque', subsets: 'ISQ::torque', owner: 'Lugbolt' },
    ]);
    expect(db.resolvePortDef('AxleMountIF')?.name).toBe('AxleMountIF');
    expect(db.resolvePortDef('WheelHubIF')?.flows[0]?.name).toBe('appliedTorque');
    expect(db.getViewKind()).toBe('bdd');
  });

  it('reads bdd and ibd view kinds after the diagram keyword', () => {
    const ibd = new SysmlDB();
    parser.parser!.yy = ibd;
    parser.parse('sysml-beta ibd\npart def Axle;');
    expect(ibd.getViewKind()).toBe('ibd');

    const explicit = new SysmlDB();
    parser.parser!.yy = explicit;
    parser.parse('sysml bdd\npart def Axle;');
    expect(explicit.getViewKind()).toBe('bdd');

    const omitted = new SysmlDB();
    parser.parser!.yy = omitted;
    parser.parse('sysml-beta\npart def Axle;');
    expect(omitted.getViewKind()).toBe('bdd');
  });

  it('defaults notation to sysmlv2 and honors cameo config', () => {
    bindMermaidConfig(() => undefined);
    expect(sysmlNotation()).toBe('sysmlv2');
    bindMermaidConfig(() => ({ sysml: { notation: 'cameo' } }));
    expect(sysmlNotation()).toBe('cameo');
    bindMermaidConfig(() => undefined);
  });

  it('handles top-level definitions, public imports, inout flows, and identifier attribute values', () => {
    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta bdd
      public import ScalarValues::*;
      port def SignalIF {
        inout bus : Signal;
      }
      interface def SignalLink :> SignalIF {
        end src : SignalIF;
        end dst : SignalIF;
        flow src.bus to dst.bus;
      }
      enum def State {
        idle;
        active;
      }
      part def Node {
        attribute mode : State = active;
      }
      part rootNode : Node;
      port rootPort : SignalIF;
      attribute rootAttr : Real = 10;
      `,
      db,
    );

    expect(db.getImports()).toContainEqual({ visibility: 'public', path: 'ScalarValues::*' });
    expect(db.getPortDefs()[0]?.flows).toEqual([{ direction: 'inout', name: 'bus', typeName: 'Signal' }]);
    expect(db.getInterfaceDefs()[0]).toMatchObject({ name: 'SignalLink', specializes: ['SignalIF'] });
    expect(db.getEnumDefs()[0]?.name).toBe('State');
    expect(db.getUsages()).toContainEqual({
      kind: 'attribute',
      name: 'mode',
      typeName: 'State',
      owner: 'Node',
      value: 'active',
    });
  });

  it('covers attribute redefines, part-def connections, and package-level usages and connections', () => {
    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta bdd
      package OpsPkg {
        part def Unit {
          attribute mass : Real redefines baseMass = 50 [kg];
          port p1 : SignalIF;
          port p2 : SignalIF;
          connect p1 to p2;
        }
        part pkgUnit : Unit;
        port pkgPort : SignalIF;
        attribute pkgAttr : Real = 5;
        connect pkgUnit.p1 to pkgPort;
      }
      `,
      db,
    );

    expect(db.getUsages()).toContainEqual({
      kind: 'attribute',
      name: 'mass',
      typeName: 'Real',
      redefines: 'baseMass',
      value: '50',
      unit: 'kg',
      owner: 'Unit',
    });
    expect(db.getUsages()).toContainEqual({
      kind: 'part',
      name: 'pkgUnit',
      typeName: 'Unit',
      packageName: 'OpsPkg',
    });
    expect(db.getUsages()).toContainEqual({
      kind: 'port',
      name: 'pkgPort',
      typeName: 'SignalIF',
      conjugate: false,
    });
    expect(db.getUsages()).toContainEqual({
      kind: 'attribute',
      name: 'pkgAttr',
      typeName: 'Real',
      value: '5',
    });
    expect(db.getConnections()).toEqual([
      { source: 'p1', target: 'p2' },
      { source: 'pkgUnit.p1', target: 'pkgPort' },
    ]);
  });

  it('throws descriptive errors on lex errors, parse errors, and missing SysmlDB', () => {
    const db = new SysmlDB();
    expect(() => parseSysml('sysml-beta\npart def @Bad;', db)).toThrow(/SysML parse error at 2:10/);
    expect(() => parseSysml('sysml-beta\npart def `Bad;', db)).toThrow(/SysML lex error at 2:10/);
    expect(() => parseSysml('sysml-beta\npart def Broken {', db)).toThrow(/SysML parse error/);

    parser.parser!.yy = {} as never;
    expect(() => parser.parse('sysml-beta\npart def A;')).toThrow('sysml parser.yy must be a SysmlDB instance');
  });
});
