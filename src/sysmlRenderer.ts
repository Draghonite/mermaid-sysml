import { select, type Selection } from 'd3';
import { toggleBrowserBranch } from './browserTree.js';
import type { ElkEdgeSection, ElkExtendedEdge, ElkNode, ElkPoint, ElkPort } from 'elkjs';
import Elk from 'elkjs/lib/elk.bundled.js';
import type { DiagramRenderer } from 'mermaid/dist/diagram-api/types.js';
import {
  SysmlDB,
  type SysmlAttributeUsage,
  type SysmlFlowEdge,
  type SysmlFlowFeature,
  type SysmlConnectionDef,
  type SysmlInterfaceDef,
  type SysmlPackage,
  type SysmlImport,
  type SysmlRequirement,
  type SysmlRequirementConstraint,
  type SysmlPartDef,
  type SysmlPartUsage,
  type SysmlPortDef,
  type SysmlPortUsage,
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
  type SysmlExpose,
  type SysmlDependency,
  type SysmlComment,
  type SysmlMetadataFeature,
  type SysmlRepresentation,
} from './sysmlDb.js';
import { getPreviewDocumentation } from './documentationOption.js';
import { getPreviewConstraints, getPreviewMetadata } from './detailOptions.js';
import { applyPreviewScope, getPreviewScope, viewMemberIds } from './previewView.js';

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

interface BoxModel {
  id: string;
  kind: 'part' | 'port' | 'interface' | 'enum' | 'connection' | 'requirement' | 'action' | 'item' | 'allocation' | 'metadata' | 'calc' | 'analysis' | 'constraint' | 'case' | 'verification' | 'use case' | 'view' | 'viewpoint' | 'rendering' | 'concern' | 'occurrence' | 'flow' | 'individual' | 'attribute' | 'extended' | 'state' | 'dot' | 'note' | 'timeslice' | 'snapshot' | 'event occurrence' | 'geometry' | 'grid' | 'browser';
  name: string;
  /** Stereotype word when it is not the kind, such as `Safety` for `#Safety def`. */
  keyword?: string;
  /** Metadata prefix tag such as `anglerFacing`. */
  metadataKeyword?: string;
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
  shape?: 'bar' | 'diamond' | 'terminate';
  /** State region drawn with `«parallel»` under the name (8.2.3.18). */
  parallel?: boolean;
  /** Typed state usage, drawn with a dashed frame (8.2.3.18). */
  ref?: boolean;
  /** Named reference with no element in the model. Drawn with a dashed frame. */
  unresolved?: boolean;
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
  kind: SysmlRelationship['kind'] | 'end' | 'succession' | 'transition' | 'dependency' | 'annotation' | 'portion' | 'event' | 'allocate' | 'flow' | 'message' | 'succession-flow' | 'exhibit' | 'expose' | 'bind' | 'assert' | 'import' | 'subset' | 'redefine';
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
  return `${flow.direction} ${featureText(flow.name, flow.typeName, undefined, flow.subsets)}`;
}

function boundaryDirection(db: SysmlDB, port: SysmlPortUsage): SysmlFlowFeature['direction'] | undefined {
  if (!port.typeName) {
    return undefined;
  }
  const definition = db.resolvePortDef(port.typeName.replace(/^~/, ''));
  const first = definition?.flows[0]?.direction;
  if (!definition || !first) {
    return undefined;
  }
  return definition.flows.every((flow) => flow.direction === first) ? first : 'inout';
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

function keywordOf(kind: BoxModel['kind'], usage: boolean, keyword?: string): string {
  const word = keyword ?? (kind === 'part' ? 'part' : kind);
  return usage ? word : `${word} def`;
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
  metadataKeyword?: string,
): BoxModel {
  const compartments = clampCompartments(rawCompartments);
  const nameLine = label ?? (specializes && specializes.length > 0 ? `${name} :> ${specializes.join(', ')}` : name);
  const hasMetadata = Boolean(metadataKeyword);
  const headerHt = hasMetadata ? HEADER_PAD + 2 * (STEREOTYPE_SIZE + 4) + NAME_SIZE + HEADER_PAD : HEADER_HEIGHT;
  const lines = [
    ...(metadataKeyword ? [guillemet(metadataKeyword)] : []),
    guillemet(keywordOf(kind, rounded, keyword)),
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
  const portHeight = ports.length <= 2 ? headerHt : 16 + ports.length * (PORT_SIZE + 10);
  return {
    id: name,
    kind,
    name,
    ...(label ? { label } : {}),
    ...(keyword ? { keyword } : {}),
    ...(metadataKeyword ? { metadataKeyword } : {}),
    ...(specializes && specializes.length > 0 ? { specializes } : {}),
    ...(packageName ? { packageName } : {}),
    width: visualWidth + westPad + eastPad,
    visualWidth,
    westPad,
    eastPad,
    height: Math.max(headerHt + body, portHeight),
    headerHeight: headerHt,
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
): BoxModel[] {
  const boxes: BoxModel[] = [];
  for (const definition of partDefs) {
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
            lines: owned(partUsages).map((part) => featureText(part.name, part.typeName, part.multiplicity, part.subsets)),
          },
          {
            caption: 'attributes',
            lines: owned(attributeUsages).map((attribute) => attributeLine(attribute)),
          },
          ...(definition.variants && definition.variants.length > 0
            ? [{ caption: 'variants', lines: definition.variants }]
            : []),
        ],
        owned(portUsages),
        label,
        false,
        definition.keyword,
        definition.metadataKeyword,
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
        [{ caption: 'ends', lines: definition.ends.map((end) => `${end.name} : ${end.typeName}`) }],
        [],
      ),
    );
  }
  for (const requirement of requirements) {
    const groups = new Map<string, string[]>();
    for (const constraint of requirement.constraints) {
      groups.set(constraint.kind, [...(groups.get(constraint.kind) ?? []), constraint.text]);
    }
    boxes.push(
      boxFrom(
        'requirement',
        requirement.name,
        undefined,
        requirement.packageName,
        [
          ...(requirement.subject
            ? [
                {
                  caption: 'subject',
                  lines: [
                    featureText(requirement.subject.name, requirement.subject.typeName, undefined),
                  ],
                },
              ]
            : []),
          ...(requirement.frame ? [{ caption: 'frames', lines: [requirement.frame] }] : []),
          ...[...groups].map(([caption, lines]) => ({
            caption: caption === 'assume' ? 'assume constraints' : 'require constraints',
            lines,
          })),
        ],
        [],
        requirement.shortName ? `<'${requirement.shortName}'> ${requirement.name}` : undefined,
      ),
    );
  }
  return boxes;
}

const USAGE_HEADER_HEIGHT = HEADER_HEIGHT;

function attributeLine(attribute: SysmlAttributeUsage): string {
  const value = attribute.value ? ` = ${attribute.value}` : '';
  const unit = attribute.unit ? ` [${attribute.unit}]` : '';
  const multiplicity = attribute.multiplicity ? ` [${attribute.multiplicity}]` : '';
  if (!attribute.name && attribute.redefines) {
    return `:>> ${attribute.redefines}${value}${unit}`;
  }
  const type = attribute.subsets ? ` :> ${attribute.subsets}` : attribute.typeName ? ` : ${attribute.typeName}` : '';
  const redefines = attribute.redefines ? ` redefines ${attribute.redefines}` : '';
  return `${attribute.name}${type}${redefines}${value}${unit}${multiplicity}`;
}

