import { select, type Selection } from 'd3-selection';
import { toggleBrowserBranch } from './browserTree.js';
import type { ElkEdgeSection, ElkExtendedEdge, ElkNode, ElkPoint, ElkPort } from 'elkjs';
import Elk from 'elkjs/lib/elk.bundled.js';
import type { DiagramRenderer } from 'mermaid/dist/diagram-api/types.js';
import {
  SysmlDB,
  type SysmlAttributeUsage,
  type SysmlFlowEdge,
  type SysmlFlowFeature,
  type SysmlConnection,
  type SysmlConnectionDef,
  type SysmlConnectionEnd,
  type SysmlConnectionUsage,
  type SysmlInterfaceDef,
  type SysmlPackage,
  type SysmlImport,
  type SysmlRequirement,
  type SysmlRequirementConstraint,
  type SysmlSatisfaction,
  type SysmlSubject,
  type SysmlPartDef,
  type SysmlPartUsage,
  type SysmlPortDef,
  type SysmlPortUsage,
  type SysmlPrefixed,
  type SysmlUsage,
  type SysmlRelationship,
  type SysmlEnumDef,
  type SysmlActionDef,
  type SysmlPerform,
  type SysmlActionControl,
  type SysmlActionParameter,
  type SysmlAllocation,
  type SysmlConstructDef,
  type SysmlConstructUsage,
  type SysmlOccurrenceMember,
  type SysmlSequence,
  type SysmlSpatialItem,
  type SysmlStateDef,
  type SysmlStateMember,
  type SysmlStateTransition,
  type SysmlExhibit,
  type SysmlAssertion,
  type SysmlUsageReference,
  type SysmlExpose,
  type SysmlDependency,
  type SysmlComment,
  type SysmlMetadataFeature,
  type SysmlRepresentation,
} from './sysmlDb.js';
import { getPreviewDocumentation } from './documentationOption.js';
import { getPreviewConstraints, getPreviewMetadata, getPreviewTopPackage } from './detailOptions.js';
import { EdgeRouter, type Bounds, type RouteEnd } from './edgeRouter.js';
import { settlePackages } from './packageLayout.js';
import { applyPreviewScope, getPreviewScope, redundantTopPackages, viewMemberIds } from './previewView.js';

const HEADER_PAD = 10;
const STEREOTYPE_SIZE = 11;
const NAME_SIZE = 14;
const HEADER_HEIGHT = HEADER_PAD + STEREOTYPE_SIZE + 4 + NAME_SIZE + HEADER_PAD;
const GUILLEMET_OPEN = '\u00AB';
const GUILLEMET_CLOSE = '\u00BB';
const ROW_HEIGHT = 18;
const COMPARTMENT_PAD = 8;
const PORT_SIZE = 12;
const MARKER_SIZE = 14;

interface BoxCompartment {
  caption: string;
  lines: string[];
}

interface BoxModel extends SysmlPrefixed {
  id: string;
  kind: 'part' | 'port' | 'interface' | 'enum' | 'connection' | 'requirement' | 'action' | 'item' | 'allocation' | 'metadata' | 'calc' | 'analysis' | 'constraint' | 'case' | 'verification' | 'use case' | 'view' | 'viewpoint' | 'rendering' | 'concern' | 'occurrence' | 'flow' | 'individual' | 'attribute' | 'extended' | 'state' | 'dot' | 'note' | 'timeslice' | 'snapshot' | 'event occurrence' | 'geometry' | 'grid' | 'browser';
  name: string;
  /** Stereotype word when it is not the kind, such as `#Safety` for `#Safety def`. */
  keyword?: string;
  /** `locale` of a comment note (8.2.3.4). */
  locale?: string;
  /** Header text when it differs from `name`, such as `<'R01'> reportedStatus`. */
  label?: string;
  specializes?: string[];
  packageName?: string;
  width: number;
  visualWidth: number;
  westPad: number;
  height: number;
  compartments: BoxCompartment[];
  ports: SysmlPortUsage[];
  /** Flow direction for boundary port symbols, keyed by feature name. */
  flowDirections: Record<string, SysmlFlowFeature['direction']>;
  headerHeight: number;
  eastPad: number;
  /** Usage node. Clause 8.2.3 draws these with rounded corners and a usage keyword. */
  usage: boolean;
  /**
   * Rounded corners while `usage` stays false, so the node remains a package member.
   * Requirement usages use this. Requirement definitions do not.
   */
  rounded?: boolean;
  /** Compound usage whose frame size comes from the ELK layout. */
  compound: boolean;
  /** Control-node silhouette drawn instead of a compartment frame (8.2.3.17). */
  shape?: 'bar' | 'diamond' | 'terminate' | 'done';
  /** State region drawn with `«parallel»` under the name (8.2.3.18). */
  parallel?: boolean;
  /** Reference usage, drawn with a dashed frame (8.2.3.11, 8.2.3.18). */
  ref?: boolean;
  /** Named reference with no element in the model. Drawn with a light dotted frame. */
  unresolved?: boolean;
  /** Index of the satisfaction that declares this requirement. */
  satisfaction?: number;
  /** Perform-action swimlane (8.2.3.17). */
  swimlane?: boolean;
  /** Position of an action step in the action flow, used to order swimlanes. */
  order?: number;
  typeName?: string;
  subsets?: string;
  /** Short name inside `<'…'>`, part of the identification (8.2.3.2). */
  shortName?: string;
  /** `«alias»` names drawn under the element name (8.2.3.6). */
  aliases?: string[];
  multiplicity?: string;
  /** Succession or transition steps between nested usages, as node ids. */
  successions?: { source: string; target: string; label?: string }[];
  /** Lifelines and messages in the sequence compartment (8.2.3.9). */
  sequence?: SequenceGraphic;
  /** Coordinate frame and spatial items (9.2.20.2.4). */
  geometry?: GeometryGraphic;
  /** Element table and relationship matrix (9.2.20.2.5). */
  grid?: GridGraphic;
  /** Indented membership tree (9.2.20.2.2). */
  browser?: BrowserGraphic;
}

interface SequenceGraphic {
  width: number;
  height: number;
  lifelines: {
    label: string;
    x: number;
    headWidth: number;
    events: { name: string; y: number; anchor: 'start' | 'end' }[];
  }[];
  messages: { label: string; x1: number; x2: number; y: number }[];
  successions: { label: string; x: number; y1: number; y2: number }[];
}

interface GeometryGraphic {
  width: number;
  height: number;
  originX: number;
  originY: number;
  axisRight: number;
  axisTop: number;
  items: {
    name: string;
    shape: string;
    quantity?: string;
    outline: 'rect' | 'ellipse' | 'triangle' | 'line';
    x: number;
    y: number;
  }[];
}

interface GridCell {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  header: boolean;
}

interface GridGraphic {
  width: number;
  height: number;
  captions: { text: string; x: number; y: number }[];
  cells: GridCell[];
}

interface BrowserRow {
  depth: number;
  text: string;
  branch: boolean;
  path: string;
}

interface BrowserGraphic {
  width: number;
  height: number;
  rows: BrowserRow[];
}

type BrowserMember =
  | { kind: 'part-def'; name: string }
  | { kind: 'part'; usage: SysmlPartUsage }
  | { kind: 'port'; usage: SysmlPortUsage }
  | { kind: 'attribute'; usage: SysmlAttributeUsage };

interface LayoutEdge {
  id: string;
  kind: SysmlRelationship['kind'] | 'end' | 'succession' | 'transition' | 'dependency' | 'annotation' | 'portion' | 'event' | 'allocate' | 'flow' | 'message' | 'succession-flow' | 'exhibit' | 'expose' | 'bind' | 'assert' | SysmlUsageReference['kind'] | 'import' | 'subset' | 'redefine';
  label?: string;
  /** Client links of an n-ary dependency have no arrowhead (8.2.3.3). */
  head?: boolean;
  /** Interface end role drawn beside the open arrow. */
  role?: string;
  sources: string[];
  targets: string[];
  /** Drawn across a usage box, so it contrasts with the box rather than the page. */
  onBox?: boolean;
}

function featureText(name: string, typeName: string | undefined, multiplicity: string | undefined, subsets?: string): string {
  const mult = multiplicity ? ` [${multiplicity}]` : '';
  const typed = typeName ? `${name} : ${typeName}` : name;
  return subsets ? `${typed} :> ${subsets}${mult}` : `${typed}${mult}`;
}

function withShortName(name: string, shortName: string | undefined): string {
  return shortName ? `<'${shortName}'> ${name}` : name;
}

function usageHeading(box: Pick<BoxModel, 'name' | 'typeName' | 'subsets' | 'multiplicity' | 'shortName'>): string {
  const subsets = box.subsets ? ` :> ${box.subsets}` : '';
  const multiplicity = box.multiplicity ? ` [${box.multiplicity}]` : '';
  return `${withShortName(box.name, box.shortName)}${box.typeName ? ` : ${box.typeName}` : ''}${subsets}${multiplicity}`;
}

function flowLine(flow: SysmlFlowFeature): string {
  const value = flow.value ? ` = ${flow.value}` : '';
  return `${flow.direction} ${featureText(flow.name, flow.typeName, flow.multiplicity, flow.subsets)}${value}`;
}

/** Direction shared by the features of a port, reversed for a conjugated port (7.12.3). */
function boundaryDirection(db: SysmlDB, port: SysmlPortUsage): SysmlFlowFeature['direction'] | undefined {
  if (!port.typeName) {
    return undefined;
  }
  const definition = db.resolvePortDef(port.typeName.replace(/^~/, ''));
  const first = definition?.flows[0]?.direction;
  if (!definition || !first) {
    return undefined;
  }
  if (first === 'inout' || !definition.flows.every((flow) => flow.direction === first)) {
    return 'inout';
  }
  const conjugate = port.conjugate || port.typeName.startsWith('~');
  return conjugate ? (first === 'in' ? 'out' : 'in') : first;
}

function interfaceEndLine(end: { name: string; typeName: string; conjugate?: boolean }): string {
  const typeName = `${end.conjugate ? '~' : ''}${end.typeName}`;
  return `${end.name} : ${typeName}`;
}

function portLabel(port: SysmlPortUsage): string {
  const mult = port.multiplicity ? ` [${port.multiplicity}]` : '';
  if (!port.typeName) {
    return `${port.name}${mult}`;
  }
  const typeName = `${port.conjugate ? '~' : ''}${port.typeName}`;
  return `${port.name} : ${typeName}${mult}`;
}

function textWidth(text: string): number {
  return Math.ceil(text.length * 7.2 + 28);
}

const LINE_CLAMP = 96;

function clampLine(text: string): string {
  return text.length > LINE_CLAMP ? `${text.slice(0, LINE_CLAMP - 1).trimEnd()}...` : text;
}

function clampCompartments(compartments: BoxCompartment[]): BoxCompartment[] {
  return compartments.map((compartment) =>
    compartment.lines.some((line) => line.length > LINE_CLAMP)
    ? { ...compartment, lines: compartment.lines.map(clampLine) }
    : compartment
  );
}

function labelWidth(text: string): number {
  return Math.ceil(text.length * 7.4) + 16;
}

/** Prefixes, then the kind: `abstract #Safety part def` (8.2.3.6). */
function keywordOf(kind: BoxModel['kind'], usage: boolean, keyword?: string, element?: SysmlPrefixed): string {
  const word = keyword ?? kind;
  return withPrefixes(element, usage ? word : `${word} def`);
}

function withPrefixes(element: SysmlPrefixed | undefined, text: string): string {
  return [...(element?.prefixes ?? []), ...(element?.metadataKeyword ? [element.metadataKeyword] : []), text].join(' ');
}

function prefixFields(element: SysmlPrefixed | undefined): Pick<BoxModel, 'prefixes' | 'metadataKeyword' | 'ref'> {
  return {
    ...(element?.prefixes ? { prefixes: element.prefixes } : {}),
    ...(element?.metadataKeyword ? { metadataKeyword: element.metadataKeyword } : {}),
    ...(element?.prefixes?.includes('ref') ? { ref: true } : {}),
  };
}

function guillemet(keyword: string): string {
  return `${GUILLEMET_OPEN}${keyword}${GUILLEMET_CLOSE}`;
}

/** Show an unrestricted name in the single quotes that mark it. The quotes are not part of the name. */
function markUnrestricted(db: SysmlDB, text: string): string {
  let marked = text;
  for (const name of db.getUnrestrictedNames()) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    marked = marked.replace(new RegExp(`(?<![\\w'])${escaped}(?![\\w'])`, 'g'), `'${name}'`);
  }
  return marked;
}

function compartmentHeight(lines: string[]): number {
  if (lines.length === 0) {
    return 0;
  }
  return COMPARTMENT_PAD + (lines.length + 1) * ROW_HEIGHT;
}

const DOC_WRAP = 64;

/** Documentation compartment lines (8.2.3.4). */
function documentationLines(doc: string): string[] {
  const lines: string[] = [];
  for (const raw of doc.split('\n')) {
    let rest = raw.trim();
    if (!rest) {
      continue;
    }
    while (rest.length > DOC_WRAP) {
      const cut = rest.lastIndexOf(' ', DOC_WRAP);
      const at = cut >= 16 ? cut : DOC_WRAP;
      lines.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) {
      lines.push(rest);
    }
  }
  return lines;
}

function documentationByName(db: SysmlDB): Map<string, string> {
  const docs = new Map<string, string>();
  const add = (name: string, doc: string | undefined): void => {
    if (doc) {
      docs.set(name, doc);
    }
  };
  for (const definition of db.getPartDefs()) {
    add(definition.name, definition.doc);
  }
  for (const definition of db.getPortDefs()) {
    add(definition.name, definition.doc);
  }
  for (const definition of db.getInterfaceDefs()) {
    add(definition.name, definition.doc);
  }
  for (const definition of db.getEnumDefs()) {
    add(definition.name, definition.doc);
  }
  for (const definition of db.getConnectionDefs()) {
    add(definition.name, definition.doc);
  }
  for (const requirement of db.getRequirements()) {
    add(requirement.name, requirement.doc);
  }
  for (const definition of db.getActionDefs()) {
    add(definition.name, definition.doc);
  }
  for (const usage of db.getActionUsages()) {
    add(usage.name, usage.doc);
  }
  for (const definition of db.getStateDefs()) {
    add(definition.name, definition.doc);
  }
  for (const usage of db.getStateUsages()) {
    add(usage.name, usage.doc);
  }
  for (const definition of db.getConstructDefs()) {
    add(definition.name, definition.doc);
  }
  for (const usage of db.getConstructUsages()) {
    add(usage.name, usage.doc);
  }
  return docs;
}

function attachDocumentation(boxes: BoxModel[], docs: Map<string, string>): void {
  for (const box of boxes) {
    if (box.id.includes('/') || box.kind === 'note' || box.kind === 'dot' || box.unresolved) {
      continue;
    }
    const doc = docs.get(box.id) ?? docs.get(box.name);
    if (!doc) {
      continue;
    }
    const lines = documentationLines(doc);
    if (lines.length === 0) {
      continue;
    }
    box.compartments = [{ caption: 'doc', lines }, ...box.compartments];
    box.height += compartmentHeight(lines);
    const widest = Math.max(box.visualWidth, textWidth('doc'), ...lines.map(textWidth));
    if (widest > box.visualWidth) {
      box.width += widest - box.visualWidth;
      box.visualWidth = widest;
    }
  }
}

function boxFrom(
  kind: BoxModel['kind'],
  name: string,
  specializes: string[] | undefined,
  packageName: string | undefined,
  rawCompartments: BoxCompartment[],
  ports: SysmlPortUsage[],
  label?: string,
  rounded = kind === 'requirement',
  keyword?: string,
  element?: SysmlPrefixed,
): BoxModel {
  const compartments = clampCompartments(rawCompartments);
  const nameLine = label ?? (specializes && specializes.length > 0 ? `${name} :> ${specializes.join(', ')}` : name);
  const lines = [
    guillemet(keywordOf(kind, rounded, keyword, element)),
    nameLine,
    ...compartments.flatMap((compartment) => [compartment.caption, ...compartment.lines]),
  ];
  let westPad = 0;
  let eastPad = 0;
  ports.forEach((port, index) => {
    const span = labelWidth(portLabel(port)) + PORT_SIZE;
    if (index % 2 === 0) {
      eastPad = Math.max(eastPad, span);
    } else {
      westPad = Math.max(westPad, span);
    }
  });
  const visualWidth = Math.max(kind === 'interface' || kind === 'connection' || kind === 'requirement' ? 280 : 168, ...lines.map(textWidth));
  const body = compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0);
  const portHeight = ports.length <= 2 ? HEADER_HEIGHT : 16 + ports.length * (PORT_SIZE + 10);
  return {
    id: name,
    kind,
    name,
    ...(label ? { label } : {}),
    ...(keyword ? { keyword } : {}),
    ...prefixFields(element),
    ...(specializes && specializes.length > 0 ? { specializes } : {}),
    ...(packageName ? { packageName } : {}),
    width: visualWidth + westPad + eastPad,
    visualWidth,
    westPad,
    eastPad,
    height: Math.max(HEADER_HEIGHT + body, portHeight),
    headerHeight: HEADER_HEIGHT,
    usage: false,
    ...(rounded ? { rounded } : {}),
    compound: false,
    compartments: compartments.filter((compartment) => compartment.lines.length > 0),
    ports,
    flowDirections: {},
  };
}

function buildBoxes(
  partDefs: SysmlPartDef[],
  portDefs: SysmlPortDef[],
  interfaceDefs: SysmlInterfaceDef[],
  enumDefs: SysmlEnumDef[],
  connectionDefs: SysmlConnectionDef[],
  requirements: SysmlRequirement[],
  partUsages: SysmlPartUsage[],
  attributeUsages: SysmlAttributeUsage[],
  portUsages: SysmlPortUsage[],
  interiors: SysmlPartUsage[],
): BoxModel[] {
  const boxes: BoxModel[] = [];
  for (const definition of partDefs) {
    const boxed = new Set(
      interiors.find((interior) => interior.name === definition.name)?.children?.map((part) => part.name) ?? [],
    );
    const owned = <T extends { owner?: string }>(items: T[]): T[] => items.filter((item) => item.owner === definition.name);
    const identified = withShortName(definition.name, definition.shortName);
    const label =
      definition.shortName || (definition.specializes && definition.specializes.length > 0)
        ? definition.specializes && definition.specializes.length > 0
          ? `${identified} :> ${definition.specializes.join(', ')}`
          : identified
        : undefined;
    boxes.push(
      boxFrom(
        'part',
        definition.name,
        definition.specializes,
        definition.packageName,
        [
          {
            caption: 'parts',
            lines: owned(partUsages)
              .filter((part) => !boxed.has(part.name))
              .map((part) => withPrefixes(part, featureText(part.name, part.typeName, part.multiplicity, part.subsets))),
          },
          ...attributeCompartments(owned(attributeUsages)),
          ...(definition.states ? [{ caption: 'states', lines: definition.states }] : []),
          ...assertCompartment(definition.assertConstraints),
          ...(definition.variants && definition.variants.length > 0
            ? [{ caption: 'variants', lines: definition.variants }]
            : []),
        ],
        owned(portUsages),
        label,
        false,
        undefined,
        definition,
      ),
    );
  }
  for (const definition of portDefs) {
    boxes.push(
      boxFrom(
        'port',
        definition.name,
        definition.specializes,
        definition.packageName,
        [{ caption: 'directed features', lines: definition.flows.map(flowLine) }],
        [],
        undefined,
        false,
        undefined,
        definition,
      ),
    );
  }
  for (const definition of interfaceDefs) {
    boxes.push(
      boxFrom(
        'interface',
        definition.name,
        definition.specializes,
        definition.packageName,
        [
          { caption: 'ends', lines: definition.ends.map(interfaceEndLine) },
          {
            caption: 'flows',
            lines: definition.flows.map((flow) => `${flow.source} → ${flow.target}`),
          },
        ],
        [],
        undefined,
        false,
        undefined,
        definition,
      ),
    );
  }
  for (const definition of enumDefs) {
    boxes.push(
      boxFrom(
        'enum',
        definition.name,
        definition.specializes,
        definition.packageName,
        [{ caption: 'enums', lines: definition.literals }],
        [],
        undefined,
        false,
        undefined,
        definition,
      ),
    );
  }
  for (const definition of connectionDefs) {
    boxes.push(
      boxFrom(
        'connection',
        definition.name,
        definition.specializes,
        definition.packageName,
        [
          { caption: 'ends', lines: definition.ends.map(connectionEndLine) },
          ...attributeCompartments(definition.attributes ?? []),
        ],
        [],
        undefined,
        false,
        undefined,
        definition,
      ),
    );
  }
  boxes.push(...requirements.map(requirementBox));
  return boxes;
}

function requirementBox(requirement: SysmlRequirement): BoxModel {
  const heading = featureText(
    withShortName(requirement.name, requirement.shortName),
    requirement.typeName,
    undefined,
    requirement.subsets,
  ).trim();
  return boxFrom(
    'requirement',
    requirement.name,
    undefined,
    requirement.packageName,
    caseUsageCompartments(requirement),
    [],
    heading,
    true,
    undefined,
    requirement,
  );
}

/**
 * `satisfy requirement x : R` declares a requirement of its own (7.21.4, 8.2.3.21).
 * It takes a separate id when another box already has its name.
 */
function satisfyRequirementBoxes(satisfactions: SysmlSatisfaction[], boxes: BoxModel[], showDocs: boolean): BoxModel[] {
  const used = new Set(boxes.map((box) => box.id));
  return satisfactions.flatMap(({ usage }, index) => {
    if (!usage) {
      return [];
    }
    const box = requirementBox(usage);
    box.keyword = 'satisfy requirement';
    box.satisfaction = index;
    box.id = usage.name && !used.has(usage.name) ? usage.name : `${usage.name}#${index}`;
    used.add(box.id);
    if (showDocs && usage.doc) {
      attachDocumentation([box], new Map([[box.id, usage.doc]]));
    }
    return [box];
  });
}

/** `name : Type = value`, where a subject may have only a value (8.2.3.21). */
function subjectLine(subject: SysmlSubject): string {
  const value = subject.value ? ` = ${subject.value}` : '';
  return `${featureText(subject.name, subject.typeName, subject.multiplicity)}${value}`.trim();
}

const USAGE_HEADER_HEIGHT = HEADER_HEIGHT;

function attributeLine(attribute: SysmlAttributeUsage): string {
  const value = attribute.value ? ` = ${attribute.value}` : '';
  const unit = attribute.unit ? ` [${attribute.unit}]` : '';
  const multiplicity = attribute.multiplicity ? ` [${attribute.multiplicity}]` : '';
  if (!attribute.name && attribute.redefines) {
    return withPrefixes(attribute, `:>> ${attribute.redefines}${value}${unit}`);
  }
  const type = attribute.subsets ? ` :> ${attribute.subsets}` : attribute.typeName ? ` : ${attribute.typeName}` : '';
  const redefines = attribute.redefines ? ` redefines ${attribute.redefines}` : '';
  return withPrefixes(attribute, `${attribute.name}${type}${redefines}${value}${unit}${multiplicity}`);
}

/** An end reads `name : Type`, or `name ::> feature` when it references one (Table 11). */
function connectionEndLine(end: SysmlConnectionEnd): string {
  const type = end.typeName ? `: ${end.typeName}` : '';
  const references = end.references ? `::> ${end.references}` : '';
  return [end.name, type, references].filter((word) => word.length > 0).join(' ');
}

function assertCompartment(lines: string[] | undefined): BoxCompartment[] {
  return lines && lines.length > 0 ? [{ caption: 'assert constraints', lines }] : [];
}

/** Attributes and enumeration usages have separate compartments (8.2.3.7, 8.2.3.8). */
function attributeCompartments(usages: SysmlAttributeUsage[]): { caption: string; lines: string[] }[] {
  return [
    { caption: 'attributes', lines: usages.filter((usage) => usage.keyword !== 'enum').map(attributeLine) },
    { caption: 'enums', lines: usages.filter((usage) => usage.keyword === 'enum').map(attributeLine) },
  ].filter((compartment) => compartment.lines.length > 0);
}

/** An attribute or enumeration usage without an owner is a rounded node (8.2.3.7, 8.2.3.8). */
function rootAttributeBoxes(usages: SysmlAttributeUsage[]): BoxModel[] {
  return usages
    .filter((usage) => usage.owner === undefined && usage.name.length > 0)
    .map((usage) =>
      boxFrom(
        'attribute',
        usage.name,
        undefined,
        usage.packageName,
        [{ caption: 'attributes', lines: (usage.attributes ?? []).map(attributeLine) }],
        [],
        clampLine(attributeLine({ ...usage, prefixes: undefined, metadataKeyword: undefined })),
        true,
        usage.keyword,
        usage,
      ),
    );
}

