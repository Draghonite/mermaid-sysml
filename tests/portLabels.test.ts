/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PortLabel extends Rect {
  text: string;
  port: { x: number; y: number };
  side: 'e' | 'w';
  place: 'above' | 'below';
}

const numbers = (value: string | null | undefined): number[] => (value ?? '').match(/-?\d+(\.\d+)?(e-?\d+)?/g)?.map(Number) ?? [];

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Connector paths are orthogonal, so each segment is a rectangle without area. */
const segments = (path: number[][]): Rect[] =>
  path.slice(1).map(([x = 0, y = 0], index) => {
    const [fromX = 0, fromY = 0] = path[index] ?? [];
    return { x: Math.min(x, fromX), y: Math.min(y, fromY), width: Math.abs(x - fromX), height: Math.abs(y - fromY) };
  });

async function draw(source: string) {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  prototype.getBBox ??= () => ({ x: 0, y: 0, width: 320, height: 240 }) as DOMRect;
  const db = new SysmlDB();
  parseSysml(`sysml-beta\n${source}`, db);
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'port-labels';
  document.body.append(host);
  try {
    await renderer.draw(source, host.id, '11.0.0', { db });
    const labels = [...host.querySelectorAll('.sysml-port-label')].map((label): PortLabel => {
      const [dx = 0, dy = 0] = numbers(label.parentElement?.getAttribute('transform'));
      const text = label.textContent ?? '';
      const width = text.length * 6.6;
      const side = label.getAttribute('text-anchor') === 'start' ? 'e' : 'w';
      const x = dx + Number(label.getAttribute('x'));
      const baseline = dy + Number(label.getAttribute('y'));
      let symbol = label.previousElementSibling;
      while (symbol && !symbol.classList.contains('sysml-port')) {
        symbol = symbol.previousElementSibling;
      }
      const port = { x: dx + Number(symbol?.getAttribute('x')) + 6, y: dy + Number(symbol?.getAttribute('y')) + 6 };
      return {
        text,
        port,
        side,
        place: baseline < port.y ? 'above' : 'below',
        x: side === 'e' ? x : x - width,
        y: baseline - 10,
        width,
        height: 12,
      };
    });
    const lines = [...host.querySelectorAll('.sysml-edge')].map((edge) => {
      const flat = numbers(edge.getAttribute('d'));
      return Array.from({ length: flat.length / 2 }, (_, index) => flat.slice(index * 2, index * 2 + 2));
    });
    const attached = (label: PortLabel): number[][][] =>
      lines.filter((line) =>
        [line[0], line[line.length - 1]].some(
          ([x = 0, y = 0] = []) => Math.abs(x - label.port.x) < 3 && Math.abs(y - label.port.y) < 1,
        ),
      );
    return {
      labels,
      lines,
      attached,
      frames: [...host.querySelectorAll('.sysml-block')].map((block): Rect => {
        const [x = 0, y = 0] = numbers(block.getAttribute('transform'));
        const frame = block.querySelector('.sysml-block-frame');
        return {
          x: x + Number(frame?.getAttribute('x')),
          y: y + Number(frame?.getAttribute('y')),
          width: Number(frame?.getAttribute('width')),
          height: Number(frame?.getAttribute('height')),
        };
      }),
      edgeLabels: [...host.querySelectorAll('.sysml-edge-label')].map((label): Rect => {
        const width = (label.textContent ?? '').length * 6;
        const anchor = label.getAttribute('text-anchor');
        const x = Number(label.getAttribute('x'));
        const y = Number(label.getAttribute('y'));
        return {
          x: anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x,
          y: label.getAttribute('dominant-baseline') === 'middle' ? y - 6 : y - 10,
          width,
          height: 12,
        };
      }),
    };
  } finally {
    host.remove();
  }
}

