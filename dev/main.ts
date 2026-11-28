import mermaid from 'mermaid';
import type { MermaidConfig } from 'mermaid';
import { lexer, parser } from 'marked';
import type { Token, Tokens } from 'marked';
import { sysmlDiagram } from '../src/index.js';
import examples from './examples.md?raw';

const gallery = document.querySelector('#gallery');

function isMermaidCode(token: Token): token is Tokens.Code {
  return token.type === 'code' && token.lang === 'mermaid';
}

function appendHtml(host: HTMLElement, html: string): void {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  host.append(...wrap.childNodes);
}

function notationOf(source: string): 'cameo' | 'sysmlv2' {
  return /%%\s*notation:\s*cameo\b/.test(source) ? 'cameo' : 'sysmlv2';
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
      pre.textContent = token.text;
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
  for (const block of diagrams) {
    const source = block.textContent ?? '';
    const notation = notationOf(source);
    mermaid.initialize({
      startOnLoad: false,
      sysml: { notation },
    } as MermaidConfig);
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

renderGallery().catch((error: unknown) => {
  console.error(error);
});
