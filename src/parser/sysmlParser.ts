import { createToken, CstParser, Lexer } from 'chevrotain';
import type { CstNode, IToken } from 'chevrotain';
import type { DiagramDB, ParserDefinition } from 'mermaid/dist/diagram-api/types.js';
import { SysmlDB, type SysmlBlock, type SysmlPart, type SysmlPort } from '../sysmlDb.js';

const WhiteSpace = createToken({
  name: 'WhiteSpace',
  pattern: /[ \t\r\n]+/,
  group: Lexer.SKIPPED,
});

const Comment = createToken({
  name: 'Comment',
  pattern: /%%[^\n]*/,
  group: Lexer.SKIPPED,
});

const LineComment = createToken({
  name: 'LineComment',
  pattern: /\/\/[^\n]*/,
  group: Lexer.SKIPPED,
});

const SysmlBeta = createToken({ name: 'SysmlBeta', pattern: /sysml-beta/ });
const Sysml = createToken({ name: 'Sysml', pattern: /sysml/ });
const Part = createToken({ name: 'Part', pattern: /part/ });
const Def = createToken({ name: 'Def', pattern: /def/ });
const Port = createToken({ name: 'Port', pattern: /port/ });
const Title = createToken({ name: 'Title', pattern: /title/ });
const Colon = createToken({ name: 'Colon', pattern: /:/ });
const Semi = createToken({ name: 'Semi', pattern: /;/ });
const LBrace = createToken({ name: 'LBrace', pattern: /\{/ });
const RBrace = createToken({ name: 'RBrace', pattern: /\}/ });
const Identifier = createToken({
  name: 'Identifier',
  pattern: /[A-Za-z_][A-Za-z0-9_]*/,
});

const allTokens = [
  WhiteSpace,
  Comment,
  LineComment,
  SysmlBeta,
  Sysml,
  Part,
  Def,
  Port,
  Title,
  Colon,
  Semi,
  LBrace,
  RBrace,
  Identifier,
];

const lexer = new Lexer(allTokens);

class SysmlCstParser extends CstParser {
  public readonly diagram: (idx?: number) => CstNode;

  constructor() {
    super(allTokens);

    const partDecl = this.RULE('partDecl', () => {
      this.CONSUME(Part);
      this.CONSUME(Identifier);
      this.CONSUME(Colon);
      this.CONSUME2(Identifier);
      this.CONSUME(Semi);
    });

    const portDecl = this.RULE('portDecl', () => {
      this.CONSUME(Port);
      this.CONSUME(Identifier);
      this.CONSUME(Semi);
    });

    const titleStmt = this.RULE('titleStmt', () => {
      this.CONSUME(Title);
      this.AT_LEAST_ONE(() => this.CONSUME(Identifier));
    });

    const partDef = this.RULE('partDef', () => {
      this.CONSUME(Part);
      this.CONSUME(Def);
      this.CONSUME(Identifier);
      this.CONSUME(LBrace);
      this.MANY(() => {
        this.OR([
          { ALT: () => this.SUBRULE(partDecl) },
          { ALT: () => this.SUBRULE(portDecl) },
        ]);
      });
      this.CONSUME(RBrace);
    });

    const statement = this.RULE('statement', () => {
      this.OR([
        { ALT: () => this.SUBRULE(partDef) },
        { ALT: () => this.SUBRULE(partDecl) },
        { ALT: () => this.SUBRULE(portDecl) },
        { ALT: () => this.SUBRULE(titleStmt) },
      ]);
    });

    this.diagram = this.RULE('diagram', () => {
      this.OR([
        { ALT: () => this.CONSUME(SysmlBeta) },
        { ALT: () => this.CONSUME(Sysml) },
      ]);
      this.MANY(() => this.SUBRULE(statement));
    });

    this.performSelfAnalysis();
  }
}

const sysmlCstParser = new SysmlCstParser();

function childNodes(node: CstNode, name: string): CstNode[] {
  const children = node.children[name] ?? [];
  return children.filter((child): child is CstNode => 'name' in child && 'children' in child);
}

function childTokens(node: CstNode, name: string): IToken[] {
  const children = node.children[name] ?? [];
  return children.filter((child): child is IToken => 'image' in child);
}

function blockFromPartDef(node: CstNode): SysmlBlock {
  const name = childTokens(node, 'Identifier')[0]?.image ?? '';
  const parts: SysmlPart[] = childNodes(node, 'partDecl').map((decl) => {
    const identifiers = childTokens(decl, 'Identifier');
    return {
      name: identifiers[0]?.image ?? '',
      typeName: identifiers[1]?.image ?? '',
    };
  });
  const ports: SysmlPort[] = childNodes(node, 'portDecl').map((decl) => ({
    name: childTokens(decl, 'Identifier')[0]?.image ?? '',
  }));
  return { name, parts, ports };
}

function collectDiagram(node: CstNode, db: SysmlDB): void {
  for (const statement of childNodes(node, 'statement')) {
    const title = childNodes(statement, 'titleStmt')[0];
    if (title) {
      const words = childTokens(title, 'Identifier').map((token) => token.image);
      db.setDiagramTitle(words.join(' '));
      continue;
    }
    const partDef = childNodes(statement, 'partDef')[0];
    if (partDef) {
      db.addBlock(blockFromPartDef(partDef));
    }
  }
}

/** Parse SysML v2 text into `db`. Throws a line/column error when the text is invalid. */
export function parseSysml(text: string, db: SysmlDB): void {
  const lexResult = lexer.tokenize(text);
  const lexError = lexResult.errors[0];
  if (lexError) {
    throw new Error(`SysML lex error at ${lexError.line}:${lexError.column}: ${lexError.message}`);
  }

  sysmlCstParser.input = lexResult.tokens;
  const cst = sysmlCstParser.diagram();
  const parseError = sysmlCstParser.errors[0];
  if (parseError) {
    const token = parseError.token;
    const line = token.startLine ?? 0;
    const column = token.startColumn ?? 0;
    throw new Error(`SysML parse error at ${line}:${column}: ${parseError.message}`);
  }

  collectDiagram(cst, db);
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
