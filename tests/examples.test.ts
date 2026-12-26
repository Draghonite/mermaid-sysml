/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sysmlDiagram } from '../src/index.js';
import { parser } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

const markdown = readFileSync(join(process.cwd(), 'dev/examples.md'), 'utf8');

/** Expand `%% include: ./models/...` the same way the VS Code preview does, relative to `dev/`. */
export function expandModelIncludes(block: string): string {
  return block.replace(/^([ \t]*)%%\s*include:\s*(.+?)\s*$/gim, (_match, indent: string, relPath: string) => {
    const content = readFileSync(resolve(process.cwd(), 'dev', relPath.trim()), 'utf8').trimEnd();
    if (!indent) {
      return content;
    }
    return content
      .split('\n')
      .map((line) => (line ? indent + line : line))
      .join('\n');
  });
}

function mermaidBlocks(source: string): string[] {
  const blocks: string[] = [];
  const pattern = /```mermaid[^\n]*\n([\s\S]*?)```/g;
  for (const match of source.matchAll(pattern)) {
    blocks.push((match[1] ?? '').replace(/\s+$/, ''));
  }
  return blocks;
}

function installBBox(): void {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  if (typeof prototype.getBBox === 'function') {
    return;
  }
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

describe('dev/examples.md', () => {
  const blocks = mermaidBlocks(markdown);

  it('extracts every gallery diagram with raw specialization text', () => {
    expect(blocks.length).toBeGreaterThanOrEqual(5);
    expect(blocks.some((block) => block.includes(':>'))).toBe(true);
    expect(blocks.some((block) => block.includes('&gt;'))).toBe(false);
    expect(blocks.some((block) => block.includes('part vehicle_b : Vehicle'))).toBe(true);
    expect(blocks.some((block) => /^\s*sysml(?:-beta)?[ \t]\b/m.test(block))).toBe(false);
    expect(blocks.some((block) => block.includes('%% notation: cameo'))).toBe(false);
  });

  it('parses and renders each fenced diagram', async () => {
    installBBox();
    for (const [index, block] of blocks.entries()) {
      expect(sysmlDiagram.detector(block), `detector ${index}`).toBe(true);
      const source = expandModelIncludes(block);
      const db = new SysmlDB();
      parser.parser!.yy = db;
      parser.parse(source);
      const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      host.id = `example-${index}`;
      document.body.append(host);
      await renderer.draw(source, host.id, '1', { db });
      expect(host.querySelector('.sysml-diagram-frame'), `frame ${index}`).toBeNull();
      expect(host.querySelector('.sysml-diagram-header'), `header ${index}`).toBeNull();
      if (/^title[ \t]+\S/m.test(block)) {
        expect(host.querySelector('.sysml-diagram-title'), `title ${index}`).toBeTruthy();
      }
      host.remove();
    }
  }, 60_000);

  it('renders SysML v2 keywords on gallery definitions', async () => {
    installBBox();
    const block = blocks.find((candidate) => candidate.includes('part def Vehicle'));
    const enumeration = blocks.find((candidate) => candidate.includes('enum def GearPosition'));
    expect(block).toBeTruthy();
    expect(enumeration).toBeTruthy();
    const render = async (source: string, id: string) => {
      const db = new SysmlDB();
      parser.parser!.yy = db;
      parser.parse(source);
      const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      host.id = id;
      document.body.append(host);
      await renderer.draw(source, host.id, '1', { db });
      return host;
    };
    const parts = await render(block ?? '', 'notation-v2');
    const enums = await render(enumeration ?? '', 'notation-enum');
    expect(parts.textContent).toContain('«part def»');
    expect(parts.textContent).not.toContain('«block»');
    expect(enums.textContent).toContain('«enum def»');
    expect(enums.textContent).not.toContain('«enumeration»');
    parts.remove();
    enums.remove();
  });

  it('builds the nested vehicle configuration with boundary ports and wires', () => {
    const block = blocks.find((candidate) => candidate.includes('part vehicle_b : Vehicle'));
    expect(block).toBeTruthy();
    const db = new SysmlDB();
    parser.parser!.yy = db;
    parser.parse(block ?? '');
    const vehicle = db.getRootPartUsages().find((usage) => usage.name === 'vehicle_b');
    expect(vehicle?.attributes?.[0]).toMatchObject({ redefines: 'mass', value: '1750', unit: 'kg' });
    const chassis = vehicle?.children?.find((child) => child.name === 'chassis');
    const front = chassis?.children?.find((child) => child.name === 'frontAxleAssembly');
    const axle = front?.children?.find((child) => child.name === 'frontAxle');
    expect(axle?.ports?.map((port) => port.name).sort()).toEqual(['leftMountingPoint', 'rightMountingPoint']);
    expect(front?.connections?.map((connection) => connection.name).sort()).toEqual(['mountLeft', 'mountRight']);
    expect(chassis?.connections?.[0]).toMatchObject({
      source: 'frontAxleAssembly.frontAxle.leftMountingPoint',
      target: 'rearAxleAssembly.rearAxle.leftMountingPoint',
    });
  });
});
