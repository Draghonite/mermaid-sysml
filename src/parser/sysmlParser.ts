import { createToken, CstParser, Lexer } from 'chevrotain';
import type { CstNode, IToken } from 'chevrotain';
import type { DiagramDB, ParserDefinition } from 'mermaid/dist/diagram-api/types.js';
import {
  SysmlDB,
  type SysmlAttributeUsage,
  type SysmlPartUsage,
  type SysmlPortUsage,
} from '../sysmlDb.js';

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

const Identifier = createToken({
  name: 'Identifier',
  pattern: /[A-Za-z_][A-Za-z0-9_]*/,
});

/** Keywords keep the identifier as a longer alternative so `to` does not swallow `torque`. */
function keyword(name: string, pattern: RegExp) {
  return createToken({ name, pattern, longer_alt: Identifier });
}

const SysmlBeta = keyword('SysmlBeta', /sysml-beta/);
const Sysml = keyword('Sysml', /sysml/);
const Attribute = keyword('Attribute', /attribute/);
const Connect = keyword('Connect', /connect/);
const Part = keyword('Part', /part/);
const Port = keyword('Port', /port/);
const Def = keyword('Def', /def/);
const To = keyword('To', /to/);
const Title = keyword('Title', /title/);
const Specializes = createToken({ name: 'Specializes', pattern: /:>/ });
const DotDot = createToken({ name: 'DotDot', pattern: /\.\./ });
const NumberLiteral = createToken({ name: 'NumberLiteral', pattern: /[0-9]+(?:\.[0-9]+)?/ });
const Tilde = createToken({ name: 'Tilde', pattern: /~/ });
const Colon = createToken({ name: 'Colon', pattern: /:/ });
const Semi = createToken({ name: 'Semi', pattern: /;/ });
const LBrace = createToken({ name: 'LBrace', pattern: /\{/ });
const RBrace = createToken({ name: 'RBrace', pattern: /\}/ });
const LBracket = createToken({ name: 'LBracket', pattern: /\[/ });
const RBracket = createToken({ name: 'RBracket', pattern: /\]/ });
const Equals = createToken({ name: 'Equals', pattern: /=/ });
const Star = createToken({ name: 'Star', pattern: /\*/ });
const Dot = createToken({ name: 'Dot', pattern: /\./ });

const allTokens = [
  WhiteSpace,
  Comment,
  LineComment,
  SysmlBeta,
  Sysml,
  Attribute,
  Connect,
  Part,
  Port,
  Def,
  To,
  Title,
  Specializes,
  DotDot,
  NumberLiteral,
  Tilde,
  Colon,
  Semi,
  LBrace,
  RBrace,
  LBracket,
  RBracket,
  Equals,
  Star,
  Dot,
  Identifier,
];

const lexer = new Lexer(allTokens);

class SysmlCstParser extends CstParser {
  public readonly diagram: (idx?: number) => CstNode;

  constructor() {
    super(allTokens);

    const multiplicity = this.RULE('multiplicity', () => {
      this.CONSUME(LBracket);
      this.OR([
        { ALT: () => this.CONSUME(Star) },
        {
          ALT: () => {
            this.CONSUME(NumberLiteral);
            this.OPTION(() => {
              this.CONSUME(DotDot);
              this.OR2([
                { ALT: () => this.CONSUME2(Star) },
                { ALT: () => this.CONSUME2(NumberLiteral) },
              ]);
            });
          },
        },
      ]);
      this.CONSUME(RBracket);
    });

    const typeRef = this.RULE('typeRef', () => {
      this.OPTION(() => this.CONSUME(Tilde));
      this.CONSUME(Identifier);
      this.OPTION2(() => this.SUBRULE(multiplicity));
    });

    const qualifiedName = this.RULE('qualifiedName', () => {
      this.CONSUME(Identifier);
      this.MANY(() => {
        this.CONSUME(Dot);
        this.CONSUME2(Identifier);
      });
    });

    const partUsage = this.RULE('partUsage', () => {
      this.CONSUME(Part);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(multiplicity));
      this.CONSUME(Colon);
      this.SUBRULE(typeRef);
      this.CONSUME(Semi);
    });

