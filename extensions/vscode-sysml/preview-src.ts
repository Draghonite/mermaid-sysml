import mermaid from 'mermaid';
import type { MermaidConfig } from 'mermaid';
import { sysmlDiagram } from '../../src/index.ts';
import { isSysmlSource } from './fence.js';

let registered: Promise<void> | undefined;

function notationOf(source: string): 'cameo' | 'sysmlv2' {
  return /%%\s*notation:\s*cameo\b/.test(source) ? 'cameo' : 'sysmlv2';
}

async function ensureRegistered(): Promise<void> {
  if (!registered) {
    registered = mermaid.registerExternalDiagrams([sysmlDiagram], { lazyLoad: false }).then(() => undefined);
  }
  await registered;
}

async function renderBlock(block: HTMLElement): Promise<void> {
  if (block.dataset.sysmlState === 'done' || block.dataset.sysmlState === 'rendering') {
    return;
  }
  const source = (block.dataset.sysmlSource ?? block.textContent ?? '').trim();
  if (!isSysmlSource(source)) {
    return;
  }
  block.dataset.sysmlState = 'rendering';
  block.dataset.sysmlSource = source;
  try {
    await ensureRegistered();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      sysml: { notation: notationOf(source) },
    } as MermaidConfig);
    const id = `sysml-md-${Math.random().toString(36).slice(2, 10)}`;
    const { svg } = await mermaid.render(id, source);
    block.innerHTML = svg;
    block.dataset.sysmlState = 'done';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    block.replaceChildren();
    const item = document.createElement('p');
    item.className = 'sysml-diagram-error';
    item.textContent = message;
    block.append(item);
    block.dataset.sysmlState = 'done';
  }
}

async function renderAll(): Promise<void> {
  const blocks = [...document.querySelectorAll('pre.sysml-diagram, div.mermaid, pre.mermaid')];
  for (const block of blocks) {
    if (block instanceof HTMLElement) {
      await renderBlock(block);
    }
  }
}

let scheduled = false;

function schedule(): void {
  if (scheduled) {
    return;
  }
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    void renderAll();
  });
}

schedule();
new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