function usageBox(usage: SysmlPartUsage, id: string): BoxModel {
  const title = usageHeading({
    name: usage.name,
    typeName: usage.typeName,
    subsets: usage.subsets,
    multiplicity: usage.multiplicity,
    shortName: usage.shortName,
  });
  const compartments = clampCompartments([
    ...attributeCompartments(usage.attributes ?? []),
    ...(usage.states && usage.states.length > 0 ? [{ caption: 'states', lines: usage.states }] : []),
    ...assertCompartment(usage.assertConstraints),
    ...(usage.variants && usage.variants.length > 0 ? [{ caption: 'variants', lines: usage.variants }] : []),
  ]);
  const ports = usage.ports ?? [];
  let westPad = 0;
  let eastPad = 0;
  ports.forEach((port, index) => {
    const span = labelWidth(portLabel(port)) + PORT_SIZE;
    if (index % 2 === 0) {
      eastPad = Math.max(eastPad, span);
    } else {
      westPad = Math.max(westPad, span);
    }
  });
  const lines = [guillemet(keywordOf('part', true, undefined, usage)), title, ...compartments.flatMap((compartment) => [compartment.caption, ...compartment.lines])];
  const visualWidth = Math.max(168, ...lines.map(textWidth));
  const body = compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0);
  const compound = (usage.children?.length ?? 0) > 0;
  const portHeight = ports.length <= 2 ? USAGE_HEADER_HEIGHT : 16 + ports.length * (PORT_SIZE + 10);
  return {
    id,
    kind: 'part',
    name: usage.name,
    typeName: usage.typeName,
    ...(usage.subsets ? { subsets: usage.subsets } : {}),
    ...(usage.shortName ? { shortName: usage.shortName } : {}),
    ...prefixFields(usage),
    ...(usage.multiplicity ? { multiplicity: usage.multiplicity } : {}),
    ...(usage.packageName ? { packageName: usage.packageName } : {}),
    usage: true,
    compound,
    headerHeight: USAGE_HEADER_HEIGHT,
    width: visualWidth + westPad + eastPad,
    visualWidth,
    westPad,
    eastPad,
    height: Math.max(USAGE_HEADER_HEIGHT + body, portHeight),
    compartments,
    ports,
    flowDirections: {},
  };
}

function bindingEnd(usage: SysmlPartUsage, path: string, id: string): string | undefined {
  const direct = nestedEndpointId(usage, path, id);
  if (direct) {
    return direct;
  }
  return nestedHeadId(usage, path, id);
}

/** When a typed nested feature is not expanded, attach the connector to the owning part. */
function nestedHeadId(usage: SysmlPartUsage, path: string, id: string): string | undefined {
  const head = path.split('.')[0] ?? '';
  return head && head !== path ? nestedEndpointId(usage, head, id) : undefined;
}

/** The drawn feature an end names, or the closest drawn part that contains it. */
function connectionEnd(usage: SysmlPartUsage, path: string, id: string): string | undefined {
  const direct = nestedEndpointId(usage, path, id);
  if (direct) {
    return direct;
  }
  let current = usage;
  let currentId = id;
  for (const segment of path.split('.')) {
    const next = current.children?.find((child) => child.name === segment);
    if (!next) {
      break;
    }
    current = next;
    currentId = `${currentId}/${segment}`;
  }
  return currentId === id ? undefined : currentId;
}

function nestedEndpointId(usage: SysmlPartUsage, path: string, id: string): string | undefined {
  const port = nestedPortId(usage, path, id);
  if (port) {
    return port;
  }
  if (!path.includes('.')) {
    const child = usage.children?.find((candidate) => candidate.name === path);
    return child ? `${id}/${child.name}` : undefined;
  }
  return undefined;
}

function nestedPortId(usage: SysmlPartUsage, path: string, id: string): string | undefined {
  const segments = path.split('.');
  if (segments.length < 2) {
    return undefined;
  }
  let current = usage;
  let currentId = id;
  for (const segment of segments.slice(0, -1)) {
    const next = current.children?.find((child) => child.name === segment);
    if (!next) {
      return undefined;
    }
    current = next;
    currentId = `${currentId}/${segment}`;
  }
  const portName = segments[segments.length - 1] ?? '';
  if (!current.ports?.some((port) => port.name === portName)) {
    return undefined;
  }
  return portElementId(currentId, portName);
}

function usageNode(usage: SysmlPartUsage, parentId: string | undefined, boxes: BoxModel[], edges: LayoutEdge[]): ElkNode {
  const id = parentId ? `${parentId}/${usage.name}` : usage.name;
  const existing = boxes.find((candidate) => candidate.id === id);
  const box = existing ?? usageBox(usage, id);
  if (!existing) {
    boxes.push(box);
  }
  const children = (usage.children ?? []).map((child) => usageNode(child, id, boxes, edges));
  const owned: LayoutEdge[] = [];
  (usage.connections ?? []).forEach((connection, index) => {
    const drawn = connectionGraphics(
      connection,
      { edge: `${id}.wire.${index}`, hub: `${id}/connection:${index}` },
      (path) => connectionEnd(usage, path, id),
      new Set(boxes.map((candidate) => candidate.id)),
    );
    if (drawn.hub) {
      const hub = { ...drawn.hub, usage: true };
      if (!boxes.some((candidate) => candidate.id === hub.id)) {
        boxes.push(hub);
      }
      children.push(defNode(hub));
    }
    const wires = drawn.edges.map((edge) => ({ ...edge, onBox: true }));
    owned.push(...wires);
    edges.push(...wires);
  });
  (usage.flows ?? []).forEach((flow, index) => {
    const source = nestedPortId(usage, flow.source, id) ?? nestedHeadId(usage, flow.source, id);
    const target = nestedPortId(usage, flow.target, id) ?? nestedHeadId(usage, flow.target, id);
    if (!source || !target) {
      return;
    }
    const edge: LayoutEdge = {
      id: `${id}.flow.${index}`,
      kind: flow.kind === 'succession' ? 'succession-flow' : flow.kind,
      label: flowLabel(flow),
      onBox: true,
      sources: [source],
      targets: [target],
    };
    owned.push(edge);
    edges.push(edge);
  });
  (usage.bindings ?? []).forEach((binding, index) => {
    const source = bindingEnd(usage, binding.source, id);
    const target = bindingEnd(usage, binding.target, id);
    if (!source || !target) {
      return;
    }
    const edge: LayoutEdge = {
      id: `${id}.bind.${index}`,
      kind: 'bind',
      label: '=',
      onBox: true,
      sources: [source],
      targets: [target],
    };
    owned.push(edge);
    edges.push(edge);
  });
  const padTop =
    box.headerHeight + box.compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0) + 12;
  const node: ElkNode = {
    id,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.layering.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.portConstraints': 'FIXED_SIDE',
      'elk.portAlignment.default': 'DISTRIBUTED',
      ...(box.compound
        ? { 'elk.nodeSize.constraints': 'MINIMUM_SIZE', 'elk.nodeSize.minimum': `(${box.visualWidth},${box.height})` }
        : {}),
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.padding': `[top=${padTop},left=${box.westPad + 20},bottom=18,right=${box.eastPad + 20}]`,
      'elk.spacing.nodeNode': '28',
      'elk.layered.spacing.nodeNodeBetweenLayers': '38',
      'elk.spacing.edgeNode': '16',
    },
    ports: box.ports.map((port, index) => ({
      id: portElementId(id, port.name),
      width: PORT_SIZE,
      height: PORT_SIZE,
      layoutOptions: { 'elk.port.side': index % 2 === 0 ? 'EAST' : 'WEST' },
    })),
    ...(children.length > 0 ? { children } : {}),
    ...(owned.length > 0 ? { edges: owned.map(elkEdge) } : {}),
  };
  if (!box.compound) {
    node.width = box.width;
    node.height = box.height;
  }
  return node;
}

function portElementId(owner: string, name: string): string {
  return `${owner}.${name}`;
}

function resolvePort(ref: string, ports: SysmlPortUsage[]): string | undefined {
  const dot = ref.lastIndexOf('.');
  if (dot > 0) {
    const owner = ref.slice(0, dot);
    const name = ref.slice(dot + 1);
    const match = ports.find((port) => port.owner === owner && port.name === name);
    return match?.owner ? portElementId(match.owner, match.name) : undefined;
  }
  const match = ports.find((port) => port.name === ref && port.owner);
  return match?.owner ? portElementId(match.owner, match.name) : undefined;
}

function endpointId(name: string): string {
  return name.includes('::') ? name.slice(name.lastIndexOf('::') + 2) : name;
}

function dependencyLabel(dependency: SysmlDependency): string | undefined {
  if (!dependency.name) {
    return undefined;
  }
  return dependency.shortName ? `<'${dependency.shortName}'> ${dependency.name}` : dependency.name;
}

function connectionLabel(connection: SysmlConnectionUsage): string | undefined {
  if (connection.interfaceDef) {
    return `: ${connection.interfaceDef}`;
  }
  if (connection.typeName) {
    return connection.name ? `${connection.name} : ${connection.typeName}` : `: ${connection.typeName}`;
  }
  return connection.name;
}

/** A binary connection is one plain line. An n-ary connection is a filled dot with a line to each end (8.2.3.13). */
function connectionGraphics(
  connection: SysmlConnectionUsage,
  ids: { edge: string; hub: string },
  resolve: (path: string) => string | undefined,
  nodes: Set<string>,
): { hub?: BoxModel; edges: LayoutEdge[] } {
  const paths = [connection.source, connection.target, ...(connection.furtherEnds ?? [])];
  const ends = paths.map(resolve).filter((end): end is string => end !== undefined);
  const label = connectionLabel(connection);
  const [source, target] = ends;
  if (!source || !target) {
    return { edges: [] };
  }
  if (paths.length === 2) {
    const contained = source.startsWith(`${target}/`) || target.startsWith(`${source}/`);
    if (contained || (source === target && nodes.has(source))) {
      return { edges: [] };
    }
    return {
      edges: [{ id: ids.edge, kind: 'connect', sources: [source], targets: [target], ...(label ? { label } : {}) }],
    };
  }
  return {
    hub: hubBox(ids.hub, label, undefined),
    edges: ends.map((end, index) => ({
      id: `${ids.edge}.end.${index}`,
      kind: 'connect',
      sources: [ids.hub],
      targets: [end],
    })),
  };
}

/** Connections declared in a package or a definition. A connection between parts of a `part def` is drawn inside its frame instead. */
function packageConnectionGraphics(
  connections: SysmlConnection[],
  boxes: BoxModel[],
  ports: SysmlPortUsage[],
): { hubs: BoxModel[]; edges: LayoutEdge[] } {
  const nodes = new Set(boxes.map((box) => box.id));
  const hubs: BoxModel[] = [];
  const edges: LayoutEdge[] = [];
  connections.forEach((connection, index) => {
    const drawn = connectionGraphics(
      connection,
      { edge: `connect-${index}`, hub: `connection:${index}` },
      (path) => resolvePort(path, ports) ?? (connection.owner ? undefined : drawnPath(path, boxes, nodes)),
      nodes,
    );
    if (drawn.hub) {
      hubs.push({ ...drawn.hub, ...(connection.packageName ? { packageName: connection.packageName } : {}) });
    }
    edges.push(...drawn.edges);
  });
  return { hubs, edges };
}

/** Box or port at a dotted path from a package member, or the closest drawn box that contains it. */
function drawnPath(path: string, boxes: BoxModel[], nodes: Set<string>): string | undefined {
  const [head = '', ...rest] = path.split('.');
  let current = endpointId(head);
  if (!nodes.has(current)) {
    return undefined;
  }
  for (const segment of rest) {
    if (nodes.has(`${current}/${segment}`)) {
      current = `${current}/${segment}`;
      continue;
    }
    const owner = boxes.find((box) => box.id === current);
    return owner?.ports.some((port) => port.name === segment) ? portElementId(current, segment) : current;
  }
  return current;
}

function hubBox(id: string, label: string | undefined, packageName: string | undefined): BoxModel {
  const width = Math.max(16, label ? textWidth(label) : 16);
  return {
    id,
    kind: 'dot',
    name: label ?? '',
    ...(label ? { label } : {}),
    ...(packageName ? { packageName } : {}),
    width,
    visualWidth: width,
    westPad: 0,
    eastPad: 0,
    height: label ? 28 : 14,
    headerHeight: 0,
    usage: false,
    compound: false,
    compartments: [],
    ports: [],
    flowDirections: {},
  };
}

/** Binary dependencies are dashed arrows. N-ary dependencies meet at a filled dot (8.2.3.3). */
function dependencyGraphics(
  dependencies: SysmlDependency[],
  boxes: BoxModel[],
): { hubs: BoxModel[]; edges: LayoutEdge[] } {
  const nodes = new Set(boxes.map((box) => box.id));
  const hubs: BoxModel[] = [];
  const edges: LayoutEdge[] = [];
  dependencies.forEach((dependency, index) => {
    const clients = dependency.clients.map(endpointId).filter((id) => nodes.has(id));
    const suppliers = dependency.suppliers.map(endpointId).filter((id) => nodes.has(id));
    if (clients.length === 0 || suppliers.length === 0) {
      return;
    }
    const label = dependencyLabel(dependency);
    const binary = dependency.clients.length === 1 && dependency.suppliers.length === 1;
    if (binary) {
      const client = clients[0];
      const supplier = suppliers[0];
      if (!client || !supplier) {
        return;
      }
      edges.push({
        id: `dependency-${index}`,
        kind: 'dependency',
        sources: [client],
        targets: [supplier],
        ...(label ? { label } : {}),
      });
      return;
    }
    const id = `dependency:${index}`;
    hubs.push(hubBox(id, label, dependency.packageName));
    clients.forEach((client) => {
      edges.push({
        id: `dependency-${index}-from-${client}`,
        kind: 'dependency',
        head: false,
        sources: [client],
        targets: [id],
      });
    });
    suppliers.forEach((supplier) => {
      edges.push({
        id: `dependency-${index}-to-${supplier}`,
        kind: 'dependency',
        sources: [id],
        targets: [supplier],
      });
    });
  });
  return { hubs, edges };
}

/** Folded comment notes, with a dashed line to each drawn `about` target (8.2.3.4). */
function commentGraphics(
  comments: SysmlComment[],
  boxes: BoxModel[],
): { notes: BoxModel[]; edges: LayoutEdge[] } {
  const nodes = new Set(boxes.map((box) => box.id));
  const notes: BoxModel[] = [];
  const edges: LayoutEdge[] = [];
  comments.forEach((comment, index) => {
    const body = documentationLines(comment.body);
    const header = [
      ...(comment.keyword ? [guillemet('comment')] : []),
      ...(comment.name ? [comment.name] : []),
      ...(comment.locale ? [`locale "${comment.locale}"`] : []),
    ];
    const width = Math.max(160, ...[...header, ...body].map(textWidth)) + 18;
    const id = `comment:${index}`;
    notes.push({
      id,
      kind: 'note',
      name: comment.name ?? '',
      ...(comment.keyword ? { keyword: 'comment' } : {}),
      ...(comment.locale ? { locale: comment.locale } : {}),
      ...(comment.packageName ? { packageName: comment.packageName } : {}),
      width,
      visualWidth: width,
      westPad: 0,
      eastPad: 0,
      height: 12 + (header.length + body.length) * 16 + 10,
      headerHeight: 0,
      usage: false,
      compound: false,
      compartments: [{ caption: 'body', lines: body }],
      ports: [],
      flowDirections: {},
    });
    for (const target of comment.about) {
      const targetId = endpointId(target);
      if (!nodes.has(targetId)) {
        continue;
      }
      edges.push({
        id: `annotation-${index}-${targetId}`,
        kind: 'annotation',
        head: false,
        sources: [id],
        targets: [targetId],
      });
    }
  });
  return { notes, edges };
}

/** Folded `«metadata»` notes. A dashed line joins the note to each `about` target (8.2.3.27). */
function metadataGraphics(
  features: SysmlMetadataFeature[],
  boxes: BoxModel[],
): { notes: BoxModel[]; edges: LayoutEdge[] } {
  const nodes = new Set(boxes.map((box) => box.id));
  const notes: BoxModel[] = [];
  const edges: LayoutEdge[] = [];
  features.forEach((feature, index) => {
    const header = [guillemet('metadata'), ...(feature.decl ? [feature.decl] : [])].map(clampLine);
    const values = feature.values.map(clampLine);
    const width = Math.max(160, ...[...header, ...values].map(textWidth)) + 18;
    const id = `metadata:${index}`;
    notes.push({
      id,
      kind: 'note',
      name: feature.decl ?? '',
      keyword: 'metadata',
      ...(feature.packageName ? { packageName: feature.packageName } : {}),
      width,
      visualWidth: width,
      westPad: 0,
      eastPad: 0,
      height: 12 + (header.length + feature.values.length) * 16 + 10,
      headerHeight: 0,
      usage: false,
      compound: false,
      compartments: [{ caption: 'body', lines: values }],
      ports: [],
      flowDirections: {},
    });
    for (const target of feature.about) {
      const targetId = endpointId(target);
      if (!nodes.has(targetId)) {
        continue;
      }
      edges.push({
        id: `annotation-metadata-${index}-${targetId}`,
        kind: 'annotation',
        head: false,
        sources: [id],
        targets: [targetId],
      });
    }
  });
  return { notes, edges };
}

/** Folded `«rep»` notes. The dashed line runs to the owning element (8.2.3.4). */
function representationGraphics(
  representations: SysmlRepresentation[],
  boxes: BoxModel[],
): { notes: BoxModel[]; edges: LayoutEdge[] } {
  const nodes = new Set(boxes.map((box) => box.id));
  const notes: BoxModel[] = [];
  const edges: LayoutEdge[] = [];
  representations.forEach((representation, index) => {
    const body = representation.body.split('\n').filter((line) => line.length > 0);
    const lines = [`language = "${representation.language}"`, ...body];
    const header = [guillemet('rep'), ...(representation.name ? [representation.name] : [])];
    const width = Math.max(160, ...[...header, ...lines].map(textWidth)) + 18;
    const id = `rep:${index}`;
    notes.push({
      id,
      kind: 'note',
      name: representation.name ?? '',
      keyword: 'rep',
      ...(representation.packageName ? { packageName: representation.packageName } : {}),
      width,
      visualWidth: width,
      westPad: 0,
      eastPad: 0,
      height: 12 + (header.length + lines.length) * 16 + 10,
      headerHeight: 0,
      usage: false,
      compound: false,
      compartments: [{ caption: 'body', lines }],
      ports: [],
      flowDirections: {},
    });
    if (!representation.owner) {
      return;
    }
    const targetId = endpointId(representation.owner);
    if (!nodes.has(targetId)) {
      return;
    }
    edges.push({
      id: `annotation-rep-${index}-${targetId}`,
      kind: 'annotation',
      head: false,
      sources: [id],
      targets: [targetId],
    });
  });
  return { notes, edges };
}

/** Names a relationship uses that the model does not define. */
function referencedNames(db: SysmlDB): { name: string; packageName?: string }[] {
  const found: { name: string; packageName?: string }[] = [];
  const add = (raw: string | undefined, packageName?: string) => {
    if (!raw) {
      return;
    }
    const name = endpointId(raw);
    if (!name || name.includes('.')) {
      return;
    }
    found.push({ name, ...(packageName ? { packageName } : {}) });
  };
  const definitionPackages = new Map<string, string | undefined>();
  for (const definition of db.getDefinitions()) {
    definitionPackages.set(definition.name, definition.packageName);
  }
  for (const relationship of db.getRelationships()) {
    add(relationship.source, definitionPackages.get(endpointId(relationship.source)));
    add(relationship.target, definitionPackages.get(endpointId(relationship.target)));
  }
  for (const connection of db.getConnections()) {
    for (const end of connection.furtherEnds ?? []) {
      add(end, connection.packageName);
    }
  }
  for (const usage of db.getUsages()) {
    if (usage.kind === 'part') {
      add(usage.typeName, usage.packageName);
    }
  }
  for (const usage of db.getConstructUsages()) {
    add(usage.typeName, usage.packageName);
  }
  for (const requirement of [
    ...db.getRequirements(),
    ...db.getSatisfactions().flatMap(({ usage }) => (usage ? [usage] : [])),
  ]) {
    add(requirement.typeName, requirement.packageName);
  }
  for (const usage of db.getViewUsages()) {
    add(usage.typeName, usage.packageName);
  }
  for (const dependency of db.getDependencies()) {
    for (const client of dependency.clients) {
      add(client, dependency.packageName);
    }
    for (const supplier of dependency.suppliers) {
      add(supplier, dependency.packageName);
    }
  }
  for (const comment of db.getComments()) {
    for (const target of comment.about) {
      add(target, comment.packageName);
    }
  }
  for (const feature of db.getMetadataFeatures()) {
    for (const target of feature.about) {
      add(target, feature.packageName);
    }
  }
  for (const representation of db.getRepresentations()) {
    add(representation.owner, representation.packageName);
  }
  for (const allocation of db.getAllocations()) {
    add(allocation.source, allocation.packageName);
    add(allocation.target, allocation.packageName);
  }
  for (const flow of db.getFlowEdges()) {
    add(flow.source, flow.packageName);
    add(flow.target, flow.packageName);
  }
  for (const exhibit of db.getExhibits()) {
    add(exhibit.source, exhibit.packageName);
    add(exhibit.target, exhibit.packageName);
  }
  for (const assertion of db.getAssertions()) {
    add(assertion.source, assertion.packageName);
    add(assertion.target, assertion.packageName);
  }
  for (const expose of db.getExposes()) {
    add(expose.target, expose.packageName);
    add(expose.view, expose.packageName);
  }
  for (const definition of db.getInterfaceDefs()) {
    for (const end of definition.ends) {
      add(end.typeName, definition.packageName);
    }
  }
  for (const definition of db.getConnectionDefs()) {
    for (const end of definition.ends) {
      add(end.typeName, definition.packageName);
    }
  }
  return found;
}