function usageBox(usage: SysmlPartUsage, id: string): BoxModel {
  const keyword = usage.keyword ? `${usage.keyword} part` : undefined;
  const title = usageHeading({
    name: usage.name,
    typeName: usage.typeName,
    subsets: usage.subsets,
    multiplicity: usage.multiplicity,
    shortName: usage.shortName,
  });
  const attributeLines = (usage.attributes ?? []).map(attributeLine);
  const compartments = clampCompartments([
    ...(attributeLines.length > 0 ? [{ caption: 'attributes', lines: attributeLines }] : []),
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
  const lines = [guillemet(keywordOf('part', true, keyword)), title, ...compartments.flatMap((compartment) => [compartment.caption, ...compartment.lines])];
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
    ...(keyword ? { keyword } : {}),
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
    const source = nestedEndpointId(usage, connection.source, id);
    const target = nestedEndpointId(usage, connection.target, id);
    if (!source || !target) {
      return;
    }
    const label = connection.interfaceDef
      ? `: ${connection.interfaceDef}`
      : connection.typeName
        ? connection.name
          ? `${connection.name} : ${connection.typeName}`
          : `: ${connection.typeName}`
        : connection.name;
    const edge: LayoutEdge = {
      id: `${id}.wire.${index}`,
      kind: 'connect',
      onBox: true,
      sources: [source],
      targets: [target],
      ...(label ? { label } : {}),
    };
    owned.push(edge);
    edges.push(edge);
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
      'elk.layered.layering.strategy': 'LONGEST_PATH',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.portConstraints': 'FIXED_SIDE',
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
    const width = Math.max(16, label ? textWidth(label) : 16);
    hubs.push({
      id,
      kind: 'dot',
      name: label ?? '',
      ...(label ? { label } : {}),
      ...(dependency.packageName ? { packageName: dependency.packageName } : {}),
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
    });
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
  for (const usage of db.getUsages()) {
    if (usage.kind === 'part') {
      add(usage.typeName, usage.packageName);
    }
  }
  for (const usage of db.getConstructUsages()) {
    add(usage.typeName, usage.packageName);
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

/** Dashed placeholder for each referenced name that has no node (unresolved reference). */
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
  for (const reference of referencedNames(db)) {
    if (known.has(reference.name)) {
      continue;
    }
    const box = boxFrom('part', reference.name, undefined, reference.packageName, [], [], undefined, true, 'unresolved');
    box.unresolved = true;
    boxes.push(box);
    known.add(reference.name);
  }
}

/** Type named by a `parts` compartment line such as `engine : Engine [1]`. */
function compartmentPartType(line: string): string | undefined {
  return / : ([^\s[]+)/.exec(line)?.[1];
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
  ports: SysmlPortUsage[],
  interfaceDefs: SysmlInterfaceDef[],
  connectionDefs: SysmlConnectionDef[],
  resolvePortDef: SysmlDB['resolvePortDef'],
): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  relationships.forEach((relationship, index) => {
    if (relationship.kind === 'composition') {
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
    if (relationship.kind === 'connect') {
      const source = resolvePort(relationship.source, ports);
      const target = resolvePort(relationship.target, ports);
      if (source && target) {
        edges.push({
          id: `connect-${index}`,
          kind: 'connect',
          sources: [source],
          targets: [target],
        });
      }
      return;
    }
    if (relationship.kind === 'satisfy' && nodes.has(relationship.source) && nodes.has(relationship.target)) {
      const feature = relationship.label ? ` ${relationship.label}` : '';
      edges.push({
        id: `satisfy-${index}`,
        kind: 'satisfy',
        label: `${guillemet('satisfy')}${feature}`,
        sources: [relationship.source],
        targets: [relationship.target],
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
          label: guillemet(relationship.kind === 'include' ? 'include use case' : 'verify'),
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
  const direction = parameter.direction ? `${parameter.direction} ` : '';
  const typeName = parameter.typeName ? ` : ${parameter.typeName}` : '';
  const multiplicity = parameter.multiplicity ? ` [${parameter.multiplicity}]` : '';
  return `${direction}${parameter.name}${typeName}${multiplicity}`;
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

function flowGraphics(flows: SysmlFlowEdge[], boxes: BoxModel[], ports: SysmlPortUsage[]): LayoutEdge[] {
  const known = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  flows.forEach((flow, index) => {
    const source = flowEndpoint(flow.source, ports, known, boxes);
    const target = flowEndpoint(flow.target, ports, known, boxes);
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
        boxFrom('allocation', allocation.name, undefined, allocation.packageName, [], [], undefined, true),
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
  return definitions.filter((definition) => definition.kind !== 'constraint' || referenced.has(definition.name));
}

function buildConstructBoxes(definitions: SysmlConstructDef[]): BoxModel[] {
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
        ? [{ caption: 'subject', lines: [featureText(definition.subject.name, definition.subject.typeName, undefined)] }]
        : []),
      ...(definition.stakeholders.length > 0 ? [{ caption: 'stakeholders', lines: definition.stakeholders }] : []),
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
    );
    return [box, ...occurrenceMemberBoxes(definition)];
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

/** Subsetting is an open arrow. Redefinition is that arrow with a bar (8.2.3.6). */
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
    if (redefined && nodes.has(id)) {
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
    );
    box.id = id;
    box.usage = true;
    box.order = index;
    if (member.parallel) {
      box.parallel = true;
      markParallel(box);
    }
    if (member.ref) {
      box.ref = true;
    }
    const children = stateMemberBoxes(id, member.states ?? [], packageName);
    const entry = entryBox(id, member.transitions ?? []);
    if (entry) {
      children.unshift(entry);
    }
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

function entryBox(ownerId: string, transitions: SysmlStateTransition[]): BoxModel | undefined {
  if (!transitions.some((transition) => transition.source === 'entry')) {
    return undefined;
  }
  return {
    id: `${ownerId}/entry`,
    kind: 'dot',
    name: 'entry',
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

function caseUsageCompartments(usage: SysmlConstructUsage): BoxCompartment[] {
  return [
    ...(usage.subject
      ? [{ caption: 'subject', lines: [featureText(usage.subject.name, usage.subject.typeName, undefined)] }]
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
  return `«attribute» ${typedName(member.usage.name, member.usage.typeName)}`;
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
    const marks = db.getSatisfactions().filter((link) => names.has(link.requirement) && names.has(link.by));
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
      .attr('marker-end', `url(#${markerId}-filled)`);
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

function buildConstructUsageBoxes(usages: SysmlConstructUsage[], sequences: SysmlSequence[] = []): BoxModel[] {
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
    );
    const steps = (usage.actions ?? []).map((name, index) => {
      const step = boxFrom('action', name, undefined, usage.packageName, [], [], undefined, true);
      step.id = `${usage.name}/${name}`;
      step.usage = true;
      step.order = index;
      return step;
    });
    const known = new Set(steps.map((step) => step.id));
    parent.compound = steps.length > 0;
    parent.successions = (usage.successions ?? [])
      .map((step) => ({ source: `${usage.name}/${step.source}`, target: `${usage.name}/${step.target}` }))
      .filter((step) => known.has(step.source) && known.has(step.target));
    const sequence = byName.get(usage.name);
    if (sequence && steps.length === 0) {
      const graphic = layoutSequence(sequence);
      parent.sequence = graphic;
      parent.visualWidth = Math.max(parent.visualWidth, graphic.width + 24);
      parent.width = parent.visualWidth + parent.westPad + parent.eastPad;
      parent.height = parent.headerHeight + 22 + graphic.height + 12;
    }
    return [parent, ...steps];
  });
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
    );
    if (definition.parallel) {
      parent.parallel = true;
      markParallel(parent);
    }
    const states = stateMemberBoxes(definition.name, definition.states, definition.packageName);
    const entry = entryBox(definition.name, definition.transitions);
    if (entry) {
      states.unshift(entry);
    }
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

/** `assert constraint` is a dashed `«assert»` arrow (8.2.3.20). */
function assertGraphics(assertions: SysmlAssertion[], boxes: BoxModel[]): LayoutEdge[] {
  const nodes = new Set(boxes.map((box) => box.id));
  const edges: LayoutEdge[] = [];
  assertions.forEach((assertion, index) => {
    const target = endpointId(assertion.target);
    if (nodes.has(assertion.source) && nodes.has(target)) {
      edges.push({
        id: `assert-${index}`,
        kind: 'assert',
        label: guillemet('assert'),
        sources: [assertion.source],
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
    );
    nodes.push(box);
  }
  const ids = new Set([...boxes, ...nodes].map((box) => box.id));
  const packageIds = new Set(packages.map((pkg) => pkg.name));
  exposes.forEach((expose, index) => {
    const simple = expose.target.includes('::') ? expose.target.slice(expose.target.lastIndexOf('::') + 2) : expose.target;
    const source = ids.has(expose.target) ? expose.target : ids.has(simple) ? simple : packageIds.has(simple) ? `pkg:${simple}` : undefined;
    if (!source || !ids.has(expose.view)) {
      return;
    }
    const mark = expose.kind === 'recursive' ? '**' : expose.kind === 'toplevel' ? '*' : '';
    edges.push({
      id: `expose-${index}`,
      kind: 'expose',
      label: `${guillemet('expose')}${mark}`,
      sources: [source],
      targets: [expose.view],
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
  const caption = control.kind === 'for' ? 'iterator' : 'condition';
  const box = boxFrom(
    'action',
    control.name,
    undefined,
    undefined,
    !expression && lines.length > 0 ? [{ caption, lines }] : [],
    [],
    expression ? lines[0] : undefined,
    true,
    keyword,
  );
  box.id = id;
  box.usage = true;
  return box;
}

function performedStep(definition: SysmlActionDef, performed: string): string | undefined {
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
    return controlBox(owner, { kind: 'terminate', name: 'done' });
  }
  return undefined;
}

function buildActionBoxes(definitions: SysmlActionDef[], performs: SysmlPerform[]): BoxModel[] {
  const nested = new Map<string, SysmlActionDef>();
  for (const definition of definitions) {
    if (definition.owner) {
      nested.set(`${definition.owner}/${definition.name}`, definition);
    }
  }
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
  );
  parent.id = ownerId;
  if (asStep) {
    parent.usage = true;
  }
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
  const endpointIds = box.kind === 'action' ? nestedIds : childIds;
  const owned = (box.successions ?? [])
    .filter((step) => endpointIds.has(step.source) && endpointIds.has(step.target))
    .map((step, index): LayoutEdge => ({
      id: `${box.id}.${box.kind === 'state' ? 'transition' : 'succession'}.${index}`,
      kind: box.kind === 'state' ? 'transition' : 'succession',
      sources: [step.source],
      targets: [step.target],
      ...(step.label ? { label: step.label } : {}),
    }));
  if (box.kind === 'action') {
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
      'elk.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.cycleBreaking.strategy': 'DEPTH_FIRST',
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
    layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE' },
    ports: box.ports.map((port, index) => ({
      id: portElementId(box.id, port.name),
      width: PORT_SIZE,
      height: PORT_SIZE,
      layoutOptions: { 'elk.port.side': index % 2 === 0 ? 'EAST' : 'WEST' },
    })),
  };
}

function shiftPlaced(node: PlacedNode, dx: number, dy: number): void {
  node.x += dx;
  node.y += dy;
  node.elk.x = (node.elk.x ?? 0) + dx;
  node.elk.y = (node.elk.y ?? 0) + dy;
}

function laneChildren(lane: PlacedNode, nodes: PlacedNode[]): PlacedNode[] {
  const prefix = `${lane.box.id}/`;
  return nodes.filter((node) => node.box.id.startsWith(prefix) && !node.box.id.slice(prefix.length).includes('/'));
}

/** Nested states stay in declaration order, top to bottom (8.2.3.18). */
function orderStateChildren(nodes: PlacedNode[]): Set<string> {
  const packages = new Set<string>();
  for (const parent of nodes) {
    if (parent.box.kind !== 'state' || !parent.box.compound || parent.box.parallel) {
      continue;
    }
    const children = nodes
      .filter((node) => node.box.kind === 'state' && isDirectChild(parent.box.id, node.box.id))
      .sort((left, right) => (left.box.order ?? 0) - (right.box.order ?? 0));
    if (children.length < 2) {
      continue;
    }
    const alreadyOrdered = children.every((child, index) => index === 0 || child.y >= (children[index - 1]?.y ?? child.y));
    if (alreadyOrdered) {
      continue;
    }
    let cursor = Math.min(...children.map((child) => child.y));
    for (const child of children) {
      const dy = cursor - child.y;
      if (dy !== 0) {
        for (const node of nodes) {
          if (node === child || node.box.id.startsWith(`${child.box.id}/`)) {
            shiftPlaced(node, 0, dy);
          }
        }
      }
      cursor += (child.elk.height ?? child.box.height) + 36;
    }
    const bottom = Math.max(...children.map((child) => child.y + (child.elk.height ?? child.box.height)));
    parent.elk.height = Math.max(parent.box.headerHeight + 18, bottom + 18 - parent.y);
    if (parent.box.packageName) {
      packages.add(parent.box.packageName);
    }
  }
  growStateAncestors(nodes);
  return packages;
}

function growStateAncestors(nodes: PlacedNode[]): void {
  const depth = (id: string): number => id.split('/').length;
  const byDepth = nodes
    .filter((node) => node.box.kind === 'state' && node.box.compound)
    .sort((left, right) => depth(right.box.id) - depth(left.box.id));
  for (const parent of byDepth) {
    const children = nodes.filter((node) => isDirectChild(parent.box.id, node.box.id));
    if (children.length === 0) {
      continue;
    }
    const bottom = Math.max(...children.map((child) => child.y + (child.elk.height ?? child.box.height)));
    const needed = bottom + 18 - parent.y;
    if (needed > (parent.elk.height ?? parent.box.height)) {
      parent.elk.height = needed;
    }
  }
}

/** After nested states are restacked, the package follows the shorter machine. */
function fitRestackedPackages(names: Set<string>, packages: PlacedPackage[], nodes: PlacedNode[]): void {
  for (const pkg of packages) {
    if (!names.has(pkg.name)) {
      continue;
    }
    const members = nodes.filter((node) => node.box.packageName === pkg.name && !node.box.usage);
    if (members.length === 0) {
      continue;
    }
    const bottom = Math.max(...members.map((node) => node.y + (node.elk.height ?? node.box.height)));
    pkg.height = Math.min(pkg.height, Math.max(40, bottom + 22 - pkg.y));
  }
}

/** Swimlanes share vertical edges and the top and bottom edges of the action flow (8.2.3.17). */
function alignSwimlanes(nodes: PlacedNode[]): void {
  const lanes = nodes.filter((node) => node.box.swimlane);
  const groups = new Map<string, PlacedNode[]>();
  for (const lane of lanes) {
    const owner = lane.box.id.slice(0, lane.box.id.indexOf('/lane:'));
    groups.set(owner, [...(groups.get(owner) ?? []), lane]);
  }
  for (const group of groups.values()) {
    const orderOf = (lane: PlacedNode): number =>
      Math.min(...laneChildren(lane, nodes).map((child) => child.box.order ?? Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER);
    group.sort((left, right) => orderOf(left) - orderOf(right) || left.x - right.x);
    for (const lane of group) {
      const children = laneChildren(lane, nodes).sort(
        (left, right) => (left.box.order ?? 0) - (right.box.order ?? 0) || left.y - right.y,
      );
      let cursor = lane.y + lane.box.headerHeight + 12;
      for (const child of children) {
        const dy = cursor - child.y;
        if (dy !== 0) {
          for (const node of nodes) {
            if (node === child || node.box.id.startsWith(`${child.box.id}/`)) {
              shiftPlaced(node, 0, dy);
            }
          }
        }
        cursor += (child.elk.height ?? child.box.height) + 36;
      }
    }
    const top = Math.min(...group.map((lane) => lane.y));
    let cursorX = Math.min(...group.map((lane) => lane.x));
    let height = 0;
    for (const lane of group) {
      const dx = cursorX - lane.x;
      const dy = top - lane.y;
      if (dx !== 0 || dy !== 0) {
        shiftPlaced(lane, dx, dy);
        for (const node of nodes) {
          if (node.box.id.startsWith(`${lane.box.id}/`)) {
            shiftPlaced(node, dx, dy);
          }
        }
      }
      const childBottom = Math.max(
        lane.y + lane.box.headerHeight,
        ...laneChildren(lane, nodes).map((child) => child.y + (child.elk.height ?? child.box.height)),
      );
      height = Math.max(height, childBottom + 18 - lane.y, lane.elk.height ?? lane.box.height);
      cursorX += lane.elk.width ?? lane.box.visualWidth;
    }
    for (const lane of group) {
      lane.y = top;
      lane.elk.y = top;
      lane.elk.height = height;
    }
  }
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
    ...memberBoxes.map((box) => elkNodeFor(box, boxes, ownedEdges, edges, claimed)),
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
      'elk.layered.layering.strategy': 'LONGEST_PATH',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.crossingMinimization.strategy': 'LAYER_SWEEP',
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

/** Pack interconnection children that ELK spread across unused width. */
function compactSparseUsages(node: ElkNode, boxById: Map<string, BoxModel>): void {
  for (const child of node.children ?? []) {
    compactSparseUsages(child, boxById);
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
  if (!children.some((child) => (child.ports?.length ?? 0) > 0)) {
    return;
  }
  const widest = Math.max(...children.map((child) => child.width ?? 0));
  const contentRight = Math.max(...children.map((child) => (child.x ?? 0) + (child.width ?? 0)));
  if (contentRight <= widest + 56) {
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
  node.width = widest + 40;
  node.height = y - 56 + 18;
  for (const edge of node.edges ?? []) {
    delete (edge as ElkExtendedEdge).sections;
  }
}

/** Shrink a compound whose ELK frame is larger than its children and connectors. */
function fitLaidOutCompounds(node: ElkNode, boxById: Map<string, BoxModel>): void {
  for (const child of node.children ?? []) {
    fitLaidOutCompounds(child, boxById);
  }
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
    }
  }
  if (right > 0 && (node.width ?? 0) < right + 20) {
    node.width = right + 20;
  }
  if (right > 0 && (node.width ?? 0) > right + 28) {
    node.width = right + 28;
  }
  if (bottom > 0 && (node.height ?? 0) > bottom + 18) {
    node.height = bottom + 18;
  }
}

/** Fold a package whose layered rows are wider than the widest member. */
function wrapWidePackages(graph: ElkNode): boolean {
  let wrapped = false;
  for (const child of graph.children ?? []) {
    if (child.id.startsWith('pkg:')) {
      wrapped = wrapWidePackages(child) || wrapped;
      const folded = wrapPackageLayers(child);
      wrapped = folded || wrapped;
      if (folded) {
        packPackageRows(child);
      }
    }
  }
  if (!wrapped) {
    return false;
  }
  const right = Math.max(0, ...(graph.children ?? []).map((child) => (child.x ?? 0) + (child.width ?? 0)));
  const bottom = Math.max(0, ...(graph.children ?? []).map((child) => (child.y ?? 0) + (child.height ?? 0)));
  if (right > 0) {
    graph.width = right + 16;
  }
  if (bottom > 0) {
    graph.height = bottom + 12;
  }
  return true;
}

function wrapPackageLayers(pkg: ElkNode): boolean {
  const children = pkg.children ?? [];
  if (children.length < 2) {
    return false;
  }
  const leftPad = 28;
  const gapX = 28;
  const gapY = 38;
  const widest = Math.max(...children.map((child) => child.width ?? 0));
  const target = Math.max(widest, 1680);
  const contentRight = Math.max(...children.map((child) => (child.x ?? 0) + (child.width ?? 0)));
  if (contentRight <= target + leftPad) {
    return false;
  }
  const ordered = [...children].sort((left, right) => (left.y ?? 0) - (right.y ?? 0) || (left.x ?? 0) - (right.x ?? 0));
  const layers: ElkNode[][] = [];
  for (const child of ordered) {
    const layer = layers[layers.length - 1];
    const top = layer?.[0]?.y ?? 0;
    if (!layer || (child.y ?? 0) > top + 12) {
      layers.push([child]);
    } else {
      layer.push(child);
    }
  }
  let cursorY = Math.min(...children.map((child) => child.y ?? 0));
  let maxRight = leftPad;
  for (const layer of layers) {
    layer.sort((left, right) => (left.x ?? 0) - (right.x ?? 0));
    const span = Math.max(...layer.map((child) => (child.x ?? 0) + (child.width ?? 0))) - Math.min(...layer.map((child) => child.x ?? 0));
    if (span > target) {
      let x = leftPad;
      let y = cursorY;
      let rowHeight = 0;
      let placed = 0;
      for (const child of layer) {
        const width = child.width ?? 0;
        const height = child.height ?? 0;
        if (placed > 0 && x + width > leftPad + target) {
          x = leftPad;
          y += rowHeight + gapX;
          rowHeight = 0;
        }
        child.x = x;
        child.y = y;
        x += width + gapX;
        rowHeight = Math.max(rowHeight, height);
        placed += 1;
        maxRight = Math.max(maxRight, (child.x ?? 0) + width);
      }
      cursorY = y + rowHeight + gapY;
    } else {
      const top = Math.min(...layer.map((child) => child.y ?? 0));
      const left = Math.min(...layer.map((child) => child.x ?? 0));
      const shiftY = cursorY - top;
      const shiftX = leftPad - left;
      let bottom = cursorY;
      for (const child of layer) {
        child.x = (child.x ?? 0) + shiftX;
        child.y = (child.y ?? 0) + shiftY;
        bottom = Math.max(bottom, (child.y ?? 0) + (child.height ?? 0));
        maxRight = Math.max(maxRight, (child.x ?? 0) + (child.width ?? 0));
      }
      cursorY = bottom + gapY;
    }
  }
  pkg.width = maxRight + 36;
  pkg.height = Math.max(cursorY + 22, 64);
  for (const edge of pkg.edges ?? []) {
    delete (edge as ElkExtendedEdge).sections;
  }
  return true;
}

/** After a wide package is folded, fill leftover row width so tall stacks do not stay in one column. */
function packPackageRows(pkg: ElkNode): void {
  const children = [...(pkg.children ?? [])];
  if (children.length < 2) {
    return;
  }
  const leftPad = 28;
  const gapX = 28;
  const gapY = 52;
  const widest = Math.max(...children.map((child) => child.width ?? 0));
  const target = Math.max(widest, 1680);
  const ordered = children.sort((left, right) => (left.y ?? 0) - (right.y ?? 0) || (left.x ?? 0) - (right.x ?? 0));
  let x = leftPad;
  let y = Math.min(...ordered.map((child) => child.y ?? 0));
  let rowHeight = 0;
  let placed = 0;
  let maxRight = leftPad;
  const tall = 400;
  for (const child of ordered) {
    const width = child.width ?? 0;
    const height = child.height ?? 0;
    const rowBreak = placed > 0 && (height > tall || rowHeight > tall || x + width > leftPad + target);
    if (rowBreak) {
      x = leftPad;
      y += rowHeight + gapY;
      rowHeight = 0;
    }
    child.x = x;
    child.y = y;
    x += width + gapX;
    rowHeight = Math.max(rowHeight, height);
    placed += 1;
    maxRight = Math.max(maxRight, (child.x ?? 0) + width);
  }
  pkg.width = maxRight + 36;
  pkg.height = Math.max(y + rowHeight + 22, 64);
  for (const edge of pkg.edges ?? []) {
    delete (edge as ElkExtendedEdge).sections;
  }
}

function endpointName(id: string): string {
  const colon = id.lastIndexOf('::');
  return colon >= 0 ? id.slice(colon + 2) : id;
}

function clearPackageEdges(pkg: ElkNode): void {
  for (const edge of pkg.edges ?? []) {
    delete (edge as ElkExtendedEdge).sections;
  }
}

function placeBand(
  rows: ElkNode[][],
  leftPad: number,
  gapX: number,
  gapY: number,
  startY: number,
  contentWidth: number,
): { bottom: number; right: number } {
  let y = startY;
  let right = leftPad;
  for (const row of rows) {
    if (row.length === 0) {
      continue;
    }
    const rowWidth = row.reduce((total, child) => total + (child.width ?? 0), 0) + gapX * (row.length - 1);
    let x = leftPad + Math.max(0, (contentWidth - rowWidth) / 2);
    let rowHeight = 0;
    for (const child of row) {
      child.x = x;
      child.y = y;
      x += (child.width ?? 0) + gapX;
      rowHeight = Math.max(rowHeight, child.height ?? 0);
      right = Math.max(right, (child.x ?? 0) + (child.width ?? 0));
    }
    y += rowHeight + gapY;
  }
  return { bottom: Math.max(startY, y - gapY), right };
}

function packBandRows(nodes: ElkNode[], target: number, gapX: number, tall: number): ElkNode[][] {
  const rows: ElkNode[][] = [];
  let row: ElkNode[] = [];
  let rowWidth = 0;
  let rowHeight = 0;
  for (const child of nodes) {
    const width = child.width ?? 0;
    const height = child.height ?? 0;
    const rowBreak =
      row.length > 0 && (height > tall || rowHeight > tall || rowWidth + gapX + width > target);
    if (rowBreak) {
      rows.push(row);
      row = [];
      rowWidth = 0;
      rowHeight = 0;
    }
    row.push(child);
    rowWidth += (row.length > 1 ? gapX : 0) + width;
    rowHeight = Math.max(rowHeight, height);
  }
  if (row.length > 0) {
    rows.push(row);
  }
  return rows;
}

/** Place a package as usages, then composites, then a specialization hierarchy. */
function arrangePackageMembers(pkg: ElkNode, boxById: Map<string, BoxModel>, layoutEdges: LayoutEdge[]): boolean {
  const children = pkg.children ?? [];
  const members = children.filter((child) => !child.id.startsWith('pkg:'));
  if (members.length < 3) {
    return false;
  }
  const ids = new Set(members.map((child) => child.id));
  const specializations = layoutEdges.filter(
    (edge) =>
      edge.kind === 'specialization' &&
      ids.has(endpointName(edge.sources[0] ?? '')) &&
      ids.has(endpointName(edge.targets[0] ?? '')),
  );
  const listedParts = (id: string): string[] => {
    const parts = boxById.get(id)?.compartments.find((compartment) => compartment.caption === 'parts');
    return (parts?.lines ?? []).map(compartmentPartType).filter((typeName): typeName is string => Boolean(typeName));
  };
  const composites = new Set(members.filter((child) => listedParts(child.id).length > 0).map((child) => child.id));
  if (composites.size < 2) {
    return false;
  }

  const usages = members.filter((child) => boxById.get(child.id)?.usage);
  const compositeNodes = members.filter((child) => !boxById.get(child.id)?.usage && composites.has(child.id));
  const typeNodes = members.filter((child) => !usages.includes(child) && !compositeNodes.includes(child));

  const parents = new Map<string, string[]>();
  for (const edge of specializations) {
    const source = endpointName(edge.sources[0] ?? '');
    const target = endpointName(edge.targets[0] ?? '');
    parents.set(source, [...(parents.get(source) ?? []), target]);
  }
  const depthOf = (id: string, seen: Set<string>): number => {
    if (seen.has(id)) {
      return 0;
    }
    seen.add(id);
    const supers = parents.get(id) ?? [];
    if (supers.length === 0) {
      return 0;
    }
    return 1 + Math.max(...supers.map((parent) => depthOf(parent, seen)));
  };

  const leftPad = 40;
  const gapX = 40;
  const gapY = 48;
  const tall = 400;
  const widest = Math.max(...members.map((child) => child.width ?? 0));
  const target = Math.max(widest, 1640);

  const typeGroups = new Map<number, ElkNode[]>();
  for (const child of typeNodes) {
    const depth = depthOf(child.id, new Set());
    typeGroups.set(depth, [...(typeGroups.get(depth) ?? []), child]);
  }
  const typeRows: ElkNode[][] = [];
  for (const depth of [...typeGroups.keys()].sort((left, right) => right - left)) {
    const group = (typeGroups.get(depth) ?? []).sort((left, right) => left.id.localeCompare(right.id));
    typeRows.push(...packBandRows(group, target, gapX, tall));
  }

  const typePlace = placeBand(typeRows, leftPad, gapX, gapY, 0, target);
  const typeCenter = new Map(typeNodes.map((child) => [child.id, (child.x ?? 0) + (child.width ?? 0) / 2]));
  const barycenter = (id: string): number => {
    const targets = listedParts(id)
      .map((typeName) => typeCenter.get(typeName))
      .filter((value): value is number => value !== undefined);
    if (targets.length === 0) {
      const typed = boxById.get(id)?.typeName;
      const center = typed ? typeCenter.get(typed) : undefined;
      return center ?? 0;
    }
    return targets.reduce((total, value) => total + value, 0) / targets.length;
  };
  compositeNodes.sort((left, right) => barycenter(left.id) - barycenter(right.id) || left.id.localeCompare(right.id));
  const compositeRows = packBandRows(compositeNodes, target, gapX, tall);
  const usageRows = packBandRows(
    [...usages].sort((left, right) => barycenter(left.id) - barycenter(right.id) || left.id.localeCompare(right.id)),
    target,
    gapX,
    tall,
  );

  const topPad = Math.max(48, Math.min(...members.map((child) => child.y ?? 48)));
  let cursor = Number.isFinite(topPad) ? topPad : 48;
  const usagePlace = placeBand(usageRows, leftPad, gapX, gapY, cursor, target);
  if (usageRows.length > 0) {
    cursor = usagePlace.bottom;
  }
  const compositePlace = placeBand(compositeRows, leftPad, gapX, gapY, cursor, target);
  if (compositeRows.length > 0) {
    cursor = compositePlace.bottom;
  }
  const placedTypes = placeBand(typeRows, leftPad, gapX, gapY, cursor, target);
  const right = Math.max(usagePlace.right, compositePlace.right, placedTypes.right, typePlace.right);
  pkg.width = Math.max(pkg.width ?? 0, right + 48);
  pkg.height = Math.max(placedTypes.bottom + 22, 64);
  clearPackageEdges(pkg);
  return true;
}

function restackPackageChildren(pkg: ElkNode): void {
  const children = [...(pkg.children ?? [])];
  if (children.length === 0) {
    return;
  }
  const leftPad = 28;
  const gapX = 28;
  const gapY = 16;
  const tall = 400;
  const widest = Math.max(...children.map((child) => child.width ?? 0));
  const target = Math.max(widest, 1680);
  const ordered = children.sort((left, right) => (left.y ?? 0) - (right.y ?? 0) || (left.x ?? 0) - (right.x ?? 0));
  let x = leftPad;
  let y = Math.min(...ordered.map((child) => child.y ?? 40));
  let rowHeight = 0;
  let placed = 0;
  let right = leftPad;
  for (const child of ordered) {
    const width = child.width ?? 0;
    const height = child.height ?? 0;
    const rowBreak = placed > 0 && (height > tall || rowHeight > tall || x + width > leftPad + target);
    if (rowBreak) {
      x = leftPad;
      y += rowHeight + gapY;
      rowHeight = 0;
    }
    child.x = x;
    child.y = y;
    x += width + gapX;
    rowHeight = Math.max(rowHeight, height);
    placed += 1;
    right = Math.max(right, (child.x ?? 0) + width);
  }
  pkg.width = Math.max(pkg.width ?? 0, right + 36);
  pkg.height = Math.max(y + rowHeight + 22, 64);
  clearPackageEdges(pkg);
}

/** After ELK, give specialization packages a stable hierarchy and restack resized parents. */
function arrangeStructuredPackages(graph: ElkNode, boxById: Map<string, BoxModel>, layoutEdges: LayoutEdge[]): void {
  for (const child of graph.children ?? []) {
    if (child.id.startsWith('pkg:')) {
      arrangeStructuredPackages(child, boxById, layoutEdges);
    }
  }
  if (graph.id.startsWith('pkg:')) {
    const arranged = arrangePackageMembers(graph, boxById, layoutEdges);
    const nested = (graph.children ?? []).some((child) => child.id.startsWith('pkg:'));
    if (nested) {
      restackPackageChildren(graph);
    } else if (!arranged) {
      return;
    }
  } else if (graph.id === 'sysml') {
    const right = Math.max(0, ...(graph.children ?? []).map((child) => (child.x ?? 0) + (child.width ?? 0)));
    const bottom = Math.max(0, ...(graph.children ?? []).map((child) => (child.y ?? 0) + (child.height ?? 0)));
    if (right > 0) {
      graph.width = right + 16;
    }
    if (bottom > 0) {
      graph.height = bottom + 12;
    }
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

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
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

function endpointBounds(
  id: string,
  nodeById: Map<string, PlacedNode>,
  packages: PlacedPackage[],
): Bounds | undefined {
  const node = nodeById.get(id);
  if (node) {
    return visualBounds(node);
  }
  const pkg = id.startsWith('pkg:') ? packages.find((candidate) => candidate.name === id.slice(4)) : undefined;
  return pkg ? { x: pkg.x, y: pkg.y, width: pkg.width, height: pkg.height } : undefined;
}

function clampToRange(value: number, min: number, max: number): number {
  if (max <= min) {
    return (min + max) / 2;
  }
  return Math.min(max, Math.max(min, value));
}

function pathLength(points: ElkPoint[]): number {
  return points.reduce((total, point, index) => {
    const previous = points[index - 1];
    return previous ? total + Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y) : total;
  }, 0);
}

function dedupePoints(points: ElkPoint[]): ElkPoint[] {
  return points.filter((point, index) => {
    const previous = points[index - 1];
    return !previous || Math.abs(point.x - previous.x) > 0.5 || Math.abs(point.y - previous.y) > 0.5;
  });
}

/** True when an axis-aligned segment passes through the interior of a rectangle. */
function segmentHits(a: ElkPoint, b: ElkPoint, rect: Bounds): boolean {
  const horizontal = Math.abs(a.y - b.y) <= 0.5;
  const vertical = Math.abs(a.x - b.x) <= 0.5;
  if (!horizontal && !vertical) {
    return true;
  }
  const x1 = Math.min(a.x, b.x);
  const x2 = Math.max(a.x, b.x);
  const y1 = Math.min(a.y, b.y);
  const y2 = Math.max(a.y, b.y);
  if (horizontal) {
    return a.y > rect.y && a.y < rect.y + rect.height && x2 > rect.x && x1 < rect.x + rect.width;
  }
  return a.x > rect.x && a.x < rect.x + rect.width && y2 > rect.y && y1 < rect.y + rect.height;
}

function pathHits(points: ElkPoint[], obstacles: Bounds[]): boolean {
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (!start || !end) {
      continue;
    }
    if (obstacles.some((rect) => segmentHits(start, end, rect))) {
      return true;
    }
  }
  return false;
}

/**
 * Orthogonal route between two node frames. Cross-package connectors are not
 * routed by ELK when each package is laid out on its own, so this keeps them
 * off other blocks instead of cutting a straight line through the drawing.
 */
function routeBetween(from: Bounds, to: Bounds, obstacles: Bounds[], lane: number, regions: Bounds[]): ElkPoint[] {
  const gap = 28;
  const shift = lane * 16;
  const fromCenter = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const toCenter = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const rightward = toCenter.x >= fromCenter.x;
  const downward = toCenter.y >= fromCenter.y;
  const hStart = {
    x: rightward ? from.x + from.width : from.x,
    y: clampToRange(toCenter.y, from.y + 14, from.y + from.height - 14),
  };
  const hEnd = {
    x: rightward ? to.x : to.x + to.width,
    y: clampToRange(fromCenter.y, to.y + 14, to.y + to.height - 14),
  };
  const midX = (hStart.x + hEnd.x) / 2 + (rightward ? shift : -shift);
  const vStart = {
    x: clampToRange(toCenter.x, from.x + 14, from.x + from.width - 14),
    y: downward ? from.y + from.height : from.y,
  };
  const vEnd = {
    x: clampToRange(fromCenter.x, to.x + 14, to.x + to.width - 14),
    y: downward ? to.y : to.y + to.height,
  };
  const midY = (vStart.y + vEnd.y) / 2 + (downward ? shift : -shift);
  let left = Math.min(from.x, to.x);
  let right = Math.max(from.x + from.width, to.x + to.width);
  let top = Math.min(from.y, to.y);
  let bottom = Math.max(from.y + from.height, to.y + to.height);
  const host = regions
    .filter(
      (region) =>
        from.x >= region.x &&
        to.x >= region.x &&
        from.x + from.width <= region.x + region.width &&
        to.x + to.width <= region.x + region.width &&
        from.y >= region.y &&
        to.y >= region.y &&
        from.y + from.height <= region.y + region.height &&
        to.y + to.height <= region.y + region.height,
    )
    .sort((leftRegion, rightRegion) => leftRegion.width * leftRegion.height - rightRegion.width * rightRegion.height)[0];
  if (host) {
    left = host.x + 8;
    right = host.x + host.width - 8;
    top = host.y + 28;
    bottom = host.y + host.height - 8;
  } else {
    for (const rect of [...obstacles, ...regions]) {
      left = Math.min(left, rect.x);
      right = Math.max(right, rect.x + rect.width);
      top = Math.min(top, rect.y);
      bottom = Math.max(bottom, rect.y + rect.height);
    }
    left -= gap + shift;
    right += gap + shift;
    top -= gap + shift;
    bottom += gap + shift;
  }
  const entryY = clampToRange(toCenter.y + shift, to.y + 14, to.y + to.height - 14);
  const candidates = [
    [hStart, { x: midX, y: hStart.y }, { x: midX, y: hEnd.y }, hEnd],
    [vStart, { x: vStart.x, y: midY }, { x: vEnd.x, y: midY }, vEnd],
    [
      { x: fromCenter.x, y: from.y },
      { x: fromCenter.x, y: top },
      { x: toCenter.x, y: top },
      { x: toCenter.x, y: to.y },
    ],
    [
      { x: fromCenter.x, y: from.y + from.height },
      { x: fromCenter.x, y: bottom },
      { x: toCenter.x, y: bottom },
      { x: toCenter.x, y: to.y + to.height },
    ],
    [
      { x: from.x, y: fromCenter.y },
      { x: left, y: fromCenter.y },
      { x: left, y: entryY },
      { x: to.x, y: entryY },
    ],
    [
      { x: from.x + from.width, y: fromCenter.y },
      { x: right, y: fromCenter.y },
      { x: right, y: entryY },
      { x: to.x + to.width, y: entryY },
    ],
  ];
  const clear = candidates.filter((candidate) => !pathHits(candidate, obstacles));
  const pool = clear.length > 0 ? clear : candidates;
  pool.sort((a, b) => pathLength(a) - pathLength(b));
  const chosen = pool[0] ?? candidates[0] ?? [hStart, hEnd];
  if (!pathHits(chosen, obstacles)) {
    return dedupePoints(chosen);
  }
  const channels = new Set<number>([left, right]);
  for (const rect of obstacles) {
    channels.add(rect.x - 10);
    channels.add(rect.x + rect.width + 10);
  }
  const channelRoutes: ElkPoint[][] = [];
  for (const channel of channels) {
    if (channel < left || channel > right) {
      continue;
    }
    const below = toCenter.y >= fromCenter.y;
    const exitY = below ? from.y + from.height : from.y;
    const enterY = below ? to.y : to.y + to.height;
    const leaveY = below ? exitY + 16 : exitY - 16;
    const arriveY = below ? enterY - 16 : enterY + 16;
    channelRoutes.push([
      { x: fromCenter.x, y: exitY },
      { x: fromCenter.x, y: leaveY },
      { x: channel, y: leaveY },
      { x: channel, y: arriveY },
      { x: toCenter.x, y: arriveY },
      { x: toCenter.x, y: enterY },
    ]);
  }
  const open = channelRoutes.filter((candidate) => !pathHits(candidate, obstacles));
  const leaveGap = downward ? from.y + from.height + 18 : from.y - 18;
  const arriveGap = downward ? to.y - 18 : to.y + to.height + 18;
  for (const channel of [left, right]) {
    channelRoutes.push(
      [
        { x: fromCenter.x, y: downward ? from.y + from.height : from.y },
        { x: fromCenter.x, y: leaveGap },
        { x: channel, y: leaveGap },
        { x: channel, y: arriveGap },
        { x: toCenter.x, y: arriveGap },
        { x: toCenter.x, y: downward ? to.y : to.y + to.height },
      ],
      [
        { x: fromCenter.x, y: downward ? from.y + from.height : from.y },
        { x: fromCenter.x, y: leaveGap },
        { x: channel, y: leaveGap },
        { x: channel, y: toCenter.y },
        { x: toCenter.x < channel ? to.x + to.width : to.x, y: toCenter.y },
      ],
    );
  }
  const opened = [...open, ...channelRoutes.filter((candidate) => !pathHits(candidate, obstacles))];
  opened.sort((a, b) => pathLength(a) - pathLength(b));
  if (opened[0]) {
    return dedupePoints(opened[0]);
  }
  const ranked = [...candidates, ...channelRoutes].sort(
    (a, b) => hitCount(a, obstacles) - hitCount(b, obstacles) || pathLength(a) - pathLength(b),
  );
  return dedupePoints(ranked[0] ?? chosen);
}

function hitCount(points: ElkPoint[], obstacles: Bounds[]): number {
  let hits = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (!start || !end) {
      continue;
    }
    hits += obstacles.filter((rect) => segmentHits(start, end, rect)).length;
  }
  return hits;
}

/**
 * Composition edges leave the whole on the side facing each part and cross the
 * open gap, so several parts do not share a stroke along the block border.
 */
/** An x on `part`'s near edge whose drop does not cut through another block. */
function openDrop(part: Bounds, preferred: number, fromY: number, toY: number, blockers: Bounds[]): number {
  const min = part.x + 16;
  const max = Math.max(min, part.x + part.width - 16);
  const samples = [clampToRange(preferred, min, max)];
  for (let x = min; x <= max; x += 12) {
    samples.push(x);
  }
  const top = Math.min(fromY, toY);
  const bottom = Math.max(fromY, toY);
  for (const x of samples) {
    const clear = blockers.every((rect) => !segmentHits({ x, y: top }, { x, y: bottom }, rect));
    if (clear) {
      return x;
    }
  }
  return samples[0] ?? preferred;
}

function sameBounds(left: Bounds, right: Bounds): boolean {
  return (
    Math.abs(left.x - right.x) < 1 &&
    Math.abs(left.y - right.y) < 1 &&
    Math.abs(left.width - right.width) < 1 &&
    Math.abs(left.height - right.height) < 1
  );
}

function routeCompositionGroup(owner: Bounds, parts: Bounds[], blockers: Bounds[], regions: Bounds[]): ElkPoint[][] {
  const routes: ElkPoint[][] = [];
  const shared = new Map<string, ElkPoint[]>();
  parts.forEach((part, index) => {
    const key = `${part.x},${part.y},${part.width},${part.height}`;
    let route = shared.get(key);
    if (!route) {
      const others = blockers.filter((rect) => !sameBounds(rect, owner) && !sameBounds(rect, part));
      const padded = others.map((rect) => ({ x: rect.x - 8, y: rect.y - 8, width: rect.width + 16, height: rect.height + 16 }));
      route = routeCompositionChannel(owner, part, padded, index, regions);
      shared.set(key, route);
    }
    routes[index] = route;
  });
  return routes;
}

function verticalClear(x: number, y1: number, y2: number, blockers: Bounds[]): boolean {
  return blockers.every((rect) => !segmentHits({ x, y: y1 }, { x, y: y2 }, rect));
}

function horizontalClear(y: number, x1: number, x2: number, blockers: Bounds[]): boolean {
  return blockers.every((rect) => !segmentHits({ x: x1, y }, { x: x2, y }, rect));
}

/** Drop composition edges through the gaps between rows and columns. */
function routeCompositionChannel(
  owner: Bounds,
  part: Bounds,
  blockers: Bounds[],
  lane: number,
  regions: Bounds[],
): ElkPoint[] {
  const below = part.y >= owner.y + owner.height - 8;
  if (below) {
    const exitY = owner.y + owner.height;
    const enterY = part.y;
    const rowMates = blockers.filter((rect) => rect.y < owner.y + owner.height && rect.y + rect.height > owner.y);
    const targetMates = blockers.filter((rect) => rect.y < part.y + part.height && rect.y + rect.height > part.y);
    const rowEdge = Math.max(exitY, ...rowMates.map((rect) => rect.y + rect.height));
    const targetEdge = Math.min(enterY, ...targetMates.map((rect) => rect.y));
    const gap = Math.abs(targetEdge - rowEdge);
    const busY = rowEdge + Math.min(18 + (lane % 3) * 6, Math.max(14, gap / 2 - 8));
    const arriveY = targetEdge - Math.min(16, Math.max(10, gap / 2 - 8));
    const preferredExit = clampToRange(owner.x + owner.width / 2, owner.x + 16, owner.x + owner.width - 16);
    const exitXs = [preferredExit];
    for (let x = owner.x + 16; x <= owner.x + owner.width - 16; x += 14) {
      exitXs.push(x);
    }
    const channels = new Set<number>([
      part.x + part.width / 2,
      owner.x - 18,
      owner.x + owner.width + 18,
      part.x - 18,
      part.x + part.width + 18,
    ]);
    for (const rect of blockers) {
      channels.add(rect.x - 12);
      channels.add(rect.x + rect.width + 12);
    }
    for (const region of regions) {
      channels.add(region.x + 16);
      channels.add(region.x + region.width - 16);
    }
    const routes: ElkPoint[][] = [];
    for (const exitX of exitXs) {
      if (!verticalClear(exitX, exitY, busY, blockers)) {
        continue;
      }
      for (const channel of channels) {
        if (!horizontalClear(busY, exitX, channel, blockers)) {
          continue;
        }
        if (!verticalClear(channel, busY, arriveY, blockers) || !horizontalClear(arriveY, channel, part.x + part.width / 2, blockers)) {
          continue;
        }
        const enterX = openDrop(part, part.x + part.width / 2, arriveY, enterY, blockers);
        const route = dedupePoints([
          { x: exitX, y: exitY },
          { x: exitX, y: busY },
          { x: channel, y: busY },
          { x: channel, y: arriveY },
          { x: enterX, y: arriveY },
          { x: enterX, y: enterY },
        ]);
        if (!pathHits(route, blockers)) {
          routes.push(route);
        }
      }
      if (routes.length > 0) {
        break;
      }
    }
    routes.sort((left, right) => pathLength(left) - pathLength(right));
    if (routes[0]) {
      return routes[0];
    }
  }
  const attached = routeAttached(owner, part, blockers);
  if (!pathHits(attached, blockers)) {
    return attached;
  }
  return routeBetween(owner, part, blockers, lane, regions);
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

/**
 * Leave `owner` on the side facing `part`, with the first stroke running away
 * from the border before any turn, so the line does not ride the block edge.
 */
function routeAttached(owner: Bounds, part: Bounds, blockers: Bounds[]): ElkPoint[] {
  const margin = 22;
  const stub = 40;
  const center = part.x + part.width / 2;
  const below = part.y >= owner.y + owner.height - 8;
  const above = part.y + part.height <= owner.y + 8;
  if (below || above) {
    const exitY = below ? owner.y + owner.height : owner.y;
    const enterY = below ? part.y : part.y + part.height;
    const exitX = clampToRange(center, owner.x + margin, owner.x + owner.width - margin);
    const room = below ? enterY - exitY : exitY - enterY;
    const channel = below ? exitY + Math.min(stub, Math.max(16, room / 2)) : exitY - Math.min(stub, Math.max(16, room / 2));
    const enterX = openDrop(part, center, channel, enterY, blockers);
    if (Math.abs(exitX - enterX) < 2) {
      return dedupePoints([
        { x: exitX, y: exitY },
        { x: enterX, y: enterY },
      ]);
    }
    return dedupePoints([
      { x: exitX, y: exitY },
      { x: exitX, y: channel },
      { x: enterX, y: channel },
      { x: enterX, y: enterY },
    ]);
  }
  const right = center >= owner.x + owner.width / 2;
  const exitX = right ? owner.x + owner.width : owner.x;
  const enterX = right ? part.x : part.x + part.width;
  const exitY = clampToRange(part.y + part.height / 2, owner.y + margin, owner.y + owner.height - margin);
  const enterY = clampToRange(owner.y + owner.height / 2, part.y + 16, part.y + part.height - 16);
  const channel = right ? exitX + stub : exitX - stub;
  return dedupePoints([
    { x: exitX, y: exitY },
    { x: channel, y: exitY },
    { x: channel, y: enterY },
    { x: enterX, y: enterY },
  ]);
}

function visualPortPoint(node: ElkNode, box: BoxModel, port: ElkPort): ElkPoint {
  const index = box.ports.findIndex((candidate) => portElementId(box.id, candidate.name) === port.id);
  const side = index % 2 === 0 ? 'e' : 'w';
  const y = (node.y ?? 0) + (port.y ?? 0) + (port.height ?? PORT_SIZE) / 2;
  const left = (node.x ?? 0) + (box.compound ? 0 : box.westPad);
  const right = left + (box.compound ? (node.width ?? box.visualWidth) : box.visualWidth);
  return { x: side === 'e' ? right : left, y };
}

/** Centered name compartment. Definitions and usages both carry their keyword. */
function appendClassifierHeader(
  body: Selection<SVGGElement, unknown, null, undefined>,
  centerX: number,
  stereotype: string | undefined,
  title: string,
  usage: boolean,
  alias?: string,
  metadataStereotype?: string,
): void {
  const lineCount = (metadataStereotype ? 1 : 0) + (stereotype ? 1 : 0);
  const nameY = lineCount === 2
    ? HEADER_PAD + STEREOTYPE_SIZE + 4 + STEREOTYPE_SIZE + 4 + NAME_SIZE
    : lineCount === 1
      ? HEADER_PAD + STEREOTYPE_SIZE + 4 + NAME_SIZE
      : HEADER_PAD + NAME_SIZE;
  if (metadataStereotype) {
    body
      .append('text')
      .attr('class', 'sysml-block-stereotype')
      .attr('x', centerX)
      .attr('y', HEADER_PAD + STEREOTYPE_SIZE)
      .attr('text-anchor', 'middle')
      .text(metadataStereotype);
  }
  if (stereotype) {
    const stereoY = metadataStereotype ? HEADER_PAD + STEREOTYPE_SIZE + 4 + STEREOTYPE_SIZE : HEADER_PAD + STEREOTYPE_SIZE;
    body
      .append('text')
      .attr('class', 'sysml-block-stereotype')
      .attr('x', centerX)
      .attr('y', stereoY)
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
      ),
      ...buildActionBoxes([...db.getActionDefs(), ...db.getActionUsages()], db.getPerforms()),
      ...buildStateBoxes([...db.getStateDefs(), ...db.getStateUsages()]),
      ...buildConstructBoxes(shownConstructDefs(db, showConstraints)),
      ...buildConstructUsageBoxes(
        db.getConstructUsages().filter((usage) => !(geometryShown() && db.getSpatialItems().some((item) => item.name === usage.name))),
        sequenceShown() ? db.getSequences() : [],
      ),
    ];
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
        ),
      );
    }
    const usageScratch: LayoutEdge[] = [];
    for (const usage of rootUsages) {
      usageNode(usage, undefined, boxes, usageScratch);
    }
    addUnresolvedPlaceholders(db, boxes);
    const dependency = dependencyGraphics(db.getDependencies(), boxes);
    boxes.push(...dependency.hubs);
    const comments = commentGraphics(db.getComments(), boxes);
    const metadataNotes = metadataGraphics(showMetadata ? db.getMetadataFeatures() : [], boxes);
    const actionEdges: LayoutEdge[] = [];
    const representations = representationGraphics(db.getRepresentations(), boxes);
    const ports = usages.filter((usage): usage is SysmlPortUsage => usage.kind === 'port');
    let edges = layoutEdges(
      db.getRelationships(),
      boxes,
      ports,
      db.getInterfaceDefs(),
      db.getConnectionDefs(),
      (reference) => db.resolvePortDef(reference),
    );
    edges.push(...missingTypeEdges(usages, boxes));
    const portions = occurrenceEdges(db.getConstructDefs(), boxes);
    const allocations = allocationGraphics(db.getAllocations(), boxes);
    const flows = flowGraphics(db.getFlowEdges(), boxes, ports);
    const binds = bindGraphics(db.getBindings(), boxes);
    const exhibits = exhibitGraphics(db.getExhibits(), boxes);
    const assertions = assertGraphics(db.getAssertions(), boxes);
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
    const usageEdges: LayoutEdge[] = [];
    const usageNodes = new Map(
      rootUsages.map((usage) => [usage.name, usageNode(usage, undefined, boxes, usageEdges)] as const),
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
    const graph: ElkNode = {
      id: 'sysml',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'DOWN',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.portConstraints': 'FIXED_SIDE',
        'elk.portAlignment.default': 'DISTRIBUTED',
        'elk.layered.layering.strategy': 'NETWORK_SIMPLEX',
        'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
        'elk.crossingMinimization.strategy': 'LAYER_SWEEP',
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
        ...loose.map((box) => elkNodeFor(box, boxes, actionEdges, edges)),
        ...rootUsages
          .filter((usage) => !usage.packageName)
          .flatMap((usage) => {
            const node = usageNodes.get(usage.name);
            return node ? [node] : [];
          }),
      ],
      edges: edges.filter((edge) => !pkgEdgeIds.has(edge.id)).map(elkEdge),
    };

    const elk = new Elk();
    const laidOut = await elk.layout(graph);
    const boxById = new Map(boxes.map((box) => [box.id, box]));
    compactSparseUsages(laidOut, boxById);
    fitLaidOutCompounds(laidOut, boxById);
    wrapWidePackages(laidOut);
    arrangeStructuredPackages(laidOut, boxById, [...edges, ...usageEdges, ...actionEdges]);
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
    alignSwimlanes(placed.nodes);
    fitRestackedPackages(orderStateChildren(placed.nodes), placed.packages, placed.nodes);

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
      const pkgTabW = Math.max(96, labelWidth(pkg.name) + 24);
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
    const routed: { drawn: ElkPoint[]; label?: string; onBox: boolean; nearStart?: boolean; clip?: LabelRect }[] = [];
    let fallbackLane = 0;
    const nestedLanes = new Map<string, number>();
    const compositionRoutes = new Map<string, ElkPoint[]>();
    const specializationRoutes = new Map<string, ElkPoint[]>();
    const compositionsByOwner = new Map<string, { id: string; target: PlacedNode }[]>();
    for (const placedEdge of placed.edges) {
      const meta = edgeById.get(placedEdge.edge.id);
      if (meta?.kind !== 'composition') {
        continue;
      }
      const owner = nodeById.get(meta.sources[0] ?? '');
      const part = nodeById.get(meta.targets[0] ?? '');
      if (!owner || !part) {
        continue;
      }
      const group = compositionsByOwner.get(owner.box.id) ?? [];
      group.push({ id: meta.id, target: part });
      compositionsByOwner.set(owner.box.id, group);
    }
    for (const [ownerId, group] of compositionsByOwner) {
      const owner = nodeById.get(ownerId);
      if (!owner) {
        continue;
      }
      const ownerPackage = owner.box.packageName;
      const routes = routeCompositionGroup(
        visualBounds(owner),
        group.map((item) => visualBounds(item.target)),
        placed.nodes
          .filter(
            (candidate) =>
              !candidate.box.id.includes('/') &&
              (!ownerPackage || candidate.box.packageName === ownerPackage),
          )
          .map(visualBounds),
        placed.packages
          .filter((pkg) => !ownerPackage || pkg.name === ownerPackage)
          .map((pkg) => ({ x: pkg.x, y: pkg.y, width: pkg.width, height: pkg.height })),
      );
      group.forEach((item, index) => {
        const route = routes[index];
        if (route) {
          compositionRoutes.set(item.id, route);
        }
      });
    }
    const specializationsBySource = new Map<string, { id: string; target: PlacedNode }[]>();
    for (const placedEdge of placed.edges) {
      const meta = edgeById.get(placedEdge.edge.id);
      if (meta?.kind !== 'specialization') {
        continue;
      }
      const source = nodeById.get(meta.sources[0] ?? '');
      const target = nodeById.get(meta.targets[0] ?? '');
      if (!source || !target) {
        continue;
      }
      const group = specializationsBySource.get(source.box.id) ?? [];
      group.push({ id: meta.id, target });
      specializationsBySource.set(source.box.id, group);
    }
    for (const [sourceId, group] of specializationsBySource) {
      const source = nodeById.get(sourceId);
      if (!source) {
        continue;
      }
      const sourcePackage = source.box.packageName;
      const routes = routeCompositionGroup(
        visualBounds(source),
        group.map((item) => visualBounds(item.target)),
        placed.nodes
          .filter(
            (candidate) =>
              !candidate.box.id.includes('/') &&
              (!sourcePackage || candidate.box.packageName === sourcePackage),
          )
          .map(visualBounds),
        placed.packages
          .filter((pkg) => !sourcePackage || pkg.name === sourcePackage)
          .map((pkg) => ({ x: pkg.x, y: pkg.y, width: pkg.width, height: pkg.height })),
      );
      group.forEach((item, index) => {
        const route = routes[index];
        if (route) {
          specializationRoutes.set(item.id, route);
        }
      });
    }

    const seenComposition = new Set<string>();
    for (const placedEdge of placed.edges) {
      const laidEdge = placedEdge.edge;
      const meta = edgeById.get(laidEdge.id);
      const section = laidEdge.sections?.[0];
      if (!meta) {
        continue;
      }
      const sourceNode = nodeById.get(meta.sources[0] ?? '');
      const targetNode = nodeById.get(meta.targets[0] ?? '');
      let points: ElkPoint[];
      const composed = compositionRoutes.get(meta.id) ?? specializationRoutes.get(meta.id);
      if (composed) {
        points = composed;
      } else if (section) {
        points = sectionPoints(section).map((point) => ({ x: point.x + placedEdge.ox, y: point.y + placedEdge.oy }));
        if (sourceNode && points[0]) {
          points = snapEndOrthogonal(points, false, snapToVisual(points[0], sourceNode.elk, sourceNode.box));
        }
        const last = points.length - 1;
        if (targetNode && points[last]) {
          points = snapEndOrthogonal(points, true, snapToVisual(points[last] ?? points[0]!, targetNode.elk, targetNode.box));
        }
      } else if (
        (meta.kind === 'connect' || meta.kind === 'flow' || meta.kind === 'succession-flow') &&
        portAnchors.has(meta.sources[0] ?? '') &&
        portAnchors.has(meta.targets[0] ?? '')
      ) {
        const start = portAnchors.get(meta.sources[0] ?? '');
        const end = portAnchors.get(meta.targets[0] ?? '');
        if (!start || !end) {
          continue;
        }
        const sourceOwner = nodeById.get((meta.sources[0] ?? '').replace(/\.[^.]+$/, ''));
        const targetOwner = nodeById.get((meta.targets[0] ?? '').replace(/\.[^.]+$/, ''));
        const host = placed.nodes.find(
          (candidate) =>
            candidate.box.compound &&
            sourceOwner &&
            targetOwner &&
            sourceOwner.box.id.startsWith(`${candidate.box.id}/`) &&
            targetOwner.box.id.startsWith(`${candidate.box.id}/`),
        );
        if (sourceOwner && targetOwner && host) {
          const sourceBounds = visualBounds(sourceOwner);
          const targetBounds = visualBounds(targetOwner);
          const hostBounds = visualBounds(host);
          const blockers = placed.nodes
            .filter(
              (candidate) =>
                candidate !== sourceOwner &&
                candidate !== targetOwner &&
                candidate.box.id.startsWith(`${host.box.id}/`) &&
                !candidate.box.id.slice(host.box.id.length + 1).includes('/'),
            )
            .map((candidate) => {
              const bounds = visualBounds(candidate);
              return { x: bounds.x - 4, y: bounds.y - 4, width: bounds.width + 8, height: bounds.height + 8 };
            });
          const startOut = start.x < sourceBounds.x + sourceBounds.width / 2 ? start.x - 18 : start.x + 18;
          const endOut = end.x < targetBounds.x + targetBounds.width / 2 ? end.x - 18 : end.x + 18;
          const laneKey = `${host.box.id}:${[sourceOwner.box.id, targetOwner.box.id].sort().join('|')}`;
          const lane = nestedLanes.get(laneKey) ?? 0;
          nestedLanes.set(laneKey, lane + 1);
          const gapMid =
            sourceBounds.y + sourceBounds.height <= targetBounds.y
              ? (sourceBounds.y + sourceBounds.height + targetBounds.y) / 2
              : (start.y + end.y) / 2;
          const gapY = gapMid + (lane - 1) * 10;
          const leftGutter = hostBounds.x + 14;
          const rightGutter = hostBounds.x + hostBounds.width - 14;
          const candidates: ElkPoint[][] = [
            [
              start,
              { x: startOut, y: start.y },
              { x: startOut, y: gapY },
              { x: endOut, y: gapY },
              { x: endOut, y: end.y },
              end,
            ],
            [
              start,
              { x: startOut, y: start.y },
              { x: leftGutter, y: start.y },
              { x: leftGutter, y: gapY },
              { x: endOut, y: gapY },
              { x: endOut, y: end.y },
              end,
            ],
            [
              start,
              { x: startOut, y: start.y },
              { x: rightGutter, y: start.y },
              { x: rightGutter, y: gapY },
              { x: endOut, y: gapY },
              { x: endOut, y: end.y },
              end,
            ],
          ].map((candidate) => dedupePoints(candidate));
          const clear = candidates.filter((candidate) => !pathHits(candidate, blockers));
          clear.sort((left, right) => pathLength(left) - pathLength(right));
          points = clear[0] ?? candidates[0]!;
        } else {
          const midX = (start.x + end.x) / 2;
          points = dedupePoints([start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]);
        }
      } else if (endpointBounds(meta.sources[0] ?? '', nodeById, placed.packages) && endpointBounds(meta.targets[0] ?? '', nodeById, placed.packages)) {
        const sourceBounds = endpointBounds(meta.sources[0] ?? '', nodeById, placed.packages)!;
        const targetBounds = endpointBounds(meta.targets[0] ?? '', nodeById, placed.packages)!;
        const host = placed.nodes
          .filter(
            (candidate) =>
              candidate.box.compound &&
              candidate !== sourceNode &&
              candidate !== targetNode &&
              Boolean(sourceNode?.box.id.startsWith(`${candidate.box.id}/`)) &&
              Boolean(targetNode?.box.id.startsWith(`${candidate.box.id}/`)),
          )
          .sort((left, right) => right.box.id.length - left.box.id.length)[0];
        const sharedPackage =
          sourceNode?.box.packageName && sourceNode.box.packageName === targetNode?.box.packageName
            ? sourceNode.box.packageName
            : undefined;
        const obstacles = placed.nodes
          .filter((candidate) => {
            if (candidate === sourceNode || candidate === targetNode || candidate === host) {
              return false;
            }
            if (host) {
              return candidate.box.id.startsWith(`${host.box.id}/`);
            }
            if (candidate.box.id.includes('/')) {
              return false;
            }
            return !sharedPackage || candidate.box.packageName === sharedPackage;
          })
          .map((candidate) => {
            const bounds = visualBounds(candidate);
            return { x: bounds.x - 8, y: bounds.y - 8, width: bounds.width + 16, height: bounds.height + 16 };
          });
        const regions = [
          ...placed.packages
            .filter((pkg) => !sharedPackage || pkg.name === sharedPackage)
            .map((pkg) => ({ x: pkg.x, y: pkg.y, width: pkg.width, height: pkg.height })),
          ...(host ? [visualBounds(host)] : []),
        ];
        for (const pkg of placed.packages) {
          if (!sharedPackage || pkg.name === sharedPackage) {
            obstacles.push({ x: pkg.x - 4, y: pkg.y - 4, width: pkg.width + 8, height: 32 });
          }
        }
        if (host && sourceNode && targetNode && (meta.kind === 'flow' || meta.kind === 'connect' || meta.kind === 'succession-flow')) {
          const hostBounds = visualBounds(host);
          const down = targetBounds.y >= sourceBounds.y;
          const start = {
            x: sourceBounds.x + sourceBounds.width / 2,
            y: down ? sourceBounds.y + sourceBounds.height : sourceBounds.y,
          };
          const end = {
            x: targetBounds.x + targetBounds.width / 2,
            y: down ? targetBounds.y : targetBounds.y + targetBounds.height,
          };
          const gapY = down ? start.y + 16 : start.y - 16;
          const arriveY = down ? end.y - 16 : end.y + 16;
          const gutter = hostBounds.x + hostBounds.width - 16;
          const candidates = [
            [start, { x: start.x, y: gapY }, { x: end.x, y: gapY }, end],
            [start, { x: start.x, y: gapY }, { x: gutter, y: gapY }, { x: gutter, y: arriveY }, { x: end.x, y: arriveY }, end],
            [start, { x: start.x, y: gapY }, { x: hostBounds.x + 16, y: gapY }, { x: hostBounds.x + 16, y: arriveY }, { x: end.x, y: arriveY }, end],
          ].map((candidate) => dedupePoints(candidate));
          const nestedBlockers = placed.nodes
            .filter(
              (candidate) =>
                candidate !== sourceNode &&
                candidate !== targetNode &&
                candidate.box.id.startsWith(`${host.box.id}/`) &&
                !candidate.box.id.slice(host.box.id.length + 1).includes('/'),
            )
            .map((candidate) => {
              const bounds = visualBounds(candidate);
              return { x: bounds.x - 4, y: bounds.y - 4, width: bounds.width + 8, height: bounds.height + 8 };
            });
          const laneKey = `${host.box.id}:${[sourceNode.box.id, targetNode.box.id].sort().join('|')}`;
          const lane = nestedLanes.get(laneKey) ?? 0;
          nestedLanes.set(laneKey, lane + 1);
          const laneShift = lane * 12;
          const routedGap = down ? gapY + laneShift : gapY - laneShift;
          const routedArrive = down ? arriveY - laneShift : arriveY + laneShift;
          const laneCandidates = [
            [start, { x: start.x, y: routedGap }, { x: end.x, y: routedGap }, end],
            [start, { x: start.x, y: routedGap }, { x: gutter, y: routedGap }, { x: gutter, y: routedArrive }, { x: end.x, y: routedArrive }, end],
            [start, { x: start.x, y: routedGap }, { x: hostBounds.x + 16, y: routedGap }, { x: hostBounds.x + 16, y: routedArrive }, { x: end.x, y: routedArrive }, end],
          ].map((candidate) => dedupePoints(candidate));
          const clear = laneCandidates.filter((candidate) => !pathHits(candidate, nestedBlockers));
          clear.sort((left, right) => pathLength(left) - pathLength(right));
          points = clear[0] ?? laneCandidates[0]!;
        } else {
          points = routeBetween(sourceBounds, targetBounds, obstacles, fallbackLane, regions);
          fallbackLane += 1;
        }
      } else {
        continue;
      }
      if (meta.kind === 'composition') {
        const key = `${meta.sources[0] ?? ''}>${meta.targets[0] ?? ''}`;
        if (seenComposition.has(key)) {
          if (meta.label) {
            routed.push({ drawn: points, label: meta.label, onBox: false, nearStart: true });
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
      } else if (meta.kind === 'specialization' && points.length > 1) {
        const tip = points[points.length - 1];
        const away = points[points.length - 2];
        if (tip && away) {
          const base = moveToward(tip, away, MARKER_SIZE);
          points[points.length - 1] = base;
          drawn = points;
          markerLayer
            .append('polygon')
            .attr('class', 'sysml-specialization-triangle')
            .attr('points', generalizationTriangle(tip, away, MARKER_SIZE));
        }
      } else if (meta.kind === 'end' && points.length > 1) {
        const tip = points[points.length - 1];
        const prev = points[points.length - 2];
        if (tip && prev) {
          const outside = moveToward(tip, prev, 2);
          points[points.length - 1] = outside;
          drawn = points;
          if (meta.role) {
            const { vx, vy } = axis(prev, tip);
            markerLayer
              .append('text')
              .attr('class', `sysml-edge-label${meta.onBox ? ' sysml-on-box' : ''}`)
              .attr('x', outside.x + vx * 12 + 4)
              .attr('y', outside.y + vy * 12 - 6)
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
        meta.kind === 'import' ||
        meta.kind === 'subset' ||
        meta.kind === 'redefine'
      ) {
        edgePath.attr('marker-end', `url(#${markerId})`);
        if (meta.kind === 'redefine' && points.length > 1) {
          const tip = points[points.length - 1];
          const prev = points[points.length - 2];
          if (tip && prev) {
            const barAt = moveToward(tip, prev, MARKER_SIZE + 3);
            const { vx, vy } = axis(prev, tip);
            markerLayer
              .append('line')
              .attr('class', 'sysml-redefine-bar')
              .attr('x1', barAt.x + vx * 6)
              .attr('y1', barAt.y + vy * 6)
              .attr('x2', barAt.x - vx * 6)
              .attr('y2', barAt.y - vy * 6);
          }
        }
      } else if (meta.kind === 'flow' || meta.kind === 'message' || meta.kind === 'succession-flow') {
        edgePath.attr('marker-end', `url(#${markerId}-filled)`);
      }
      const host = meta.onBox
        ? placed.nodes
            .filter((candidate) => candidate.box.compound && (meta.sources[0] ?? '').startsWith(`${candidate.box.id}/`))
            .sort((left, right) => right.box.id.length - left.box.id.length)[0]
        : undefined;
      routed.push({
        drawn,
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

    const taken: LabelRect[] = [];
    const blocks: LabelRect[] = placed.nodes.flatMap((placedNode) => {
      const frame = {
        x: placedNode.x,
        y: placedNode.y,
        width: placedNode.elk.width ?? placedNode.box.width,
        height: placedNode.elk.height ?? placedNode.box.height,
      };
      const ports = placedNode.box.ports.map((port, index) => {
        const anchor = portAnchors.get(portElementId(placedNode.box.id, port.name));
        const width = labelWidth(portLabel(port));
        const east = index % 2 === 0;
        return {
          x: east ? (anchor?.x ?? frame.x) + 8 : (anchor?.x ?? frame.x) - 8 - width,
          y: (anchor?.y ?? frame.y) - 8,
          width,
          height: 16,
        };
      });
      return [frame, ...ports];
    });
    for (const route of routed) {
      if (!route.label) {
        continue;
      }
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
        const nodeWidth = node.width ?? box.width;
        const cx = x + nodeWidth / 2;
        const cy = y + nodeHeight - 6;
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
        .attr('class', `sysml-block-frame${box.ref ? ' sysml-state-ref' : ''}${box.unresolved ? ' sysml-unresolved' : ''}${box.swimlane ? ' sysml-swimlane' : ''}`)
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
        guillemet(keywordOf(box.kind, box.usage || Boolean(box.rounded), box.keyword)),
        blockTitle,
        box.usage,
        box.aliases && box.aliases.length > 0 ? `${guillemet('alias')} ${box.aliases.join(', ')}` : undefined,
        box.metadataKeyword ? guillemet(box.metadataKeyword) : undefined,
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
          .attr('y', cy + 4)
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
