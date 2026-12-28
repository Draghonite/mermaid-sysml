import type { MermaidConfig } from 'mermaid';
import { sysmlDiagram } from '../../src/index.ts';
import { setPreviewDocumentation } from '../../src/documentationOption.ts';
import { setPreviewConstraints, setPreviewMetadata, setPreviewTopPackage } from '../../src/detailOptions.ts';
import { parseSysml } from '../../src/parser/sysmlParser.ts';
import {
  choiceForElement,
  defaultPreviewChoice,
  enclosingElement,
  needsViewSwitcher,
  previewChoices,
  setPreviewScope,
  type PreviewChoice,
} from '../../src/previewView.ts';
import { SysmlDB } from '../../src/sysmlDb.ts';
import { renderer as sysmlRenderer } from '../../src/sysmlRenderer.ts';
import { styles as sysmlStyles } from '../../src/styles.ts';
import { isSysmlSource } from './fence.js';
import { toggleBrowserBranch } from '../../src/browserTree.ts';

const MAX_MODEL_CHARS = 5_000_000;

interface MermaidApi {
  initialize(config: MermaidConfig): void;
  registerExternalDiagrams(
    diagrams: unknown[],
    options?: { lazyLoad?: boolean }
  ): Promise<void>;
  render(id: string, text: string): Promise<{ svg: string }>;
}

declare global {
  interface Window {
    mermaid?: MermaidApi;
    __sysmlMermaid?: MermaidApi & { default?: MermaidApi };
    __esbuild_esm_mermaid_nm?: {
      mermaid?: MermaidApi & { default?: MermaidApi };
    };
  }
}

async function getMermaid(): Promise<MermaidApi> {
  const existing =
    window.mermaid ??
    window.__sysmlMermaid?.default ??
    window.__sysmlMermaid ??
    window.__esbuild_esm_mermaid_nm?.mermaid?.default ??
    window.__esbuild_esm_mermaid_nm?.mermaid;
  if (existing && typeof existing.render === 'function') {
    return existing;
  }

  return new Promise<MermaidApi>((resolve, reject) => {
    const deadline = Date.now() + 5000;
    const poll = () => {
      const m =
        window.mermaid ??
        window.__sysmlMermaid?.default ??
        window.__sysmlMermaid ??
        window.__esbuild_esm_mermaid_nm?.mermaid?.default ??
        window.__esbuild_esm_mermaid_nm?.mermaid;
      if (m && typeof m.render === 'function') {
        resolve(m);
        return;
      }
      if (Date.now() > deadline) {
        reject(new Error('Mermaid runtime failed to load before preview.js.'));
        return;
      }
      setTimeout(poll, 25);
    };
    poll();
  });
}

type ExportFormat = 'svg' | 'png' | 'jpg';

interface PreviewState {
  exportFormat?: ExportFormat;
  showDocs?: boolean;
  showConstraints?: boolean;
  showMetadata?: boolean;
  showTopPackage?: boolean;
}

declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): PreviewState | undefined;
  setState(state: PreviewState): void;
};

interface SysmlRenderMessage {
  type: 'render' | 'cursor';
  code?: string;
  line?: number;
  name?: string;
}

let vscodeApi:
  | {
      postMessage(message: unknown): void;
      getState(): PreviewState | undefined;
      setState(state: PreviewState): void;
    }
  | undefined;

let registered: Promise<void> | undefined;
let zoomMode: 'fit' | 'manual' = 'fit';
let currentZoom = 1;
let naturalWidth = 0;
let naturalHeight = 0;
let lastCode = '';
let renderInFlight: Promise<void> | undefined;
let renderQueued = false;
let failedRenders = 0;
let cacheDb: { source: string; db: SysmlDB } | undefined;
let choices: PreviewChoice[] = [];
let selectedId = '';
let followCursor = false;
let showDocs = false;
let showConstraints = false;
let showMetadata = false;
let showTopPackage = false;
let exportFormat: ExportFormat = 'svg';
let cursorLine = 0;
let cursorName = '';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ALLOWED_SVG_TAGS = new Set([
  'svg', 'g', 'defs', 'style', 'marker', 'path', 'rect', 'circle',
  'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title', 'desc',
]);

function decodeEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, '&');
}

function mountSvg(container: HTMLElement, svgMarkup: string): SVGSVGElement | null {
  const rootMatch = /<svg\b([^>]*)>([\s\S]*)<\/svg>/i.exec(svgMarkup);
  if (!rootMatch) {
    container.replaceChildren();
    return null;
  }

  const stack: Element[] = [];
  const tokenRe =
    /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>|([^<]+)/g;
  const attrRe = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let rootSvg: SVGSVGElement | null = null;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(svgMarkup)) !== null) {
    const [, closeTag, openTag, rawAttrs, selfClose, textNode] = match;

    if (closeTag) {
      if (stack.length > 0 && stack[stack.length - 1].tagName.toLowerCase() === closeTag.toLowerCase()) {
        stack.pop();
      }
      continue;
    }

    if (openTag) {
      const tag = openTag.toLowerCase();
      if (!ALLOWED_SVG_TAGS.has(tag)) {
        continue;
      }
      const el = document.createElementNS(SVG_NS, openTag);
      if (rawAttrs) {
        attrRe.lastIndex = 0;
        let attrMatch: RegExpExecArray | null;
        while ((attrMatch = attrRe.exec(rawAttrs)) !== null) {
          const [, name, dqVal, sqVal, unqVal] = attrMatch;
          const val = decodeEntities(dqVal ?? sqVal ?? unqVal ?? '');
          if (/^on/i.test(name)) {
            continue;
          }
          if (/^(?:href|xlink:href)$/i.test(name) && !/^#[A-Za-z_][\w.-]*$/.test(val.trim())) {
            continue;
          }
          el.setAttribute(name, val);
        }
      }

      if (!rootSvg && tag === 'svg') {
        rootSvg = el as SVGSVGElement;
      } else if (stack.length > 0) {
        stack[stack.length - 1].appendChild(el);
      }

      if (!selfClose) {
        stack.push(el);
      }
      continue;
    }

    if (textNode && stack.length > 0) {
      const parent = stack[stack.length - 1];
      if (parent.tagName.toLowerCase() === 'style') {
        const cleanCss = textNode
          .replace(/</g, '')
          .replace(/expression\s*\(|(?:javascript|vbscript|data):/gi, '');
        parent.appendChild(document.createTextNode(cleanCss));
      } else {
        parent.appendChild(document.createTextNode(decodeEntities(textNode)));
      }
    }
  }

  if (!rootSvg) {
    container.replaceChildren();
    return null;
  }

  container.replaceChildren(rootSvg);
  return rootSvg;
}

function normalizeStandaloneSource(rawCode: string): string {
  const trimmed = rawCode.trim();
  if (!trimmed) {
    return '';
  }
  return isSysmlSource(trimmed) ? trimmed : `sysml\n${trimmed}`;
}

async function ensureRegistered(): Promise<MermaidApi> {
  const mermaid = await getMermaid();
  if (!registered) {
    registered = mermaid
      .registerExternalDiagrams([sysmlDiagram], { lazyLoad: false })
      .then(() => undefined);
  }
  await registered;
  return mermaid;
}

function measureSvg(svg: SVGSVGElement): void {
  const viewBox = svg.viewBox?.baseVal;
  if (viewBox && viewBox.width > 0 && viewBox.height > 0) {
    naturalWidth = viewBox.width;
    naturalHeight = viewBox.height;
    return;
  }
  const attrWidth = Number(svg.getAttribute('width'));
  const attrHeight = Number(svg.getAttribute('height'));
  if (attrWidth > 0 && attrHeight > 0) {
    naturalWidth = attrWidth;
    naturalHeight = attrHeight;
    return;
  }
  const rect = svg.getBoundingClientRect();
  naturalWidth = rect.width || 800;
  naturalHeight = rect.height || 600;
}

