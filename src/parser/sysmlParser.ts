import { createToken, CstParser, Lexer } from 'chevrotain';
import type { CstNode, IToken } from 'chevrotain';
import type { DiagramDB, ParserDefinition } from 'mermaid/dist/diagram-api/types.js';
import {
  SysmlDB,
  type SysmlAttributeUsage,
  type SysmlConnection,
  type SysmlFlowFeature,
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

const BlockComment = createToken({
  name: 'BlockComment',
  pattern: /\/\*([^*]|\*(?!\/))*\*\//,
  line_breaks: true,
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
const Package = keyword('Package', /package/);
const Import = keyword('Import', /import/);
const Private = keyword('Private', /private/);
const Public = keyword('Public', /public/);
const Interface = keyword('Interface', /interface/);
const Inout = keyword('Inout', /inout/);
const In = createToken({ name: 'In', pattern: /in/, longer_alt: [Inout, Interface, Identifier] });
const Out = createToken({ name: 'Out', pattern: /out/, longer_alt: Identifier });
const Part = keyword('Part', /part/);
const Port = keyword('Port', /port/);
const Def = keyword('Def', /def/);
const End = keyword('End', /end/);
const Flow = keyword('Flow', /flow/);
const Doc = keyword('Doc', /doc/);
const To = keyword('To', /to/);
const Title = keyword('Title', /title/);
const Bdd = keyword('Bdd', /bdd/);
const Ibd = keyword('Ibd', /ibd/);
const Redefines = keyword('Redefines', /redefines/);
const Enum = keyword('Enum', /enum/);
const SpecializesKeyword = keyword('SpecializesKeyword', /specializes/);
const Specializes = createToken({ name: 'Specializes', pattern: /:>/ });
const DoubleColon = createToken({ name: 'DoubleColon', pattern: /::/ });
const DotDot = createToken({ name: 'DotDot', pattern: /\.\./ });
const NumberLiteral = createToken({ name: 'NumberLiteral', pattern: /[0-9]+(?:\.[0-9]+)?/ });
const Tilde = createToken({ name: 'Tilde', pattern: /~/ });
const Colon = createToken({ name: 'Colon', pattern: /:/ });
const Comma = createToken({ name: 'Comma', pattern: /,/ });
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
  BlockComment,
  SysmlBeta,
  Sysml,
  Attribute,
  Connect,
  Package,
  Import,
  Private,
  Public,
  Inout,
  Interface,
  In,
  Out,
  Part,
  Port,
  Def,
  End,
  Flow,
  Doc,
  To,
  Title,
  Bdd,
  Ibd,
  Redefines,
  Enum,
  SpecializesKeyword,
  Specializes,
  DoubleColon,
  DotDot,
  NumberLiteral,
  Tilde,
  Colon,
  Comma,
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

    const qualifiedName = this.RULE('qualifiedName', () => {
      this.CONSUME(Identifier);
      this.MANY(() => {
        this.CONSUME(DoubleColon);
        this.CONSUME2(Identifier);
      });
    });

    const specializesClause = this.RULE('specializesClause', () => {
      this.OR([
        { ALT: () => this.CONSUME(Specializes) },
        { ALT: () => this.CONSUME(SpecializesKeyword) },
      ]);
      this.SUBRULE(qualifiedName);
      this.MANY(() => {
        this.CONSUME(Comma);
        this.SUBRULE2(qualifiedName);
      });
    });

    const memberName = this.RULE('memberName', () => {
      this.OR([
        { ALT: () => this.CONSUME(Identifier) },
        { ALT: () => this.CONSUME(In) },
        { ALT: () => this.CONSUME(Out) },
        { ALT: () => this.CONSUME(Inout) },
      ]);
    });

    const featurePath = this.RULE('featurePath', () => {
      this.SUBRULE(memberName);
      this.MANY(() => {
        this.CONSUME(Dot);
        this.SUBRULE2(memberName);
      });
    });

    const typeRef = this.RULE('typeRef', () => {
      this.OPTION(() => this.CONSUME(Tilde));
      this.SUBRULE(qualifiedName);
      this.OPTION2(() => this.SUBRULE(multiplicity));
    });

    const typedOrSubset = this.RULE('typedOrSubset', () => {
      this.OR([
        {
          ALT: () => {
            this.CONSUME(Colon);
            this.SUBRULE(typeRef);
          },
        },
        {
          ALT: () => {
            this.CONSUME(Specializes);
            this.SUBRULE(qualifiedName);
          },
        },
      ]);
    });

    const docStmt = this.RULE('docStmt', () => {
      this.CONSUME(Doc);
      this.CONSUME(BlockComment);
    });

    const partUsage = this.RULE('partUsage', () => {
      this.CONSUME(Part);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(multiplicity));
      this.CONSUME(Colon);
      this.SUBRULE(typeRef);
      this.OR([
        { ALT: () => this.CONSUME(Semi) },
        {
          ALT: () => {
            this.CONSUME(LBrace);
            this.MANY(() => this.SUBRULE(this.partMember));
            this.CONSUME(RBrace);
          },
        },
      ]);
    });

    const portUsage = this.RULE('portUsage', () => {
      this.CONSUME(Port);
      this.SUBRULE(memberName);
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
      this.OPTION2(() => this.SUBRULE(typedOrSubset));
      this.OPTION3(() => {
        this.CONSUME(Redefines);
        this.CONSUME2(Identifier);
      });
      this.OPTION4(() => {
        this.CONSUME(Equals);
        this.OR([
          { ALT: () => this.CONSUME(NumberLiteral) },
          { ALT: () => this.CONSUME3(Identifier) },
        ]);
        this.OPTION5(() => {
          this.CONSUME(LBracket);
          this.CONSUME4(Identifier);
          this.CONSUME(RBracket);
        });
      });
      this.CONSUME(Semi);
    });

    const connectStmt = this.RULE('connectStmt', () => {
      this.CONSUME(Connect);
      this.SUBRULE(featurePath);
      this.CONSUME(To);
      this.SUBRULE2(featurePath);
      this.CONSUME(Semi);
    });

    const interfaceUsage = this.RULE('interfaceUsage', () => {
      this.CONSUME(Interface);
      this.CONSUME(Identifier);
      this.CONSUME(Colon);
      this.SUBRULE(qualifiedName);
      this.CONSUME(Connect);
      this.SUBRULE(featurePath);
      this.CONSUME(To);
      this.SUBRULE2(featurePath);
      this.CONSUME(Semi);
    });

    const flowFeature = this.RULE('flowFeature', () => {
      this.OR([
        { ALT: () => this.CONSUME(Inout) },
        { ALT: () => this.CONSUME(In) },
        { ALT: () => this.CONSUME(Out) },
      ]);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(typedOrSubset));
      this.CONSUME(Semi);
    });

    const endStmt = this.RULE('endStmt', () => {
      this.CONSUME(End);
      this.CONSUME(Identifier);
      this.CONSUME(Colon);
      this.SUBRULE(qualifiedName);
      this.CONSUME(Semi);
    });

    const flowStmt = this.RULE('flowStmt', () => {
      this.CONSUME(Flow);
      this.SUBRULE(featurePath);
      this.CONSUME(To);
      this.SUBRULE2(featurePath);
      this.CONSUME(Semi);
    });

    const importStmt = this.RULE('importStmt', () => {
      this.OPTION(() => {
        this.OR([
          { ALT: () => this.CONSUME(Private) },
          { ALT: () => this.CONSUME(Public) },
        ]);
      });
      this.CONSUME(Import);
      this.CONSUME(Identifier);
      this.MANY(() => {
        this.CONSUME(DoubleColon);
        this.OR2([
          { ALT: () => this.CONSUME(Star) },
          { ALT: () => this.CONSUME2(Identifier) },
        ]);
      });
      this.CONSUME(Semi);
    });

    this.partMember = this.RULE('partMember', () => {
      this.OR([
        { ALT: () => this.SUBRULE(docStmt) },
        { ALT: () => this.CONSUME(BlockComment) },
        { ALT: () => this.SUBRULE(partUsage) },
        { ALT: () => this.SUBRULE(portUsage) },
        { ALT: () => this.SUBRULE(attributeUsage) },
        { ALT: () => this.SUBRULE(connectStmt) },
        { ALT: () => this.SUBRULE(interfaceUsage) },
      ]);
    });

    const portMember = this.RULE('portMember', () => {
      this.OR([
        { ALT: () => this.SUBRULE(docStmt) },
        { ALT: () => this.CONSUME(BlockComment) },
        { ALT: () => this.SUBRULE(flowFeature) },
      ]);
    });

    const interfaceMember = this.RULE('interfaceMember', () => {
      this.OR([
        { ALT: () => this.SUBRULE(docStmt) },
        { ALT: () => this.CONSUME(BlockComment) },
        { ALT: () => this.SUBRULE(endStmt) },
        { ALT: () => this.SUBRULE(flowStmt) },
      ]);
    });

    const partDef = this.RULE('partDef', () => {
      this.CONSUME(Part);
      this.CONSUME(Def);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(specializesClause));
      this.OR([
        {
          ALT: () => {
            this.CONSUME(LBrace);
            this.MANY(() => this.SUBRULE(this.partMember));
            this.CONSUME(RBrace);
          },
        },
        { ALT: () => this.CONSUME(Semi) },
      ]);
    });

    const portDef = this.RULE('portDef', () => {
      this.CONSUME(Port);
      this.CONSUME(Def);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(specializesClause));
      this.OR([
        {
          ALT: () => {
            this.CONSUME(LBrace);
            this.MANY(() => this.SUBRULE(portMember));
            this.CONSUME(RBrace);
          },
        },
        { ALT: () => this.CONSUME(Semi) },
      ]);
    });

    const interfaceDef = this.RULE('interfaceDef', () => {
      this.CONSUME(Interface);
      this.CONSUME(Def);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(specializesClause));
      this.OR([
        {
          ALT: () => {
            this.CONSUME(LBrace);
            this.MANY(() => this.SUBRULE(interfaceMember));
            this.CONSUME(RBrace);
          },
        },
        { ALT: () => this.CONSUME(Semi) },
      ]);
    });

    const enumMember = this.RULE('enumMember', () => {
      this.OR([
        { ALT: () => this.SUBRULE(docStmt) },
        { ALT: () => this.CONSUME(BlockComment) },
        {
          ALT: () => {
            this.OPTION(() => this.CONSUME(Enum));
            this.CONSUME(Identifier);
            this.CONSUME(Semi);
          },
        },
      ]);
    });

    const enumDef = this.RULE('enumDef', () => {
      this.CONSUME(Enum);
      this.CONSUME(Def);
      this.CONSUME(Identifier);
      this.OPTION(() => this.SUBRULE(specializesClause));
      this.OR([
        {
          ALT: () => {
            this.CONSUME(LBrace);
            this.MANY(() => this.SUBRULE(enumMember));
            this.CONSUME(RBrace);
          },
        },
        { ALT: () => this.CONSUME(Semi) },
      ]);
    });

    const packageMember = this.RULE('packageMember', () => {
      this.OR([
        { ALT: () => this.SUBRULE(docStmt) },
        { ALT: () => this.CONSUME(BlockComment) },
        { ALT: () => this.SUBRULE(importStmt) },
        { ALT: () => this.SUBRULE(this.packageDecl) },
        { ALT: () => this.SUBRULE(partDef) },
        { ALT: () => this.SUBRULE(portDef) },
        { ALT: () => this.SUBRULE(interfaceDef) },
        { ALT: () => this.SUBRULE(enumDef) },
        { ALT: () => this.SUBRULE(partUsage) },
        { ALT: () => this.SUBRULE(portUsage) },
        { ALT: () => this.SUBRULE(attributeUsage) },
        { ALT: () => this.SUBRULE(connectStmt) },
        { ALT: () => this.SUBRULE(interfaceUsage) },
      ]);
    });

    this.packageDecl = this.RULE('packageDecl', () => {
      this.CONSUME(Package);
      this.CONSUME(Identifier);
      this.CONSUME(LBrace);
      this.MANY(() => this.SUBRULE(packageMember));
      this.CONSUME(RBrace);
    });

    const titleStmt = this.RULE('titleStmt', () => {
      this.CONSUME(Title);
      this.AT_LEAST_ONE(() => this.CONSUME(Identifier));
    });

    const statement = this.RULE('statement', () => {
      this.OR([
        { ALT: () => this.SUBRULE(titleStmt) },
        { ALT: () => this.SUBRULE(packageMember) },
      ]);
    });

    this.diagram = this.RULE('diagram', () => {
      this.OPTION(() => {
        this.OR([
          { ALT: () => this.CONSUME(SysmlBeta) },
          { ALT: () => this.CONSUME(Sysml) },
        ]);
        this.OPTION2(() => {
          this.OR2([
            { ALT: () => this.CONSUME(Bdd) },
            { ALT: () => this.CONSUME(Ibd) },
          ]);
        });
      });
      this.MANY(() => this.SUBRULE(statement));
    });

    this.performSelfAnalysis();
  }

  private packageDecl!: (idx?: number) => CstNode;
  private partMember!: (idx?: number) => CstNode;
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

