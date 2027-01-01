import { parseSysml } from './parser/sysmlParser.js';
import { styles, type SysmlThemeVariables } from './styles.js';
import { SysmlDB } from './sysmlDb.js';
import { renderer } from './sysmlRenderer.js';

/** Parse SysML text into a new model. A `sysml` header line is optional. */
export function parseModel(text: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(text, db);
  return db;
}

/** Replace the content of `container` with a drawing of `db`, without Mermaid. */
export async function drawModel(container: Element, db: SysmlDB, theme: SysmlThemeVariables = {}): Promise<SVGSVGElement> {
  const page = container.ownerDocument;
  if (page !== document || !page.contains(container)) {
    throw new Error('SysML diagrams can only be drawn in an element that is in the document.');
  }
  const svg = page.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = `sysml-${Math.random().toString(36).slice(2, 10)}`;
  svg.setAttribute('aria-roledescription', 'sysml');
  const style = page.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = styles(theme);
  svg.append(style);
  container.replaceChildren(svg);
  await renderer.draw('', svg.id, '', { db } as unknown as Parameters<typeof renderer.draw>[3]);
  return svg;
}