function applyZoom(): void {
  const viewport = document.getElementById('sysml-viewport');
  const root = document.getElementById('sysml-preview-root');
  const label = document.getElementById('sysml-zoom-reset');
  const svg = root?.querySelector('svg');
  if (!viewport || !svg || !naturalWidth || !naturalHeight) {
    return;
  }

  let scale = currentZoom;
  if (zoomMode === 'fit') {
    const availW = Math.max(viewport.clientWidth - 48, 100);
    const availH = Math.max(viewport.clientHeight - 40, 100);
    scale = Math.min(availW / naturalWidth, availH / naturalHeight, 1);
    currentZoom = scale;
  }

  svg.style.width = `${Math.round(naturalWidth * scale)}px`;
  svg.style.height = `${Math.round(naturalHeight * scale)}px`;
  svg.style.maxWidth = 'none';

  if (label) {
    label.textContent = `${Math.round(scale * 100)}%`;
  }
  document
    .getElementById('sysml-zoom-fit')
    ?.setAttribute('aria-pressed', String(zoomMode === 'fit'));
}

const TOOLBAR_MENUS = [
  { button: 'sysml-layers-menu', menu: 'sysml-layers-options', alignRight: false },
  { button: 'sysml-export-menu', menu: 'sysml-export-options', alignRight: true },
];

function openToolbarMenu(menuId?: string): void {
  for (const entry of TOOLBAR_MENUS) {
    const menu = document.getElementById(entry.menu);
    if (!menu) {
      continue;
    }
    const open = entry.menu === menuId;
    menu.hidden = !open;
    document.getElementById(entry.button)?.setAttribute('aria-expanded', String(open));
    if (open && !entry.alignRight) {
      menu.classList.remove('align-right');
      const edge = document.getElementById('sysml-toolbar')?.getBoundingClientRect().right ?? 0;
      menu.classList.toggle('align-right', menu.getBoundingClientRect().right > edge);
    }
  }
}

function setupToolbarMenus(): void {
  for (const entry of TOOLBAR_MENUS) {
    document.getElementById(entry.button)?.addEventListener('click', () => {
      openToolbarMenu(document.getElementById(entry.menu)?.hidden ? entry.menu : undefined);
    });
  }
  document.addEventListener('pointerdown', (event) => {
    const target = event.target;
    const inside = TOOLBAR_MENUS.some((entry) =>
      [entry.button, entry.menu].some(
        (id) => target instanceof Node && document.getElementById(id)?.contains(target)
      )
    );
    if (!inside) {
      openToolbarMenu();
    }
  });
  document.addEventListener('keydown', (event) => {
    const open = TOOLBAR_MENUS.find((entry) => document.getElementById(entry.menu)?.hidden === false);
    if (event.key === 'Escape' && open) {
      openToolbarMenu();
      document.getElementById(open.button)?.focus();
    }
  });
  window.addEventListener('resize', () => openToolbarMenu());
}

function exportChoices(): { format: ExportFormat; label: string }[] {
  return [
    { format: 'svg', label: 'SVG' },
    { format: 'png', label: 'PNG' },
    { format: 'jpg', label: 'JPG' },
  ];
}

function activeExportFormat(): ExportFormat {
  return exportFormat;
}

function refreshExportButton(): void {
  const run = document.getElementById('sysml-export-run');
  const format = activeExportFormat();
  if (run) {
    run.textContent = `Export ${format.toUpperCase()}`;
  }
  const menu = document.getElementById('sysml-export-options');
  if (!menu) {
    return;
  }
  menu.replaceChildren();
  for (const choice of exportChoices()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.format = choice.format;
    button.textContent = choice.label;
    menu.append(button);
  }
}

function setExportEnabled(enabled: boolean): void {
  for (const id of ['sysml-export-run', 'sysml-export-menu']) {
    const button = document.getElementById(id);
    if (button instanceof HTMLButtonElement) {
      button.disabled = !enabled;
    }
  }
  if (!enabled && document.getElementById('sysml-export-options')?.hidden === false) {
    openToolbarMenu();
  }
}

function rememberExportFormat(format: ExportFormat): void {
  exportFormat = format;
  vscodeApi?.setState({ ...(vscodeApi.getState() ?? {}), exportFormat: format });
  refreshExportButton();
}

