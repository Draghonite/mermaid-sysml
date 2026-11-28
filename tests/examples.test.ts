/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sysmlDiagram } from '../src/index.js';
import { parser } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { bindMermaidConfig } from '../src/sysmlConfig.js';
import { SysmlDB } from '../src/sysmlDb.js';

const markdown = readFileSync(join(process.cwd(), 'dev/examples.md'), 'utf8');

function mermaidBlocks(source: string): string[] {
  const blocks: string[] = [];
  const pattern = /```mermaid[^\n]*\n([\s\S]*?)```/g;
  for (const match of source.matchAll(pattern)) {
    blocks.push((match[1] ?? '').replace(/\s+$/, ''));
  }
  return blocks;
}

function notationOf(source: string): 'cameo' | 'sysmlv2' {
  return /%%\s*notation:\s*cameo\b/.test(source) ? 'cameo' : 'sysmlv2';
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
    expect(blocks.some((block) => block.startsWith('sysml-beta ibd'))).toBe(true);
    expect(blocks.some((block) => block.includes('%% notation: cameo'))).toBe(true);
  });

  it('parses and renders each fenced diagram', async () => {
    installBBox();
    for (const [index, block] of blocks.entries()) {
      expect(sysmlDiagram.detector(block), `detector ${index}`).toBe(true);
      const db = new SysmlDB();
      parser.parser!.yy = db;
      parser.parse(block);
      bindMermaidConfig(() => ({ sysml: { notation: notationOf(block) } }));
      const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      host.id = `example-${index}`;
      document.body.append(host);
      await renderer.draw(block, host.id, '1', { db });
      expect(host.querySelector('.sysml-diagram-frame'), `frame ${index}`).toBeTruthy();
      host.remove();
    }
    bindMermaidConfig(() => undefined);
  });

  it('renders sysmlv2 and cameo keywords from the gallery comments', async () => {
    installBBox();
    const sysmlv2 = blocks.find((block) => block.includes('%% notation: sysmlv2'));
    const cameo = blocks.find((block) => block.includes('%% notation: cameo'));
    expect(sysmlv2).toBeTruthy();
    expect(cameo).toBeTruthy();
    const render = async (block: string, notation: 'sysmlv2' | 'cameo', id: string) => {
      const db = new SysmlDB();
      parser.parser!.yy = db;
      parser.parse(block);
      bindMermaidConfig(() => ({ sysml: { notation } }));
      const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      host.id = id;
      document.body.append(host);
      await renderer.draw(block, host.id, '1', { db });
      return host;
    };
    const v2 = await render(sysmlv2 ?? '', 'sysmlv2', 'notation-v2');
    const cameoHost = await render(cameo ?? '', 'cameo', 'notation-cameo');
    expect(v2.textContent).toContain('«part def»');
    expect(v2.textContent).toContain('«port def»');
    expect(cameoHost.textContent).toContain('«block»');
    expect(cameoHost.textContent).toContain('«flowSpecification»');
    bindMermaidConfig(() => undefined);
  });

  it('builds the nested vehicle configuration with boundary ports and wires', () => {
    const block = blocks.find((candidate) => candidate.startsWith('sysml-beta ibd'));
    expect(block).toBeTruthy();
    const db = new SysmlDB();
    parser.parser!.yy = db;
    parser.parse(block ?? '');
    expect(db.getViewKind()).toBe('ibd');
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