function qualifiedNameOf(node: CstNode): string {
  return childTokens(node, 'Identifier')
    .map((token) => token.image)
    .join('::');
}

function memberNameOf(node: CstNode): string {
  return tokensInOrder(node)[0]?.image ?? '';
}

function featurePathOf(node: CstNode): string {
  return childNodes(node, 'memberName')
    .map(memberNameOf)
    .join('.');
}

function docText(image: string): string {
  const inner = image.replace(/^\/\*+/, '').replace(/\*+\/$/, '');
  return inner
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/, '').trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .trim();
}

interface ParsedType {
  typeName: string;
  conjugate: boolean;
  multiplicity?: string;
}

function parseTypeRef(node: CstNode): ParsedType {
  const name = childNodes(node, 'qualifiedName')[0];
  return {
    typeName: name ? qualifiedNameOf(name) : '',
    conjugate: childTokens(node, 'Tilde').length > 0,
    multiplicity: multiplicityOf(childNodes(node, 'multiplicity')[0]),
  };
}

interface TypedFeature {
  typeName?: string;
  subsets?: string;
  multiplicity?: string;
  conjugate?: boolean;
}

function parseTypedOrSubset(node: CstNode | undefined, nameMultiplicity: string | undefined): TypedFeature {
  if (!node) {
    return { multiplicity: nameMultiplicity };
  }
  const typeNode = childNodes(node, 'typeRef')[0];
  if (typeNode) {
    const type = parseTypeRef(typeNode);
    return {
      typeName: type.typeName,
      conjugate: type.conjugate,
      multiplicity: type.multiplicity ?? nameMultiplicity,
    };
  }
  const subsets = childNodes(node, 'qualifiedName')[0];
  return {
    subsets: subsets ? qualifiedNameOf(subsets) : undefined,
    multiplicity: nameMultiplicity,
  };
}