function diagramSvg(): SVGSVGElement | null {
  const svg = document.getElementById('sysml-preview-root')?.querySelector('svg');
  return svg instanceof SVGSVGElement ? svg : null;
}

function exportMarkup(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.style.width = '';
  clone.style.height = '';
  clone.style.maxWidth = '';
  const width = naturalWidth || Number(clone.viewBox?.baseVal?.width) || 800;
  const height = naturalHeight || Number(clone.viewBox?.baseVal?.height) || 600;
  clone.setAttribute('width', String(Math.round(width)));
  clone.setAttribute('height', String(Math.round(height)));
  clone.setAttribute('xmlns', SVG_NS);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not draw the diagram for export'));
    image.src = src;
  });
}

async function rasterData(svgMarkup: string, mime: 'image/png' | 'image/jpeg'): Promise<string> {
  const svg = diagramSvg();
  const width = Math.max(1, Math.round(naturalWidth || svg?.viewBox?.baseVal?.width || 800));
  const height = Math.max(1, Math.round(naturalHeight || svg?.viewBox?.baseVal?.height || 600));
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas export is unavailable');
  }
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const url = canvas.toDataURL(mime, 0.92);
  const comma = url.indexOf(',');
  return url.slice(comma + 1);
}

async function exportDiagram(format: ExportFormat): Promise<void> {
  if (!vscodeApi) {
    setStandaloneError('Nothing to export yet.');
    return;
  }
  const svg = diagramSvg();
  if (!svg) {
    setStandaloneError('Nothing to export yet.');
    return;
  }
  try {
    const markup = exportMarkup(svg);
    const data =
      format === 'svg' ? markup : await rasterData(markup, format === 'png' ? 'image/png' : 'image/jpeg');
    rememberExportFormat(format);
    vscodeApi.postMessage({ type: 'export', format, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStandaloneError(message);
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

  document.getElementById('sysml-view')?.addEventListener('change', (event) => {
    const select = event.currentTarget;
    if (select instanceof HTMLSelectElement) {
      selectedId = select.value;
      void renderStandalone(lastCode);
    }
  });
  document.getElementById('sysml-follow')?.addEventListener('change', (event) => {
    const input = event.currentTarget;
    followCursor = input instanceof HTMLInputElement && input.checked;
    if (followCursor) {
      applyCursorFocus();
    }
  });
  document.getElementById('sysml-docs')?.addEventListener('change', (event) => {
    const input = event.currentTarget;
    showDocs = input instanceof HTMLInputElement && input.checked;
    vscodeApi?.setState({ ...(vscodeApi.getState() ?? {}), showDocs });
    if (lastCode) {
      void renderStandalone(lastCode);
    }
  });
  document.getElementById('sysml-constraints')?.addEventListener('change', (event) => {
    const input = event.currentTarget;
    showConstraints = input instanceof HTMLInputElement && input.checked;
    vscodeApi?.setState({ ...(vscodeApi.getState() ?? {}), showConstraints });
    if (lastCode) {
      void renderStandalone(lastCode);
    }
  });
  document.getElementById('sysml-metadata')?.addEventListener('change', (event) => {
    const input = event.currentTarget;
    showMetadata = input instanceof HTMLInputElement && input.checked;
    vscodeApi?.setState({ ...(vscodeApi.getState() ?? {}), showMetadata });
    if (lastCode) {
      void renderStandalone(lastCode);
    }
  });
  document.getElementById('sysml-top-package')?.addEventListener('change', (event) => {
    const input = event.currentTarget;
    showTopPackage = input instanceof HTMLInputElement && input.checked;
    vscodeApi?.setState({ ...(vscodeApi.getState() ?? {}), showTopPackage });
    if (lastCode) {
      void renderStandalone(lastCode);
    }
  });
  document.getElementById('sysml-export-run')?.addEventListener('click', () => {
    void exportDiagram(activeExportFormat());
  });
  setupToolbarMenus();
  document.getElementById('sysml-export-options')?.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.dataset.format) {
      return;
    }
    const format = target.dataset.format;
    openToolbarMenu();
    if (format === 'svg' || format === 'png' || format === 'jpg') {
      void exportDiagram(format);
    }
  });

  viewport.addEventListener(
    'wheel',
    (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      event.preventDefault();
      let delta = event.deltaY;
      if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
        delta *= 16;
      } else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
        delta *= viewport.clientHeight || 800;
      }
      // A pinch emits a burst of wheel events. Scale by the pixel delta instead of a fixed step per event.
      const scaled = Math.exp(-delta * 0.001);
      const factor = Math.min(1.1, Math.max(1 / 1.1, scaled));
      setManualZoom(currentZoom * factor);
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
    const mermaid = await getMermaid();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'default',
      maxTextSize: MAX_MODEL_CHARS
    } as MermaidConfig);
    setPreviewScope({ kind: 'all' });
    setPreviewDocumentation(false);
    setPreviewConstraints(false);
    setPreviewMetadata(false);
    setPreviewTopPackage(true);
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
    } else {
      root.replaceChildren();
      const item = document.createElement('p');
      item.className = 'sysml-diagram-error';
      item.textContent = message;
      root.append(item);
    }
  } else {
    banner.textContent = '';
    banner.classList.remove('visible');
    root.classList.remove('stale');
  }
}