/** Declared name in a compartment row such as `ref mode : Mode [1]`. */
function rowName(row: string): string {
  return row.split(/ (?::|\[)/)[0]?.split(' ').pop() ?? row;
}

/** Dotted placeholder for each referenced name that has no node (unresolved reference). */
function addUnresolvedPlaceholders(db: SysmlDB, boxes: BoxModel[]): void {
  const known = new Set(boxes.map((box) => box.id));
  for (const pkg of db.getPackages()) {
    known.add(pkg.name);
  }
  for (const box of boxes) {
    for (const port of box.ports) {
      known.add(port.name);
    }
    const slash = box.id.lastIndexOf('/');
    if (slash >= 0) {
      known.add(box.id.slice(slash + 1));
    }
  }
  for (const usage of db.getUsages()) {
    if (usage.kind === 'port' || usage.kind === 'part') {
      known.add(usage.name);
    }
  }
  for (const owner of [...db.getPartDefs(), ...db.getUsages()]) {
    for (const row of ('states' in owner ? owner.states : undefined) ?? []) {
      known.add(rowName(row));
    }
  }
  const undrawn = db
    .getUsageReferences()
    .filter((reference) => !reference.target.includes('.') && referenceSource(reference.source, boxes))
    .map((reference) => ({ name: endpointId(reference.target), packageName: reference.packageName }));
  for (const reference of [...referencedNames(db), ...undrawn]) {
    if (known.has(reference.name)) {
      continue;
    }
    const box = boxFrom('part', reference.name, undefined, reference.packageName, [], [], undefined, true, 'unresolved');
    box.unresolved = true;
    boxes.push(box);
    known.add(reference.name);
  }
}

/** Composition from a part usage to a type that was missing and is now a placeholder. */
function missingTypeEdges(usages: SysmlUsage[], boxes: BoxModel[]): LayoutEdge[] {
  const unresolved = new Set(boxes.filter((box) => box.unresolved).map((box) => box.id));
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  usages.forEach((usage, index) => {
    if (usage.kind !== 'part' || !usage.owner || !usage.typeName) {
      return;
    }
    const target = endpointId(usage.typeName);
    if (!nodes.has(usage.owner) || !unresolved.has(target)) {
      return;
    }
    edges.push({
      id: `composition-unresolved-${index}`,
      kind: 'composition',
      label: usage.name,
      sources: [usage.owner],
      targets: [target],
    });
  });
  return edges;
}

function layoutEdges(
  relationships: SysmlRelationship[],
  boxes: BoxModel[],
  interfaceDefs: SysmlInterfaceDef[],
  connectionDefs: SysmlConnectionDef[],
  resolvePortDef: SysmlDB['resolvePortDef'],
): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  relationships.forEach((relationship, index) => {
    if (relationship.kind === 'composition' || relationship.kind === 'connect') {
      return;
    }
    if (relationship.kind === 'specialization') {
      const targetId = relationship.target.includes('::')
        ? relationship.target.slice(relationship.target.lastIndexOf('::') + 2)
        : relationship.target;
      if (nodes.has(relationship.source) && nodes.has(targetId)) {
        edges.push({
          id: `specialization-${index}`,
          kind: 'specialization',
          sources: [relationship.source],
          targets: [targetId],
        });
      }
      return;
    }
    if (relationship.kind === 'satisfy') {
      const source = referenceSource(relationship.source, boxes);
      const target =
        relationship.satisfaction === undefined
          ? relationship.target
          : boxes.find((box) => box.satisfaction === relationship.satisfaction)?.id;
      if (!source || !target || !nodes.has(target)) {
        return;
      }
      const feature = relationship.label ? ` ${relationship.label}` : '';
      edges.push({
        id: `satisfy-${index}`,
        kind: 'satisfy',
        label: `${guillemet(relationship.negated ? 'not satisfy' : 'satisfy')}${feature}`,
        sources: [source],
        targets: [target],
      });
      return;
    }
    if (relationship.kind === 'verify' || relationship.kind === 'include') {
      const targetId = relationship.target.includes('::')
        ? relationship.target.slice(relationship.target.lastIndexOf('::') + 2)
        : relationship.target;
      if (nodes.has(relationship.source) && nodes.has(targetId)) {
        edges.push({
          id: `${relationship.kind}-${index}`,
          kind: relationship.kind,
          label: guillemet(relationship.kind),
          sources: [relationship.source],
          targets: [targetId],
        });
      }
    }
  });
  for (const definition of interfaceDefs) {
    for (const end of definition.ends) {
      const portDef = resolvePortDef(end.typeName);
      const targetName = portDef?.name ?? (end.typeName ? endpointId(end.typeName) : undefined);
      if (!targetName || !nodes.has(definition.name) || !nodes.has(targetName)) {
        continue;
      }
      edges.push({
        id: `end-${definition.name}-${end.name}`,
        kind: 'end',
        role: end.name,
        sources: [definition.name],
        targets: [targetName],
      });
    }
  }
  for (const definition of connectionDefs) {
    for (const end of definition.ends) {
      if (!end.typeName || !nodes.has(definition.name) || !nodes.has(end.typeName)) {
        continue;
      }
      edges.push({
        id: `end-${definition.name}-${end.name}`,
        kind: 'end',
        role: end.name,
        sources: [definition.name],
        targets: [end.typeName],
      });
    }
  }
  return edges;
}

function elkEdge(edge: LayoutEdge): ElkExtendedEdge {
  return {
    id: edge.id,
    sources: edge.sources,
    targets: edge.targets,
    ...(edge.label ? { labels: [{ text: edge.label, width: textWidth(edge.label), height: 16 }] } : {}),
  };
}

function parameterLine(parameter: SysmlActionParameter): string {
  return [
    parameter.direction ?? '',
    parameter.name,
    parameter.typeName ? `: ${parameter.typeName}` : '',
    parameter.multiplicity ? `[${parameter.multiplicity}]` : '',
    parameter.value ? `= ${parameter.value}` : '',
  ]
    .filter((word) => word.length > 0)
    .join(' ');
}

function occurrenceMemberBoxes(definition: SysmlConstructDef): BoxModel[] {
  const boxes: BoxModel[] = [];
  const walk = (ownerId: string, members: SysmlOccurrenceMember[]): void => {
    for (const member of members) {
      const id = `${ownerId}/${member.name}`;
      const box = boxFrom(
        member.kind === 'event' ? 'event occurrence' : member.kind,
        member.name,
        undefined,
        definition.packageName,
        [],
        [],
        undefined,
        true,
      );
      box.id = id;
      boxes.push(box);
      walk(id, member.members);
    }
  };
  walk(definition.name, definition.members ?? []);
  return boxes;
}

function resolveMemberId(name: string, ownerId: string, nodes: Set<string>): string | undefined {
  const simple = endpointId(name);
  if (nodes.has(`${ownerId}/${simple}`)) {
    return `${ownerId}/${simple}`;
  }
  if (nodes.has(simple)) {
    return simple;
  }
  for (const id of nodes) {
    if (id.endsWith(`/${simple}`)) {
      return id;
    }
  }
  return undefined;
}

function flowLabel(edge: SysmlFlowEdge): string {
  const keyword = edge.kind === 'succession' ? 'succession flow' : edge.kind;
  const detail = [edge.name, edge.payload].filter((part) => part && part.length > 0).join(' of ');
  return detail ? `${guillemet(keyword)} ${detail}` : guillemet(keyword);
}

/** Filled arrows for `flow`, `message`, and dashed `succession flow` (8.2.3.16). */
function nestedPortEndpoint(ref: string, boxes: BoxModel[]): string | undefined {
  const segments = ref.split('.');
  if (segments.length < 2) {
    return undefined;
  }
  const portName = segments[segments.length - 1] ?? '';
  const suffix = segments.slice(0, -1).join('/');
  const matches = boxes.filter(
    (box) => (box.id === suffix || box.id.endsWith(`/${suffix}`)) && box.ports.some((port) => port.name === portName),
  );
  const box = matches.sort((left, right) => left.id.length - right.id.length)[0];
  return box ? portElementId(box.id, portName) : undefined;
}

function flowEndpoint(ref: string, ports: SysmlPortUsage[], known: Set<string>, boxes: BoxModel[]): string | undefined {
  const port = resolvePort(ref, ports);
  if (port) {
    return port;
  }
  const nested = nestedPortEndpoint(ref, boxes);
  if (nested) {
    return nested;
  }
  const direct = resolveMemberId(ref, '', known);
  if (direct) {
    return direct;
  }
  const head = ref.includes('.') ? ref.slice(0, ref.indexOf('.')) : '';
  return head ? resolveMemberId(head, '', known) : undefined;
}

/** `bind a = b` is a solid edge labeled `=` (8.2.3.13). */
function bindGraphics(bindings: { source: string; target: string }[], boxes: BoxModel[]): LayoutEdge[] {
  const known = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  bindings.forEach((binding, index) => {
    const source = resolveMemberId(binding.source, '', known) ?? nestedPortEndpoint(binding.source, boxes);
    const target = resolveMemberId(binding.target, '', known) ?? nestedPortEndpoint(binding.target, boxes);
    if (!source || !target) {
      return;
    }
    edges.push({
      id: `bind-${index}`,
      kind: 'bind',
      label: '=',
      sources: [source],
      targets: [target],
    });
  });
  return edges;
}

/** The step a flow end names inside the body that declares the flow. */
function ownedStep(ref: string, owner: string | undefined, known: Set<string>): string | undefined {
  if (!owner) {
    return undefined;
  }
  const step = ref.includes('.') ? ref.slice(0, ref.indexOf('.')) : ref;
  return [...known].find((id) => `/${id}`.includes(`/${owner}/`) && id.endsWith(`/${step}`));
}

function flowGraphics(flows: SysmlFlowEdge[], boxes: BoxModel[], ports: SysmlPortUsage[]): LayoutEdge[] {
  const known = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  flows.forEach((flow, index) => {
    const source = ownedStep(flow.source, flow.owner, known) ?? flowEndpoint(flow.source, ports, known, boxes);
    const target = ownedStep(flow.target, flow.owner, known) ?? flowEndpoint(flow.target, ports, known, boxes);
    if (!source || !target) {
      return;
    }
    edges.push({
      id: `flow-${flow.kind}-${index}`,
      kind: flow.kind === 'succession' ? 'succession-flow' : flow.kind,
      label: flowLabel(flow),
      sources: [source],
      targets: [target],
    });
  });
  return edges;
}

/** Named allocations are rounded `«allocation»` nodes. `allocate A to B` is a solid arrow (8.2.3.15). */
function allocationGraphics(
  allocations: SysmlAllocation[],
  boxes: BoxModel[],
): { nodes: BoxModel[]; edges: LayoutEdge[] } {
  const known = new Set(boxes.map((box) => box.id));
  const nodes: BoxModel[] = [];
  const edges: LayoutEdge[] = [];
  allocations.forEach((allocation, index) => {
    if (allocation.name) {
      nodes.push(
        boxFrom('allocation', allocation.name, undefined, allocation.packageName, [], [], undefined, true, undefined, allocation),
      );
    }
    if (!allocation.source || !allocation.target) {
      return;
    }
    const source = resolveMemberId(allocation.source, '', known);
    const target = resolveMemberId(allocation.target, '', known);
    if (!source || !target) {
      return;
    }
    edges.push({
      id: `allocate-${index}`,
      kind: 'allocate',
      label: guillemet('allocate'),
      sources: [source],
      targets: [target],
    });
  });
  return { nodes, edges };
}

/** Portion marks and `«event»` arrows for members of an occurrence (8.2.3.9). */
function occurrenceEdges(definitions: SysmlConstructDef[], boxes: BoxModel[]): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  const walk = (ownerId: string, members: SysmlOccurrenceMember[]): void => {
    for (const member of members) {
      const id = `${ownerId}/${member.name}`;
      if (nodes.has(ownerId) && nodes.has(id)) {
        if (member.kind === 'event') {
          const eventer = member.eventer ? resolveMemberId(member.eventer, ownerId, nodes) : undefined;
          edges.push({
            id: `event-${id}`,
            kind: 'event',
            label: guillemet('event'),
            sources: [eventer ?? ownerId],
            targets: [id],
          });
        } else {
          edges.push({
            id: `portion-${id}`,
            kind: 'portion',
            sources: [ownerId],
            targets: [id],
          });
        }
      }
      walk(id, member.members);
    }
  };
  for (const definition of definitions) {
    walk(definition.name, definition.members ?? []);
  }
  return edges;
}

function shownConstructDefs(db: SysmlDB, showConstraints: boolean): SysmlConstructDef[] {
  const definitions = db.getConstructDefs();
  if (showConstraints) {
    return definitions;
  }
  const referenced = new Set<string>();
  for (const relationship of db.getRelationships()) {
    referenced.add(endpointId(relationship.source));
    referenced.add(endpointId(relationship.target));
  }
  for (const usage of [...db.getUsages(), ...db.getConstructUsages()]) {
    if (usage.typeName) {
      referenced.add(endpointId(usage.typeName));
    }
  }
  for (const assertion of db.getAssertions()) {
    referenced.add(endpointId(assertion.source));
    referenced.add(endpointId(assertion.target));
  }
  for (const reference of db.getUsageReferences()) {
    referenced.add(endpointId(reference.target));
  }
  return definitions.filter((definition) => definition.kind !== 'constraint' || referenced.has(definition.name));
}

function buildConstructBoxes(definitions: SysmlConstructDef[], nested: Map<string, SysmlActionDef>): BoxModel[] {
  return definitions.flatMap((definition) => {
    const constraints = new Map<string, string[]>();
    for (const constraint of definition.constraints) {
      const caption = constraint.kind === 'assume' ? 'assume constraints' : 'require constraints';
      constraints.set(caption, [...(constraints.get(caption) ?? []), constraint.text]);
    }
    const compartments = [
      ...(definition.attributes.length > 0
        ? [{ caption: 'attributes', lines: definition.attributes.map(attributeLine) }]
        : []),
      ...(definition.parameters.length > 0
        ? [{ caption: 'parameters', lines: definition.parameters.map(parameterLine) }]
        : []),
      ...(definition.result ? [{ caption: 'result', lines: [definition.result] }] : []),
      ...(definition.subject
        ? [{ caption: 'subject', lines: [subjectLine(definition.subject)] }]
        : []),
      ...(definition.stakeholders.length > 0 ? [{ caption: 'stakeholders', lines: definition.stakeholders }] : []),
      ...(definition.frames ? [{ caption: 'frames', lines: definition.frames }] : []),
      ...(definition.objectives.length > 0 ? [{ caption: 'objective', lines: definition.objectives }] : []),
      ...(definition.actors.length > 0 ? [{ caption: 'actors', lines: definition.actors }] : []),
      ...(definition.verifies.length > 0 ? [{ caption: 'verifies', lines: definition.verifies }] : []),
      ...(definition.includes.length > 0 ? [{ caption: 'include use cases', lines: definition.includes }] : []),
      ...(definition.filters.length > 0 ? [{ caption: 'filters', lines: definition.filters }] : []),
      ...(definition.renderings.length > 0 ? [{ caption: 'rendering', lines: definition.renderings }] : []),
      ...(definition.calcs.length > 0 ? [{ caption: 'calcs', lines: definition.calcs }] : []),
      ...(definition.requirements.length > 0 ? [{ caption: 'requirements', lines: definition.requirements }] : []),
      ...[...constraints].map(([caption, lines]) => ({ caption, lines })),
    ];
    const box = boxFrom(
      definition.kind,
      definition.name,
      definition.specializes,
      definition.packageName,
      compartments,
      [],
      undefined,
      false,
      definition.keyword,
      definition,
    );
    return [...caseFlowBoxes(box, definition, nested), ...occurrenceMemberBoxes(definition)];
  });
}

function transitionLabel(transition: SysmlStateTransition): string | undefined {
  const guard = transition.guard ? ` [${transition.guard}]` : '';
  const effect = transition.effect ? ` / ${transition.effect}` : '';
  if (transition.trigger) {
    return `${transition.trigger}${guard}${effect}`;
  }
  const bare = `${transition.guard ? `[${transition.guard}]` : ''}${effect}`.trim();
  return bare.length > 0 ? bare : undefined;
}

function stateCompartments(member: { entry?: string; do?: string; exit?: string }): BoxCompartment[] {
  return [
    ...(member.entry ? [{ caption: 'entry', lines: [member.entry] }] : []),
    ...(member.do ? [{ caption: 'do', lines: [member.do] }] : []),
    ...(member.exit ? [{ caption: 'exit', lines: [member.exit] }] : []),
  ];
}

/** `«alias»` sits under the name (8.2.3.6). */
function attachAliases(boxes: BoxModel[], aliases: { name: string; target: string }[]): void {
  const byTarget = new Map<string, string[]>();
  for (const alias of aliases) {
    const target = endpointId(alias.target);
    if (!target) {
      continue;
    }
    byTarget.set(target, [...(byTarget.get(target) ?? []), alias.name]);
  }
  for (const box of boxes) {
    const names = byTarget.get(box.name);
    if (!names || names.length === 0) {
      continue;
    }
    box.aliases = names;
    box.headerHeight += ROW_HEIGHT;
    box.height += ROW_HEIGHT;
    const line = `${guillemet('alias')} ${names.join(', ')}`;
    const width = textWidth(line);
    if (width > box.visualWidth) {
      box.width += width - box.visualWidth;
      box.visualWidth = width;
    }
  }
}

/** Subsetting is a hollow triangle at the general end. Redefinition adds a bar behind the triangle (8.2.3.6). */
function featureEdges(usages: SysmlPartUsage[], boxes: BoxModel[]): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  const walk = (usage: SysmlPartUsage, id: string, parentId: string | undefined) => {
    const resolve = (raw: string | undefined): string | undefined => {
      if (!raw) {
        return undefined;
      }
      const name = endpointId(raw);
      const sibling = parentId ? `${parentId}/${name}` : name;
      if (nodes.has(sibling)) {
        return sibling;
      }
      return nodes.has(name) ? name : undefined;
    };
    const subset = resolve(usage.subsets);
    if (subset && nodes.has(id)) {
      edges.push({ id: `subset-${id}`, kind: 'subset', sources: [id], targets: [subset] });
    }
    const redefined = resolve(usage.redefines);
    if (redefined && redefined !== id && nodes.has(id)) {
      edges.push({ id: `redefine-${id}`, kind: 'redefine', sources: [id], targets: [redefined] });
    }
    for (const child of usage.children ?? []) {
      walk(child, `${id}/${child.name}`, id);
    }
  };
  for (const usage of usages) {
    walk(usage, usage.name, usage.owner);
  }
  return edges;
}

/** ELK cannot join a box to what is nested in it. From a port of the box it reaches only the box's direct children. */
function withoutContainerEdges(edges: LayoutEdge[], boxes: BoxModel[]): LayoutEdge[] {
  const nestedIds = new Set(boxes.filter((box) => box.usage).map((box) => box.id));
  const portOwners = new Map(
    boxes.flatMap((box) => box.ports.map((port) => [portElementId(box.id, port.name), box.id] as const)),
  );
  const holds = (outer: string, inner: string): boolean => {
    const outerBox = portOwners.get(outer) ?? outer;
    const innerBox = portOwners.get(inner) ?? inner;
    const nested = nestedIds.has(innerBox) && innerBox.startsWith(`${outerBox}/`);
    return nested && !(portOwners.has(outer) && isDirectChild(outerBox, innerBox));
  };
  return edges.filter((edge) => {
    const [source = '', target = ''] = [edge.sources[0], edge.targets[0]];
    return !holds(source, target) && !holds(target, source);
  });
}

function markParallel(box: BoxModel): void {
  if (!box.parallel) {
    return;
  }
  box.headerHeight += ROW_HEIGHT;
  box.height += ROW_HEIGHT;
}

function stateMemberBoxes(ownerId: string, members: SysmlStateMember[], packageName: string | undefined): BoxModel[] {
  const boxes: BoxModel[] = [];
  members.forEach((member, index) => {
    const id = `${ownerId}/${member.name}`;
    const box = boxFrom(
      'state',
      member.name,
      undefined,
      packageName,
      stateCompartments(member),
      [],
      undefined,
      true,
      member.exhibit ? 'exhibit-state' : undefined,
      member,
    );
    box.id = id;
    box.usage = true;
    box.order = index;
    if (member.parallel) {
      box.parallel = true;
      markParallel(box);
    }
    const children = stateMemberBoxes(id, member.states ?? [], packageName);
    addStateEndpoints(id, member.transitions ?? [], children, packageName);
    const childIds = new Set(children.filter((child) => isDirectChild(id, child.id)).map((child) => child.id));
    box.compound = childIds.size > 0;
    box.successions = (member.transitions ?? [])
      .map((transition) => {
        const label = transitionLabel(transition);
        return {
          source: `${id}/${transition.source}`,
          target: `${id}/${transition.target}`,
          ...(label ? { label } : {}),
        };
      })
      .filter((transition) => childIds.has(transition.source) && childIds.has(transition.target));
    boxes.push(box, ...children);
  });
  return boxes;
}

/** The dots a transition can start or end at: entry and `start` first, `done` last. A state declared with the name wins. */
function addStateEndpoints(ownerId: string, transitions: SysmlStateTransition[], states: BoxModel[], packageName: string | undefined): void {
  const named = (name: string): BoxModel | undefined =>
    transitions.some(({ source, target }) => (name === 'start' ? source : target) === name) &&
    !states.some((state) => state.id === `${ownerId}/${name}`)
      ? flowEndpointBox(ownerId, name)
      : undefined;
  const first = [entryBox(ownerId, transitions, packageName), named('start')];
  const done = named('done');
  states.unshift(...first.filter((box): box is BoxModel => box !== undefined));
  if (done) {
    states.push(done);
  }
}

function entryBox(ownerId: string, transitions: SysmlStateTransition[], packageName: string | undefined): BoxModel | undefined {
  if (!transitions.some((transition) => transition.source === 'entry')) {
    return undefined;
  }
  return {
    id: `${ownerId}/entry`,
    kind: 'dot',
    name: 'entry',
    ...(packageName ? { packageName } : {}),
    width: 16,
    visualWidth: 16,
    height: 16,
    headerHeight: 0,
    westPad: 0,
    eastPad: 0,
    usage: true,
    compound: false,
    compartments: [],
    ports: [],
    flowDirections: {},
  };
}

function isDirectChild(parentId: string, childId: string): boolean {
  const prefix = `${parentId}/`;
  return childId.startsWith(prefix) && !childId.slice(prefix.length).includes('/');
}

function caseUsageCompartments(usage: Partial<SysmlConstructUsage>): BoxCompartment[] {
  return [
    ...(usage.ends && usage.ends.length > 0 ? [{ caption: 'ends', lines: usage.ends.map(connectionEndLine) }] : []),
    ...attributeCompartments(usage.attributes ?? []),
    ...(usage.parameters && usage.parameters.length > 0
      ? [{ caption: 'parameters', lines: usage.parameters.map(parameterLine) }]
      : []),
    ...(usage.result ? [{ caption: 'result', lines: [usage.result] }] : []),
    ...(usage.subject
      ? [{ caption: 'subject', lines: [subjectLine(usage.subject)] }]
      : []),
    ...(usage.objectives && usage.objectives.length > 0 ? [{ caption: 'objective', lines: usage.objectives }] : []),
    ...(usage.actors && usage.actors.length > 0 ? [{ caption: 'actors', lines: usage.actors }] : []),
    ...(usage.verifies && usage.verifies.length > 0 ? [{ caption: 'verifies', lines: usage.verifies }] : []),
    ...(usage.includes && usage.includes.length > 0 ? [{ caption: 'include use cases', lines: usage.includes }] : []),
    ...(usage.calcs && usage.calcs.length > 0 ? [{ caption: 'calcs', lines: usage.calcs }] : []),
    ...(usage.stakeholders && usage.stakeholders.length > 0 ? [{ caption: 'stakeholders', lines: usage.stakeholders }] : []),
    ...(usage.frames && usage.frames.length > 0 ? [{ caption: 'frames', lines: usage.frames }] : []),
    ...constraintCompartments(usage.constraints),
  ];
}

function constraintCompartments(constraints: SysmlRequirementConstraint[] | undefined): BoxCompartment[] {
  const groups = new Map<string, string[]>();
  for (const constraint of constraints ?? []) {
    const caption = constraint.kind === 'assume' ? 'assume constraints' : 'require constraints';
    groups.set(caption, [...(groups.get(caption) ?? []), constraint.text]);
  }
  return [...groups].map(([caption, lines]) => ({ caption, lines }));
}

function sequenceShown(): boolean {
  const scope = getPreviewScope();
  return scope.kind === 'all' || (scope.kind === 'standard' && scope.view === 'sv');
}

function geometryShown(): boolean {
  const scope = getPreviewScope();
  return scope.kind === 'all' || (scope.kind === 'standard' && scope.view === 'gev');
}

function shapeOutline(shape: string): GeometryGraphic['items'][number]['outline'] {
  if (shape === 'Triangle') {
    return 'triangle';
  }
  if (shape === 'Line') {
    return 'line';
  }
  if (['Circle', 'Cone', 'Cylinder', 'Disc', 'Ellipse', 'Sphere'].includes(shape)) {
    return 'ellipse';
  }
  return 'rect';
}

/** Orthographic wireframe of spatial items on a coordinate frame (9.2.20.2.4). */
function layoutGeometry(items: SysmlSpatialItem[]): GeometryGraphic {
  const originX = 36;
  const slot = 132;
  const width = Math.max(originX + items.length * slot + 28, 180);
  const height = 168;
  const originY = height - 28;
  return {
    width,
    height,
    originX,
    originY,
    axisRight: width - 16,
    axisTop: 16,
    items: items.map((item, index) => ({
      name: item.name,
      shape: item.shape,
      ...(item.quantity ? { quantity: item.quantity } : {}),
      outline: shapeOutline(item.shape),
      x: originX + 24 + index * slot,
      y: originY - 118,
    })),
  };
}

function geometryBoxes(items: SysmlSpatialItem[]): BoxModel[] {
  const groups = new Map<string, SysmlSpatialItem[]>();
  for (const item of items) {
    const key = item.packageName ?? '';
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups].map(([packageName, group]) => {
    const graphic = layoutGeometry(group);
    return {
      id: `geometry:${packageName || 'model'}`,
      kind: 'geometry',
      name: 'coordinate frame',
      ...(packageName ? { packageName } : {}),
      width: graphic.width + 24,
      visualWidth: graphic.width + 24,
      westPad: 0,
      eastPad: 0,
      height: 36 + graphic.height,
      headerHeight: 28,
      usage: false,
      compound: false,
      compartments: [],
      ports: [],
      flowDirections: {},
      geometry: graphic,
    };
  });
}

