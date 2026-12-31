/**
 * @vitest-environment happy-dom
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderSysml } from '../src/index.js';

const blocks = (root: Element) => root.querySelectorAll('.sysml-block').length;

describe('renderSysml', () => {
  let container: HTMLElement;

  beforeEach(() => {
    const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
    prototype.getBBox ??= () => ({ x: 0, y: 0, width: 320, height: 240 }) as DOMRect;
    container = document.createElement('div');
    container.textContent = 'Loading';
    document.body.append(container);
  });

  afterEach(() => container.remove());

  it.each(['', 'sysml-beta\n', 'sysml\n'])('draws text that starts with %j', async (header) => {
    const svg = await renderSysml(container, `${header}part def Vehicle; part rover : Vehicle;`);
    expect([...container.childNodes]).toEqual([svg]);
    expect(blocks(svg)).toBe(2);
    expect(svg.querySelector('style')?.textContent).toContain('.sysml-block-frame');
  });

  it('applies the header directives', async () => {
    const svg = await renderSysml(container, 'title Rover\ndocs\npart def A { doc /* Carries tools. */ }');
    expect(svg.querySelector('.sysml-diagram-title')?.textContent).toBe('Rover');
    expect(svg.textContent).toContain('Carries tools.');
  });

  it('replaces the previous diagram and keeps it when the new text is invalid', async () => {
    await renderSysml(container, 'part def A;');
    const second = await renderSysml(container, 'part def A; part def B;');
    expect(container.children).toHaveLength(1);
    expect(blocks(container)).toBe(2);
    await expect(renderSysml(container, 'part def {{')).rejects.toThrow(/SysML parse error at 1:\d+/);
    expect(container.firstElementChild).toBe(second);
  });

  it('draws several diagrams at once without mixing them', async () => {
    const other = document.createElement('div');
    document.body.append(other);
    const [one, two] = await Promise.all([
      renderSysml(container, 'part def A;'),
      renderSysml(other, 'part def B; part def C;'),
    ]);
    other.remove();
    expect(one.id).not.toBe(two.id);
    expect([blocks(one), blocks(two)]).toEqual([1, 2]);
  });

  it('explains that the container must be in the document', async () => {
    const detached = document.createElement('div');
    await expect(renderSysml(detached, 'part def A;')).rejects.toThrow('in the document');
  });
});

describe('Mermaid as an optional peer', () => {
  it('is imported only for its types', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));
    for (const file of files) {
      const imports = readFileSync(join('src', file), 'utf8').match(/^import .*['"]mermaid.*$/gm) ?? [];
      expect(imports.filter((line) => !line.startsWith('import type ')), file).toEqual([]);
    }
  });
});