function parseModel(source: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(source, db);
  return db;
}

async function drawModel(root: HTMLElement, db: SysmlDB): Promise<SVGSVGElement | null> {
  const id = `sysml-file-${Math.random().toString(36).slice(2, 10)}`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = id;
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = sysmlStyles();
  svg.append(style);
  root.replaceChildren(svg);
  await sysmlRenderer.draw('', id, '12.0.0', { db } as never);
  return svg;
}

function readModel(source: string): SysmlDB | undefined {
  try {
    const db = new SysmlDB();
    parseSysml(source, db);
    return db;
  } catch {
    return undefined;
  }
}

function fillViewSwitcher(db: SysmlDB | undefined): PreviewChoice | undefined {
  const select = document.getElementById('sysml-view');
  const controls = document.getElementById('sysml-view-controls');
  if (!(select instanceof HTMLSelectElement) || !db || !needsViewSwitcher(db)) {
    choices = [];
    selectedId = 'all';
    if (controls) {
      controls.hidden = true;
    }
    return undefined;
  }
  if (controls) {
    controls.hidden = false;
  }
  choices = previewChoices(db);
  const current = choices.find((choice) => choice.id === selectedId) ?? defaultPreviewChoice(choices);
  selectedId = current?.id ?? 'all';
  select.replaceChildren();
  const groups: { id: PreviewChoice['group']; label: string }[] = [
    { id: 'all', label: 'Model' },
    { id: 'standard', label: 'Standard views' },
    { id: 'package', label: 'Packages' },
    { id: 'view', label: 'Views' },
  ];
  for (const group of groups) {
    const items = choices.filter((choice) => choice.group === group.id);
    if (items.length === 0) {
      continue;
    }
    const optgroup = document.createElement('optgroup');
    optgroup.label = group.label;
    for (const choice of items) {
      const option = document.createElement('option');
      option.value = choice.id;
      option.textContent = choice.label;
      option.selected = choice.id === selectedId;
      optgroup.append(option);
    }
    select.append(optgroup);
  }
  return current;
}

