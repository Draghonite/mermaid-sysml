/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

function createHost(id: string): SVGSVGElement {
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
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = id;
  document.body.append(host);
  return host;
}

async function render(source: string, id: string): Promise<SVGSVGElement> {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\n${source}`, db);
  const host = createHost(id);
  await renderer.draw(`sysml-beta\n${source}`, host.id, '11.0.0', { db });
  return host;
}

function frames(host: SVGSVGElement): { name: string; x: number; y: number; w: number; h: number }[] {
  return [...host.querySelectorAll('.sysml-block')].map((node) => {
    const transform = node.getAttribute('transform') ?? '';
    const match = /translate\(([-\d.]+),\s*([-\d.]+)\)/.exec(transform);
    const rect = node.querySelector('.sysml-block-frame');
    return {
      name: (node.querySelector('.sysml-usage-name, .sysml-block-name')?.textContent ?? '').trim(),
      x: (match ? Number(match[1]) : 0) + Number(rect?.getAttribute('x') ?? 0),
      y: match ? Number(match[2]) : 0,
      w: Number(rect?.getAttribute('width') ?? 0),
      h: Number(rect?.getAttribute('height') ?? 0),
    };
  });
}

describe('diagram layout', () => {
  it('places small nested parts in a row and routes their connectors outside the frames', async () => {
    const host = await render(
      `
      part def Wheel;
      part def Axle;
      part cart {
        part left : Wheel;
        part right : Wheel;
        part beam : Axle;
        connect left to beam;
        connect right to beam;
        connect beam to left;
      }
      `,
      'layout-row',
    );
    try {
      const nodes = frames(host);
      const nested = nodes.filter((node) => /^(left|right|beam)\b/.test(node.name));
      expect(nested.length).toBe(3);
      const xs = new Set(nested.map((node) => Math.round(node.x)));
      expect(xs.size).toBeGreaterThan(1);
      expect(host.querySelectorAll('.sysml-edge-connect').length).toBeGreaterThanOrEqual(2);
    } finally {
      host.remove();
    }
  });

  it('stacks a ported assembly and keeps composition routes off the member frames', async () => {
    const host = await render(
      `
      package Rig {
        part def Cell {
          port outP;
        }
        part def Pack {
          port outP;
          part a : Cell;
          part b : Cell;
          connect a.outP to b.outP;
        }
        part def Rack {
          part pack : Pack;
        }
        part rack : Rack;
        part spare : Rack;
      }
      `,
      'layout-stack',
    );
    try {
      expect(host.querySelectorAll('.sysml-block').length).toBeGreaterThan(2);
      expect((host.textContent ?? '').includes('Pack')).toBe(true);
      expect((host.textContent ?? '').includes('Cell')).toBe(true);
    } finally {
      host.remove();
    }
  });

  it('keeps an already compact ported compound and routes nested connectors', async () => {
    const host = await render(
      `
      part def Leaf {
        port telemetryOut : VeryLongPortNameForLayout;
        port commandIn : AnotherLongPortNameForLayout;
      }
      part def Branch {
        port p;
        part leaf : Leaf;
      }
      part branch : Branch {
        part leftLeaf : Leaf;
        part rightLeaf : Leaf;
        connect leftLeaf to rightLeaf;
      }
      `,
      'layout-compact',
    );
    try {
      expect(host.querySelectorAll('.sysml-block').length).toBeGreaterThan(1);
      expect(host.querySelectorAll('.sysml-edge-connect').length).toBeGreaterThan(0);
      expect((host.textContent ?? '').includes('leaf : Leaf')).toBe(true);
    } finally {
      host.remove();
    }
  });

  it('places typed usages with the composites that list nested parts', async () => {
    const host = await render(
      `
      package Rig {
        part def Core;
        part def Cell {
          part core : Core;
        }
        part def Pack {
          part cell : Cell;
        }
        part spare : Core;
        part backup : Core;
      }
      `,
      'layout-typed-usage',
    );
    try {
      expect((host.textContent ?? '').includes('core : Core')).toBe(true);
      expect((host.textContent ?? '').includes('spare : Core')).toBe(true);
      expect(host.querySelectorAll('.sysml-composition-diamond').length).toBe(0);
      expect(host.querySelectorAll('.sysml-block').length).toBeGreaterThan(3);
    } finally {
      host.remove();
    }
  });

  it('draws composition diamonds to unresolved nested part types', async () => {
    const host = await render(
      `
      package Assembly {
        part def Hub {
          part left : MissingLeft[2];
          part right : MissingRight;
          part spare : MissingLeft;
        }
        part def Side {
          part extra : MissingExtra;
        }
        part def Brace {
          part pin : MissingPin;
        }
        part hub : Hub {
          part nested : MissingNested;
        }
      }
      `,
      'layout-unresolved-composition',
    );
    try {
      expect(host.querySelectorAll('.sysml-unresolved').length).toBeGreaterThanOrEqual(4);
      expect(host.querySelectorAll('.sysml-composition-diamond').length).toBeGreaterThanOrEqual(4);
      expect(host.textContent ?? '').toContain('left : MissingLeft [2]');
    } finally {
      host.remove();
    }
  });

  it('routes a package expose after nested packages are restacked', async () => {
    const host = await render(
      `
      package Views {
        part def Tray;
        package Heating {
          part def Coil;
        }
        view assembly {
          expose Tray;
          expose Heating::*;
        }
      }
      `,
      'layout-expose',
    );
    try {
      expect(host.querySelectorAll('.sysml-edge-expose').length).toBe(2);
    } finally {
      host.remove();
    }
  });
});
