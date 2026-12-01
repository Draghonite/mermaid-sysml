import mermaid from 'mermaid';
import type { MermaidConfig } from 'mermaid';
import { sysmlDiagram } from '../../src/index.ts';
import { isSysmlSource } from './fence.js';

interface SysmlRenderMessage {
  type: 'render';
  code: string;
}

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
};

let vscodeApi: { postMessage(message: unknown): void } | undefined;

let registered: Promise<void> | undefined;
let zoomMode: 'fit' | 'manual' = 'fit';
let currentZoom = 1;
let naturalWidth = 0;
let naturalHeight = 0;

function mountSvg(container: HTMLElement, svgMarkup: string): SVGSVGElement | null {
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(svgMarkup)) {
    container.replaceChildren();
    return null;
  }

  const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
  const svgEl = doc.documentElement;
  if (!(svgEl instanceof SVGSVGElement)) {
    container.replaceChildren();
    return null;
  }

  svgEl.querySelectorAll('script, foreignObject').forEach((el) => el.remove());
  for (const el of [svgEl, ...svgEl.querySelectorAll('*')]) {
    for (const attr of [...el.attributes]) {
      if (
        /^on/i.test(attr.name) ||
        (/^(href|xlink:href)$/i.test(attr.name) && /^\s*javascript:/i.test(attr.value))
      ) {
        el.removeAttribute(attr.name);
      }
    }
  }

  const imported = document.importNode(svgEl, true);
  container.replaceChildren(imported);
  return imported;
}

function notationOf(source: string): 'cameo' | 'sysmlv2' {
  return /%%\s*notation:\s*cameo\b/.test(source) ? 'cameo' : 'sysmlv2';
}

function normalizeStandaloneSource(rawCode: string): string {
  const trimmed = rawCode.trim();
  if (!trimmed) {
    return '';
  }
  return isSysmlSource(trimmed) ? trimmed : `sysml\n${trimmed}`;
}

async function ensureRegistered(): Promise<void> {
  if (!registered) {
    registered = mermaid
      .registerExternalDiagrams([sysmlDiagram], { lazyLoad: false })
      .then(() => undefined);
  }
  await registered;
}

function measureSvg(svg: SVGSVGElement): void {
  const viewBox = svg.viewBox?.baseVal;
  if (viewBox && viewBox.width > 0 && viewBox.height > 0) {
    naturalWidth = viewBox.width;
    naturalHeight = viewBox.height;
    return;
  }
  const rect = svg.getBoundingClientRect();
  naturalWidth = rect.width || 800;
  naturalHeight = rect.height || 600;
}

function applyZoom(): void {
  const viewport = document.getElementById('sysml-viewport');
  const root = document.getElementById('sysml-preview-root');
  const label = document.getElementById('sysml-zoom-label');
  const svg = root?.querySelector('svg');
  if (!viewport || !svg || !naturalWidth || !naturalHeight) {
    return;
  }

  let scale = currentZoom;
  if (zoomMode === 'fit') {
    const availW = Math.max(viewport.clientWidth - 48, 100);
    const availH = Math.max(viewport.clientHeight - 68, 100);
    scale = Math.min(availW / naturalWidth, availH / naturalHeight, 1);
    currentZoom = scale;
  }

  svg.style.width = `${Math.round(naturalWidth * scale)}px`;
  svg.style.height = `${Math.round(naturalHeight * scale)}px`;
  svg.style.maxWidth = 'none';

  if (label) {
    label.textContent =
      zoomMode === 'fit' ? 'Fit' : `${Math.round(scale * 100)}%`;
  }
}

function setManualZoom(nextZoom: number): void {
  zoomMode = 'manual';
  currentZoom = Math.min(Math.max(nextZoom, 0.1), 5);
  applyZoom();
}