function applyOwner<T extends { owner?: string; multiplicity?: string }>(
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

function connectionFrom(node: CstNode): SysmlConnection {
  const paths = childNodes(node, 'featurePath');
  const typeNode = childNodes(node, 'qualifiedName')[0];
  const name = childTokens(node, 'Identifier')[0]?.image;
  return {
    source: paths[0] ? featurePathOf(paths[0]) : '',
    target: paths[1] ? featurePathOf(paths[1]) : '',
    ...(name ? { name } : {}),
    ...(typeNode ? { interfaceDef: qualifiedNameOf(typeNode) } : {}),
  };
}

function partUsageFrom(node: CstNode, owner: string | undefined): SysmlPartUsage {
  const type = parseTypeRef(childNodes(node, 'typeRef')[0] ?? node);
  const usage: SysmlPartUsage = {
    kind: 'part',
    name: childTokens(node, 'Identifier')[0]?.image ?? '',
    typeName: type.typeName,
  };
  const children: SysmlPartUsage[] = [];
  const attributes: SysmlAttributeUsage[] = [];
  const ports: SysmlPortUsage[] = [];
  const connections: SysmlConnection[] = [];
  for (const member of childNodes(node, 'partMember')) {
    const nested = childNodes(member, 'partUsage')[0];
    if (nested) {
      children.push(partUsageFrom(nested, usage.name));
      continue;
    }
    const port = childNodes(member, 'portUsage')[0];
    if (port) {
      ports.push(portUsageFrom(port, usage.name));
      continue;
    }
    const attribute = childNodes(member, 'attributeUsage')[0];
    if (attribute) {
      attributes.push(attributeUsageFrom(attribute, usage.name));
      continue;
    }
    const connection = childNodes(member, 'connectStmt')[0] ?? childNodes(member, 'interfaceUsage')[0];
    if (connection) {
      connections.push(connectionFrom(connection));
    }
  }
  if (children.length > 0) {
    usage.children = children;
  }
  if (attributes.length > 0) {
    usage.attributes = attributes;
  }
  if (ports.length > 0) {
    usage.ports = ports;
  }
  if (connections.length > 0) {
    usage.connections = connections;
  }
  return applyOwner(usage, owner, type.multiplicity ?? multiplicityOf(childNodes(node, 'multiplicity')[0]));
}

function portUsageFrom(node: CstNode, owner: string | undefined): SysmlPortUsage {
  const typeNode = childNodes(node, 'typeRef')[0];
  const type = typeNode ? parseTypeRef(typeNode) : undefined;
  const nameNode = childNodes(node, 'memberName')[0];
  const usage: SysmlPortUsage = {
    kind: 'port',
    name: nameNode ? memberNameOf(nameNode) : '',
    conjugate: type?.conjugate ?? false,
  };
  if (type?.typeName) {
    usage.typeName = type.typeName;
  }
  return applyOwner(usage, owner, type?.multiplicity ?? multiplicityOf(childNodes(node, 'multiplicity')[0]));
}

function attributeUsageFrom(node: CstNode, owner: string | undefined): SysmlAttributeUsage {
  const typed = parseTypedOrSubset(
    childNodes(node, 'typedOrSubset')[0],
    multiplicityOf(childNodes(node, 'multiplicity')[0]),
  );
  const identifiers = childTokens(node, 'Identifier');
  const redefines = childTokens(node, 'Redefines').length > 0;
  let cursor = 1;
  const redefined = redefines ? identifiers[cursor++]?.image : undefined;
  const number = childTokens(node, 'NumberLiteral')[0]?.image;
  const value = number ?? identifiers[cursor]?.image;
  if (!number && value) {
    cursor += 1;
  }
  const unit = childTokens(node, 'LBracket').length > 0 ? identifiers[cursor]?.image : undefined;
  const usage: SysmlAttributeUsage = {
    kind: 'attribute',
    name: identifiers[0]?.image ?? '',
  };
  if (typed.typeName) {
    usage.typeName = typed.typeName;
  }
  if (typed.subsets) {
    usage.subsets = typed.subsets;
  }
  if (redefined) {
    usage.redefines = redefined;
  }
  if (value) {
    usage.value = value;
  }
  if (unit) {
    usage.unit = unit;
  }
  return applyOwner(usage, owner, typed.multiplicity);
}

function flowFeatureFrom(node: CstNode): SysmlFlowFeature {
  const direction = childTokens(node, 'Inout')[0]
    ? 'inout'
    : childTokens(node, 'Out')[0]
      ? 'out'
      : 'in';
  const typed = parseTypedOrSubset(childNodes(node, 'typedOrSubset')[0], undefined);
  return {
    direction,
    name: childTokens(node, 'Identifier')[0]?.image ?? '',
    ...(typed.typeName ? { typeName: typed.typeName } : {}),
    ...(typed.subsets ? { subsets: typed.subsets } : {}),
  };
}

function specializesOf(node: CstNode): string[] | undefined {
  const clause = childNodes(node, 'specializesClause')[0];
  if (!clause) {
    return undefined;
  }
  const names = childNodes(clause, 'qualifiedName')
    .map(qualifiedNameOf)
    .filter((name) => name.length > 0);
  return names.length > 0 ? names : undefined;
}

function docsOf(members: CstNode[]): string | undefined {
  const docs = members
    .map((member) => childNodes(member, 'docStmt')[0] ?? (member.name === 'docStmt' ? member : undefined))
    .filter((node): node is CstNode => Boolean(node))
    .map((node) => docText(childTokens(node, 'BlockComment')[0]?.image ?? ''));
  return docs.length > 0 ? docs.join('\n') : undefined;
}

function collectPartMembers(node: CstNode, db: SysmlDB, owner: string): void {
  for (const member of childNodes(node, 'partMember')) {
    const part = childNodes(member, 'partUsage')[0];
    if (part) {
      db.addUsage(partUsageFrom(part, owner));
      continue;
    }
    const port = childNodes(member, 'portUsage')[0];
    if (port) {
      db.addUsage(portUsageFrom(port, owner));
      continue;
    }
    const attribute = childNodes(member, 'attributeUsage')[0];
    if (attribute) {
      db.addUsage(attributeUsageFrom(attribute, owner));
      continue;
    }
    const connection = childNodes(member, 'connectStmt')[0] ?? childNodes(member, 'interfaceUsage')[0];
    if (connection) {
      db.addConnection(connectionFrom(connection));
    }
  }
}

function collectPartDef(node: CstNode, db: SysmlDB, packageName: string | undefined): void {
  const name = childTokens(node, 'Identifier')[0]?.image ?? '';
  const members = childNodes(node, 'partMember');
  const specializes = specializesOf(node);
  const doc = docsOf(members);
  collectPartMembers(node, db, name);
  db.addPartDef({
    name,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectPortDef(node: CstNode, db: SysmlDB, packageName: string | undefined): void {
  const name = childTokens(node, 'Identifier')[0]?.image ?? '';
  const members = childNodes(node, 'portMember');
  const specializes = specializesOf(node);
  const doc = docsOf(members);
  const flows = members
    .map((member) => childNodes(member, 'flowFeature')[0])
    .filter((feature): feature is CstNode => Boolean(feature))
    .map(flowFeatureFrom);
  db.addPortDef({
    name,
    flows,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectEnumDef(node: CstNode, db: SysmlDB, packageName: string | undefined): void {
  const name = childTokens(node, 'Identifier')[0]?.image ?? '';
  const members = childNodes(node, 'enumMember');
  const specializes = specializesOf(node);
  const doc = docsOf(members);
  const literals = members
    .map((member) => childTokens(member, 'Identifier')[0]?.image)
    .filter((literal): literal is string => Boolean(literal));

  db.addEnumDef({
    name,
    literals,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectInterfaceDef(node: CstNode, db: SysmlDB, packageName: string | undefined): void {
  const name = childTokens(node, 'Identifier')[0]?.image ?? '';
  const members = childNodes(node, 'interfaceMember');
  const specializes = specializesOf(node);
  const doc = docsOf(members);
  const ends = members
    .map((member) => childNodes(member, 'endStmt')[0])
    .filter((end): end is CstNode => Boolean(end))
    .map((end) => ({
      name: childTokens(end, 'Identifier')[0]?.image ?? '',
      typeName: qualifiedNameOf(childNodes(end, 'qualifiedName')[0] ?? end),
    }));
  const flows = members
    .map((member) => childNodes(member, 'flowStmt')[0])
    .filter((flow): flow is CstNode => Boolean(flow))
    .map((flow) => {
      const paths = childNodes(flow, 'featurePath');
      return {
        source: paths[0] ? featurePathOf(paths[0]) : '',
        target: paths[1] ? featurePathOf(paths[1]) : '',
      };
    });
  db.addInterfaceDef({
    name,
    ends,
    flows,
    ...(specializes ? { specializes } : {}),
    ...(doc ? { doc } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectImport(node: CstNode, db: SysmlDB, packageName: string | undefined): void {
  const visibility = childTokens(node, 'Private')[0] ? 'private' : childTokens(node, 'Public')[0] ? 'public' : undefined;
  const path = tokensInOrder(node)
    .filter((token) => ['Identifier', 'DoubleColon', 'Star'].includes(token.tokenType.name))
    .map((token) => token.image)
    .join('');
  db.addImport({
    path,
    ...(visibility ? { visibility } : {}),
    ...(packageName ? { packageName } : {}),
  });
}

function collectPackage(node: CstNode, db: SysmlDB, parent: string | undefined): void {
  const name = childTokens(node, 'Identifier')[0]?.image ?? '';
  const members = childNodes(node, 'packageMember');
  for (const member of members) {
    const nested = childNodes(member, 'packageDecl')[0];
    if (nested) {
      collectPackage(nested, db, name);
      continue;
    }
    const partDef = childNodes(member, 'partDef')[0];
    if (partDef) {
      collectPartDef(partDef, db, name);
      continue;
    }
    const portDef = childNodes(member, 'portDef')[0];
    if (portDef) {
      collectPortDef(portDef, db, name);
      continue;
    }
    const enumDef = childNodes(member, 'enumDef')[0];
    if (enumDef) {
      collectEnumDef(enumDef, db, name);
      continue;
    }
    const interfaceDef = childNodes(member, 'interfaceDef')[0];
    if (interfaceDef) {
      collectInterfaceDef(interfaceDef, db, name);
      continue;
    }
    const imported = childNodes(member, 'importStmt')[0];
    if (imported) {
      collectImport(imported, db, name);
      continue;
    }
    const part = childNodes(member, 'partUsage')[0];
    if (part) {
      const usage = partUsageFrom(part, undefined);
      usage.packageName = name;
      db.addUsage(usage);
      continue;
    }
    const port = childNodes(member, 'portUsage')[0];
    if (port) {
      db.addUsage(portUsageFrom(port, undefined));
      continue;
    }
    const attribute = childNodes(member, 'attributeUsage')[0];
    if (attribute) {
      db.addUsage(attributeUsageFrom(attribute, undefined));
      continue;
    }
    const connection = childNodes(member, 'connectStmt')[0] ?? childNodes(member, 'interfaceUsage')[0];
    if (connection) {
      db.addConnection(connectionFrom(connection));
    }
  }
  db.addPackage({
    name,
    ...(docsOf(members) ? { doc: docsOf(members) } : {}),
    ...(parent ? { parent } : {}),
  });
}

function collectStatement(node: CstNode, db: SysmlDB, packageName: string | undefined): void {
  const title = childNodes(node, 'titleStmt')[0];
  if (title) {
    db.setDiagramTitle(
      childTokens(title, 'Identifier')
        .map((token) => token.image)
        .join(' '),
    );
    return;
  }
  const packaged = childNodes(node, 'packageMember')[0];
  if (!packaged) {
    return;
  }
  const packageDecl = childNodes(packaged, 'packageDecl')[0];
  if (packageDecl) {
    collectPackage(packageDecl, db, packageName);
    return;
  }
  const partDef = childNodes(packaged, 'partDef')[0];
  if (partDef) {
    collectPartDef(partDef, db, packageName);
    return;
  }
  const portDef = childNodes(packaged, 'portDef')[0];
  if (portDef) {
    collectPortDef(portDef, db, packageName);
    return;
  }
  const enumDef = childNodes(packaged, 'enumDef')[0];
  if (enumDef) {
    collectEnumDef(enumDef, db, packageName);
    return;
  }
  const interfaceDef = childNodes(packaged, 'interfaceDef')[0];
  if (interfaceDef) {
    collectInterfaceDef(interfaceDef, db, packageName);
    return;
  }
  const imported = childNodes(packaged, 'importStmt')[0];
  if (imported) {
    collectImport(imported, db, packageName);
    return;
  }
  const part = childNodes(packaged, 'partUsage')[0];
  if (part) {
    db.addUsage(partUsageFrom(part, undefined));
    return;
  }
  const port = childNodes(packaged, 'portUsage')[0];
  if (port) {
    db.addUsage(portUsageFrom(port, undefined));
    return;
  }
  const attribute = childNodes(packaged, 'attributeUsage')[0];
  if (attribute) {
    db.addUsage(attributeUsageFrom(attribute, undefined));
    return;
  }
  const connection = childNodes(packaged, 'connectStmt')[0] ?? childNodes(packaged, 'interfaceUsage')[0];
  if (connection) {
    db.addConnection(connectionFrom(connection));
  }
}

function collectDiagram(node: CstNode, db: SysmlDB): void {
  db.setViewKind(childTokens(node, 'Ibd').length > 0 ? 'ibd' : 'bdd');
  for (const statement of childNodes(node, 'statement')) {
    collectStatement(statement, db, undefined);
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
