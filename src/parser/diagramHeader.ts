import type { SysmlViewKind } from '../sysmlConfig.js';

export interface DiagramHeader {
  /** SysML text with Mermaid directives blanked out so line and column numbers stay put. */
  source: string;
  viewKind: SysmlViewKind;
  title?: string;
}

/**
 * Mermaid diagram directives are not part of the SysML grammar.
 * Blank `sysml` / `sysml-beta`, the optional `bdd` or `ibd` view, top-level `title` lines,
 * YAML frontmatter, and `%%` comments without shifting later tokens.
 */
export function extractDiagramHeader(text: string): DiagramHeader {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const chars = [...normalized];
  const frontmatter = /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/.exec(normalized);
  if (frontmatter) {
    blank(chars, 0, frontmatter[0].length);
  }

  let viewKind: SysmlViewKind = 'bdd';
  let title: string | undefined;
  let depth = 0;
  let lineStart = true;
  let headerPending = true;

  for (let index = 0; index < chars.length; ) {
    const current = chars[index] ?? '';
    if (current === '\n') {
      lineStart = true;
      index += 1;
      continue;
    }
    if (current === ' ' || current === '\t') {
      index += 1;
      continue;
    }
    if (current === '/' && chars[index + 1] === '/') {
      index = skipUntil(chars, index, (char) => char === '\n');
      continue;
    }
    if (current === '/' && chars[index + 1] === '*') {
      index = skipBlockComment(chars, index);
      lineStart = false;
      continue;
    }
    if (current === '"' || current === "'") {
      index = skipString(chars, index, current);
      lineStart = false;
      continue;
    }
    if (current === '%' && chars[index + 1] === '%') {
      const end = skipUntil(chars, index, (char) => char === '\n');
      blank(chars, index, end);
      index = end;
      continue;
    }

    if (headerPending) {
      headerPending = false;
      const header = matchHeader(chars, index);
      if (header) {
        viewKind = header.viewKind;
        blank(chars, index, header.end);
        index = header.end;
        lineStart = false;
        continue;
      }
    }

    if (lineStart && depth === 0) {
      const titleMatch = /^title(?![A-Za-z0-9_])[ \t]+(\S[^\n]*)/.exec(slice(chars, index));
      if (titleMatch) {
        const value = titleMatch[1]?.trim();
        if (value) {
          title = value;
        }
        const end = index + titleMatch[0].length;
        blank(chars, index, end);
        index = end;
        lineStart = false;
        continue;
      }
    }

    if (current === '{') {
      depth += 1;
    } else if (current === '}') {
      depth = Math.max(0, depth - 1);
    }
    lineStart = false;
    index += 1;
  }

  return {
    source: chars.join(''),
    viewKind,
    ...(title ? { title } : {}),
  };
}

function matchHeader(chars: string[], index: number): { end: number; viewKind: SysmlViewKind } | undefined {
  const keyword = /^sysml(?:-beta)?(?![A-Za-z0-9_])/.exec(slice(chars, index));
  if (!keyword) {
    return undefined;
  }
  let end = index + keyword[0].length;
  const viewAt = skipTrivia(chars, end);
  const view = /^(bdd|ibd)(?![A-Za-z0-9_])/.exec(slice(chars, viewAt));
  if (view) {
    end = viewAt + view[0].length;
  }
  return { end, viewKind: view?.[1] === 'ibd' ? 'ibd' : 'bdd' };
}

function skipTrivia(chars: string[], index: number): number {
  let cursor = index;
  while (cursor < chars.length) {
    const current = chars[cursor] ?? '';
    if (current === ' ' || current === '\t' || current === '\n') {
      cursor += 1;
      continue;
    }
    if (current === '/' && chars[cursor + 1] === '/') {
      cursor = skipUntil(chars, cursor, (char) => char === '\n');
      continue;
    }
    if (current === '/' && chars[cursor + 1] === '*') {
      cursor = skipBlockComment(chars, cursor);
      continue;
    }
    break;
  }
  return cursor;
}

function skipUntil(chars: string[], index: number, done: (char: string) => boolean): number {
  let cursor = index;
  while (cursor < chars.length && !done(chars[cursor] ?? '')) {
    cursor += 1;
  }
  return cursor;
}

function skipBlockComment(chars: string[], index: number): number {
  let cursor = index + 2;
  while (cursor < chars.length && !(chars[cursor] === '*' && chars[cursor + 1] === '/')) {
    cursor += 1;
  }
  return Math.min(chars.length, cursor + 2);
}

function skipString(chars: string[], index: number, quote: string): number {
  let cursor = index + 1;
  while (cursor < chars.length && chars[cursor] !== quote && chars[cursor] !== '\n') {
    if (chars[cursor] === '\\') {
      cursor += 1;
    }
    cursor += 1;
  }
  return Math.min(chars.length, cursor + 1);
}

function slice(chars: string[], start: number): string {
  return chars.slice(start).join('');
}

function blank(chars: string[], start: number, end: number): void {
  for (let index = start; index < end && index < chars.length; index += 1) {
    if (chars[index] !== '\n') {
      chars[index] = ' ';
    }
  }
}