function setupStandaloneControls(): void {
  const viewport = document.getElementById('sysml-viewport');
  if (!viewport) {
    return;
  }

  document.getElementById('sysml-zoom-in')?.addEventListener('click', () => {
    setManualZoom(currentZoom * 1.25);
  });
  document.getElementById('sysml-zoom-out')?.addEventListener('click', () => {
    setManualZoom(currentZoom / 1.25);
  });
  document.getElementById('sysml-zoom-reset')?.addEventListener('click', () => {
    setManualZoom(1);
  });
  document.getElementById('sysml-zoom-fit')?.addEventListener('click', () => {
    zoomMode = 'fit';
    applyZoom();
  });

  viewport.addEventListener(
    'wheel',
    (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
        setManualZoom(currentZoom * factor);
      }
    },
    { passive: false }
  );

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let scrollLeft = 0;
  let scrollTop = 0;

  viewport.addEventListener('mousedown', (event: MouseEvent) => {
    if (event.button !== 0) {
      return;
    }
    isDragging = true;
    startX = event.clientX;
    startY = event.clientY;
    scrollLeft = viewport.scrollLeft;
    scrollTop = viewport.scrollTop;
    viewport.classList.add('dragging');
  });

  window.addEventListener('mousemove', (event: MouseEvent) => {
    if (!isDragging) {
      return;
    }
    viewport.scrollLeft = scrollLeft - (event.clientX - startX);
    viewport.scrollTop = scrollTop - (event.clientY - startY);
  });

  window.addEventListener('mouseup', () => {
    if (!isDragging) {
      return;
    }
    isDragging = false;
    viewport.classList.remove('dragging');
  });

  window.addEventListener('resize', () => {
    if (zoomMode === 'fit') {
      applyZoom();
    }
  });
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
    mountSvg(block, svg);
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

function setStandaloneError(message: string | null): void {
  const banner = document.getElementById('sysml-error-banner');
  const root = document.getElementById('sysml-preview-root');
  if (!banner || !root) {
    return;
  }
  if (message) {
    banner.textContent = message;
    banner.classList.add('visible');
    if (root.querySelector('svg')) {
      root.classList.add('stale');
    }
  } else {
    banner.textContent = '';
    banner.classList.remove('visible');
    root.classList.remove('stale');
  }
}

async function renderStandalone(rawCode: string): Promise<void> {
  const root = document.getElementById('sysml-preview-root');
  const viewport = document.getElementById('sysml-viewport');
  if (!root) {
    return;
  }

  const source = normalizeStandaloneSource(rawCode);
  if (!source) {
    setStandaloneError(null);
    root.replaceChildren();
    const empty = document.createElement('p');
    empty.style.opacity = '0.6';
    empty.textContent = 'Empty .sysml file';
    root.append(empty);
    return;
  }

  const savedScrollLeft = viewport?.scrollLeft ?? 0;
  const savedScrollTop = viewport?.scrollTop ?? 0;

  try {
    await ensureRegistered();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'default',
      sysml: { notation: notationOf(source) },
    } as MermaidConfig);
    const id = `sysml-file-${Math.random().toString(36).slice(2, 10)}`;
    const { svg } = await mermaid.render(id, source);
    setStandaloneError(null);
    const svgEl = mountSvg(root, svg);
    if (svgEl) {
      measureSvg(svgEl);
      applyZoom();
    }
    if (viewport) {
      requestAnimationFrame(() => {
        viewport.scrollLeft = savedScrollLeft;
        viewport.scrollTop = savedScrollTop;
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStandaloneError(message);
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

window.addEventListener('message', (event: MessageEvent<SysmlRenderMessage>) => {
  const msg = event.data;
  if (event.source === window.parent && msg && msg.type === 'render') {
    void renderStandalone(msg.code);
  }
});

if (document.getElementById('sysml-preview-root')) {
  if (typeof acquireVsCodeApi === 'function') {
    vscodeApi = acquireVsCodeApi();
  }
  setupStandaloneControls();
  vscodeApi?.postMessage({ type: 'ready' });
}

window.addEventListener('vscode.markdown.updateContent', schedule);
schedule();
if (document.body) {
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
}