function drawGeometry(body: Selection<SVGGElement, unknown, null, undefined>, graphic: GeometryGraphic, markerId: string): void {
  const layer = body.append('g').attr('class', 'sysml-geometry');
  layer
    .append('line')
    .attr('class', 'sysml-axis')
    .attr('x1', graphic.originX)
    .attr('y1', graphic.originY)
    .attr('x2', graphic.axisRight)
    .attr('y2', graphic.originY)
    .attr('marker-end', `url(#${markerId})`);
  layer
    .append('line')
    .attr('class', 'sysml-axis')
    .attr('x1', graphic.originX)
    .attr('y1', graphic.originY)
    .attr('x2', graphic.originX)
    .attr('y2', graphic.axisTop)
    .attr('marker-end', `url(#${markerId})`);
  layer.append('circle').attr('class', 'sysml-sequence-event').attr('cx', graphic.originX).attr('cy', graphic.originY).attr('r', 3);
  layer
    .append('text')
    .attr('class', 'sysml-item')
    .attr('x', graphic.axisRight)
    .attr('y', graphic.originY + 16)
    .attr('text-anchor', 'end')
    .text('x');
  layer
    .append('text')
    .attr('class', 'sysml-item')
    .attr('x', graphic.originX - 10)
    .attr('y', graphic.axisTop + 4)
    .attr('text-anchor', 'end')
    .text('y');
  for (const item of graphic.items) {
    const label = `${item.name} : ${item.shape}`;
    if (item.outline === 'ellipse') {
      layer
        .append('ellipse')
        .attr('class', 'sysml-shape')
        .attr('cx', item.x + 48)
        .attr('cy', item.y + 32)
        .attr('rx', 40)
        .attr('ry', 28);
    } else if (item.outline === 'triangle') {
      layer
        .append('polygon')
        .attr('class', 'sysml-shape')
        .attr('points', `${item.x + 48},${item.y + 4} ${item.x + 92},${item.y + 60} ${item.x + 4},${item.y + 60}`);
    } else if (item.outline === 'line') {
      layer
        .append('line')
        .attr('class', 'sysml-shape')
        .attr('x1', item.x + 8)
        .attr('y1', item.y + 40)
        .attr('x2', item.x + 88)
        .attr('y2', item.y + 40);
    } else {
      layer.append('rect').attr('class', 'sysml-shape').attr('x', item.x).attr('y', item.y).attr('width', 96).attr('height', 64);
    }
    layer
      .append('text')
      .attr('class', 'sysml-usage-name')
      .attr('x', item.x + 48)
      .attr('y', item.y + 78)
      .attr('text-anchor', 'middle')
      .text(label);
    if (item.quantity) {
      layer
        .append('text')
        .attr('class', 'sysml-item')
        .attr('x', item.x + 48)
        .attr('y', item.y + 96)
        .attr('text-anchor', 'middle')
        .text(item.quantity);
    }
  }
}

function browserShown(): boolean {
  const scope = getPreviewScope();
  return scope.kind === 'all' || (scope.kind === 'standard' && scope.view === 'bv');
}

function typedName(name: string, typeName?: string): string {
  return typeName ? `${name} : ${typeName}` : name;
}

function browserLabel(member: BrowserMember): string {
  if (member.kind === 'part-def') {
    return `«part def» ${member.name}`;
  }
  if (member.kind === 'part') {
    return `«part» ${typedName(member.usage.name, member.usage.typeName)}`;
  }
  if (member.kind === 'port') {
    return `«port» ${typedName(member.usage.name, member.usage.typeName)}`;
  }
  return `${guillemet(member.usage.keyword ?? 'attribute')} ${typedName(member.usage.name, member.usage.typeName)}`;
}

function usageMember(usage: SysmlUsage): BrowserMember {
  if (usage.kind === 'port') {
    return { kind: 'port', usage };
  }
  if (usage.kind === 'attribute') {
    return { kind: 'attribute', usage };
  }
  return { kind: 'part', usage };
}

function partMembers(usage: SysmlPartUsage): BrowserMember[] {
  return [
    ...(usage.children ?? []).map((child): BrowserMember => ({ kind: 'part', usage: child })),
    ...(usage.ports ?? []).map((port): BrowserMember => ({ kind: 'port', usage: port })),
    ...(usage.attributes ?? []).map((attribute): BrowserMember => ({ kind: 'attribute', usage: attribute })),
  ];
}

function browserChildren(db: SysmlDB, member: BrowserMember): BrowserMember[] {
  if (member.kind === 'part-def') {
    return db.getUsages().flatMap((usage) => (usage.owner === member.name ? [usageMember(usage)] : []));
  }
  if (member.kind === 'part') {
    return partMembers(member.usage);
  }
  return [];
}

/** Indented membership rows from an exposed root (9.2.20.2.2). */
function browserRows(db: SysmlDB, name: string): BrowserRow[] {
  const definition = db.getPartDefs().find((item) => item.name === name);
  const usage = db.getUsages().find((item): item is SysmlPartUsage => item.kind === 'part' && item.name === name && item.owner === undefined);
  const root: BrowserMember | undefined = definition
    ? { kind: 'part-def', name }
    : usage
      ? { kind: 'part', usage }
      : undefined;
  if (!root) {
    return [];
  }
  const rows: BrowserRow[] = [];
  const walk = (member: BrowserMember, depth: number, path: string): void => {
    const children = browserChildren(db, member);
    rows.push({ depth, text: browserLabel(member), branch: children.length > 0, path });
    children.forEach((child, index) => walk(child, depth + 1, `${path}/${index}`));
  };
  walk(root, 0, '0');
  return rows;
}

function browserBoxes(db: SysmlDB): BoxModel[] {
  const boxes: BoxModel[] = [];
  for (const view of db.getViewUsages()) {
    if (!view.renderings.some((rendering) => rendering.includes('asTree'))) {
      continue;
    }
    const exposed = db.getExposes().filter((expose) => expose.view === view.name);
    const rows = exposed.flatMap((expose) => {
      const marker = expose.target.lastIndexOf('::');
      const simple = marker >= 0 ? expose.target.slice(marker + 2) : expose.target;
      return browserRows(db, simple);
    });
    if (rows.length === 0) {
      continue;
    }
    const width = Math.max(...rows.map((row) => row.depth * 18 + 14 + textWidth(row.text)));
    const graphic: BrowserGraphic = { width, height: rows.length * 22, rows };
    boxes.push({
      id: `browser:${view.name}`,
      kind: 'browser',
      name: view.name,
      ...(view.packageName ? { packageName: view.packageName } : {}),
      width: graphic.width + 24,
      visualWidth: graphic.width + 24,
      westPad: 0,
      eastPad: 0,
      height: 36 + graphic.height,
      headerHeight: 28,
      usage: false,
      compound: false,
      compartments: [],
      ports: [],
      flowDirections: {},
      browser: graphic,
    });
  }
  return boxes;
}

function drawBrowser(body: Selection<SVGGElement, unknown, null, undefined>, graphic: BrowserGraphic): void {
  const layer = body.append('g').attr('class', 'sysml-browser');
  graphic.rows.forEach((row, index) => {
    const y = index * 22;
    const group = layer
      .append('g')
      .attr('class', row.branch ? 'sysml-browser-row sysml-browser-branch' : 'sysml-browser-row')
      .attr('data-path', row.path);
    if (row.branch) {
      group
        .append('polygon')
        .attr('class', 'sysml-browser-mark')
        .attr('points', '0,1 8,1 4,8')
        .attr('transform', `translate(${row.depth * 18},${y + 6})`);
    }
    group
      .append('text')
      .attr('class', 'sysml-item')
      .attr('x', row.depth * 18 + 14)
      .attr('y', y + 16)
      .text(row.text);
  });
  layer.selectAll<SVGGElement, unknown>('.sysml-browser-branch').on('click', function (event: Event) {
    event.stopPropagation();
    toggleBrowserBranch(this);
  });
}

function gridShown(): boolean {
  const scope = getPreviewScope();
  return scope.kind === 'all' || (scope.kind === 'standard' && scope.view === 'grv');
}

function gridElement(db: SysmlDB, name: string): { label: string; kind: string } {
  const partDef = db.getPartDefs().find((definition) => definition.name === name);
  if (partDef) {
    return { label: name, kind: 'part def' };
  }
  const part = db.getUsages().find((usage) => usage.kind === 'part' && usage.name === name);
  if (part && part.kind === 'part') {
    return { label: part.typeName ? `${name} : ${part.typeName}` : name, kind: 'part' };
  }
  if (db.getRequirements().some((requirement) => requirement.name === name)) {
    return { label: name, kind: 'requirement' };
  }
  const definition = db.getConstructDefs().find((item) => item.name === name);
  if (definition) {
    return { label: name, kind: definition.kind.endsWith('def') ? definition.kind : `${definition.kind} def` };
  }
  return { label: name, kind: 'element' };
}

function gridTable(headers: string[], body: string[][], top: number): { cells: GridCell[]; width: number; height: number } {
  const rowHeight = 24;
  const widths = headers.map((header, column) => {
    const samples = [header, ...body.map((row) => row[column] ?? '')];
    return Math.max(36, ...samples.map((text) => textWidth(text)));
  });
  const cells: GridCell[] = [];
  const paint = (row: string[], y: number, header: boolean) => {
    let x = 0;
    row.forEach((text, column) => {
      const width = widths[column] ?? 36;
      cells.push({ x, y, width, height: rowHeight, text, header });
      x += width;
    });
  };
  paint(headers, top, true);
  body.forEach((row, index) => paint(row, top + (index + 1) * rowHeight, false));
  return { cells, width: widths.reduce((sum, width) => sum + width, 0), height: (body.length + 1) * rowHeight };
}

/** Element table and relationship matrix for a view rendered `asElementTable` (9.2.20.2.5). */
function gridBoxes(db: SysmlDB): BoxModel[] {
  const boxes: BoxModel[] = [];
  for (const view of db.getViewUsages()) {
    if (!view.renderings.some((rendering) => rendering.includes('asElementTable'))) {
      continue;
    }
    const exposed = db.getExposes().filter((expose) => expose.view === view.name);
    if (exposed.length === 0) {
      continue;
    }
    const elements = exposed.map((expose) => {
      const simple = expose.target.includes('::') ? expose.target.slice(expose.target.lastIndexOf('::') + 2) : expose.target;
      return { name: simple, ...gridElement(db, simple) };
    });
    const names = new Set(elements.map((element) => element.name));
    const marks = db.getSatisfactions().filter((link) => !link.negated && names.has(link.requirement) && names.has(link.by));
    const rowHeaders = [...new Set(marks.map((link) => link.requirement))];
    const columnHeaders = [...new Set(marks.map((link) => link.by))];
    const table = gridTable(
      ['#', 'Element', 'Kind'],
      elements.map((element, index) => [String(index + 1), element.label, element.kind]),
      18,
    );
    const cells = [...table.cells];
    const captions = [{ text: 'table', x: 0, y: 14 }];
    let height = 18 + table.height;
    let width = table.width;
    if (rowHeaders.length > 0 && columnHeaders.length > 0) {
      const matrixTop = height + 28;
      captions.push({ text: 'relationship matrix', x: 0, y: matrixTop - 6 });
      const matrix = gridTable(
        ['', ...columnHeaders],
        rowHeaders.map((row) => [
          row,
          ...columnHeaders.map((column) => (marks.some((link) => link.requirement === row && link.by === column) ? '×' : '')),
        ]),
        matrixTop,
      );
      cells.push(...matrix.cells);
      width = Math.max(width, matrix.width);
      height = matrixTop + matrix.height;
    }
    const graphic: GridGraphic = { width, height, captions, cells };
    boxes.push({
      id: `grid:${view.name}`,
      kind: 'grid',
      name: view.name,
      ...(view.packageName ? { packageName: view.packageName } : {}),
      width: graphic.width + 24,
      visualWidth: graphic.width + 24,
      westPad: 0,
      eastPad: 0,
      height: 36 + graphic.height,
      headerHeight: 28,
      usage: false,
      compound: false,
      compartments: [],
      ports: [],
      flowDirections: {},
      grid: graphic,
    });
  }
  return boxes;
}

function drawGrid(body: Selection<SVGGElement, unknown, null, undefined>, graphic: GridGraphic): void {
  const layer = body.append('g').attr('class', 'sysml-grid');
  for (const caption of graphic.captions) {
    layer
      .append('text')
      .attr('class', 'sysml-item')
      .attr('x', caption.x)
      .attr('y', caption.y)
      .text(caption.text);
  }
  for (const cell of graphic.cells) {
    layer
      .append('rect')
      .attr('class', 'sysml-grid-cell')
      .attr('x', cell.x)
      .attr('y', cell.y)
      .attr('width', cell.width)
      .attr('height', cell.height);
    layer
      .append('text')
      .attr('class', cell.header ? 'sysml-block-name' : 'sysml-item')
      .attr('x', cell.x + 8)
      .attr('y', cell.y + 16)
      .text(cell.text);
  }
}

/** Heads across the top, dashed lifelines, and messages on a shared time row (8.2.3.9). */
function layoutSequence(sequence: SysmlSequence): SequenceGraphic {
  const headHeight = 54;
  const rank = new Map<string, number>();
  const key = (lifeline: string, event: string) => `${lifeline}.${event}`;
  for (const lifeline of sequence.lifelines) {
    lifeline.events.forEach((event, index) => rank.set(key(lifeline.name, event), index));
  }
  const locate = (ref: string): { lifeline: string; event: string } | undefined => {
    const dot = ref.indexOf('.');
    if (dot > 0) {
      return { lifeline: ref.slice(0, dot), event: ref.slice(dot + 1) };
    }
    const owners = sequence.lifelines.filter((lifeline) => lifeline.events.includes(ref));
    const owner = owners.length === 1 ? owners[0] : undefined;
    return owner ? { lifeline: owner.name, event: ref } : undefined;
  };
  const bump = (lifelineName: string, event: string, to: number): void => {
    const lifeline = sequence.lifelines.find((candidate) => candidate.name === lifelineName);
    if (!lifeline) {
      return;
    }
    const index = lifeline.events.indexOf(event);
    if (index < 0) {
      return;
    }
    const current = rank.get(key(lifelineName, event)) ?? 0;
    const delta = to - current;
    if (delta <= 0) {
      return;
    }
    for (let cursor = index; cursor < lifeline.events.length; cursor += 1) {
      const eventName = lifeline.events[cursor] ?? '';
      rank.set(key(lifelineName, eventName), (rank.get(key(lifelineName, eventName)) ?? 0) + delta);
    }
  };
  for (const message of sequence.messages) {
    const source = locate(message.source);
    const target = locate(message.target);
    if (!source || !target) {
      continue;
    }
    const shared = Math.max(rank.get(key(source.lifeline, source.event)) ?? 0, rank.get(key(target.lifeline, target.event)) ?? 0);
    bump(source.lifeline, source.event, shared);
    bump(target.lifeline, target.event, shared);
  }
  for (const succession of sequence.successions) {
    const source = locate(succession.source);
    const target = locate(succession.target);
    if (!source || !target) {
      continue;
    }
    bump(target.lifeline, target.event, (rank.get(key(source.lifeline, source.event)) ?? 0) + 1);
  }
  const heads = sequence.lifelines.map((lifeline) => {
    const label = lifeline.typeName ? `${lifeline.name} : ${lifeline.typeName}` : lifeline.name;
    const headWidth = Math.max(148, textWidth(guillemet('part')), textWidth(label), ...lifeline.events.map((event) => textWidth(event)));
    return { lifeline, label, headWidth };
  });
  let cursor = 16;
  const placed = heads.map((head) => {
    const x = cursor + head.headWidth / 2;
    cursor += head.headWidth + 72;
    return { ...head, x };
  });
  const width = Math.max(cursor - 72 + 16, 160);
  const maxRank = Math.max(0, ...[...rank.values()]);
  const yOf = (value: number) => headHeight + 28 + value * 52;
  const lifelines = placed.map((head, index) => ({
    label: head.label,
    x: head.x,
    headWidth: head.headWidth,
    events: head.lifeline.events.map((event) => ({
      name: event,
      y: yOf(rank.get(key(head.lifeline.name, event)) ?? 0),
      anchor: (index === 0 ? 'end' : 'start') as 'start' | 'end',
    })),
  }));
  const center = new Map(lifelines.map((lifeline, index) => [sequence.lifelines[index]?.name ?? '', lifeline.x]));
  const messages = sequence.messages.flatMap((message) => {
    const source = locate(message.source);
    const target = locate(message.target);
    if (!source || !target) {
      return [];
    }
    const x1 = center.get(source.lifeline);
    const x2 = center.get(target.lifeline);
    if (x1 === undefined || x2 === undefined || x1 === x2) {
      return [];
    }
    const direction = x2 > x1 ? 1 : -1;
    const label = [message.name, message.payload].filter((part) => part && part.length > 0).join(' : ');
    return [{ label, x1: x1 + direction * 8, x2: x2 - direction * 10, y: yOf(rank.get(key(source.lifeline, source.event)) ?? 0) }];
  });
  const successions = sequence.successions.flatMap((succession) => {
    const source = locate(succession.source);
    const target = locate(succession.target);
    if (!source || !target || source.lifeline !== target.lifeline) {
      return [];
    }
    const x = center.get(source.lifeline);
    if (x === undefined) {
      return [];
    }
    return [{
      label: succession.name ? succession.name : guillemet('succession'),
      x: x + 16,
      y1: yOf(rank.get(key(source.lifeline, source.event)) ?? 0),
      y2: yOf(rank.get(key(target.lifeline, target.event)) ?? 0),
    }];
  });
  return {
    width,
    height: yOf(maxRank) + 28,
    lifelines,
    messages,
    successions,
  };
}

function drawSequence(body: Selection<SVGGElement, unknown, null, undefined>, graphic: SequenceGraphic, originX: number, originY: number, markerId: string): void {
  const layer = body.append('g').attr('class', 'sysml-sequence').attr('transform', `translate(${originX},${originY})`);
  for (const lifeline of graphic.lifelines) {
    const headX = lifeline.x - lifeline.headWidth / 2;
    layer
      .append('rect')
      .attr('class', 'sysml-block-frame')
      .attr('x', headX)
      .attr('y', 0)
      .attr('width', lifeline.headWidth)
      .attr('height', 54)
      .attr('rx', 16);
    layer
      .append('text')
      .attr('class', 'sysml-block-stereotype')
      .attr('x', lifeline.x)
      .attr('y', 18)
      .attr('text-anchor', 'middle')
      .text(guillemet('part'));
    layer
      .append('text')
      .attr('class', 'sysml-usage-name')
      .attr('x', lifeline.x)
      .attr('y', 38)
      .attr('text-anchor', 'middle')
      .text(lifeline.label);
    layer
      .append('line')
      .attr('class', 'sysml-lifeline')
      .attr('x1', lifeline.x)
      .attr('x2', lifeline.x)
      .attr('y1', 54)
      .attr('y2', graphic.height - 8);
    for (const event of lifeline.events) {
      layer.append('circle').attr('class', 'sysml-sequence-event').attr('cx', lifeline.x).attr('cy', event.y).attr('r', 4);
      layer
        .append('text')
        .attr('class', 'sysml-item')
        .attr('x', event.anchor === 'end' ? lifeline.x - 10 : lifeline.x + 10)
        .attr('y', event.y + 4)
        .attr('text-anchor', event.anchor)
        .text(event.name);
    }
  }
  for (const message of graphic.messages) {
    layer
      .append('path')
      .attr('class', 'sysml-edge sysml-edge-message')
      .attr('d', `M${message.x1},${message.y} L${message.x2},${message.y}`)
      .attr('marker-end', `url(#${markerId}-message)`);
    if (message.label) {
      layer
        .append('text')
        .attr('class', 'sysml-edge-label')
        .attr('x', (message.x1 + message.x2) / 2)
        .attr('y', message.y - 8)
        .attr('text-anchor', 'middle')
        .text(message.label);
    }
  }
  for (const succession of graphic.successions) {
    layer
      .append('path')
      .attr('class', 'sysml-edge sysml-edge-succession')
      .attr('d', `M${succession.x},${succession.y1} L${succession.x},${succession.y2}`)
      .attr('marker-end', `url(#${markerId})`);
    layer
      .append('text')
      .attr('class', 'sysml-edge-label')
      .attr('x', succession.x + 8)
      .attr('y', (succession.y1 + succession.y2) / 2)
      .text(succession.label);
  }
}

/** The action flow inside a case definition or usage (8.2.3.22 through 8.2.3.25). */
function caseFlowBoxes(
  parent: BoxModel,
  flow: SysmlConstructDef | SysmlConstructUsage,
  nested: Map<string, SysmlActionDef>,
): BoxModel[] {
  return actionFlowBoxes(
    parent,
    { ...flow, actions: flow.actions ?? [], successions: flow.successions ?? [] },
    flow.name,
    nested,
    [],
  );
}

function buildConstructUsageBoxes(
  usages: SysmlConstructUsage[],
  nested: Map<string, SysmlActionDef>,
  sequences: SysmlSequence[] = [],
): BoxModel[] {
  const byName = new Map(sequences.map((sequence) => [sequence.name, sequence]));
  return usages.flatMap((usage) => {
    const parent = boxFrom(
      usage.kind,
      usage.name,
      undefined,
      usage.packageName,
      caseUsageCompartments(usage),
      [],
      usage.typeName ? `${usage.name} : ${usage.typeName}` : undefined,
      true,
      usage.keyword,
      usage,
    );
    const flow = caseFlowBoxes(parent, usage, nested);
    const sequence = byName.get(usage.name);
    if (sequence && flow.length === 1) {
      const graphic = layoutSequence(sequence);
      parent.sequence = graphic;
      parent.visualWidth = Math.max(parent.visualWidth, graphic.width + 24);
      parent.width = parent.visualWidth + parent.westPad + parent.eastPad;
      parent.height = parent.headerHeight + 22 + graphic.height + 12;
    }
    return flow;
  });
}

/** `exhibit state e;` exhibits itself and shares the box of any element that already has its name (7.18.4). */
function isBareExhibit(usage: SysmlStateDef): boolean {
  return (
    Boolean(usage.exhibit) &&
    usage.states.length === 0 &&
    usage.transitions.length === 0 &&
    !(usage.typeName || usage.entry || usage.do || usage.exit)
  );
}

function buildStateBoxes(definitions: SysmlStateDef[]): BoxModel[] {
  const boxes: BoxModel[] = [];
  for (const definition of definitions) {
    const parent = boxFrom(
      'state',
      definition.name,
      definition.specializes,
      definition.packageName,
      stateCompartments(definition),
      [],
      definition.typeName ? `${definition.name} : ${definition.typeName}` : undefined,
      Boolean(definition.usage),
      definition.exhibit ? 'exhibit-state' : undefined,
      definition,
    );
    if (definition.parallel) {
      parent.parallel = true;
      markParallel(parent);
    }
    const states = stateMemberBoxes(definition.name, definition.states, definition.packageName);
    addStateEndpoints(definition.name, definition.transitions, states, definition.packageName);
    const childIds = new Set(states.filter((state) => isDirectChild(definition.name, state.id)).map((state) => state.id));
    parent.compound = childIds.size > 0;
    parent.successions = definition.transitions
      .map((transition) => {
        const label = transitionLabel(transition);
        return {
          source: `${definition.name}/${transition.source}`,
          target: `${definition.name}/${transition.target}`,
          ...(label ? { label } : {}),
        };
      })
      .filter((transition) => childIds.has(transition.source) && childIds.has(transition.target));
    boxes.push(parent, ...states);
  }
  return boxes;
}

/** `import` is a dashed arrow between namespace nodes (8.2.3.5). */
function importGraphics(
  imports: SysmlImport[],
  packages: SysmlPackage[],
): { edges: LayoutEdge[]; packages: SysmlPackage[] } {
  const known = new Set(packages.map((pkg) => pkg.name));
  const extra: SysmlPackage[] = [];
  const edges: LayoutEdge[] = [];
  imports.forEach((statement, index) => {
    if (!statement.packageName || !statement.path) {
      return;
    }
    const target = importedNamespace(statement.path, known);
    if (!target || target === statement.packageName) {
      return;
    }
    if (!known.has(target)) {
      known.add(target);
      extra.push({ name: target, imported: true });
    }
    edges.push({
      id: `import-${index}`,
      kind: 'import',
      label: importLabel(statement),
      sources: [`pkg:${statement.packageName}`],
      targets: [`pkg:${target}`],
    });
  });
  return { edges, packages: extra };
}

function importLabel(statement: SysmlImport): string {
  const visibility = statement.visibility ? `${statement.visibility} ` : '';
  const stars = statement.path.endsWith('::**') ? '**' : statement.path.endsWith('::*') ? '*' : '';
  return `${guillemet(`${visibility}import`)}${stars}`;
}

