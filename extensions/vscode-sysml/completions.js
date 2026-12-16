/**
 * Completions from identifiers already written in the current SysML file.
 * Comments and string literals are not sources, and a completion is not offered
 * while the cursor is inside one.
 */

const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]*/y;

/**
 * @param {string} text
 * @param {number} offset
 * @returns {{ replaceStart: number, replaceEnd: number, prefix: string, names: string[] } | null}
 */
export function suggestFileSymbols(text, offset) {
  const scanned = scanIdentifiers(text);
  if (isInsideSkip(scanned.skips, offset)) {
    return null;
  }

  let start = offset;
  while (start > 0 && isIdentifierChar(text[start - 1])) {
    start -= 1;
  }
  let end = offset;
  while (end < text.length && isIdentifierChar(text[end])) {
    end += 1;
  }
  const prefix = text.slice(start, offset);
  const names = [];
  const seen = new Set();
  for (const symbol of scanned.symbols) {
    if (symbol.start < end && symbol.end > start) {
      continue;
    }
    if (prefix.length > 0 && !symbol.name.startsWith(prefix)) {
      continue;
    }
    if (seen.has(symbol.name)) {
      continue;
    }
    seen.add(symbol.name);
    names.push(symbol.name);
  }
  names.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { replaceStart: start, replaceEnd: end, prefix, names };
}

/**
 * @param {string} text
 */
function scanIdentifiers(text) {
  /** @type {{ name: string, start: number, end: number }[]} */
  const symbols = [];
  /** @type {{ start: number, end: number }[]} */
  const skips = [];
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    if (rest.startsWith('//') || rest.startsWith('/*')) {
      const end = rest.startsWith('//') ? lineEnd(text, index + 2) : blockCommentEnd(text, index + 2);
      skips.push({ start: index, end });
      index = end;
      continue;
    }
    const quote = text[index];
    if (quote === '"' || quote === "'") {
      const end = stringEnd(text, index + 1, quote);
      skips.push({ start: index, end });
      index = end;
      continue;
    }
    IDENTIFIER.lastIndex = index;
    const match = IDENTIFIER.exec(text);
    if (match && match.index === index) {
      symbols.push({ name: match[0], start: index, end: index + match[0].length });
      index += match[0].length;
      continue;
    }
    index += 1;
  }
  return { symbols, skips };
}

/**
 * @param {{ start: number, end: number }[]} skips
 * @param {number} offset
 */
function isInsideSkip(skips, offset) {
  return skips.some((region) => offset > region.start && offset < region.end);
}

/**
 * @param {string} char
 */
function isIdentifierChar(char) {
  return /[A-Za-z0-9_]/.test(char);
}

/**
 * @param {string} text
 * @param {number} index
 */
function lineEnd(text, index) {
  const newline = text.indexOf('\n', index);
  return newline === -1 ? text.length : newline;
}

/**
 * @param {string} text
 * @param {number} index
 */
function blockCommentEnd(text, index) {
  const close = text.indexOf('*/', index);
  return close === -1 ? text.length : close + 2;
}

/**
 * @param {string} text
 * @param {number} index
 * @param {string} quote
 */
function stringEnd(text, index, quote) {
  let cursor = index;
  while (cursor < text.length) {
    const char = text[cursor];
    if (char === '\\') {
      cursor += 2;
      continue;
    }
    if (char === quote || char === '\n') {
      return char === quote ? cursor + 1 : cursor;
    }
    cursor += 1;
  }
  return text.length;
}