function scrollToName(name: string): void {
  if (!name) {
    return;
  }
  const root = document.getElementById('sysml-preview-root');
  const match = [...(root?.querySelectorAll('text') ?? [])].find((node) => (node.textContent ?? '').includes(name));
  match?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function applyCursorFocus(): void {
  if (!followCursor || !lastCode) {
    return;
  }
  const source = normalizeStandaloneSource(lastCode);
  const db = cacheDb?.source === source ? cacheDb.db : readModel(source);
  if (!db) {
    return;
  }
  const name = cursorName || enclosingElement(lastCode, cursorLine) || '';
  const choice = name && choices.length > 0 ? choiceForElement(choices, db, name) : undefined;
  if (choice && choice.id !== selectedId) {
    selectedId = choice.id;
    void renderStandalone(lastCode).then(() => scrollToName(name));
    return;
  }
  scrollToName(name);
}

async function renderStandalone(rawCode: string): Promise<void> {
  lastCode = rawCode;
  if (renderInFlight) {
    renderQueued = true;
    return renderInFlight;
  }
  renderInFlight = (async () => {
    try {
      do {
        renderQueued = false;
        await renderStandaloneNow(lastCode);
      } while (renderQueued);
    } finally {
      renderInFlight = undefined;
    }
  })();
  return renderInFlight;
}

async function renderStandaloneNow(rawCode: string): Promise<void> {
  const root = document.getElementById('sysml-preview-root');
  const viewport = document.getElementById('sysml-viewport');
  if (!root) {
    return;
  }

  lastCode = rawCode;
  const source = normalizeStandaloneSource(rawCode);
  if (!source) {
    setStandaloneError(null);
    setExportEnabled(false);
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
    refreshExportButton();
    const db = parseModel(source);
    cacheDb = { source, db };
    const choice = fillViewSwitcher(db);
    setPreviewScope(choice?.scope ?? { kind: 'all' });
    setPreviewDocumentation(showDocs);
    setPreviewConstraints(showConstraints);
    setPreviewMetadata(showMetadata);
    setPreviewTopPackage(showTopPackage);
    const svgEl = await drawModel(root, db);
    failedRenders = 0;
    setStandaloneError(null);
    if (svgEl) {
      measureSvg(svgEl);
      applyZoom();
      setExportEnabled(true);
    } else {
      setExportEnabled(false);
    }
    if (viewport) {
      requestAnimationFrame(() => {
        viewport.scrollLeft = savedScrollLeft;
        viewport.scrollTop = savedScrollTop;
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failedRenders += 1;
    const hasDiagram = Boolean(root.querySelector('svg'));
    if (hasDiagram && isTransient(message) && failedRenders < TRANSIENT_RENDER_TOLERANCE) {
      return;
    }
    setStandaloneError(message);
    if (!hasDiagram) {
      setExportEnabled(false);
      root.replaceChildren();
      const errEl = document.createElement('pre');
      errEl.className = 'sysml-diagram-error';
      errEl.textContent = message;
      root.append(errEl);
    }
  }
}

const TRANSIENT_RENDER_TOLERANCE = 3;

function isTransient(message: string): boolean {
  return /SysML (parse|lex) error/.test(message);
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

window.addEventListener('message', (event: MessageEvent<SysmlRenderMessage>) => {
  const msg = event.data;
  if (msg && msg.type === 'render' && typeof msg.code === 'string') {
    void renderStandalone(msg.code);
  }
  if (msg && msg.type === 'cursor' && typeof msg.line === 'number') {
    cursorLine = msg.line;
    cursorName = typeof msg.name === 'string' ? msg.name : '';
    applyCursorFocus();
  }
});

if (document.getElementById('sysml-preview-root')) {
  if (typeof acquireVsCodeApi === 'function') {
    vscodeApi = acquireVsCodeApi();
    const saved = vscodeApi.getState()?.exportFormat;
    if (saved === 'svg' || saved === 'png' || saved === 'jpg') {
      exportFormat = saved;
    }
    showDocs = vscodeApi.getState()?.showDocs === true;
    showConstraints = vscodeApi.getState()?.showConstraints === true;
    showMetadata = vscodeApi.getState()?.showMetadata === true;
    showTopPackage = vscodeApi.getState()?.showTopPackage === true;
    for (const [elementId, checked] of [
      ['sysml-docs', showDocs],
      ['sysml-constraints', showConstraints],
      ['sysml-metadata', showMetadata],
      ['sysml-top-package', showTopPackage]
    ] as const) {
      const toggle = document.getElementById(elementId);
      if (toggle instanceof HTMLInputElement) {
        toggle.checked = checked;
      }
    }
    const docsToggle = document.getElementById('sysml-docs');
    if (docsToggle instanceof HTMLInputElement) {
      docsToggle.checked = showDocs;
    }
  }
  refreshExportButton();
  setupStandaloneControls();
  vscodeApi?.postMessage({ type: 'ready' });
}

window.addEventListener('vscode.markdown.updateContent', schedule);
schedule();
