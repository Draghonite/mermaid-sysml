import { describe, expect, it } from 'vitest';
import { isSysmlSource, sysmlFenceHtml } from '../extensions/vscode-sysml/fence.js';

describe('vscode markdown fence handoff', () => {
  it('recognizes sysml fences and keeps specialization characters in the preview html', () => {
    const source = 'sysml-beta bdd\npart def SportsCar :> Vehicle;\n';
    expect(isSysmlSource(source)).toBe(true);
    expect(isSysmlSource('flowchart TD\nA-->B')).toBe(false);
    const html = sysmlFenceHtml(source);
    expect(html.startsWith('<pre class="sysml-diagram">')).toBe(true);
    expect(html).not.toContain('class="mermaid"');
    expect(html).toContain(':&gt;');
    expect(html).not.toContain(':>');
  });
});