    const portUsage = this.RULE('portUsage', () => {
      this.CONSUME(Port);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(multiplicity));
      this.OPTION2(() => {
        this.CONSUME(Colon);
        this.SUBRULE(typeRef);
      });
      this.CONSUME(Semi);
    });

    const attributeUsage = this.RULE('attributeUsage', () => {
      this.CONSUME(Attribute);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(multiplicity));
      this.CONSUME(Colon);
      this.SUBRULE(typeRef);
      this.OPTION2(() => {
        this.CONSUME(Equals);
        this.OR([
          { ALT: () => this.CONSUME(NumberLiteral) },
          { ALT: () => this.CONSUME2(Identifier) },
        ]);
      });
      this.CONSUME(Semi);
    });

    const connectStmt = this.RULE('connectStmt', () => {
      this.CONSUME(Connect);
      this.SUBRULE(qualifiedName);
      this.CONSUME(To);
      this.SUBRULE2(qualifiedName);
      this.CONSUME(Semi);
    });

    const inner = this.RULE('inner', () => {
      this.OR([
        { ALT: () => this.SUBRULE(partUsage) },
        { ALT: () => this.SUBRULE(portUsage) },
        { ALT: () => this.SUBRULE(attributeUsage) },
        { ALT: () => this.SUBRULE(connectStmt) },
      ]);
    });

    const definitionBody = (ruleName: string, keyword: typeof Part): ((idx?: number) => CstNode) =>
      this.RULE(ruleName, () => {
        this.CONSUME(keyword);
        this.CONSUME(Def);
        this.CONSUME(Identifier);
        this.OPTION(() => {
          this.CONSUME(Specializes);
          this.CONSUME2(Identifier);
        });
        this.OR([
          {
            ALT: () => {
              this.CONSUME(LBrace);
              this.MANY(() => this.SUBRULE(inner));
              this.CONSUME(RBrace);
            },
          },
          { ALT: () => this.CONSUME(Semi) },
        ]);
      });

    const partDef = definitionBody('partDef', Part);
    const portDef = definitionBody('portDef', Port);

    const titleStmt = this.RULE('titleStmt', () => {
      this.CONSUME(Title);
      this.AT_LEAST_ONE(() => this.CONSUME(Identifier));
    });

    const statement = this.RULE('statement', () => {
      this.OR([
        { ALT: () => this.SUBRULE(partDef) },
        { ALT: () => this.SUBRULE(portDef) },
        { ALT: () => this.SUBRULE(partUsage) },
        { ALT: () => this.SUBRULE(portUsage) },
        { ALT: () => this.SUBRULE(attributeUsage) },
        { ALT: () => this.SUBRULE(connectStmt) },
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

function tokensInOrder(node: CstNode): IToken[] {
  const tokens: IToken[] = [];
  const walk = (current: CstNode): void => {
    for (const group of Object.values(current.children)) {
      for (const child of group) {
        if ('image' in child && 'startOffset' in child) {
          tokens.push(child);
        } else if ('children' in child) {
          walk(child);
        }
      }
    }
  };
  walk(node);
  tokens.sort((left, right) => left.startOffset - right.startOffset);
  return tokens;
}

function multiplicityOf(node: CstNode | undefined): string | undefined {
  if (!node) {
    return undefined;
  }
  const text = tokensInOrder(node)
    .map((token) => token.image)
    .filter((image) => image !== '[' && image !== ']')
    .join('');
  return text.length > 0 ? text : undefined;
}

interface ParsedType {
  typeName: string;
  conjugate: boolean;
  multiplicity?: string;
}

function parseTypeRef(node: CstNode): ParsedType {
  return {
    typeName: childTokens(node, 'Identifier')[0]?.image ?? '',
    conjugate: childTokens(node, 'Tilde').length > 0,
    multiplicity: multiplicityOf(childNodes(node, 'multiplicity')[0]),
  };
}

function featureMultiplicity(node: CstNode, type: ParsedType | undefined): string | undefined {
  return type?.multiplicity ?? multiplicityOf(childNodes(node, 'multiplicity')[0]);
}

function applyFeature<T extends { owner?: string; multiplicity?: string }>(
  feature: T,
  owner: string | undefined,
  multiplicity: string | undefined,
): T {
  if (owner) {
    feature.owner = owner;
  }
  if (multiplicity) {
    feature.multiplicity = multiplicity;
  }
  return feature;
}

function partUsageFrom(node: CstNode, owner: string | undefined): SysmlPartUsage {
  const typeNode = childNodes(node, 'typeRef')[0];
  const type = typeNode ? parseTypeRef(typeNode) : { typeName: '', conjugate: false };
  const usage: SysmlPartUsage = {
    kind: 'part',
    name: childTokens(node, 'Identifier')[0]?.image ?? '',
    typeName: type.typeName,
  };
  return applyFeature(usage, owner, featureMultiplicity(node, type));
}

function portUsageFrom(node: CstNode, owner: string | undefined): SysmlPortUsage {
  const typeNode = childNodes(node, 'typeRef')[0];
  const type = typeNode ? parseTypeRef(typeNode) : undefined;
  const usage: SysmlPortUsage = {
    kind: 'port',
    name: childTokens(node, 'Identifier')[0]?.image ?? '',
    conjugate: type?.conjugate ?? false,
  };
  if (type?.typeName) {
    usage.typeName = type.typeName;
  }
  return applyFeature(usage, owner, featureMultiplicity(node, type));
}

function attributeUsageFrom(node: CstNode, owner: string | undefined): SysmlAttributeUsage {
  const typeNode = childNodes(node, 'typeRef')[0];
  const type = typeNode ? parseTypeRef(typeNode) : { typeName: '', conjugate: false };
  const identifiers = childTokens(node, 'Identifier');
  const value = childTokens(node, 'NumberLiteral')[0]?.image ?? identifiers[1]?.image;
  const usage: SysmlAttributeUsage = {
    kind: 'attribute',
    name: identifiers[0]?.image ?? '',
    typeName: type.typeName,
  };
  if (value) {
    usage.value = value;
  }
  return applyFeature(usage, owner, featureMultiplicity(node, type));
}

function qualifiedNameOf(node: CstNode): string {
  return childTokens(node, 'Identifier')
    .map((token) => token.image)
    .join('.');
}

function collectUsage(node: CstNode, db: SysmlDB, owner: string | undefined): boolean {
  const part = childNodes(node, 'partUsage')[0];
  if (part) {
    db.addUsage(partUsageFrom(part, owner));
    return true;
  }
  const port = childNodes(node, 'portUsage')[0];
  if (port) {
    db.addUsage(portUsageFrom(port, owner));
    return true;
  }
  const attribute = childNodes(node, 'attributeUsage')[0];
  if (attribute) {
    db.addUsage(attributeUsageFrom(attribute, owner));
    return true;
  }
  const connection = childNodes(node, 'connectStmt')[0];
  if (connection) {
    const names = childNodes(connection, 'qualifiedName');
    db.addConnection({
      source: names[0] ? qualifiedNameOf(names[0]) : '',
      target: names[1] ? qualifiedNameOf(names[1]) : '',
    });
    return true;
  }
  return false;
}

function collectDefinition(node: CstNode, kind: 'part' | 'port', db: SysmlDB): void {
  const identifiers = childTokens(node, 'Identifier');
  const name = identifiers[0]?.image ?? '';
  const specializes = identifiers[1]?.image;
  db.addDefinition({
    kind,
    name,
    ...(specializes ? { specializes } : {}),
  });
  for (const inner of childNodes(node, 'inner')) {
    collectUsage(inner, db, name);
  }
}

function collectDiagram(node: CstNode, db: SysmlDB): void {
  for (const statement of childNodes(node, 'statement')) {
    const title = childNodes(statement, 'titleStmt')[0];
    if (title) {
      db.setDiagramTitle(
        childTokens(title, 'Identifier')
          .map((token) => token.image)
          .join(' '),
      );
      continue;
    }
    const partDef = childNodes(statement, 'partDef')[0];
    if (partDef) {
      collectDefinition(partDef, 'part', db);
      continue;
    }
    const portDef = childNodes(statement, 'portDef')[0];
    if (portDef) {
      collectDefinition(portDef, 'port', db);
      continue;
    }
    collectUsage(statement, db, undefined);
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