/** Namespace named by an import path. A starred import names the package before `::*` or `::**`. */
function importedNamespace(path: string, packages: Set<string>): string {
  let body = path;
  if (body.endsWith('::**')) {
    body = body.slice(0, -4);
  } else if (body.endsWith('::*')) {
    body = body.slice(0, -3);
  }
  if (!body.includes('::')) {
    return body;
  }
  const tail = body.slice(body.lastIndexOf('::') + 2);
  const owner = body.slice(0, body.lastIndexOf('::'));
  const ownerName = owner.includes('::') ? owner.slice(owner.lastIndexOf('::') + 2) : owner;
  if (packages.has(tail)) {
    return tail;
  }
  return ownerName || tail;
}

/** `assert constraint` is a solid `«assert»` arrow (8.2.3.20). */
function assertGraphics(assertions: SysmlAssertion[], boxes: BoxModel[]): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  assertions.forEach((assertion, index) => {
    const source = referenceSource(assertion.source, boxes);
    const target = endpointId(assertion.target);
    if (source && nodes.has(target)) {
      edges.push({
        id: `assert-${index}`,
        kind: 'assert',
        label: guillemet('assert'),
        sources: [source],
        targets: [target],
      });
    }
  });
  return edges;
}

/** A nested part is found by its own name when no other drawn part shares it. */
function referenceSource(name: string, boxes: BoxModel[]): string | undefined {
  if (boxes.some((box) => box.id === name)) {
    return name;
  }
  const nested = boxes.filter((box) => box.kind === 'part' && box.id.endsWith(`/${name}`));
  return nested.length === 1 ? nested[0]?.id : undefined;
}

/**
 * Solid `«perform»`, `«frame»`, `«assume»`, and `«require»` arrows (8.2.3.17, 8.2.3.20, 8.2.3.21).
 * A performed step of an action flow has no box of its own name; its swimlane shows the performer.
 */
function referenceGraphics(references: SysmlUsageReference[], boxes: BoxModel[]): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  references.forEach((reference, index) => {
    const source = referenceSource(reference.source, boxes);
    const target = endpointId(reference.target);
    if (source && source !== target && nodes.has(target)) {
      edges.push({
        id: `${reference.kind}-${index}`,
        kind: reference.kind,
        label: guillemet(reference.kind),
        sources: [source],
        targets: [target],
      });
    }
  });
  return edges;
}

function exhibitGraphics(exhibits: SysmlExhibit[], boxes: BoxModel[]): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  exhibits.forEach((exhibit, index) => {
    if (nodes.has(exhibit.source) && nodes.has(exhibit.target)) {
      edges.push({
        id: `exhibit-${index}`,
        kind: 'exhibit',
        label: guillemet('exhibit'),
        sources: [exhibit.source],
        targets: [exhibit.target],
      });
    }
  });
  return edges;
}

function exposeGraphics(
  exposes: SysmlExpose[],
  boxes: BoxModel[],
  packages: SysmlPackage[],
): { nodes: BoxModel[]; edges: LayoutEdge[] } {
  const nodes: BoxModel[] = [];
  const edges: LayoutEdge[] = [];
  const groups = new Map<string, SysmlExpose[]>();
  for (const expose of exposes) {
    const group = groups.get(expose.view) ?? [];
    group.push(expose);
    groups.set(expose.view, group);
  }
  for (const [view, group] of groups) {
    const first = group[0];
    if (!first || boxes.some((box) => box.id === view) || nodes.some((box) => box.id === view)) {
      continue;
    }
    const box = boxFrom(
      'view',
      view,
      undefined,
      first.packageName,
      [{ caption: 'exposes', lines: group.map((expose) => expose.path) }],
      [],
      first.viewType ? `${view} : ${first.viewType}` : undefined,
      true,
      undefined,
      first,
    );
    nodes.push(box);
  }
  const ids = new Set([...boxes, ...nodes].map((box) => box.id));
  const packageIds = new Set(packages.map((pkg) => pkg.name));
  exposes.forEach((expose, index) => {
    const simple = expose.target.includes('::') ? expose.target.slice(expose.target.lastIndexOf('::') + 2) : expose.target;
    const exposed = ids.has(expose.target) ? expose.target : ids.has(simple) ? simple : packageIds.has(simple) ? `pkg:${simple}` : undefined;
    if (!exposed || !ids.has(expose.view)) {
      return;
    }
    const mark = expose.kind === 'recursive' ? '**' : expose.kind === 'toplevel' ? '*' : '';
    edges.push({
      id: `expose-${index}`,
      kind: 'expose',
      label: `${guillemet('expose')}${mark}`,
      sources: [expose.view],
      targets: [exposed],
    });
  });
  return { nodes, edges };
}

function controlBox(owner: string, control: SysmlActionControl): BoxModel {
  const id = `${owner}/${control.name}`;
  const base = {
    id,
    kind: 'action' as const,
    name: control.name,
    keyword: control.kind,
    usage: true,
    compound: false,
    headerHeight: 0,
    westPad: 0,
    eastPad: 0,
    compartments: [] as BoxCompartment[],
    ports: [] as SysmlPortUsage[],
    flowDirections: {},
  };
  if (control.kind === 'fork' || control.kind === 'join') {
    return { ...base, shape: 'bar', width: 72, visualWidth: 72, height: control.name === control.kind ? 16 : 32 };
  }
  if (control.kind === 'decide' || control.kind === 'merge') {
    return { ...base, shape: 'diamond', width: 56, visualWidth: 56, height: control.name === control.kind ? 56 : 74 };
  }
  if (control.kind === 'terminate') {
    return { ...base, shape: 'terminate', width: 32, visualWidth: 32, height: 32 };
  }
  const keyword = control.kind === 'send' ? 'send action' : control.kind === 'accept' ? 'accept action' : control.kind === 'assign' ? 'assign' : control.kind === 'if' ? 'if' : 'loop';
  const lines = (control.text ?? '').split('\n').filter((line) => line.length > 0);
  const expression = control.kind === 'send' || control.kind === 'accept' || control.kind === 'assign';
  const box = boxFrom(
    'action',
    control.name,
    undefined,
    undefined,
    control.sections ?? [],
    [],
    expression ? lines[0] : undefined,
    true,
    keyword,
  );
  box.id = id;
  box.usage = true;
  return box;
}

function performedStep(definition: ActionFlow, performed: string): string | undefined {
  const parts = performed.split('.').filter((part) => part.length > 0);
  const last = parts[parts.length - 1];
  if (parts.length > 1 && parts[0] === definition.name && last && definition.actions.includes(last)) {
    return last;
  }
  if (last && definition.actions.includes(last) && (parts.length === 1 || parts[0] === definition.name)) {
    return last;
  }
  return undefined;
}

function flowEndpointBox(owner: string, name: string): BoxModel | undefined {
  if (name === 'start') {
    return {
      id: `${owner}/start`,
      kind: 'dot',
      name: 'start',
      width: 16,
      visualWidth: 16,
      height: 16,
      headerHeight: 0,
      westPad: 0,
      eastPad: 0,
      usage: true,
      compound: false,
      compartments: [],
      ports: [],
      flowDirections: {},
    };
  }
  if (name === 'done') {
    return { ...controlBox(owner, { kind: 'terminate', name: 'done' }), shape: 'done', keyword: 'done' };
  }
  return undefined;
}

type ActionFlow = Pick<SysmlActionDef, 'name' | 'packageName' | 'actions' | 'successions' | 'controls' | 'performs' | 'stepPrefixes'>;

function nestedActions(definitions: SysmlActionDef[]): Map<string, SysmlActionDef> {
  const nested = new Map<string, SysmlActionDef>();
  for (const definition of definitions) {
    if (definition.owner) {
      nested.set(`${definition.owner}/${definition.name}`, definition);
    }
  }
  return nested;
}

function buildActionBoxes(
  definitions: SysmlActionDef[],
  nested: Map<string, SysmlActionDef>,
  performs: SysmlPerform[],
): BoxModel[] {
  const boxes: BoxModel[] = [];
  for (const definition of definitions) {
    if (definition.owner) {
      continue;
    }
    boxes.push(...actionBoxesFor(definition, definition.name, nested, performs, false));
  }
  return boxes;
}

function actionBoxesFor(
  definition: SysmlActionDef,
  ownerId: string,
  nested: Map<string, SysmlActionDef>,
  performs: SysmlPerform[],
  asStep: boolean,
): BoxModel[] {
  const compartments = asStep
    ? []
    : [
        {
          caption: 'parameters',
          lines: definition.parameters.map(parameterLine),
        },
      ];
  const parent = boxFrom(
    'action',
    definition.name,
    definition.specializes,
    definition.packageName,
    compartments,
    [],
    definition.typeName ? `${definition.name} : ${definition.typeName}` : undefined,
    Boolean(definition.usage) || asStep,
    undefined,
    definition,
  );
  parent.id = ownerId;
  if (asStep) {
    parent.usage = true;
  }
  return actionFlowBoxes(parent, definition, ownerId, nested, performs);
}

/** Steps, control nodes, and start or done marks of an action flow, after their parent (8.2.3.17). */
function actionFlowBoxes(
  parent: BoxModel,
  definition: ActionFlow,
  ownerId: string,
  nested: Map<string, SysmlActionDef>,
  performs: SysmlPerform[],
): BoxModel[] {
  const lanes = new Map<string, string[]>();
  for (const perform of performs) {
    if (perform.performer === definition.name) {
      continue;
    }
    const step = performedStep(definition, perform.performed);
    if (!step) {
      continue;
    }
    const owned = lanes.get(perform.performer) ?? [];
    if (!owned.includes(step)) {
      owned.push(step);
    }
    lanes.set(perform.performer, owned);
  }
  const laneOf = new Map<string, string>();
  for (const [performer, steps] of lanes) {
    for (const step of steps) {
      if (!laneOf.has(step)) {
        laneOf.set(step, performer);
      }
    }
  }
  const laneBoxes: BoxModel[] = [];
  for (const performer of lanes.keys()) {
    const lane = boxFrom('part', performer, undefined, definition.packageName, [], [], undefined, true);
    lane.id = `${ownerId}/lane:${performer}`;
    lane.usage = true;
    lane.swimlane = true;
    lane.compound = true;
    laneBoxes.push(lane);
  }
  const nestedBoxes: BoxModel[] = [];
  const steps = [
    ...definition.actions.map((name, index) => {
      const performer = laneOf.get(name);
      const stepId = performer ? `${ownerId}/lane:${performer}/${name}` : `${ownerId}/${name}`;
      const inner = nested.get(`${definition.name}/${name}`);
      if (inner && !performer) {
        const built = actionBoxesFor(inner, stepId, nested, performs, true);
        const step = built[0];
        if (step) {
          step.order = index;
        }
        nestedBoxes.push(...built.slice(1));
        return step ?? boxFrom('action', name, undefined, definition.packageName, [], [], undefined, true);
      }
      const step = boxFrom(
        'action',
        name,
        undefined,
        definition.packageName,
        [],
        [],
        undefined,
        true,
        definition.performs?.includes(name) ? 'perform action' : undefined,
        definition.stepPrefixes?.[name],
      );
      step.id = stepId;
      step.usage = true;
      step.order = index;
      return step;
    }),
    ...(definition.controls ?? []).map((control) => controlBox(ownerId, control)),
  ];
  const idOf = (name: string): string => {
    const performer = laneOf.get(name);
    return performer ? `${ownerId}/lane:${performer}/${name}` : `${ownerId}/${name}`;
  };
  for (const step of definition.successions) {
    for (const end of [step.source, step.target]) {
      const id = idOf(end);
      if (steps.some((candidate) => candidate.id === id)) {
        continue;
      }
      const extra = flowEndpointBox(ownerId, end);
      if (extra) {
        steps.push(extra);
      }
    }
  }
  const known = new Set(steps.map((step) => step.id));
  parent.compound = steps.length > 0 || laneBoxes.length > 0;
  parent.successions = definition.successions
    .map((step) => ({
      source: idOf(step.source),
      target: idOf(step.target),
      ...(step.label ? { label: step.label } : {}),
    }))
    .filter((step) => known.has(step.source) && known.has(step.target));
  return [parent, ...laneBoxes, ...steps, ...nestedBoxes];
}

const ACTION_FLOW_KINDS = new Set<BoxModel['kind']>(['action', 'case', 'analysis', 'verification', 'use case']);

/** Action definitions with nested steps lay those steps out inside the definition. */
function endpointInside(endpoint: string, ownerId: string): boolean {
  return endpoint === ownerId || endpoint.startsWith(`${ownerId}/`) || endpoint.startsWith(`${ownerId}.`);
}

function elkNodeFor(
  box: BoxModel,
  boxes: BoxModel[],
  ownedEdges: LayoutEdge[],
  layoutEdges: LayoutEdge[] = [],
  claimed: Set<string> = new Set(),
): ElkNode {
  const children = boxes.filter((child) => child.usage && isDirectChild(box.id, child.id));
  if (children.length === 0) {
    return defNode(box);
  }
  const childIds = new Set(children.map((child) => child.id));
  const nestedIds = new Set(
    boxes.filter((candidate) => candidate.id === box.id || candidate.id.startsWith(`${box.id}/`)).map((candidate) => candidate.id),
  );
  const ownsFlows = ACTION_FLOW_KINDS.has(box.kind);
  const endpointIds = ownsFlows ? nestedIds : childIds;
  const owned = (box.successions ?? [])
    .filter((step) => endpointIds.has(step.source) && endpointIds.has(step.target))
    .map((step, index): LayoutEdge => ({
      id: `${box.id}.${box.kind === 'state' ? 'transition' : 'succession'}.${index}`,
      kind: box.kind === 'state' ? 'transition' : 'succession',
      sources: [step.source],
      targets: [step.target],
      ...(step.label ? { label: step.label } : {}),
    }));
  if (ownsFlows) {
    for (const edge of layoutEdges) {
      if (claimed.has(edge.id) || (edge.kind !== 'flow' && edge.kind !== 'succession-flow')) {
        continue;
      }
      const source = edge.sources[0] ?? '';
      const target = edge.targets[0] ?? '';
      if (!endpointInside(source, box.id) || !endpointInside(target, box.id)) {
        continue;
      }
      const nestedInChild = children.some(
        (child) => endpointInside(source, child.id) && endpointInside(target, child.id),
      );
      if (nestedInChild) {
        continue;
      }
      owned.push(edge);
      claimed.add(edge.id);
    }
  }
  ownedEdges.push(...owned);
  const padTop =
    box.headerHeight + box.compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0) + 12;
  return {
    id: box.id,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': children.some((child) => child.swimlane) || box.parallel ? 'RIGHT' : 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.layered.layering.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      ...(box.kind === 'state' && !box.id.includes('/')
        ? {
            // States keep declaration order, top to bottom (8.2.3.18). ELK accepts this on the outermost state only.
            'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
            'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
          }
        : box.kind === 'state'
          ? {}
          : { 'elk.layered.cycleBreaking.strategy': 'DEPTH_FIRST' }),
      'elk.nodeSize.constraints': 'MINIMUM_SIZE',
      'elk.nodeSize.minimum': `(${box.visualWidth},${box.height})`,
      'elk.padding': `[top=${padTop},left=16,bottom=14,right=16]`,
      'elk.spacing.nodeNode': children.some((child) => child.swimlane) ? '0' : '28',
      'elk.layered.spacing.nodeNodeBetweenLayers': children.some((child) => child.swimlane) ? '0' : '36',
      'elk.spacing.edgeNode': '16',
    },
    children: children.map((child) => elkNodeFor(child, boxes, ownedEdges, layoutEdges, claimed)),
    ...(owned.length > 0 ? { edges: owned.map(elkEdge) } : {}),
  };
}

function defNode(box: BoxModel): ElkNode {
  return {
    id: box.id,
    width: box.width,
    height: box.height,
    layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE', 'elk.portAlignment.default': 'DISTRIBUTED' },
    ports: box.ports.map((port, index) => ({
      id: portElementId(box.id, port.name),
      width: PORT_SIZE,
      height: PORT_SIZE,
      layoutOptions: { 'elk.port.side': index % 2 === 0 ? 'EAST' : 'WEST' },
    })),
  };
}

function packageMemberIds(
  pkg: SysmlPackage,
  boxes: BoxModel[],
  packages: SysmlPackage[],
  rootUsages: SysmlPartUsage[],
): Set<string> {
  const memberBoxes = boxes.filter((box) => box.packageName === pkg.name && !box.usage);
  const packageUsages = rootUsages.filter((usage) => usage.packageName === pkg.name);
  const topIds = new Set([
    ...memberBoxes.map((box) => box.id),
    ...packageUsages.map((usage) => usage.name),
  ]);
  return new Set([
    ...topIds,
    ...memberBoxes.flatMap((box) => box.ports.map((port) => portElementId(box.id, port.name))),
    ...boxes
      .filter((box) => [...topIds].some((id) => box.id === id || box.id.startsWith(`${id}/`)))
      .flatMap((box) => [box.id, ...box.ports.map((port) => portElementId(box.id, port.name))]),
    ...packages.filter((child) => child.parent === pkg.name).map((child) => `pkg:${child.name}`),
  ]);
}

function packageNode(
  pkg: SysmlPackage,
  boxes: BoxModel[],
  edges: LayoutEdge[],
  packages: SysmlPackage[],
  rootUsages: SysmlPartUsage[],
  usageNodes: Map<string, ElkNode>,
  ownedEdges: LayoutEdge[],
): ElkNode {
  const memberBoxes = boxes.filter((box) => box.packageName === pkg.name && !box.usage);
  const claimed = new Set<string>();
  const children = [
    ...memberBoxes.map((box) => usageNodes.get(box.id) ?? elkNodeFor(box, boxes, ownedEdges, edges, claimed)),
    ...rootUsages
      .filter((usage) => usage.packageName === pkg.name)
      .flatMap((usage) => {
        const node = usageNodes.get(usage.name);
        return node ? [node] : [];
      }),
    ...packages
      .filter((child) => child.parent === pkg.name)
      .map((child) => packageNode(child, boxes, edges, packages, rootUsages, usageNodes, ownedEdges)),
  ];
  const memberIds = packageMemberIds(pkg, boxes, packages, rootUsages);
  const docLines = documentationLines(pkg.doc ?? '');
  const docBand = docLines.length > 0 ? compartmentHeight(docLines) + 8 : 0;
  const docWidth = docLines.length > 0 ? Math.max(textWidth('doc'), ...docLines.map(textWidth)) + 24 : 0;
  const topPad = 40 + docBand;
  return {
    id: `pkg:${pkg.name}`,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.layering.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.separateConnectedComponents': 'true',
      'elk.aspectRatio': '1.15',
      'elk.nodeSize.constraints': 'MINIMUM_SIZE',
      'elk.nodeSize.minimum': `(${Math.max(160, docWidth)},${topPad + 36})`,
      'elk.padding': `[top=${topPad},left=28,bottom=22,right=36]`,
      'elk.spacing.nodeNode': '28',
      'elk.layered.spacing.nodeNodeBetweenLayers': '38',
      'elk.spacing.edgeNode': '16',
      'elk.spacing.componentComponent': '32',
    },
    children,
    edges: edges
      .filter(
        (edge) =>
          !claimed.has(edge.id) &&
          edge.sources.every((source) => memberIds.has(source)) &&
          edge.targets.every((target) => memberIds.has(target)),
      )
      .map(elkEdge),
  };
}

