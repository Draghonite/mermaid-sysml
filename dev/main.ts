import mermaid from 'mermaid';
import { lexer, parser } from 'marked';
import type { Token, Tokens } from 'marked';
import { sysmlDiagram } from '../src/index.js';
import { toggleBrowserBranch } from '../src/browserTree.js';
import examples from './examples.md?raw';

const modelSources = import.meta.glob('./models/*.sysml', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function expandModelIncludes(code: string): string {
  return code.replace(/^([ \t]*)%%\s*include:\s*(.+?)\s*$/gim, (match, indent: string, relPath: string) => {
    const key = relPath.trim().replace(/^\.\//, './');
    const content = modelSources[key];
    if (content === undefined) {
      return match;
    }
    const body = content.trimEnd();
    if (!indent) {
      return body;
    }
    return body
      .split('\n')
      .map((line) => (line ? indent + line : line))
      .join('\n');
  });
}

const gallery = document.querySelector('#gallery');

function isMermaidCode(token: Token): token is Tokens.Code {
  return token.type === 'code' && token.lang === 'mermaid';
}

function appendHtml(host: HTMLElement, html: string): void {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  host.append(...wrap.childNodes);
}

/** Render Markdown, keeping each mermaid fence as raw text so `:>` is not entity-encoded. */
function mountExamples(markdown: string, host: HTMLElement): HTMLElement[] {
  const diagrams: HTMLElement[] = [];
  for (const token of lexer(markdown)) {
    if (isMermaidCode(token)) {
      const section = document.createElement('section');
      section.className = 'diagram-block';
      const pre = document.createElement('pre');
      pre.className = 'mermaid';
      pre.textContent = expandModelIncludes(token.text);
      const error = document.createElement('p');
      error.className = 'diagram-error';
      error.hidden = true;
      section.append(pre, error);
      host.append(section);
      diagrams.push(pre);
      continue;
    }
    if (token.type === 'space') {
      continue;
    }
    appendHtml(host, parser([token]));
  }
  return diagrams;
}

async function renderGallery(): Promise<void> {
  if (!gallery) {
    return;
  }
  const diagrams = mountExamples(examples, gallery);
  await mermaid.registerExternalDiagrams([sysmlDiagram]);
  mermaid.initialize({ startOnLoad: false });
  for (const block of diagrams) {
    try {
      await mermaid.run({ nodes: [block] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      const slot = block.parentElement?.querySelector('.diagram-error');
      if (slot instanceof HTMLElement) {
        slot.hidden = false;
        slot.textContent = message;
      }
      console.error(error);
    }
  }
}

document.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) {
    return;
  }
  const row = target.closest('.sysml-browser-branch');
  if (!row) {
    return;
  }
  toggleBrowserBranch(row);
});

renderGallery().catch((error: unknown) => {
  console.error(error);
});
