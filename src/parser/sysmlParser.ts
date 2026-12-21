import {
  BaseErrorListener,
  CharStream,
  CommonTokenStream,
  type ATNSimulator,
  type RecognitionException,
  type Recognizer,
  type Token,
} from 'antlr4ng';
import type { DiagramDB, ParserDefinition } from 'mermaid/dist/diagram-api/types.js';
import { SysmlDB } from '../sysmlDb.js';
import { extractDiagramHeader } from './diagramHeader.js';
import { SysMLv2Lexer } from './generated/SysMLv2Lexer.js';
import { SysMLv2Parser } from './generated/SysMLv2Parser.js';
import { populateModel } from './modelBuilder.js';

interface ParseIssue {
  line: number;
  column: number;
  message: string;
}

class CollectingErrorListener extends BaseErrorListener {
  readonly errors: ParseIssue[] = [];

  override syntaxError(
    _recognizer: Recognizer<ATNSimulator>,
    _offendingSymbol: Token | null,
    line: number,
    column: number,
    message: string,
    _exception: RecognitionException | null,
  ): void {
    this.errors.push({ line, column: column + 1, message });
  }
}

/**
 * Parse a Mermaid `sysml` / `sysml-beta` diagram into `db`.
 * The diagram keyword, view, and title are Mermaid syntax. The remaining text is SysML v2,
 * parsed by the generated ANTLR grammar in `src/grammars`.
 */
export function parseSysml(text: string, db: SysmlDB): void {
  const header = extractDiagramHeader(text);
  const lexerErrors = new CollectingErrorListener();
  const parserErrors = new CollectingErrorListener();
  const lexer = new SysMLv2Lexer(CharStream.fromString(header.source));
  lexer.removeErrorListeners();
  lexer.addErrorListener(lexerErrors);
  const parser = new SysMLv2Parser(new CommonTokenStream(lexer));
  parser.removeErrorListeners();
  parser.addErrorListener(parserErrors);
  parser.buildParseTrees = true;

  const tree = parser.rootNamespace();
  const lexError = lexerErrors.errors[0];
  if (lexError) {
    throw new Error(`SysML lex error at ${lexError.line}:${lexError.column}: ${lexError.message}`);
  }
  const parseError = parserErrors.errors[0];
  if (parseError) {
    throw new Error(`SysML parse error at ${parseError.line}:${parseError.column}: ${parseError.message}`);
  }

  if (header.title) {
    db.setDiagramTitle(header.title);
  }
  db.setShowDocumentation(Boolean(header.docs));
  populateModel(tree, parser, db);
  db.finalize();
}

/**
 * Mermaid `ParserDefinition`. `Diagram.fromText` assigns the fresh `SysmlDB`
 * to `parser.yy` before calling `parse`.
 */
export const parser: ParserDefinition = {
  parse(text: string): void {
    const db = parser.parser?.yy;
    if (!(db instanceof SysmlDB)) {
      throw new Error('sysml parser.yy must be a SysmlDB instance');
    }
    parseSysml(text, db);
  },
  parser: {
    yy: undefined as unknown as DiagramDB,
  },
};
