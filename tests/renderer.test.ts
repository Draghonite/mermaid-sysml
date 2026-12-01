/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { bindMermaidConfig } from '../src/sysmlConfig.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

function createHost(id: string): SVGSVGElement {
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = id;
  document.body.append(host);
  return host;
}

describe('sysmlRenderer edge cases', () => {
  it('renders nested packages, values compartment, 3+ ports, inout glyphs, and standalone connect edges', async () => {
    const source = `
      sysml-beta bdd
      package OuterPkg {
        package InnerPkg {
          port def MixedPortIF {
            in cmd : Command;
            out telemetry :> ISQ::power;
          }
          part def PackagedPart {
            attribute maxTemp : Real = 85 [C];
          }
        }
      }
      part def Controller {
        port p1 : MixedPortIF;
        port p2 : ~MixedPortIF;
        port p3;
      }
      part def Sensor {
        port sensorOut : MixedPortIF;
      }
      connect Controller.p1 to Sensor.sensorOut;
      connect p3 to Sensor.sensorOut;
    `;

    const db = new SysmlDB();
    parseSysml(source, db);
    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));

    const host = createHost('renderer-nested-pkg');
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('OuterPkg');
      expect(text).toContain('InnerPkg');
      expect(text).toContain('Controller');
      expect(text).toContain('values');
      expect(text).toContain('maxTemp = 85');
      expect(text).toContain('out telemetry :> ISQ::power');
      expect(text).toContain('p1 : MixedPortIF');
      expect(text).toContain('p2 : ~MixedPortIF');
      expect(text).toContain('p3');
      expect(host.querySelectorAll('.sysml-package')).toHaveLength(2);
      expect(host.querySelectorAll('.sysml-port')).toHaveLength(4);
      expect(host.querySelectorAll('.sysml-port-arrow')).toHaveLength(3);
      expect(host.querySelectorAll('.sysml-edge-connect')).toHaveLength(2);
    } finally {
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('renders multi-supertype specialization and cross-package generalization triangles', async () => {
    const source = `
      sysml-beta bdd
      package BasePkg {
        part def GasVehicle;
        part def ElectricVehicle;
      }
      package DerivedPkg {
        part def Hybrid specializes BasePkg::GasVehicle, BasePkg::ElectricVehicle;
      }
    `;

    const db = new SysmlDB();
    parseSysml(source, db);
    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));

    const host = createHost('renderer-multi-specializes');
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('Hybrid :> BasePkg::GasVehicle, BasePkg::ElectricVehicle');
      expect(host.querySelectorAll('.sysml-package')).toHaveLength(2);
      expect(host.querySelectorAll('.sysml-specialization-triangle')).toHaveLength(2);
    } finally {
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('renders Cameo stereotypes for interface def and enum def', async () => {
    const source = `
      sysml-beta bdd
      interface def LinkIF;
      enum def Mode {
        auto;
        manual;
      }
    `;

    const db = new SysmlDB();
    parseSysml(source, db);
    bindMermaidConfig(() => ({ sysml: { notation: 'cameo' } }));

    const host = createHost('renderer-cameo-all');
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('«interface»');
      expect(text).toContain('«enumeration»');
    } finally {
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('guards against invalid db instances and missing SVG host elements', async () => {
    await expect(renderer.draw('', 'missing-id', '11.0.0', { db: {} } as never)).rejects.toThrow(
      'sysml renderer expected a SysmlDB',
    );

    const db = new SysmlDB();
    await expect(renderer.draw('', 'non-existent-host', '11.0.0', { db } as never)).resolves.toBeUndefined();
  });

  it('renders port multiplicities, leaf IBD usages, and skips unresolved IBD connections', async () => {
    const source = `
      sysml-beta ibd
      part system : System {
        part subA : SubSystem {
          port outPort : DataIF[2];
        }
        part subB : SubSystem {
          port inPort : ~DataIF[2];
        }
        part leaf : LeafPart;
        interface link : DataLink connect subA.outPort to subB.inPort;
        connect subA.missingPort to subB.inPort;
        connect singleSegment to subB.inPort;
        connect missingChild.outPort to subB.inPort;
      }
    `;

    const db = new SysmlDB();
    parseSysml(source, db);
    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));

    const host = createHost('renderer-ibd-edges');
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('outPort : DataIF [2]');
      expect(text).toContain('inPort : ~DataIF [2]');
      expect(text).toContain('leaf : LeafPart');
      expect(text).toContain(': DataLink');
    } finally {
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('renders interface end arrows with roles, composition labels, and skips unresolved BDD port refs', async () => {
    const source = `
      sysml-beta bdd
      port def PowerIF {
        out watts : Real;
      }
      interface def PowerLink {
        end supply : PowerIF;
        end consumer : PowerIF;
        end unresolved : MissingPortIF;
      }
      part def Engine;
      part def Vehicle {
        part engine : Engine[1];
        port powerOut : PowerIF;
      }
      connect Vehicle.powerOut to Vehicle.missing;
      connect barePortA to barePortB;
    `;

    const db = new SysmlDB();
    parseSysml(source, db);
    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));

    const host = createHost('renderer-bdd-ends-and-labels');
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('supply');
      expect(text).toContain('consumer');
      expect(text).toContain('engine [1]');
      expect(host.querySelectorAll('.sysml-edge-end')).toHaveLength(2);
      expect(host.querySelectorAll('.sysml-composition-diamond')).toHaveLength(1);
    } finally {
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('renders untyped IBD attributes, 3+ ports on IBD usages, and unlabeled connect wires', async () => {
    const source = `
      sysml-beta ibd
      part assembly : Assembly {
        part unitA : Unit {
          attribute untypedFlag;
          port p1 : BusIF;
          port p2 : BusIF;
          port p3 : BusIF;
        }
        part unitB : Unit {
          port pIn : ~BusIF;
        }
        connect unitA.p1 to unitB.pIn;
        connect unitA.p2 to unitB.pIn;
        connect unitA.p3 to unitB.pIn;
      }
    `;

    const db = new SysmlDB();
    parseSysml(source, db);
    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));

    const host = createHost('renderer-ibd-multiport-untyped');
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('untypedFlag');
      expect(text).toContain('p1 : BusIF');
      expect(text).toContain('p2 : BusIF');
      expect(text).toContain('p3 : BusIF');
      expect(host.querySelectorAll('.sysml-edge-connect')).toHaveLength(3);
    } finally {
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('falls back to frame dimensions when root SVG getBBox is unavailable', async () => {
    const source = `
      sysml-beta bdd
      part def Standalone;
    `;

    const db = new SysmlDB();
    parseSysml(source, db);
    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));

    const host = createHost('renderer-fallback-bbox');
    const origGetBBox = (SVGElement.prototype as unknown as { getBBox?: unknown }).getBBox;
    Object.defineProperty(SVGElement.prototype, 'getBBox', {
      configurable: true,
      value: () => ({ x: 0, y: 0, width: 0, height: 0 }),
    });

    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      expect(Number(host.getAttribute('width'))).toBeGreaterThanOrEqual(80);
      expect(Number(host.getAttribute('height'))).toBeGreaterThanOrEqual(40);
    } finally {
      if (origGetBBox) {
        Object.defineProperty(SVGElement.prototype, 'getBBox', {
          configurable: true,
          value: origGetBBox,
        });
      }
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('covers flow subsets, single-segment IBD connect refs, and multi-bend orthogonal routing', async () => {
    const db = new SysmlDB();
    const source = `
      sysml-beta ibd
      part rack : Rack {
        part leftA : Module {
          port p1 : BusIF;
          port p2 : BusIF;
        }
        part blocker : Blocker {
          attribute weight : Real = 42 [kg];
        }
        part rightB : Module {
          port pIn1 : ~BusIF;
          port pIn2 : ~BusIF;
        }
        connect leftA.p1 to rightB.pIn1;
        connect leftA.p2 to rightB.pIn2;
      }
    `;
    parseSysml(source, db);

    const rootUsage = db.getRootPartUsages()[0];
    rootUsage?.connections?.push({ source: 'unqualifiedPort', target: 'rightB.pIn1' });

    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));
    const host = createHost('renderer-bend-and-guard');
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      expect(host.querySelectorAll('.sysml-edge-connect')).toHaveLength(2);
    } finally {
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('covers defensive renderer branches via direct SysmlDB state', async () => {
    const db = new SysmlDB();
    db.setViewKind('bdd');
    db.addPortDef({
      name: 'SubsetPortIF',
      flows: [{ direction: 'out', name: 'subFlow', subsets: 'ISQ::torque' }],
    });
    db.addPartDef({ name: 'NodeA' });
    db.addPartDef({ name: 'NodeB' });
    db.addUsage({ kind: 'port', name: 'pA', owner: 'NodeA', typeName: 'SubsetPortIF', conjugate: false });
    db.addUsage({ kind: 'port', name: 'pB', owner: 'NodeB', typeName: 'SubsetPortIF', conjugate: false });
    db.addConnection({ source: 'NodeA.pA', target: 'NodeB.pB' });

    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));
    const host = createHost('renderer-direct-db');
    try {
      await renderer.draw('', host.id, '11.0.0', { db } as never);
      expect(host.textContent).toContain('out subFlow :> ISQ::torque');
    } finally {
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });

  it('exercises ELK layout fallbacks, interior bend-point filtering, and null getBBox', async () => {
    const elkMod = await import('elkjs/lib/elk.bundled.js');
    const ElkCtor = elkMod.default;
    const origLayout = ElkCtor.prototype.layout;

    ElkCtor.prototype.layout = async () => ({
      id: 'sysml-ibd',
      children: [
        {
          id: 'sys',
          x: 0,
          y: 0,
          width: 300,
          height: 200,
          ports: [
            { id: 'sys.pEast', y: 20 },
            { id: 'sys.pWest' },
            { id: 'sys.orphanPort' },
          ],
          children: [
            { id: 'sys/a', x: 10, y: 10, width: 100, height: 80, ports: [{ id: 'sys/a.outPort', y: 10 }] },
            { id: 'sys/b', x: 180, y: 10, width: 100, height: 80, ports: [{ id: 'sys/b.inPort', y: 10 }] },
          ],
          edges: [
            {
              id: 'sys.wire.0',
              sources: ['sys/a.outPort'],
              targets: ['sys/b.inPort'],
              sections: [
                {
                  id: 's0',
                  startPoint: { x: 110, y: 20 },
                  bendPoints: [
                    { x: 50, y: 40 },
                    { x: 200, y: 40 },
                    { x: 145, y: 40 },
                  ],
                  endPoint: { x: 180, y: 20 },
                },
              ],
            },
            {
              id: 'sys.wire.missingSection',
              sources: ['sys/a.outPort'],
              targets: ['sys/b.inPort'],
            },
          ],
        },
      ],
    });

    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta ibd
      part sys : System {
        port pEast : BusIF;
        port pWest : BusIF;
        part a : Node { port outPort : BusIF; }
        part b : Node { port inPort : ~BusIF; }
        connect a.outPort to b.inPort;
      }
      `,
      db,
    );
    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));

    const host = createHost('renderer-elk-fallbacks');
    try {
      await renderer.draw('', host.id, '11.0.0', { db } as never);
      expect(host.querySelectorAll('.sysml-edge-connect')).toHaveLength(1);
    } finally {
      ElkCtor.prototype.layout = origLayout;
      host.remove();
      bindMermaidConfig(() => undefined);
    }
  });
});
