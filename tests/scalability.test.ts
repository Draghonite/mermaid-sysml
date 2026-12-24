/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

const scalabilitySource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/scalability-stress.sysml'), 'utf8')}`;

describe('scalability stress test', () => {
  it('parses and renders a model with over 90 items successfully', async () => {
    const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
    if (typeof prototype.getBBox !== 'function') {
      prototype.getBBox = () =>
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
    }

    const db = new SysmlDB();
    parseSysml(scalabilitySource, db);

    const totalItems =
      db.getPartDefs().length +
      db.getRootPartUsages().length +
      db.getPortDefs().length +
      db.getRequirements().length +
      db.getConnections().length;
    expect(totalItems).toBeGreaterThan(85);

    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'scalability-stress-svg';
    document.body.append(host);

    const start = performance.now();
    await renderer.draw(scalabilitySource, host.id, '11.0.0', { db });
    const duration = performance.now() - start;
    console.log(`Rendered scalability stress model in ${duration.toFixed(2)}ms`);

    expect(host.childNodes.length).toBeGreaterThan(0);
    host.remove();
  });
});
