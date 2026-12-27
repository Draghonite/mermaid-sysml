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
    expect(host.querySelectorAll('.sysml-edge-flow').length).toBeGreaterThanOrEqual(7);
    expect(host.querySelectorAll('.sysml-edge-succession').length).toBeGreaterThanOrEqual(20);
    expect((host.textContent ?? '').includes('unresolved')).toBe(false);
    expect(host.querySelectorAll('.sysml-composition-diamond').length).toBe(0);
    const labelSpots = [...host.querySelectorAll('.sysml-edge-label')].map(
      (label) => `${label.getAttribute('x')},${label.getAttribute('y')},${label.textContent ?? ''}`,
    );
    expect(new Set(labelSpots).size).toBe(labelSpots.length);
    expect(host.textContent ?? '').toContain('cpuCore0 : ProcessorCore');
    expect(host.textContent ?? '').toContain('ground : GroundControlStation');

    const frames = [...host.querySelectorAll('.sysml-block')].map((node) => {
      const transform = node.getAttribute('transform') ?? '';
      const match = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(transform);
      const rect = node.querySelector('.sysml-block-frame');
      return {
        text: (node.textContent ?? '').replace(/\s+/g, ' ').trim(),
        x: (match ? Number(match[1]) : 0) + Number(rect?.getAttribute('x') ?? 0),
        y: match ? Number(match[2]) : 0,
        w: Number(rect?.getAttribute('width') ?? 0),
        h: Number(rect?.getAttribute('height') ?? 0),
      };
    });
    const overlaps: string[] = [];
    for (let i = 0; i < frames.length; i += 1) {
      for (let j = i + 1; j < frames.length; j += 1) {
        const a = frames[i]!;
        const b = frames[j]!;
        const nested =
          (a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h) ||
          (b.x <= a.x && b.y <= a.y && b.x + b.w >= a.x + a.w && b.y + b.h >= a.y + a.h);
        if (nested) {
          continue;
        }
        if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) {
          overlaps.push(`${a.text} <> ${b.text}`);
        }
      }
    }
    expect(overlaps).toEqual([]);

    const body = host.querySelector('.sysml-package-body');
    const bodyWidth = Number(body?.getAttribute('width') ?? 0);
    const bodyHeight = Number(body?.getAttribute('height') ?? 0);
    expect(bodyWidth * bodyHeight).toBeLessThan(1900 * 9600);
    expect(bodyWidth / bodyHeight).toBeGreaterThan(0.5);
    expect(bodyWidth / bodyHeight).toBeLessThan(2.5);

    const lifecycle = frames.find((frame) => frame.text.includes('RoverLifecycle'));
    const mission = frames.find((frame) => frame.text.includes('deepSpaceMission'));
    expect(lifecycle?.h ?? 0).toBeGreaterThan(400);
    expect(mission?.w ?? 0).toBeLessThan(900);
    host.remove();
  });
});
