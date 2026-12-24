/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { toggleBrowserBranch } from '../src/browserTree.js';

const browserSource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/browser.sysml'), 'utf8')}`;

function parse(text: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(text, db);
  return db;
}

describe('browserTree', () => {
  it('handles toggleBrowserBranch early return when root is missing', () => {
    const orphanRow = document.createElement('g');
    orphanRow.setAttribute('data-path', 'root/child');
    // Should not throw and return early
    expect(() => toggleBrowserBranch(orphanRow)).not.toThrow();
  });

  it('handles rows and child elements without data-path, non-SVG elements, and missing marks', () => {
    const root = document.createElement('div');
    root.className = 'sysml-browser';

    const triggerRow = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    triggerRow.className = 'sysml-browser-row';
    // No data-path attribute on trigger row
    root.append(triggerRow);

    const childWithoutPath = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    childWithoutPath.className = 'sysml-browser-row';
    root.append(childWithoutPath);

    const nonSvgChild = document.createElement('div');
    nonSvgChild.className = 'sysml-browser-row';
    nonSvgChild.setAttribute('data-path', '/sub');
    root.append(nonSvgChild);

    expect(() => toggleBrowserBranch(triggerRow)).not.toThrow();
    expect(triggerRow.classList.contains('sysml-browser-collapsed')).toBe(true);

    // Expand back
    expect(() => toggleBrowserBranch(triggerRow)).not.toThrow();
    expect(triggerRow.classList.contains('sysml-browser-collapsed')).toBe(false);
  });

  it('toggles browser branch collapse and expand state', async () => {
    const db = parse(browserSource);
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'mermaid-browser-test';
    document.body.append(host);
    await renderer.draw(browserSource, host.id, '11.0.0', { db } as never);

    const row = host.querySelector('.sysml-browser-row');
    expect(row).not.toBeNull();
    if (!row) return;

    // Toggle collapse
    toggleBrowserBranch(row);
    expect(row.classList.contains('sysml-browser-collapsed')).toBe(true);

    // Toggle expand back
    toggleBrowserBranch(row);
    expect(row.classList.contains('sysml-browser-collapsed')).toBe(false);
  });
});
