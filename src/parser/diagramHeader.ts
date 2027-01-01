export interface DiagramHeader {
  /** SysML text with Mermaid directives blanked out so line and column numbers stay put. */
  source: string;
  title?: string;
  /** Top-level `docs` draws documentation compartments. Off unless that directive is present. */
  docs?: boolean;
  constraints?: boolean;
  metadata?: boolean;
}

/**
 * Mermaid diagram directives are not part of the SysML grammar.
 * Blank `sysml` / `sysml-beta`, top-level `title`, `docs`, `constraints`, and `metadata` lines, YAML frontmatter, and `%%`
 * comments without shifting later tokens.
 */
export function extractDiagramHeader(text: string): DiagramHeader {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const chars = [...normalized];
  const frontmatter = /^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/.exec(normalized);
  if (frontmatter) {
    blank(chars, 0, [...frontmatter[0]].length);
  }

  let title = frontmatter ? frontmatterTitle(frontmatter[0]) : undefined;
  let docs = false;
  let constraints = false;
  let metadata = false;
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
      const end = directiveEnd(chars, index) ?? skipUntil(chars, index, (char) => char === '\n');
      blank(chars, index, end);
      index = end;
      continue;
    }

    if (headerPending) {
      headerPending = false;
      const headerEnd = matchHeader(chars, index);
      if (headerEnd !== undefined) {
        blank(chars, index, headerEnd);
        index = headerEnd;
        lineStart = false;
        continue;
      }
    }

    if (lineStart && depth === 0) {
      const titleMatch = /^title(?![A-Za-z0-9_])[ \t]+(\S[^\n]*)/.exec(sliceLine(chars, index));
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
      const docsMatch = /^docs(?![A-Za-z0-9_])[ \t]*$/.exec(sliceLine(chars, index));
      if (docsMatch) {
        docs = true;
        const end = index + docsMatch[0].length;
        blank(chars, index, end);
        index = end;
        lineStart = false;
        continue;
      }
      const constraintMatch = /^constraints(?![A-Za-z0-9_])[ \t]*$/.exec(sliceLine(chars, index));
      if (constraintMatch) {
        constraints = true;
        const end = index + constraintMatch[0].length;
        blank(chars, index, end);
        index = end;
        lineStart = false;
        continue;
      }
      const metadataMatch = /^metadata(?![A-Za-z0-9_])[ \t]*$/.exec(sliceLine(chars, index));
      if (metadataMatch) {
        metadata = true;
        const end = index + metadataMatch[0].length;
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
    ...(title ? { title } : {}),
    ...(docs ? { docs } : {}),
    ...(constraints ? { constraints } : {}),
    ...(metadata ? { metadata } : {}),
  };
}

/** The `title:` line of YAML frontmatter, without its quotes. */
function frontmatterTitle(frontmatter: string): string | undefined {
  const value = /^title:[ \t]+(\S.*)$/m.exec(frontmatter)?.[1]?.trim() ?? '';
  const quoted = /^(["'])(.*?)\1(?:[ \t]+#.*)?$/.exec(value);
  return (quoted?.[2] ?? value.replace(/(?:^|[ \t]+)#.*$/, '')) || undefined;
}

/** End index of a Mermaid `%%{ … }%%` directive, which can span lines. */
function directiveEnd(chars: string[], index: number): number | undefined {
  if (chars[index + 2] !== '{') {
    return undefined;
  }
  for (let cursor = index + 3; cursor + 2 < chars.length; cursor += 1) {
    if (chars[cursor] === '}' && chars[cursor + 1] === '%' && chars[cursor + 2] === '%') {
      return cursor + 3;
    }
  }
  return undefined;
}

/** End index of `sysml` / `sysml-beta`, if the keyword matches. */
function matchHeader(chars: string[], index: number): number | undefined {
  const keyword = /^sysml(?:-beta)?(?![A-Za-z0-9_])/.exec(slice(chars, index));
  if (!keyword) {
    return undefined;
  }
  return index + keyword[0].length;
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

function sliceLine(chars: string[], start: number): string {
  const end = chars.indexOf('\n', start);
  return chars.slice(start, end === -1 ? chars.length : end).join('');
}

function blank(chars: string[], start: number, end: number): void {
  for (let index = start; index < end && index < chars.length; index += 1) {
    if (chars[index] !== '\n') {
      chars[index] = ' ';
    }
  }
}