interface PlacedPackage {
  name: string;
  doc?: string;
  imported?: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PlacedNode {
  box: BoxModel;
  elk: ElkNode;
  x: number;
  y: number;
}

interface PlacedEdge {
  edge: ElkExtendedEdge;
  ox: number;
  oy: number;
}

function nodeRect(node: ElkNode): LabelRect {
  return { x: node.x ?? 0, y: node.y ?? 0, width: node.width ?? 0, height: node.height ?? 0 };
}

/** Pack interconnection children that ELK spread across unused width, innermost first, and fit each frame. */
function compactSparseUsages(node: ElkNode, boxById: Map<string, BoxModel>): void {
  for (const child of node.children ?? []) {
    compactSparseUsages(child, boxById);
    fitLaidOutCompound(child, boxById);
  }
  const children = node.children ?? [];
  if (node.id === 'sysml' || node.id.startsWith('pkg:') || children.length < 2) {
    return;
  }
  if (!children.every((child) => child.id.includes('/'))) {
    return;
  }
  const box = boxById.get(node.id);
  const gapX = 36;
  const leftPad = 20;
  const rowWidth =
    children.reduce((total, child) => total + (child.width ?? 0), 0) + gapX * (children.length - 1) + leftPad * 2;
  if (box?.usage && box.kind === 'part' && rowWidth <= 860) {
    const ordered = [...children].sort((left, right) => (left.x ?? 0) - (right.x ?? 0) || (left.y ?? 0) - (right.y ?? 0));
    const top = Math.min(...ordered.map((child) => child.y ?? 0));
    let x = leftPad;
    let rowHeight = 0;
    for (const child of ordered) {
      child.x = x;
      child.y = top;
      x += (child.width ?? 0) + gapX;
      rowHeight = Math.max(rowHeight, child.height ?? 0);
    }
    node.width = Math.max(box.visualWidth, x - gapX + leftPad);
    node.height = top + rowHeight + 18;
    for (const edge of node.edges ?? []) {
      delete (edge as ElkExtendedEdge).sections;
    }
    return;
  }
  if (box?.kind === 'part' && !box.usage) {
    return;
  }
  const collided = children.some((left, index) =>
    children.slice(index + 1).some((right) => rectsOverlap(nodeRect(left), nodeRect(right))),
  );
  if (!collided && !children.some((child) => (child.ports?.length ?? 0) > 0)) {
    return;
  }
  const widest = Math.max(...children.map((child) => child.width ?? 0));
  const contentRight = Math.max(...children.map((child) => (child.x ?? 0) + (child.width ?? 0)));
  if (!collided && contentRight <= widest + 56) {
    return;
  }
  for (const child of children) {
    child.x = 20;
  }
  const ordered = [...children].sort((left, right) => (left.y ?? 0) - (right.y ?? 0));
  let y = Math.min(...ordered.map((child) => child.y ?? 0));
  for (const child of ordered) {
    child.y = y;
    y += (child.height ?? 0) + 56;
  }
  node.width = Math.max(box?.visualWidth ?? 0, widest + 40);
  node.height = y - 56 + 18;
  for (const edge of node.edges ?? []) {
    delete (edge as ElkExtendedEdge).sections;
  }
}

/** Swimlanes sit side by side and share the top and bottom edges. Steps descend in flow order (8.2.3.17). */
function stackSwimlanes(node: ElkNode, boxById: Map<string, BoxModel>): void {
  const children = node.children ?? [];
  children.forEach((child) => stackSwimlanes(child, boxById));
  const lanes = children.filter((child) => boxById.get(child.id)?.swimlane);
  if (lanes.length === 0) {
    return;
  }
  const orderOf = (child: ElkNode): number => boxById.get(child.id)?.order ?? 0;
  const firstStep = (lane: ElkNode): number => Math.min(...(lane.children ?? []).map(orderOf));
  lanes.sort((left, right) => firstStep(left) - firstStep(right));
  const gap = 36;
  const header = Math.max(...lanes.map((lane) => boxById.get(lane.id)?.headerHeight ?? HEADER_HEIGHT));
  let cursor = header + 12;
  for (const step of lanes.flatMap((lane) => lane.children ?? []).sort((left, right) => orderOf(left) - orderOf(right))) {
    step.y = cursor;
    cursor += (step.height ?? 0) + gap;
  }
  const height = cursor - gap + 18;
  const top = Math.min(...children.map((child) => child.y ?? 0));
  let x = 16;
  for (const lane of lanes) {
    const steps = lane.children ?? [];
    lane.width = Math.max(boxById.get(lane.id)?.visualWidth ?? 0, ...steps.map((step) => (step.width ?? 0) + 56));
    for (const step of steps) {
      step.x = (lane.width - (step.width ?? 0)) / 2;
    }
    lane.x = x;
    lane.y = top;
    lane.height = height;
    x += lane.width;
  }
  let bottom = top + height;
  let restX = 16;
  const rest = children.filter((child) => !lanes.includes(child));
  for (const child of rest) {
    child.x = restX;
    child.y = top + height + gap;
    restX += (child.width ?? 0) + 28;
    bottom = Math.max(bottom, child.y + (child.height ?? 0));
  }
  node.width = Math.max(x, restX - 12) + 16;
  node.height = bottom + 14;
  for (const owner of [node, ...lanes]) {
    for (const edge of owner.edges ?? []) {
      delete (edge as ElkExtendedEdge).sections;
    }
  }
}

function nodeSizes(node: ElkNode, sizes = new Map<string, { width: number; height: number }>()): typeof sizes {
  sizes.set(node.id, { width: node.width ?? 0, height: node.height ?? 0 });
  node.children?.forEach((child) => nodeSizes(child, sizes));
  return sizes;
}

/** Shrink a compound whose ELK frame is larger than its children and connectors. */
function fitLaidOutCompound(node: ElkNode, boxById: Map<string, BoxModel>): void {
  if (node.id === 'sysml' || node.id.startsWith('pkg:') || !node.children?.length) {
    return;
  }
  let right = 0;
  let bottom = 0;
  for (const child of node.children) {
    const box = boxById.get(child.id);
    const childRight = (child.x ?? 0) + (child.width ?? 0);
    const labelRight =
      box && !box.compound ? (child.x ?? 0) + box.westPad + box.visualWidth + box.eastPad : childRight;
    right = Math.max(right, childRight, labelRight);
    bottom = Math.max(bottom, (child.y ?? 0) + (child.height ?? 0));
  }
  for (const edge of node.edges ?? []) {
    for (const section of (edge as ElkExtendedEdge).sections ?? []) {
      for (const point of sectionPoints(section)) {
        right = Math.max(right, point.x);
        bottom = Math.max(bottom, point.y);
      }
      for (const label of (edge as ElkExtendedEdge).labels ?? []) {
        right = Math.max(right, (label.x ?? 0) + (label.width ?? 0));
        bottom = Math.max(bottom, (label.y ?? 0) + (label.height ?? 0));
      }
    }
  }
  if (right > 0) {
    node.width = Math.max(right + 16, boxById.get(node.id)?.visualWidth ?? 0);
  }
  if (bottom > 0 && (node.height ?? 0) > bottom + 14) {
    node.height = bottom + 14;
  }
}

function collectLayout(
  node: ElkNode,
  ox: number,
  oy: number,
  boxes: Map<string, BoxModel>,
  packages: Map<string, SysmlPackage>,
  placed: { packages: PlacedPackage[]; nodes: PlacedNode[]; edges: PlacedEdge[] },
): void {
  const x = ox + (node.x ?? 0);
  const y = oy + (node.y ?? 0);
  if (node.id.startsWith('pkg:')) {
    const pkg = packages.get(node.id.slice(4));
    placed.packages.push({
      name: pkg?.name ?? node.id.slice(4),
      ...(pkg?.doc ? { doc: pkg.doc } : {}),
      ...(pkg?.imported ? { imported: true } : {}),
      x,
      y,
      width: node.width ?? 0,
      height: node.height ?? 0,
    });
    for (const edge of node.edges ?? []) {
      placed.edges.push({ edge: edge as ElkExtendedEdge, ox: x, oy: y });
    }
    for (const child of node.children ?? []) {
      collectLayout(child, x, y, boxes, packages, placed);
    }
    return;
  }
  const box = boxes.get(node.id);
  if (box) {
    placed.nodes.push({ box, elk: { ...node, x, y }, x, y });
    for (const edge of node.edges ?? []) {
      placed.edges.push({ edge: edge as ElkExtendedEdge, ox: x, oy: y });
    }
    for (const child of node.children ?? []) {
      collectLayout(child, x, y, boxes, packages, placed);
    }
  }
}

function sectionPoints(section: ElkEdgeSection): ElkPoint[] {
  return [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
}

function moveToward(from: ElkPoint, to: ElkPoint, distance: number): ElkPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const travel = Math.min(distance, length / 2);
  return { x: from.x + (dx / length) * travel, y: from.y + (dy / length) * travel };
}

function axis(from: ElkPoint, to: ElkPoint): { ux: number; uy: number; vx: number; vy: number } {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  return { ux, uy, vx: -uy, vy: ux };
}

/** Filled diamond sitting on `origin`, with the opposite vertex toward `toward`. */
function diamond(origin: ElkPoint, toward: ElkPoint, size: number): string {
  const { ux, uy, vx, vy } = axis(origin, toward);
  const tip = { x: origin.x + ux * size, y: origin.y + uy * size };
  const mid = { x: origin.x + ux * size * 0.5, y: origin.y + uy * size * 0.5 };
  const left = { x: mid.x + vx * size * 0.45, y: mid.y + vy * size * 0.45 };
  const right = { x: mid.x - vx * size * 0.45, y: mid.y - vy * size * 0.45 };
  return `${origin.x},${origin.y} ${left.x},${left.y} ${tip.x},${tip.y} ${right.x},${right.y}`;
}

/** Filled semicircle on `origin`, bulging toward `toward`. The portion mark of 8.2.3.9. */
function portionMark(origin: ElkPoint, toward: ElkPoint, radius: number): string {
  const { vx, vy } = axis(origin, toward);
  const left = { x: origin.x + vx * radius, y: origin.y + vy * radius };
  const right = { x: origin.x - vx * radius, y: origin.y - vy * radius };
  return `M${left.x},${left.y} A${radius},${radius} 0 0 1 ${right.x},${right.y} Z`;
}

/** Hollow triangle whose tip touches `tip` and whose base faces `away`. */
function generalizationTriangle(tip: ElkPoint, away: ElkPoint, size: number): string {
  const { ux, uy, vx, vy } = axis(tip, away);
  const base = { x: tip.x + ux * size, y: tip.y + uy * size };
  const left = { x: base.x + vx * size * 0.55, y: base.y + vy * size * 0.55 };
  const right = { x: base.x - vx * size * 0.55, y: base.y - vy * size * 0.55 };
  return `${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`;
}

function directionGlyph(cx: number, cy: number, direction: 'in' | 'out' | 'inout', side: 'e' | 'w'): string {
  const inward = side === 'e' ? { x: -1, y: 0 } : { x: 1, y: 0 };
  const sign = direction === 'out' ? -1 : 1;
  const dx = inward.x * sign;
  const dy = inward.y * sign;
  const tip = { x: cx + dx * 4.5, y: cy + dy * 4.5 };
  const tail = { x: cx - dx * 4.5, y: cy - dy * 4.5 };
  const head = (at: ElkPoint, towardX: number, towardY: number): string => {
    const base = { x: at.x - towardX * 2.6, y: at.y - towardY * 2.6 };
    const left = { x: base.x - towardY * 1.8, y: base.y + towardX * 1.8 };
    const right = { x: base.x + towardY * 1.8, y: base.y - towardX * 1.8 };
    return `M${left.x},${left.y} L${at.x},${at.y} L${right.x},${right.y}`;
  };
  const forward = head(tip, dx, dy);
  const back = direction === 'inout' ? head(tail, -dx, -dy) : '';
  return `M${tail.x},${tail.y} L${tip.x},${tip.y} ${forward} ${back}`;
}

function visualBounds(node: PlacedNode): Bounds {
  const inset = node.box.compound ? 0 : node.box.westPad;
  const width = node.box.compound ? (node.elk.width ?? node.box.visualWidth) : node.box.visualWidth;
  return {
    x: node.x + inset,
    y: node.y,
    width,
    height: node.elk.height ?? node.box.height,
  };
}

function dedupePoints(points: ElkPoint[]): ElkPoint[] {
  return points.filter((point, index) => {
    const previous = points[index - 1];
    return !previous || Math.abs(point.x - previous.x) > 0.5 || Math.abs(point.y - previous.y) > 0.5;
  });
}

function packageTabWidth(name: string): number {
  return Math.max(96, labelWidth(name) + 24);
}

/** Title and compartments at the top of a compound. Connectors and labels inside the compound stay below it. */
function headerBand(node: PlacedNode): Bounds {
  const { box } = node;
  const frame = visualBounds(node);
  const body = box.compartments.reduce((total, compartment) => total + compartmentHeight(compartment.lines), 0);
  const title = Math.min(frame.width - 32, textWidth(box.label ?? usageHeading(box)));
  const width = body > 0 ? frame.width - 32 : title;
  return { x: frame.x + (frame.width - width) / 2, y: frame.y + 4, width, height: box.headerHeight + body - 4 };
}

/** True when the nearest vertical stroke is on the label's right, so the text should end beside it. */
function strokeIsRightOf(points: ElkPoint[], label: LabelRect): boolean {
  const middle = label.y + label.height / 2;
  let nearest: { distance: number; right: boolean } | undefined;
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    if (!start || !end || Math.min(start.y, end.y) > middle || Math.max(start.y, end.y) < middle) {
      continue;
    }
    const right = start.x > label.x + label.width / 2;
    const distance = right ? start.x - label.x - label.width : label.x - start.x;
    if (!nearest || distance < nearest.distance) {
      nearest = { distance, right };
    }
  }
  return nearest?.right ?? false;
}

interface RoutingFrames {
  packages: { id: string; bounds: Bounds; tab: Bounds }[];
  nodes: { id: string; bounds: Bounds; clearance: Bounds; header: Bounds; compound: boolean; swimlane: boolean }[];
  extent: Bounds;
}

function routingFrames(placed: { packages: PlacedPackage[]; nodes: PlacedNode[] }): RoutingFrames {
  const packages = placed.packages.map((pkg) => ({
    id: `pkg:${pkg.name}`,
    bounds: { x: pkg.x, y: pkg.y, width: pkg.width, height: pkg.height },
    tab: { x: pkg.x, y: pkg.y, width: packageTabWidth(pkg.name), height: 24 },
  }));
  const nodes = placed.nodes.map((node) => ({
    id: node.box.id,
    bounds: visualBounds(node),
    clearance: {
      x: node.x,
      y: node.y,
      width: node.elk.width ?? node.box.width,
      height: node.elk.height ?? node.box.height,
    },
    header: headerBand(node),
    compound: node.box.compound,
    swimlane: Boolean(node.box.swimlane),
  }));
  const all = [...packages.map((pkg) => pkg.bounds), ...nodes.map((node) => node.clearance)];
  const x = Math.min(0, ...all.map((rect) => rect.x)) - 60;
  const y = Math.min(0, ...all.map((rect) => rect.y)) - 60;
  return {
    packages,
    nodes,
    extent: {
      x,
      y,
      width: Math.max(0, ...all.map((rect) => rect.x + rect.width)) + 60 - x,
      height: Math.max(0, ...all.map((rect) => rect.y + rect.height)) + 60 - y,
    },
  };
}

function encloses(outer: Bounds, inner: Bounds): boolean {
  return (
    outer.x <= inner.x + 1 &&
    outer.y <= inner.y + 1 &&
    outer.x + outer.width >= inner.x + inner.width - 1 &&
    outer.y + outer.height >= inner.y + inner.height - 1
  );
}

/** Frames a connector goes around, and the smallest container it stays inside. */
function surroundings(
  sourceId: string,
  targetId: string,
  source: Bounds,
  target: Bounds,
  frames: RoutingFrames,
): { obstacles: Bounds[]; region: Bounds } {
  const holdsBoth = (rect: Bounds): boolean => encloses(rect, source) && encloses(rect, target);
  const containers = [
    ...frames.packages.filter((pkg) => holdsBoth(pkg.bounds)).map(({ bounds }) => ({
      x: bounds.x + 4,
      y: bounds.y + 26,
      width: bounds.width - 8,
      height: bounds.height - 30,
    })),
    ...frames.nodes.filter((node) => node.compound && !node.swimlane && holdsBoth(node.bounds)).map(({ bounds }) => ({
      x: bounds.x + 4,
      y: bounds.y + 4,
      width: bounds.width - 8,
      height: bounds.height - 8,
    })),
  ].sort((left, right) => left.width * left.height - right.width * right.height);
  const region = containers[0] ?? frames.extent;
  const obstacles: Bounds[] = [];
  const walls: Bounds[] = [];
  const covered = (rect: Bounds): boolean => walls.some((wall) => encloses(wall, rect));
  const isEnd = (id: string): boolean =>
    [sourceId, targetId].some((end) => end === id || end.startsWith(`${id}.`));
  if (!encloses(source, target)) {
    walls.push(source);
  }
  if (!encloses(target, source)) {
    walls.push(target);
  }
  const outermostFirst = [...frames.packages].sort(
    (left, right) => right.bounds.width * right.bounds.height - left.bounds.width * left.bounds.height,
  );
  for (const pkg of outermostFirst) {
    if (covered(pkg.bounds) || isEnd(pkg.id)) {
      continue;
    }
    if (encloses(pkg.bounds, source) || encloses(pkg.bounds, target)) {
      obstacles.push(pkg.tab);
      continue;
    }
    obstacles.push(pkg.bounds);
    walls.push(pkg.bounds);
  }
  const parentsFirst = [...frames.nodes].sort((left, right) => left.id.split('/').length - right.id.split('/').length);
  for (const node of parentsFirst) {
    if (isEnd(node.id) || covered(node.bounds)) {
      continue;
    }
    if (node.swimlane || encloses(node.bounds, source) || encloses(node.bounds, target)) {
      obstacles.push(node.header);
      continue;
    }
    obstacles.push(node.clearance);
    if (node.compound) {
      walls.push(node.bounds);
    }
  }
  return { obstacles: obstacles.filter((rect) => rect.width > 0 && rect.height > 0), region };
}

function routeEnd(
  id: string,
  nodeById: Map<string, PlacedNode>,
  packages: PlacedPackage[],
  portAnchors: Map<string, ElkPoint>,
): RouteEnd | undefined {
  const node = nodeById.get(id);
  if (node) {
    return { bounds: visualBounds(node) };
  }
  const point = portAnchors.get(id);
  const owner = nodeById.get(id.replace(/\.[^.]+$/, ''));
  if (point && owner) {
    const bounds = visualBounds(owner);
    return { bounds, anchor: { point, side: point.x < bounds.x + bounds.width / 2 ? 'w' : 'e' } };
  }
  const pkg = id.startsWith('pkg:') ? packages.find((candidate) => candidate.name === id.slice(4)) : undefined;
  return pkg
    ? { bounds: { x: pkg.x, y: pkg.y, width: pkg.width, height: pkg.height }, tab: packageTabWidth(pkg.name) }
    : undefined;
}

/** True when a node moved after ELK routed to it, so the route no longer ends on its frame. */
function leftBehind(point: ElkPoint | undefined, node: PlacedNode | undefined): boolean {
  if (!point || !node) {
    return false;
  }
  const right = node.x + (node.elk.width ?? node.box.width);
  const bottom = node.y + (node.elk.height ?? node.box.height);
  const within = point.x >= node.x - 1 && point.x <= right + 1 && point.y >= node.y - 1 && point.y <= bottom + 1;
  const onFrame = [point.x - node.x, point.x - right, point.y - node.y, point.y - bottom].some((gap) => Math.abs(gap) <= 1);
  return !within || !onFrame;
}

function dotCenter(node: PlacedNode): ElkPoint {
  return {
    x: node.x + (node.elk.width ?? node.box.width) / 2,
    y: node.y + (node.elk.height ?? node.box.height) - 6,
  };
}

/** Carry a segment from the edge of the dot's label area to the dot itself. */
function joinDot(points: ElkPoint[], center: ElkPoint): ElkPoint[] {
  const first = points[0];
  return first ? dedupePoints([center, { x: first.x, y: center.y }, ...points]) : points;
}

/** Move an endpoint onto the visual frame without turning the last segment into a diagonal. */
function snapEndOrthogonal(points: ElkPoint[], atEnd: boolean, snapped: ElkPoint): ElkPoint[] {
  const copy = points.map((point) => ({ x: point.x, y: point.y }));
  const index = atEnd ? copy.length - 1 : 0;
  const current = copy[index];
  const neighbor = copy[atEnd ? index - 1 : index + 1];
  if (!current || !neighbor) {
    return copy;
  }
  copy[index] = snapped;
  if (Math.abs(neighbor.x - snapped.x) < 0.5 || Math.abs(neighbor.y - snapped.y) < 0.5) {
    return dedupePoints(copy);
  }
  const jog =
    Math.abs(neighbor.x - current.x) >= Math.abs(neighbor.y - current.y)
      ? { x: snapped.x, y: neighbor.y }
      : { x: neighbor.x, y: snapped.y };
  copy.splice(atEnd ? index : index + 1, 0, jog);
  return dedupePoints(copy);
}

/** The port point at the exact height of the route, so a rounding difference does not read as a corner. */
function levelWith(point: ElkPoint, port: ElkPoint): ElkPoint {
  return Math.abs(port.y - point.y) < 0.5 ? { x: port.x, y: point.y } : port;
}

function snapToVisual(point: ElkPoint, node: ElkNode, box: BoxModel): ElkPoint {
  const left = (node.x ?? 0) + box.westPad;
  const right = left + box.visualWidth;
  const top = node.y ?? 0;
  const bottom = top + (node.height ?? box.height);
  return {
    x: Math.min(Math.max(point.x, left), right),
    y: Math.min(Math.max(point.y, top), bottom),
  };
}

function pathOf(points: ElkPoint[], radius = 5): string {
  if (points.length < 2) {
    return '';
  }
  if (points.length === 2) {
    return `M${points[0].x},${points[0].y} L${points[1].x},${points[1].y}`;
  }
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];
    if (!prev || !curr || !next) {
      continue;
    }
    const dPrev = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const dNext = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, dPrev / 2, dNext / 2);
    if (r <= 0) {
      d += ` L${curr.x},${curr.y}`;
      continue;
    }
    const bx = curr.x - Math.sign(curr.x - prev.x) * r;
    const by = curr.y - Math.sign(curr.y - prev.y) * r;
    const ax = curr.x + Math.sign(next.x - curr.x) * r;
    const ay = curr.y + Math.sign(next.y - curr.y) * r;
    d += ` L${bx},${by} Q${curr.x},${curr.y} ${ax},${ay}`;
  }
  const last = points[points.length - 1];
  if (last) {
    d += ` L${last.x},${last.y}`;
  }
  return d;
}

interface LabelSpot {
  x: number;
  y: number;
  anchor: 'middle' | 'start';
  baseline: 'auto' | 'middle';
}

interface LabelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function estimateTextWidth(text: string): number {
  return Math.ceil(text.length * 6.8);
}