/** Parts whose ports sit on both sides, joined so that some connectors turn right beside their port. */
const mesh = (count: number): string => `
  port def Power;
  part def Unit { port output : Power; port input : Power; port spare : Power; port control : Power; }
  part system {
    ${Array.from({ length: count }, (_, index) => `part unit${index} : Unit;`).join('\n')}
    ${Array.from({ length: count - 1 }, (_, index) => `connect unit${index}.output to unit${index + 1}.input;`).join('\n')}
    ${Array.from({ length: count - 2 }, (_, index) => `connect unit${index}.spare to unit${index + 2}.control;`).join('\n')}
  }`;

describe('port labels', () => {
  it('keeps labels on both sides clear of the attached connector', async () => {
    const drawn = await draw(`
      port def Power;
      part def Unit { port output : Power; port input : Power; }
      part system {
        part a : Unit; part b : Unit; part c : Unit;
        connect a.output to b.input;
        connect b.output to c.input;
      }`);
    const connected = drawn.labels.filter((label) => drawn.attached(label).length > 0);
    expect(new Set(connected.map((label) => label.side))).toEqual(new Set(['e', 'w']));
    for (const label of connected) {
      const hit = drawn.attached(label).flatMap(segments).filter((segment) => overlaps(label, segment));
      expect(hit, label.text).toEqual([]);
    }
  });

  it('puts each label where fewer connectors cross it, and above on a tie', async () => {
    const drawn = await draw(mesh(6));
    const places = drawn.labels.map((label) => {
      const crossings = (y: number): number =>
        drawn.lines.filter((line) => segments(line).some((segment) => overlaps({ ...label, y }, segment))).length;
      return { place: label.place, above: crossings(label.port.y - 15), below: crossings(label.port.y + 3) };
    });
    for (const { place, above, below } of places) {
      expect(place).toBe(below < above ? 'below' : 'above');
    }
    expect(places.some(({ above, below }) => above > 0 && below === 0)).toBe(true);
    expect(places.some(({ above, below }) => above > 0 && above === below)).toBe(true);
  });

  it('moves a label below when both places are crossed but fewer connectors cross the lower one', async () => {
    const drawn = await draw(mesh(6));
    const contested = drawn.labels.filter((label) => {
      const crossings = (y: number): number =>
        drawn.lines.filter((line) => segments(line).some((segment) => overlaps({ ...label, y }, segment))).length;
      const lower = crossings(label.port.y + 3);
      return lower > 0 && lower < crossings(label.port.y - 15);
    });
    expect(contested.length).toBeGreaterThan(0);
    for (const label of contested) {
      expect(label.place, label.text).toBe('below');
      expect(drawn.attached(label).flatMap(segments).filter((segment) => overlaps(label, segment)), label.text).toEqual([]);
    }
  });

  it('puts the label above a port without a connector', async () => {
    const drawn = await draw('port def Power; part def Unit { port output : Power; port input : Power; }');
    expect(drawn.labels.map((label) => [label.side, label.place])).toEqual([
      ['e', 'above'],
      ['w', 'above'],
    ]);
  });

  it('keeps labels clear of neighboring ports and the frame', async () => {
    const drawn = await draw(`port def Power; part def Hub {
      ${Array.from({ length: 10 }, (_, index) => `port p${index} : Power;`).join('\n')}
    }`);
    expect(drawn.labels).toHaveLength(10);
    drawn.labels.forEach((label, index) => {
      expect(drawn.labels.slice(index + 1).filter((other) => overlaps(label, other))).toEqual([]);
      const symbols = drawn.labels.map(({ port }) => ({ x: port.x - 6, y: port.y - 6, width: 12, height: 12 }));
      expect(symbols.filter((symbol) => overlaps(label, symbol))).toEqual([]);
      expect(drawn.frames.filter((frame) => overlaps(label, frame))).toEqual([]);
    });
  });

  it('keeps connector labels clear of port labels', async () => {
    const drawn = await draw(`
      port def Power;
      connection def Cable;
      part def Unit { port output : Power; port input : Power; }
      part system {
        part a : Unit; part b : Unit;
        connection feed : Cable connect a.output to b.input;
      }`);
    expect(drawn.edgeLabels).toHaveLength(1);
    expect(drawn.labels.filter((label) => drawn.edgeLabels.some((edge) => overlaps(label, edge)))).toEqual([]);
  });
});
