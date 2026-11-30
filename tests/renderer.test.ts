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
            out telemetry : Telemetry;
          }
          part def Controller {
            attribute maxTemp : Real = 85 [C];
            port p1 : MixedPortIF;
            port p2 : ~MixedPortIF;
            port p3;
          }
          part def Sensor;
          connect Controller.p1 to Controller.p2;
        }
      }
    `;

    const db = new SysmlDB();
    parseSysml(source, db);
    bindMermaidConfig(() => ({ sysml: { notation: 'sysmlv2' } }));

    const host = createHost('renderer-nested-pkg');
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('Controller');
      expect(text).toContain('values');
      expect(text).toContain('maxTemp = 85');
      expect(text).toContain('p1 : MixedPortIF');
      expect(text).toContain('p2 : ~MixedPortIF');
      expect(text).toContain('p3');
      expect(host.querySelectorAll('.sysml-port')).toHaveLength(3);
      expect(host.querySelectorAll('.sysml-port-arrow')).toHaveLength(2);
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
        connect invalidPath to subB.inPort;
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
});