function overlapOnAxis(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

/** How much of `segment` runs along another connector. Shared trunks are a poor place for a label. */
function sharedRun(start: ElkPoint, end: ElkPoint, others: ElkPoint[][]): number {
  let shared = 0;
  const horizontal = Math.abs(end.y - start.y) <= 2;
  const vertical = Math.abs(end.x - start.x) <= 2;
  for (const path of others) {
    for (let index = 0; index < path.length - 1; index += 1) {
      const otherStart = path[index];
      const otherEnd = path[index + 1];
      if (!otherStart || !otherEnd) {
        continue;
      }
      if (horizontal && Math.abs(otherEnd.y - otherStart.y) <= 2 && Math.abs(otherStart.y - start.y) <= 3) {
        shared = Math.max(
          shared,
          overlapOnAxis(
            Math.min(start.x, end.x),
            Math.max(start.x, end.x),
            Math.min(otherStart.x, otherEnd.x),
            Math.max(otherStart.x, otherEnd.x),
          ),
        );
      } else if (vertical && Math.abs(otherEnd.x - otherStart.x) <= 2 && Math.abs(otherStart.x - start.x) <= 3) {
        shared = Math.max(
          shared,
          overlapOnAxis(
            Math.min(start.y, end.y),
            Math.max(start.y, end.y),
            Math.min(otherStart.y, otherEnd.y),
            Math.max(otherStart.y, otherEnd.y),
          ),
        );
      }
    }
  }
  return shared;
}

function pointInRect(x: number, y: number, rect: LabelRect): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

function orientationsDiffer(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segmentsCross(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const first = orientationsDiffer(ax, ay, bx, by, cx, cy);
  const second = orientationsDiffer(ax, ay, bx, by, dx, dy);
  const third = orientationsDiffer(cx, cy, dx, dy, ax, ay);
  const fourth = orientationsDiffer(cx, cy, dx, dy, bx, by);
  return first * second < 0 && third * fourth < 0;
}

function rectHitsSegment(rect: LabelRect, start: ElkPoint, end: ElkPoint): boolean {
  if (pointInRect(start.x, start.y, rect) || pointInRect(end.x, end.y, rect)) {
    return true;
  }
  const left = rect.x;
  const right = rect.x + rect.width;
  const top = rect.y;
  const bottom = rect.y + rect.height;
  return (
    segmentsCross(start.x, start.y, end.x, end.y, left, top, right, top) ||
    segmentsCross(start.x, start.y, end.x, end.y, right, top, right, bottom) ||
    segmentsCross(start.x, start.y, end.x, end.y, right, bottom, left, bottom) ||
    segmentsCross(start.x, start.y, end.x, end.y, left, bottom, left, top)
  );
}

function rectsOverlap(left: LabelRect, right: LabelRect): boolean {
  return (
    left.x < right.x + right.width &&
    left.x + left.width > right.x &&
    left.y < right.y + right.height &&
    left.y + left.height > right.y
  );
}

function labelRect(spot: LabelSpot, text: string): LabelRect {
  const width = estimateTextWidth(text);
  const height = 14;
  if (spot.anchor === 'middle') {
    return { x: spot.x - width / 2, y: spot.y - height, width, height };
  }
  return { x: spot.x, y: spot.y - height / 2, width, height };
}

function spotIsClear(rect: LabelRect, paths: ElkPoint[][], taken: LabelRect[], blocks: LabelRect[], clip?: LabelRect): boolean {
  const padded = { x: rect.x - 3, y: rect.y - 3, width: rect.width + 6, height: rect.height + 6 };
  if (clip && (padded.x < clip.x || padded.y < clip.y || padded.x + padded.width > clip.x + clip.width || padded.y + padded.height > clip.y + clip.height)) {
    return false;
  }
  if (blocks.some((block) => rectsOverlap(padded, block))) {
    return false;
  }
  for (const path of paths) {
    for (let index = 0; index < path.length - 1; index += 1) {
      const start = path[index];
      const end = path[index + 1];
      if (start && end && rectHitsSegment(padded, start, end)) {
        return false;
      }
    }
  }
  return !taken.some((other) => rectsOverlap(padded, other));
}

/**
 * Put a label on a segment that belongs to this connector, beside the stroke.
 * Shared trunks are skipped so neighboring wires do not claim the same spot.
 */
function labelBesidePath(
  points: ElkPoint[],
  text: string,
  others: ElkPoint[][],
  taken: LabelRect[],
  blocks: LabelRect[],
  nearStart = false,
  clip?: LabelRect,
): { spot: LabelSpot; rect: LabelRect } {
  const segments: { start: ElkPoint; end: ElkPoint; length: number; shared: boolean }[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (!start || !end) {
      continue;
    }
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    if (length < 8) {
      continue;
    }
    segments.push({ start, end, length, shared: sharedRun(start, end, others) > 12 });
  }
  if (!nearStart) {
    segments.sort((left, right) => Number(left.shared) - Number(right.shared) || right.length - left.length);
  }
  const gap = 14;
  const width = estimateTextWidth(text);
  if (nearStart && points[0]) {
    const origin = points[0];
    const spots: LabelSpot[] = [
      { x: origin.x + 10, y: origin.y + 16, anchor: 'start', baseline: 'auto' },
      { x: origin.x - width - 10, y: origin.y + 16, anchor: 'start', baseline: 'auto' },
      { x: origin.x + 10, y: origin.y - 8, anchor: 'start', baseline: 'auto' },
      { x: origin.x - width - 10, y: origin.y - 8, anchor: 'start', baseline: 'auto' },
    ];
    for (let shift = 1; shift < 6; shift += 1) {
      spots.push({ x: origin.x + 10 + shift * 18, y: origin.y + 16, anchor: 'start', baseline: 'auto' });
    }
    for (const spot of spots) {
      const rect = labelRect(spot, text);
      if (spotIsClear(rect, [], taken, blocks, clip)) {
        return { spot, rect };
      }
    }
  }
  for (const segment of segments) {
    const horizontal = Math.abs(segment.end.x - segment.start.x) >= Math.abs(segment.end.y - segment.start.y);
    const stops = nearStart ? [0.15, 0.3] : segment.length > 70 ? [0.75, 0.5, 0.25] : [0.5];
    for (const stop of stops) {
      const x = segment.start.x + (segment.end.x - segment.start.x) * stop;
      const y = segment.start.y + (segment.end.y - segment.start.y) * stop;
      const spots: LabelSpot[] = horizontal
        ? [
            { x, y: y - gap, anchor: 'middle', baseline: 'auto' },
            { x, y: y + gap + 12, anchor: 'middle', baseline: 'auto' },
          ]
        : [
            { x: x + gap, y, anchor: 'start', baseline: 'middle' },
            { x: x - gap - width, y, anchor: 'start', baseline: 'middle' },
          ];
      for (const spot of spots) {
        const rect = labelRect(spot, text);
        if (spotIsClear(rect, [points, ...others], taken, blocks, clip)) {
          return { spot, rect };
        }
      }
    }
  }
  const fallback = segments[0];
  const start = fallback?.start ?? points[0] ?? { x: 0, y: 0 };
  const end = fallback?.end ?? points[1] ?? start;
  const horizontal = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);
  const candidates: LabelSpot[] = [];
  for (let step = 0; step < 5; step += 1) {
    const shift = gap + step * 16;
    if (horizontal) {
      candidates.push(
        { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - shift, anchor: 'middle', baseline: 'auto' },
        { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 + shift, anchor: 'middle', baseline: 'auto' },
      );
    } else {
      candidates.push(
        { x: (start.x + end.x) / 2 + shift, y: (start.y + end.y) / 2, anchor: 'start', baseline: 'middle' },
        { x: (start.x + end.x) / 2 - shift - width, y: (start.y + end.y) / 2, anchor: 'start', baseline: 'middle' },
      );
    }
  }
  for (const spot of candidates) {
    const rect = labelRect(spot, text);
    if (spotIsClear(rect, [points, ...others], taken, blocks, clip)) {
      return { spot, rect };
    }
  }
  for (let step = 5; step < 14; step += 1) {
    const shift = gap + step * 16;
    const extra: LabelSpot[] = horizontal
      ? [
          { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - shift, anchor: 'middle', baseline: 'auto' },
          { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 + shift, anchor: 'middle', baseline: 'auto' },
        ]
      : [
          { x: (start.x + end.x) / 2 + shift, y: (start.y + end.y) / 2, anchor: 'start', baseline: 'middle' },
          { x: (start.x + end.x) / 2 - shift - width, y: (start.y + end.y) / 2, anchor: 'start', baseline: 'middle' },
        ];
    for (const spot of extra) {
      const rect = labelRect(spot, text);
      if (spotIsClear(rect, [points, ...others], taken, blocks, clip)) {
        return { spot, rect };
      }
    }
  }
  const ranked = candidates
    .map((spot) => {
      const rect = labelRect(spot, text);
      const padded = { x: rect.x - 3, y: rect.y - 3, width: rect.width + 6, height: rect.height + 6 };
      const outside = clip
        ? padded.x < clip.x || padded.y < clip.y || padded.x + padded.width > clip.x + clip.width || padded.y + padded.height > clip.y + clip.height
        : false;
      const hits =
        (outside ? 8 : 0) +
        taken.filter((other) => rectsOverlap(rect, other)).length +
        blocks.filter((block) => rectsOverlap(rect, block)).length;
      return { spot, rect, hits };
    })
    .sort((left, right) => left.hits - right.hits);
  const chosen = ranked[0];
  if (chosen) {
    return { spot: chosen.spot, rect: chosen.rect };
  }
  const spot = {
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2 - gap,
    anchor: 'middle' as const,
    baseline: 'auto' as const,
  };
  return { spot, rect: labelRect(spot, text) };
}

function visualPortPoint(node: ElkNode, box: BoxModel, port: ElkPort): ElkPoint {
  const index = box.ports.findIndex((candidate) => portElementId(box.id, candidate.name) === port.id);
  const side = index % 2 === 0 ? 'e' : 'w';
  const y = (node.y ?? 0) + (port.y ?? 0) + (port.height ?? PORT_SIZE) / 2;
  const left = (node.x ?? 0) + (box.compound ? 0 : box.westPad);
  const right = left + (box.compound ? (node.width ?? box.visualWidth) : box.visualWidth);
  return { x: side === 'e' ? right : left, y };
}

/** Text area of a port label, clear of the connector that leaves the port at the height of `anchor`. */
function portLabelRect(anchor: ElkPoint, east: boolean, text: string, below: boolean): LabelRect {
  const width = estimateTextWidth(text);
  const gap = PORT_SIZE / 2 + 4;
  return {
    x: east ? anchor.x + gap : anchor.x - gap - width,
    y: anchor.y + (below ? 3 : -15),
    width,
    height: 12,
  };
}

/** Area kept free of unrelated connectors: the label and the gap between it and the frame. */
function portLabelZone(anchor: ElkPoint, east: boolean, text: string, below: boolean): LabelRect {
  const rect = portLabelRect(anchor, east, text, below);
  const gap = PORT_SIZE / 2 + 4;
  return { ...rect, x: east ? anchor.x : rect.x, width: rect.width + gap };
}

/** A port label sits above its connector, or below when fewer connectors cross it there (8.2.3.12). */
function portLabelBelow(anchor: ElkPoint, east: boolean, text: string, paths: ElkPoint[][]): boolean {
  const crossings = (below: boolean): number => {
    const rect = portLabelRect(anchor, east, text, below);
    return paths.filter((path) => path.slice(1).some((end, index) => rectHitsSegment(rect, path[index] ?? end, end))).length;
  };
  return crossings(true) < crossings(false);
}

/** Centered name compartment. Definitions and usages both carry their keyword. */
function appendClassifierHeader(
  body: Selection<SVGGElement, unknown, null, undefined>,
  centerX: number,
  stereotype: string | undefined,
  title: string,
  usage: boolean,
  alias?: string,
): void {
  const nameY = HEADER_PAD + (stereotype ? STEREOTYPE_SIZE + 4 : 0) + NAME_SIZE;
  if (stereotype) {
    body
      .append('text')
      .attr('class', 'sysml-block-stereotype')
      .attr('x', centerX)
      .attr('y', HEADER_PAD + STEREOTYPE_SIZE)
      .attr('text-anchor', 'middle')
      .text(stereotype);
  }
  body
    .append('text')
    .attr('class', usage ? 'sysml-usage-name' : 'sysml-block-name')
    .attr('x', centerX)
    .attr('y', nameY)
    .attr('text-anchor', 'middle')
    .text(title);
  if (alias) {
    body
      .append('text')
      .attr('class', 'sysml-block-stereotype')
      .attr('x', centerX)
      .attr('y', nameY + ROW_HEIGHT)
      .attr('text-anchor', 'middle')
      .text(alias);
  }
}

/** Lay the model out with ELK and draw one SysML v2 diagram. */
export const renderer: DiagramRenderer = {
  async draw(_text, id, _version, diagram) {
    const db = diagram.db;
    if (!(db instanceof SysmlDB)) {
      throw new Error('sysml renderer expected a SysmlDB');
    }

    const host = document.getElementById(id);
    if (!host) {
      return;
    }

    const svg = select(host);
    svg.style('background-color', '#ffffff');
    host.querySelectorAll(':scope > g').forEach((node) => node.remove());

    const usages = db.getUsages();
    let rootUsages = db.getRootPartUsages();
    let packages = db.getPackages();
    const title = db.getDiagramTitle();
    const showConstraints = db.getShowConstraints() || getPreviewConstraints();
    const showMetadata = db.getShowMetadata() || getPreviewMetadata();
    const actions = [...db.getActionDefs(), ...db.getActionUsages()];
    const nestedSteps = nestedActions(actions);
    const interiors = db.getPartDefInteriors();
    const stateUsages = db.getStateUsages();
    const definitionParts = new Set(
      usages.flatMap((usage) => (usage.kind === 'part' && usage.owner ? [`${usage.owner}/${usage.name}`] : [])),
    );
    const outsideDefinitions = <T extends { source: string; target: string; furtherEnds?: string[]; owner?: string }>(items: T[]): T[] =>
      items.filter(
        ({ source, target, furtherEnds = [], owner }) =>
          !owner || ![source, target, ...furtherEnds].some((path) => definitionParts.has(`${owner}/${path.split('.')[0] ?? ''}`)),
      );
    let boxes = [
      ...buildBoxes(
        db.getPartDefs(),
        db.getPortDefs(),
        db.getInterfaceDefs(),
        db.getEnumDefs(),
        db.getConnectionDefs(),
        db.getRequirements(),
        usages.filter((usage): usage is SysmlPartUsage => usage.kind === 'part'),
        usages.filter((usage): usage is SysmlAttributeUsage => usage.kind === 'attribute'),
        usages.filter((usage): usage is SysmlPortUsage => usage.kind === 'port'),
        interiors,
      ),
      ...rootAttributeBoxes(usages.filter((usage): usage is SysmlAttributeUsage => usage.kind === 'attribute')),
      ...buildActionBoxes(actions, nestedSteps, db.getPerforms()),
      ...buildStateBoxes([...db.getStateDefs(), ...stateUsages.filter((usage) => !isBareExhibit(usage))]),
      ...buildConstructBoxes(shownConstructDefs(db, showConstraints), nestedSteps),
      ...buildConstructUsageBoxes(
        db.getConstructUsages().filter((usage) => !(geometryShown() && db.getSpatialItems().some((item) => item.name === usage.name))),
        nestedSteps,
        sequenceShown() ? db.getSequences() : [],
      ),
    ];
    for (const usage of stateUsages.filter(isBareExhibit)) {
      if (!boxes.some((box) => box.id === usage.name)) {
        boxes.push(...buildStateBoxes([usage]));
      }
    }
    if (geometryShown()) {
      boxes.push(...geometryBoxes(db.getSpatialItems()));
    }
    if (gridShown()) {
      boxes.push(...gridBoxes(db));
    }
    if (browserShown()) {
      boxes.push(...browserBoxes(db));
    }
    boxes.push(...commentGraphics(db.getComments(), boxes).notes);
    boxes.push(...metadataGraphics(showMetadata ? db.getMetadataFeatures() : [], boxes).notes);
    boxes.push(...representationGraphics(db.getRepresentations(), boxes).notes);
    boxes.push(...allocationGraphics(db.getAllocations(), boxes).nodes);
    boxes.push(...exposeGraphics(db.getExposes(), boxes, packages).nodes);
    const showDocs = db.getShowDocumentation() || getPreviewDocumentation();
    if (showDocs) {
      attachDocumentation(boxes, documentationByName(db));
    }
    for (const usage of db.getViewUsages()) {
      if (boxes.some((box) => box.id === usage.name)) {
        continue;
      }
      boxes.push(
        boxFrom(
          'view',
          usage.name,
          undefined,
          usage.packageName,
          [],
          [],
          usage.typeName ? `${usage.name} : ${usage.typeName}` : undefined,
          true,
          undefined,
          usage,
        ),
      );
    }
    boxes.push(...satisfyRequirementBoxes(db.getSatisfactions(), boxes, showDocs));
    const usageScratch: LayoutEdge[] = [];
    for (const interior of interiors) {
      const frame = boxes.find((box) => box.id === interior.name);
      if (frame) {
        frame.compound = true;
        usageNode(interior, undefined, boxes, usageScratch);
      }
    }
    for (const usage of rootUsages) {
      usageNode(usage, undefined, boxes, usageScratch);
    }
    addUnresolvedPlaceholders(db, boxes);
    const dependency = dependencyGraphics(db.getDependencies(), boxes);
    const ports = usages.filter((usage): usage is SysmlPortUsage => usage.kind === 'port');
    const connections = packageConnectionGraphics(outsideDefinitions(db.getConnections()), boxes, ports);
    boxes.push(...dependency.hubs, ...connections.hubs);
    const comments = commentGraphics(db.getComments(), boxes);
    const metadataNotes = metadataGraphics(showMetadata ? db.getMetadataFeatures() : [], boxes);
    const actionEdges: LayoutEdge[] = [];
    const representations = representationGraphics(db.getRepresentations(), boxes);
    let edges = layoutEdges(
      db.getRelationships(),
      boxes,
      db.getInterfaceDefs(),
      db.getConnectionDefs(),
      (reference) => db.resolvePortDef(reference),
    );
    edges.push(...connections.edges, ...missingTypeEdges(usages, boxes));
    const portions = occurrenceEdges(db.getConstructDefs(), boxes);
    const allocations = allocationGraphics(db.getAllocations(), boxes);
    const flows = flowGraphics(outsideDefinitions(db.getFlowEdges()), boxes, ports);
    const binds = bindGraphics(outsideDefinitions(db.getBindings()), boxes);
    const exhibits = exhibitGraphics(db.getExhibits(), boxes);
    const assertions = assertGraphics(db.getAssertions(), boxes);
    const references = referenceGraphics(db.getUsageReferences(), boxes);
    const imported = importGraphics(db.getImports(), packages);
    packages = [...packages, ...imported.packages];
    const exposed = exposeGraphics(db.getExposes(), boxes, packages);
    edges.push(
      ...dependency.edges,
      ...comments.edges,
      ...metadataNotes.edges,
      ...representations.edges,
      ...portions,
      ...allocations.edges,
      ...flows,
      ...binds,
      ...exhibits,
      ...assertions,
      ...references,
      ...imported.edges,
      ...exposed.edges,
    );
    const scope = getPreviewScope();
    const members = scope.kind === 'view' ? viewMemberIds(db, scope.name) : new Set<string>();
    const scoped = applyPreviewScope(boxes, edges, packages, scope, members);
    boxes = scoped.boxes;
    edges = scoped.edges;
    packages = showDocs
      ? scoped.packages
      : scoped.packages.map((pkg) => ({
          name: pkg.name,
          ...(pkg.parent ? { parent: pkg.parent } : {}),
          ...(pkg.imported ? { imported: true } : {}),
        }));
    if (!getPreviewTopPackage()) {
      const omitted = redundantTopPackages(db.getPackages());
      packages = packages
        .filter((pkg) => !omitted.has(pkg.name))
        .map((pkg) => (pkg.parent && omitted.has(pkg.parent) ? { ...pkg, parent: undefined } : pkg));
      for (const box of boxes) {
        if (box.packageName && omitted.has(box.packageName)) {
          box.packageName = undefined;
        }
      }
      rootUsages = rootUsages.map((usage) =>
        usage.packageName && omitted.has(usage.packageName) ? { ...usage, packageName: undefined } : usage,
      );
      edges = edges.filter((edge) =>
        [...edge.sources, ...edge.targets].every((id) => !id.startsWith('pkg:') || !omitted.has(id.slice(4))),
      );
    }
    if (scope.kind === 'standard' && scope.view === 'gv') {
      for (const box of boxes) {
        if (box.kind !== 'action' && box.kind !== 'state') {
          continue;
        }
        const nested = boxes.some((child) => child.usage && isDirectChild(box.id, child.id));
        box.compound = nested;
        if (!nested) {
          box.successions = [];
        }
      }
    }
    const keptIds = new Set(boxes.map((box) => box.id));
    rootUsages = rootUsages.filter((usage) => keptIds.has(usage.name));
    attachAliases(boxes, db.getAliases());
    edges.push(...featureEdges(rootUsages, boxes));
    edges = withoutContainerEdges(edges, boxes);
    const usageEdges: LayoutEdge[] = [];
    const usageNodes = new Map(
      [...interiors.filter((interior) => keptIds.has(interior.name)), ...rootUsages].map(
        (usage) => [usage.name, usageNode(usage, undefined, boxes, usageEdges)] as const,
      ),
    );
    const loose = boxes.filter((box) => !box.packageName && !box.usage);
    const pkgEdgeIds = new Set(
      packages.flatMap((pkg) => {
        const members = packageMemberIds(pkg, boxes, packages, rootUsages);
        return edges
          .filter((edge) => edge.sources.every((s) => members.has(s)) && edge.targets.every((t) => members.has(t)))
          .map((edge) => edge.id);
      }),
    );
    const claimed = new Set<string>();
    const looseNodes = loose.map((box) => usageNodes.get(box.id) ?? elkNodeFor(box, boxes, actionEdges, edges, claimed));
    const graph: ElkNode = {
      id: 'sysml',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'DOWN',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.layered.layering.strategy': 'NETWORK_SIMPLEX',
        'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
        'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
        'elk.hierarchyHandling': 'SEPARATE_CHILDREN',
        'elk.separateConnectedComponents': 'true',
        'elk.aspectRatio': '1.15',
        'elk.spacing.nodeNode': '28',
        'elk.layered.spacing.nodeNodeBetweenLayers': '38',
        'elk.spacing.edgeNode': '16',
        'elk.spacing.edgeEdge': '12',
        'elk.spacing.componentComponent': '32',
        'elk.padding': '[top=12,left=16,bottom=12,right=16]',
      },
      children: [
        ...packages
          .filter((pkg) => !pkg.parent)
          .map((pkg) => packageNode(pkg, boxes, edges, packages, rootUsages, usageNodes, actionEdges)),
        ...looseNodes,
        ...rootUsages
          .filter((usage) => !usage.packageName)
          .flatMap((usage) => {
            const node = usageNodes.get(usage.name);
            return node ? [node] : [];
          }),
      ],
      edges: edges.filter((edge) => !pkgEdgeIds.has(edge.id) && !claimed.has(edge.id)).map(elkEdge),
    };

    const elk = new Elk();
    const laidOut = await elk.layout(graph);
    const boxById = new Map(boxes.map((box) => [box.id, box]));
    const original = nodeSizes(laidOut);
    compactSparseUsages(laidOut, boxById);
    stackSwimlanes(laidOut, boxById);
    const packageWidths = new Map(
      packages.map((pkg) => [
        `pkg:${pkg.name}`,
        Math.max(160, labelWidth(pkg.name) + 24, ...documentationLines(pkg.doc ?? '').map((line) => textWidth(line) + 24)),
      ]),
    );
    const settled = nodeSizes(laidOut);
    settlePackages(
      laidOut,
      new Set(
        [...settled].flatMap(([nodeId, size]) => {
          const before = original.get(nodeId);
          return before && (size.width > before.width + 1 || size.height > before.height + 1) ? [nodeId] : [];
        }),
      ),
      (nodeId) => packageWidths.get(nodeId) ?? 0,
    );
    const packageByName = new Map(packages.map((pkg) => [pkg.name, pkg]));
    const placed: { packages: PlacedPackage[]; nodes: PlacedNode[]; edges: PlacedEdge[] } = {
      packages: [],
      nodes: [],
      edges: [],
    };
    for (const edge of laidOut.edges ?? []) {
      placed.edges.push({ edge: edge as ElkExtendedEdge, ox: 0, oy: 0 });
    }
    for (const child of laidOut.children ?? []) {
      collectLayout(child, 0, 0, boxById, packageByName, placed);
    }
    const edgeById = new Map([...edges, ...usageEdges, ...actionEdges].map((edge) => [edge.id, edge]));
    const portAnchors = new Map<string, ElkPoint>();
    for (const placedNode of placed.nodes) {
      if (placedNode.box.compound) {
        placedNode.box.westPad = 0;
        placedNode.box.visualWidth = placedNode.elk.width ?? placedNode.box.visualWidth;
      }
      for (const port of placedNode.elk.ports ?? []) {
        portAnchors.set(port.id, visualPortPoint(placedNode.elk, placedNode.box, port));
      }
    }

    let width = laidOut.width ?? 0;
    let height = laidOut.height ?? 0;
    for (const placedEdge of placed.edges) {
      for (const section of placedEdge.edge.sections ?? []) {
        for (const point of sectionPoints(section)) {
          width = Math.max(width, point.x + placedEdge.ox + MARKER_SIZE);
          height = Math.max(height, point.y + placedEdge.oy + MARKER_SIZE);
        }
      }
    }
    width = Math.max(width + 24, 80);
    height = Math.max(height + 16, 40);

    const titleOffset = title ? 28 : 0;
    const markerId = `${id}-sysml-end`;
    svg
      .append('defs')
      .append('marker')
      .attr('id', `${markerId}-filled`)
      .attr('viewBox', '0 0 10 10')
      .attr('refX', 10)
      .attr('refY', 5)
      .attr('markerWidth', 9)
      .attr('markerHeight', 9)
      .attr('orient', 'auto')
      .attr('markerUnits', 'userSpaceOnUse')
      .append('path')
      .attr('class', 'sysml-arrowhead-filled')
      .attr('d', 'M0,0 L10,5 L0,10 Z');
    svg
      .select('defs')
      .append('marker')
      .attr('id', `${markerId}-message`)
      .attr('viewBox', '-1 -1 12 12')
      .attr('refX', 10)
      .attr('refY', 5)
      .attr('markerWidth', 11)
      .attr('markerHeight', 11)
      .attr('orient', 'auto')
      .attr('markerUnits', 'userSpaceOnUse')
      .append('path')
      .attr('class', 'sysml-arrowhead-message')
      .attr('d', 'M0,0 L10,5 L0,10 L2.5,5 Z');
    svg
      .select('defs')
      .append('marker')
      .attr('id', markerId)
      .attr('viewBox', '0 0 10 10')
      .attr('refX', 10)
      .attr('refY', 5)
      .attr('markerWidth', 9)
      .attr('markerHeight', 9)
      .attr('orient', 'auto')
      .attr('markerUnits', 'userSpaceOnUse')
      .append('path')
      .attr('class', 'sysml-arrowhead')
      .attr('d', 'M0,0 L10,5 L0,10');

    const root = svg.append('g').attr('class', 'sysml-root');
    if (title) {
      svg.attr('aria-label', title);
      root.append('text').attr('class', 'sysml-diagram-title').attr('x', 0).attr('y', 16).text(title);
    }
    svg.attr('role', 'img');
    const canvas = root.append('g').attr('transform', titleOffset ? `translate(0,${titleOffset})` : null);
    const nodeById = new Map(placed.nodes.map((placedNode) => [placedNode.box.id, placedNode]));
    const packageLayer = canvas.append('g').attr('class', 'sysml-packages');
    for (const pkg of placed.packages) {
      const pkgGroup = packageLayer
        .append('g')
        .attr('class', `sysml-package${pkg.imported ? ' sysml-imported' : ''}`)
        .attr('transform', `translate(${pkg.x},${pkg.y})`);
      const pkgTabW = packageTabWidth(pkg.name);
      const pkgTabH = 24;
      const pkgWidth = Math.max(pkg.width, pkgTabW);
      pkgGroup
        .append('rect')
        .attr('class', 'sysml-package-tab')
        .attr('x', 0)
        .attr('y', 0)
        .attr('width', pkgTabW)
        .attr('height', pkgTabH);
      pkgGroup
        .append('text')
        .attr('class', 'sysml-package-name')
        .attr('x', 12)
        .attr('y', 17)
        .text(markUnrestricted(db, pkg.name));
      pkgGroup
        .append('rect')
        .attr('class', 'sysml-package-body')
        .attr('x', 0)
        .attr('y', pkgTabH)
        .attr('width', pkgWidth)
        .attr('height', Math.max(pkg.height - pkgTabH, 24));
      const docLines = documentationLines(pkg.doc ?? '');
      if (docLines.length > 0) {
        const docTop = pkgTabH + 4;
        pkgGroup
          .append('text')
          .attr('class', 'sysml-compartment-label')
          .attr('x', pkgWidth / 2)
          .attr('y', docTop + 13)
          .attr('text-anchor', 'middle')
          .text('doc');
        docLines.forEach((line, index) => {
          pkgGroup
            .append('text')
            .attr('class', 'sysml-item')
            .attr('x', 10)
            .attr('y', docTop + 13 + (index + 1) * ROW_HEIGHT)
            .text(markUnrestricted(db, line));
        });
        pkgGroup
          .append('line')
          .attr('class', 'sysml-compartment-divider')
          .attr('x1', 0)
          .attr('x2', pkgWidth)
          .attr('y1', docTop + compartmentHeight(docLines))
          .attr('y2', docTop + compartmentHeight(docLines));
      }
    }
    const nodeLayer = canvas.append('g').attr('class', 'sysml-nodes');
    const edgeLayer = canvas.append('g').attr('class', 'sysml-edges');
    const markerLayer = canvas.append('g').attr('class', 'sysml-markers');
    const portLayer = canvas.append('g').attr('class', 'sysml-ports');
    const routed: { drawn: ElkPoint[]; ends: string[]; labelAt?: LabelRect; label?: string; onBox: boolean; nearStart?: boolean; clip?: LabelRect }[] = [];
    const router = new EdgeRouter();
    const routes = new Map<string, ElkPoint[]>();
    const trunkOf = (edge: LayoutEdge): string | undefined =>
      edge.kind === 'composition'
        ? `composition:${edge.sources[0] ?? ''}`
        : edge.kind === 'specialization' || edge.kind === 'import'
          ? `${edge.kind}:${edge.targets[0] ?? ''}`
          : undefined;
    const unrouted: LayoutEdge[] = [];
    const elkRouted = new Set<string>();
    const portLabels = placed.nodes.flatMap(({ box }) =>
      box.ports.flatMap((port, index) => {
        const id = portElementId(box.id, port.name);
        const anchor = portAnchors.get(id);
        if (!anchor) {
          return [];
        }
        const zone = (below: boolean): LabelRect => portLabelZone(anchor, index % 2 === 0, portLabel(port), below);
        return [{ id, above: zone(false), below: zone(true) }];
      }),
    );
    const unrelatedLabels = (edge: LayoutEdge) =>
      portLabels.filter(({ id }) => !edge.sources.includes(id) && !edge.targets.includes(id));
    for (const { edge, ox, oy } of placed.edges) {
      const meta = edgeById.get(edge.id);
      if (!meta) {
        continue;
      }
      const section = edge.sections?.[0];
      if (!section) {
        unrouted.push(meta);
        continue;
      }
      const sourceNode = nodeById.get(meta.sources[0] ?? '');
      const targetNode = nodeById.get(meta.targets[0] ?? '');
      let points = sectionPoints(section).map((point) => ({ x: point.x + ox, y: point.y + oy }));
      if (meta.kind === 'connect' && (leftBehind(points[0], sourceNode) || leftBehind(points[points.length - 1], targetNode))) {
        unrouted.push(meta);
        continue;
      }
      const sourcePort = portAnchors.get(meta.sources[0] ?? '');
      const targetPort = portAnchors.get(meta.targets[0] ?? '');
      if (sourceNode && points[0]) {
        points = snapEndOrthogonal(points, false, snapToVisual(points[0], sourceNode.elk, sourceNode.box));
      } else if (sourcePort && points[0]) {
        points = snapEndOrthogonal(points, false, levelWith(points[0], sourcePort));
      }
      const end = points[points.length - 1];
      if (targetNode && end) {
        points = snapEndOrthogonal(points, true, snapToVisual(end, targetNode.elk, targetNode.box));
      } else if (targetPort && end) {
        points = snapEndOrthogonal(points, true, levelWith(end, targetPort));
      }
      const meets = (rect: LabelRect): boolean =>
        points.slice(1).some((to, index) => rectHitsSegment(rect, points[index] ?? to, to));
      if (unrelatedLabels(meta).some(({ above, below }) => meets(above) && meets(below))) {
        unrouted.push(meta);
        continue;
      }
      elkRouted.add(meta.id);
      routes.set(meta.id, points);
      router.occupy(points, trunkOf(meta));
    }
    const frames = routingFrames(placed);
    const requests = unrouted.flatMap((meta) => {
      const source = routeEnd(meta.sources[0] ?? '', nodeById, placed.packages, portAnchors);
      const target = routeEnd(meta.targets[0] ?? '', nodeById, placed.packages, portAnchors);
      return source && target ? [{ meta, source, target }] : [];
    });
    const span = ({ source, target }: { source: RouteEnd; target: RouteEnd }): number =>
      Math.abs(source.bounds.x + source.bounds.width / 2 - target.bounds.x - target.bounds.width / 2) +
      Math.abs(source.bounds.y + source.bounds.height / 2 - target.bounds.y - target.bounds.height / 2);
    requests.sort((left, right) => span(left) - span(right));
    for (const { meta, source, target } of requests) {
      const trunk = trunkOf(meta);
      routes.set(
        meta.id,
        router.route({
          source,
          target,
          labels: unrelatedLabels(meta).map(({ above }) => above),
          ...surroundings(meta.sources[0] ?? '', meta.targets[0] ?? '', source.bounds, target.bounds, frames),
          ...(trunk ? { trunk } : {}),
        }),
      );
    }

    const seenComposition = new Set<string>();
    for (const placedEdge of placed.edges) {
      const laidEdge = placedEdge.edge;
      const meta = edgeById.get(laidEdge.id);
      const route = meta ? routes.get(meta.id) : undefined;
      if (!meta || !route) {
        continue;
      }
      const hub = meta.kind === 'connect' ? nodeById.get(meta.sources[0] ?? '') : undefined;
      const points = hub?.box.kind === 'dot' ? joinDot(route, dotCenter(hub)) : route;
      const elkLabel = elkRouted.has(meta.id) ? laidEdge.labels?.[0] : undefined;
      const labelAt =
        elkLabel?.x !== undefined && elkLabel.y !== undefined
          ? {
              x: elkLabel.x + placedEdge.ox,
              y: elkLabel.y + placedEdge.oy,
              width: elkLabel.width ?? 0,
              height: elkLabel.height ?? 0,
            }
          : undefined;
      if (meta.kind === 'composition') {
        const key = `${meta.sources[0] ?? ''}>${meta.targets[0] ?? ''}`;
        if (seenComposition.has(key)) {
          if (meta.label) {
            routed.push({ drawn: points, ends: [...meta.sources, ...meta.targets], label: meta.label, onBox: false, nearStart: true });
          }
          continue;
        }
        seenComposition.add(key);
      }
      const next = points[1] ?? points[0];
      const origin = points[0];
      if (!origin || !next) {
        continue;
      }
      let drawn = points;
      if (meta.kind === 'composition' && points.length > 1) {
        const tip = moveToward(origin, next, MARKER_SIZE);
        drawn = [tip, ...points.slice(1)];
        markerLayer
          .append('polygon')
          .attr('class', 'sysml-composition-diamond')
          .attr('points', diamond(origin, next, MARKER_SIZE));
      } else if (meta.kind === 'portion' && points.length > 1) {
        const radius = 7;
        const start = moveToward(origin, next, radius);
        drawn = [start, ...points.slice(1)];
        markerLayer.append('path').attr('class', 'sysml-portion-mark').attr('d', portionMark(origin, next, radius));
      } else if ((meta.kind === 'specialization' || meta.kind === 'subset' || meta.kind === 'redefine') && points.length > 1) {
        const tip = points[points.length - 1];
        const away = points[points.length - 2];
        if (tip && away) {
          const base = moveToward(tip, away, MARKER_SIZE);
          points[points.length - 1] = base;
          drawn = points;
          markerLayer
            .append('polygon')
            .attr('class', `sysml-${meta.kind}-triangle`)
            .attr('points', generalizationTriangle(tip, away, MARKER_SIZE));
          if (meta.kind === 'redefine') {
            const { ux, uy, vx, vy } = axis(tip, away);
            const barAt = { x: tip.x + ux * (MARKER_SIZE + 4), y: tip.y + uy * (MARKER_SIZE + 4) };
            markerLayer
              .append('line')
              .attr('class', 'sysml-redefine-bar')
              .attr('x1', barAt.x + vx * 7)
              .attr('y1', barAt.y + vy * 7)
              .attr('x2', barAt.x - vx * 7)
              .attr('y2', barAt.y - vy * 7);
          }
        }
      } else if (meta.kind === 'end' && points.length > 1) {
        const tip = points[points.length - 1];
        const prev = points[points.length - 2];
        if (tip && prev) {
          const outside = moveToward(tip, prev, 2);
          points[points.length - 1] = outside;
          drawn = points;
          if (meta.role) {
            const { ux, uy } = axis(prev, tip);
            markerLayer
              .append('text')
              .attr('class', `sysml-edge-label${meta.onBox ? ' sysml-on-box' : ''}`)
              .attr('x', tip.x - ux * 14 + (Math.abs(ux) > 0.5 ? 0 : 8))
              .attr('y', tip.y - uy * 14 + (Math.abs(ux) > 0.5 ? -6 : 4))
              .attr('text-anchor', ux > 0.5 ? 'end' : 'start')
              .text(meta.role);
          }
        }
      }
      const edgePath = edgeLayer.append('path').attr('class', `sysml-edge sysml-edge-${meta.kind}${meta.onBox ? ' sysml-on-box' : ''}`).attr('d', pathOf(drawn));
      if (
        meta.kind === 'end' ||
        meta.kind === 'satisfy' ||
        meta.kind === 'verify' ||
        meta.kind === 'include' ||
        meta.kind === 'succession' ||
        meta.kind === 'transition' ||
        (meta.kind === 'dependency' && meta.head !== false) ||
        meta.kind === 'event' ||
        meta.kind === 'allocate' ||
        meta.kind === 'exhibit' ||
        meta.kind === 'expose' ||
        meta.kind === 'assert' ||
        meta.kind === 'perform' ||
        meta.kind === 'frame' ||
        meta.kind === 'assume' ||
        meta.kind === 'require' ||
        meta.kind === 'import'
      ) {
        edgePath.attr('marker-end', `url(#${markerId})`);
      } else if (meta.kind === 'flow' || meta.kind === 'succession-flow') {
        edgePath.attr('marker-end', `url(#${markerId}-filled)`);
      } else if (meta.kind === 'message') {
        edgePath.attr('marker-end', `url(#${markerId}-message)`);
      }
      const host = meta.onBox
        ? placed.nodes
            .filter((candidate) => candidate.box.compound && (meta.sources[0] ?? '').startsWith(`${candidate.box.id}/`))
            .sort((left, right) => right.box.id.length - left.box.id.length)[0]
        : undefined;
      routed.push({
        drawn,
        ends: [...meta.sources, ...meta.targets],
        ...(labelAt ? { labelAt } : {}),
        ...(meta.label ? { label: meta.label } : {}),
        onBox: Boolean(meta.onBox),
        ...(meta.kind === 'composition' ? { nearStart: true } : {}),
        ...(host
          ? {
              clip: {
                x: host.x + 8,
                y: host.y + 8,
                width: (host.elk.width ?? host.box.width) - 16,
                height: (host.elk.height ?? host.box.height) - 16,
              },
            }
          : {}),
      });
    }

    const drawnPaths = routed.map((route) => route.drawn);
    const labelsBelow = new Set<string>();
    const taken: LabelRect[] = [];
    const nodeBlocks = placed.nodes.map((placedNode) => {
      const frame = {
        x: placedNode.x,
        y: placedNode.y,
        width: placedNode.elk.width ?? placedNode.box.width,
        height: placedNode.elk.height ?? placedNode.box.height,
      };
      const ports = placedNode.box.ports.map((port, index) => {
        const id = portElementId(placedNode.box.id, port.name);
        const anchor = portAnchors.get(id) ?? frame;
        const width = labelWidth(portLabel(port));
        const east = index % 2 === 0;
        const below = portLabelBelow(anchor, east, portLabel(port), drawnPaths);
        if (below) {
          labelsBelow.add(id);
        }
        return {
          x: east ? anchor.x + 8 : anchor.x - 8 - width,
          y: anchor.y + (below ? 1 : -17),
          width,
          height: 16,
        };
      });
      return { id: placedNode.box.id, frame, header: headerBand(placedNode), ports };
    });
    const tabs = placed.packages.map((pkg) => ({ x: pkg.x, y: pkg.y, width: packageTabWidth(pkg.name), height: 24 }));
    for (const route of routed) {
      if (route.label && route.labelAt) {
        taken.push(route.labelAt);
      }
    }
    for (const route of routed) {
      if (!route.label) {
        continue;
      }
      if (route.labelAt) {
        const labelLeads = strokeIsRightOf(route.drawn, route.labelAt);
        markerLayer
          .append('text')
          .attr('class', `sysml-edge-label${route.onBox ? ' sysml-on-box' : ''}`)
          .attr('x', labelLeads ? route.labelAt.x + route.labelAt.width - 4 : route.labelAt.x + 4)
          .attr('y', route.labelAt.y + route.labelAt.height / 2)
          .attr('text-anchor', labelLeads ? 'end' : 'start')
          .attr('dominant-baseline', 'middle')
          .text(markUnrestricted(db, route.label));
        continue;
      }
      // A container of both ends is open space for the label, apart from its header.
      const blocks: LabelRect[] = [
        ...tabs,
        ...frames.packages
          .filter((pkg) => route.ends.includes(pkg.id) || !route.drawn.some((point) => pointInRect(point.x, point.y, pkg.bounds)))
          .map((pkg) => pkg.bounds),
        ...nodeBlocks.flatMap((block) => [
          route.ends.every((end) => end.startsWith(`${block.id}/`)) ? block.header : block.frame,
          ...block.ports,
        ]),
      ];
      const others = routed.filter((candidate) => candidate.drawn !== route.drawn).map((candidate) => candidate.drawn);
      let { spot, rect } = labelBesidePath(route.drawn, route.label, others, taken, blocks, route.nearStart, route.clip);
      if (!spotIsClear(rect, [route.drawn], taken, blocks, route.clip)) {
        for (const dx of [48, -48, 96, -96, 144, -144, 192, -192]) {
          const shifted = { ...spot, x: spot.x + dx };
          const shiftedRect = labelRect(shifted, route.label);
          if (spotIsClear(shiftedRect, [route.drawn, ...others], taken, blocks, route.clip)) {
            spot = shifted;
            rect = shiftedRect;
            break;
          }
        }
      }
      taken.push(rect);
      markerLayer
        .append('text')
        .attr('class', `sysml-edge-label${route.onBox ? ' sysml-on-box' : ''}`)
        .attr('x', spot.x)
        .attr('y', spot.y)
        .attr('text-anchor', spot.anchor)
        .attr('dominant-baseline', spot.baseline)
        .text(markUnrestricted(db, route.label));
    }

    for (const placedNode of placed.nodes) {
      const box = placedNode.box;
      const node = placedNode.elk;
      const x = placedNode.x;
      const y = placedNode.y;
      const nodeHeight = node.height ?? box.height;
      if (box.shape) {
        const mark = nodeLayer.append('g').attr('class', `sysml-control sysml-control-${box.keyword ?? box.shape}`).attr('transform', `translate(${x},${y})`);
        const nodeWidth = node.width ?? box.width;
        if (box.shape === 'bar') {
          mark.append('rect').attr('x', 4).attr('y', 4).attr('width', Math.max(nodeWidth - 8, 24)).attr('height', 8);
          if (box.name !== box.keyword) {
            mark.append('text').attr('class', 'sysml-item').attr('x', nodeWidth / 2).attr('y', 26).attr('text-anchor', 'middle').text(box.name);
          }
        } else if (box.shape === 'diamond') {
          const mid = nodeWidth / 2;
          mark.append('polygon').attr('points', `${mid},4 ${nodeWidth - 4},28 ${mid},52 4,28`);
          if (box.name !== box.keyword) {
            mark.append('text').attr('class', 'sysml-item').attr('x', mid).attr('y', 68).attr('text-anchor', 'middle').text(box.name);
          }
        } else if (box.shape === 'done') {
          mark.append('circle').attr('class', 'sysml-done-ring').attr('cx', nodeWidth / 2).attr('cy', 16).attr('r', 12);
          mark.append('circle').attr('class', 'sysml-done-dot').attr('cx', nodeWidth / 2).attr('cy', 16).attr('r', 8);
        } else {
          const mid = nodeWidth / 2;
          mark.append('circle').attr('cx', mid).attr('cy', 16).attr('r', 12);
          mark.append('line').attr('x1', mid - 6).attr('y1', 10).attr('x2', mid + 6).attr('y2', 22);
          mark.append('line').attr('x1', mid + 6).attr('y1', 10).attr('x2', mid - 6).attr('y2', 22);
        }
        continue;
      }
      if (box.kind === 'note') {
        const nodeWidth = node.width ?? box.width;
        const fold = 14;
        const note = nodeLayer.append('g').attr('transform', `translate(${x},${y})`);
        note
          .append('path')
          .attr('class', 'sysml-note')
          .attr('d', `M0,0 H${nodeWidth - fold} L${nodeWidth},${fold} V${nodeHeight} H0 Z`);
        note
          .append('path')
          .attr('class', 'sysml-note-fold')
          .attr('d', `M${nodeWidth - fold},0 V${fold} H${nodeWidth}`);
        let textY = 16;
        if (box.keyword) {
          note
            .append('text')
            .attr('class', 'sysml-block-stereotype')
            .attr('x', 10)
            .attr('y', textY)
            .text(guillemet(box.keyword));
          textY += 16;
        }
        if (box.name) {
          note.append('text').attr('class', 'sysml-block-name').attr('x', 10).attr('y', textY).text(box.name);
          textY += 16;
        }
        if (box.locale) {
          note
            .append('text')
            .attr('class', 'sysml-item')
            .attr('x', 10)
            .attr('y', textY)
            .text(`locale "${box.locale}"`);
          textY += 16;
        }
        for (const line of box.compartments[0]?.lines ?? []) {
          note.append('text').attr('class', 'sysml-item').attr('x', 10).attr('y', textY).text(line);
          textY += 16;
        }
        continue;
      }
      if (box.kind === 'geometry' && box.geometry) {
        const frame = nodeLayer.append('g').attr('class', 'sysml-block').attr('transform', `translate(${x},${y})`);
        const frameWidth = node.width ?? box.visualWidth;
        frame
          .append('rect')
          .attr('class', 'sysml-block-frame')
          .attr('width', frameWidth)
          .attr('height', nodeHeight);
        frame
          .append('text')
          .attr('class', 'sysml-block-name')
          .attr('x', frameWidth / 2)
          .attr('y', 20)
          .attr('text-anchor', 'middle')
          .text('coordinate frame');
        drawGeometry(frame.append('g').attr('transform', 'translate(12,28)'), box.geometry, markerId);
        continue;
      }
      if (box.kind === 'grid' && box.grid) {
        const frame = nodeLayer.append('g').attr('class', 'sysml-block').attr('transform', `translate(${x},${y})`);
        const frameWidth = node.width ?? box.visualWidth;
        frame
          .append('rect')
          .attr('class', 'sysml-block-frame')
          .attr('width', frameWidth)
          .attr('height', nodeHeight);
        frame
          .append('text')
          .attr('class', 'sysml-block-name')
          .attr('x', frameWidth / 2)
          .attr('y', 20)
          .attr('text-anchor', 'middle')
          .text(box.name);
        drawGrid(frame.append('g').attr('transform', 'translate(12,32)'), box.grid);
        continue;
      }
      if (box.kind === 'browser' && box.browser) {
        const frame = nodeLayer.append('g').attr('class', 'sysml-block').attr('transform', `translate(${x},${y})`);
        const frameWidth = node.width ?? box.visualWidth;
        frame
          .append('rect')
          .attr('class', 'sysml-block-frame')
          .attr('width', frameWidth)
          .attr('height', nodeHeight);
        frame
          .append('text')
          .attr('class', 'sysml-block-name')
          .attr('x', frameWidth / 2)
          .attr('y', 20)
          .attr('text-anchor', 'middle')
          .text(box.name);
        drawBrowser(frame.append('g').attr('transform', 'translate(12,32)'), box.browser);
        continue;
      }
      if (box.kind === 'dot') {
        const { x: cx, y: cy } = dotCenter(placedNode);
        nodeLayer.append('circle').attr('class', 'sysml-dependency-dot').attr('cx', cx).attr('cy', cy).attr('r', 5);
        if (box.label) {
          nodeLayer
            .append('text')
            .attr('class', 'sysml-edge-label')
            .attr('x', cx)
            .attr('y', y + 12)
            .attr('text-anchor', 'middle')
            .text(box.label);
        }
        continue;
      }
      const block = nodeLayer.append('g').attr('class', 'sysml-block').attr('transform', `translate(${x},${y})`);
      const body = block.append('g');
      const visualX = box.compound ? 0 : box.westPad;
      const visualWidth = box.compound ? (node.width ?? box.visualWidth) : box.visualWidth;
      body
        .append('rect')
        .attr('class', `sysml-block-frame${box.ref ? ' sysml-ref' : ''}${box.unresolved ? ' sysml-unresolved' : ''}${box.swimlane ? ' sysml-swimlane' : ''}`)
        .attr('x', visualX)
        .attr('width', visualWidth)
        .attr('height', nodeHeight)
        .attr('rx', box.swimlane ? 0 : box.usage || box.rounded ? 16 : 0);
      const centerX = visualX + visualWidth / 2;
      const blockTitle = markUnrestricted(
        db,
        box.label ??
          (box.usage
            ? usageHeading(box)
            : box.specializes && box.specializes.length > 0
              ? `${withShortName(box.name, box.shortName)} :> ${box.specializes.join(', ')}`
              : withShortName(box.name, box.shortName)),
      );
      appendClassifierHeader(
        body,
        centerX,
        guillemet(keywordOf(box.kind, box.usage || Boolean(box.rounded), box.keyword, box)),
        blockTitle,
        box.usage,
        box.aliases && box.aliases.length > 0 ? `${guillemet('alias')} ${box.aliases.join(', ')}` : undefined,
      );
      if (box.parallel) {
        body
          .append('text')
          .attr('class', 'sysml-block-stereotype')
          .attr('x', centerX)
          .attr('y', box.headerHeight - 4)
          .attr('text-anchor', 'middle')
          .text(guillemet('parallel'));
      }
      if (box.compartments.length > 0) {
        body
          .append('line')
          .attr('class', 'sysml-compartment-divider')
          .attr('x1', visualX)
          .attr('x2', visualX + visualWidth)
          .attr('y1', box.headerHeight)
          .attr('y2', box.headerHeight);
      }

      let cursor = box.headerHeight;
      const drawCompartment = (caption: string, lines: string[]): void => {
        if (lines.length === 0) {
          return;
        }
        if (cursor !== box.headerHeight) {
          body
            .append('line')
            .attr('class', 'sysml-compartment-divider')
            .attr('x1', visualX)
            .attr('x2', visualX + visualWidth)
            .attr('y1', cursor)
            .attr('y2', cursor);
        }
        body
          .append('text')
          .attr('class', 'sysml-compartment-label')
          .attr('x', visualX + visualWidth / 2)
          .attr('y', cursor + 13)
          .attr('text-anchor', 'middle')
          .text(caption);
        lines.forEach((line, index) => {
          body
            .append('text')
            .attr('class', 'sysml-item')
            .attr('x', visualX + 10)
            .attr('y', cursor + 13 + (index + 1) * ROW_HEIGHT)
            .text(markUnrestricted(db, line));
        });
        cursor += compartmentHeight(lines);
      };
      for (const compartment of box.compartments) {
        drawCompartment(compartment.caption, compartment.lines);
      }
      if (box.sequence) {
        if (cursor !== box.headerHeight) {
          body
            .append('line')
            .attr('class', 'sysml-compartment-divider')
            .attr('x1', visualX)
            .attr('x2', visualX + visualWidth)
            .attr('y1', cursor)
            .attr('y2', cursor);
        }
        body
          .append('text')
          .attr('class', 'sysml-compartment-label')
          .attr('x', visualX + visualWidth / 2)
          .attr('y', cursor + 14)
          .attr('text-anchor', 'middle')
          .text('sequence');
        const graphicX = visualX + Math.max(12, (visualWidth - box.sequence.width) / 2);
        drawSequence(body, box.sequence, graphicX, cursor + 22, markerId);
      }

      if (box.kind !== 'part') {
        continue;
      }
      const portGroup = portLayer.append('g').attr('transform', `translate(${x},${y})`);
      for (const port of node.ports ?? []) {
        const usage = box.ports.find((candidate) => portElementId(box.id, candidate.name) === port.id);
        if (!usage) {
          continue;
        }
        const index = box.ports.findIndex((candidate) => portElementId(box.id, candidate.name) === port.id);
        const side = index % 2 === 0 ? 'e' : 'w';
        const cy = (port.y ?? 0) + (port.height ?? PORT_SIZE) / 2;
        const cx = side === 'e' ? visualX + visualWidth : visualX;
        portGroup
          .append('rect')
          .attr('class', 'sysml-port')
          .attr('x', cx - PORT_SIZE / 2)
          .attr('y', cy - PORT_SIZE / 2)
          .attr('width', PORT_SIZE)
          .attr('height', PORT_SIZE)
          .attr('rx', 3);
        const direction = boundaryDirection(db, usage);
        if (direction) {
          portGroup.append('path').attr('class', 'sysml-port-arrow').attr('d', directionGlyph(cx, cy, direction, side));
        }
        portGroup
          .append('text')
          .attr('class', 'sysml-port-label')
          .attr('x', side === 'e' ? cx + PORT_SIZE / 2 + 4 : cx - PORT_SIZE / 2 - 4)
          .attr('y', cy + (labelsBelow.has(port.id) ? 13 : -5))
          .attr('text-anchor', side === 'e' ? 'start' : 'end')
          .text(portLabel(usage));
      }
    }

    const drawn = root.node();
    if (drawn) {
      const bounds = drawn.getBBox();
      const pad = 12;
      const boxX = bounds.x - pad;
      const boxY = bounds.y - pad;
      const boxWidth = Math.max(bounds.width + pad * 2, 80);
      const boxHeight = Math.max(bounds.height + pad * 2, 40);
      svg.attr('width', boxWidth).attr('height', boxHeight).attr('viewBox', `${boxX} ${boxY} ${boxWidth} ${boxHeight}`);
    } else {
      const pad = 12;
      const boxWidth = Math.max(width + pad * 2, 80);
      const boxHeight = Math.max(height + titleOffset + pad * 2, 40);
      svg.attr('width', boxWidth).attr('height', boxHeight).attr('viewBox', `${-pad} ${-pad} ${boxWidth} ${boxHeight}`);
    }
  },
};
