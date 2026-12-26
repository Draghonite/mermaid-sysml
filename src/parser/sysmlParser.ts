import {
  BailErrorStrategy,
  BaseErrorListener,
  CharStream,
  CommonTokenStream,
  DefaultErrorStrategy,
  PredictionMode,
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

const NAME_INTRODUCING_TOKENS = new Set<number>([
  SysMLv2Lexer.DEF,
  SysMLv2Lexer.ATTRIBUTE,
  SysMLv2Lexer.PART,
  SysMLv2Lexer.ITEM,
  SysMLv2Lexer.PORT,
  SysMLv2Lexer.REF,
  SysMLv2Lexer.ACTION,
  SysMLv2Lexer.STATE,
]);

const LL_RECHECK_LIMIT = 256 * 1024;

const RESERVED_AS_NAME = new Set<number>([SysMLv2Lexer.FIRST]);

function unreservedNameKeywords(tokens: CommonTokenStream): void {
  tokens.fill();
  const all = tokens.getTokens();
  let previous: Token | undefined;
  for (const token of all) {
    if (token.channel !== 0) {
      continue;
    }
    if (RESERVED_AS_NAME.has(token.type) && previous && NAME_INTRODUCING_TOKENS.has(previous.type)) {
      token.type = SysMLv2Lexer.IDENTIFIER;
    }
    previous = token;
  }
  tokens.seek(0);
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
  const tokens = new CommonTokenStream(lexer);
  unreservedNameKeywords(tokens);
  const parser = new SysMLv2Parser(tokens);
  parser.removeErrorListeners();
  parser.addErrorListener(parserErrors);
  parser.buildParseTrees = true;

  parser.interpreter.predictionMode = PredictionMode.SLL;
  parser.errorHandler = new BailErrorStrategy();
  let tree;
  try {
    tree = parser.rootNamespace();
  } catch {
    tokens.seek(0);
    parser.reset();
    parser.errorHandler = new DefaultErrorStrategy();
    parser.interpreter.predictionMode = PredictionMode.SLL;
    parserErrors.errors.length = 0;
    tree = parser.rootNamespace();
    if (parserErrors.errors.length > 0 && header.source.length <= LL_RECHECK_LIMIT) {
      tokens.seek(0);
      parser.reset();
      parser.interpreter.predictionMode = PredictionMode.LL;
      parserErrors.errors.length = 0;
      tree = parser.rootNamespace();
    }
  }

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
  db.setShowConstraints(Boolean(header.constraints));
  db.setShowMetadata(header.metadata !== undefined ? Boolean(header.metadata) : true);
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
