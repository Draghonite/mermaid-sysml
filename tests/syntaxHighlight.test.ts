import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Reserved words from the SysML v2 lexer, before the operator section. */
function lexerKeywords(): string[] {
  const lexer = readFileSync(new URL('../src/grammars/SysMLv2Lexer.g4', import.meta.url), 'utf8');
  const keywords = lexer.split('// Operators and punctuation')[0];
  return [...keywords.matchAll(/:\s*'([a-z][a-z0-9]*)'/g)].map((match) => match[1]);
}

/** Words the TextMate grammar paints with a keyword, type, modifier, or literal scope. */
function highlightedKeywords(): Set<string> {
  const grammar = JSON.parse(
    readFileSync(new URL('../extensions/vscode-sysml/syntaxes/sysml.tmLanguage.json', import.meta.url), 'utf8'),
  ) as { repository: { keywords: { patterns: { match: string }[] } } };
  const words = new Set<string>();
  for (const pattern of grammar.repository.keywords.patterns) {
    const match = /^\\b\(([^)]+)\)\\b$/.exec(pattern.match);
    if (!match) {
      throw new Error(`keyword pattern is not a word list: ${pattern.match}`);
    }
    for (const word of match[1].split('|')) {
      words.add(word);
    }
  }
  return words;
}

describe('SysML editor keywords', () => {
  it('highlights every reserved word from the lexer', () => {
    const highlighted = highlightedKeywords();
    const missing = lexerKeywords().filter((word) => !highlighted.has(word));
    expect(missing).toEqual([]);
  });

  it('does not highlight words the lexer does not reserve', () => {
    const reserved = new Set(lexerKeywords());
    const extra = [...highlightedKeywords()].filter((word) => !reserved.has(word));
    expect(extra).toEqual([]);
  });

  it('marks a single-quoted unrestricted name', () => {
    const grammar = JSON.parse(
      readFileSync(new URL('../extensions/vscode-sysml/syntaxes/sysml.tmLanguage.json', import.meta.url), 'utf8'),
    ) as { repository: { strings: { patterns: { name: string; match?: string }[] } } };
    const unrestricted = grammar.repository.strings.patterns.find((pattern) => pattern.name === 'entity.name.unrestricted.sysml');
    expect(unrestricted?.match).toBeTruthy();
    expect(new RegExp(unrestricted?.match ?? '').test("'Heating-Element'")).toBe(true);
  });

  it('uses scopes the default theme colors differently from plain text', () => {
    const grammar = JSON.parse(
      readFileSync(new URL('../extensions/vscode-sysml/syntaxes/sysml.tmLanguage.json', import.meta.url), 'utf8'),
    ) as { repository: { keywords: { patterns: { name: string }[] } } };
    const scopes = grammar.repository.keywords.patterns.map((pattern) => pattern.name);
    // keyword.operator is the editor foreground in Dark+ and Light+.
    expect(scopes.filter((scope) => scope.startsWith('keyword.operator'))).toEqual([]);
    expect(scopes.every((scope) => /^(keyword|storage|constant\.language)\./.test(scope))).toBe(true);
  });
});
