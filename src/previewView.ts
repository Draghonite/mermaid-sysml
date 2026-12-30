import type { SysmlDB } from './sysmlDb.js';

/** Standard views from 9.2.20, Table 34. */
export type StandardViewId = 'gv' | 'iv' | 'afv' | 'stv' | 'sv' | 'gev' | 'grv' | 'bv';

/** Full model, one package, one view, or one standard view. Diagrams stay in the SysML graphical notation. */
export type PreviewScope =
  | { kind: 'all' }
  | { kind: 'package'; name: string }
  | { kind: 'view'; name: string }
  | { kind: 'standard'; view: StandardViewId };

export interface PreviewChoice {
  id: string;
  group: 'all' | 'standard' | 'package' | 'view';
  label: string;
  scope: PreviewScope;
}

const STANDARD_LABELS: Record<StandardViewId, string> = {
  gv: 'General View (gv)',
  iv: 'Interconnection View (iv)',
  afv: 'Action Flow View (afv)',
  stv: 'State Transition View (stv)',
  sv: 'Sequence View (sv)',
  gev: 'Geometry View (gev)',
  grv: 'Grid View (grv)',
  bv: 'Browser View (bv)',
};

const INTERCONNECTION_KINDS = new Set(['part', 'port', 'interface', 'connection']);

export interface ScopeBox {
  id: string;
  kind: string;
  usage: boolean;
  packageName?: string;
  unresolved?: boolean;
}

export interface ScopeEdge {
  sources: string[];
  targets: string[];
}

let previewScope: PreviewScope = { kind: 'all' };

/** Scope used by the next diagram draw. Markdown fences leave this at `all`. */
export function setPreviewScope(scope: PreviewScope): void {
  previewScope = scope;
}

export function getPreviewScope(): PreviewScope {
  return previewScope;
}

function simpleName(name: string): string {
  const bare = name.includes('::') ? name.slice(name.lastIndexOf('::') + 2) : name;
  return bare.includes('.') ? bare.slice(0, bare.indexOf('.')) : bare;
}

function viewNames(db: SysmlDB): string[] {
  return [
    ...db.getConstructDefs().filter((definition) => definition.kind === 'view').map((definition) => definition.name),
    ...db.getViewUsages().map((usage) => usage.name),
  ];
}

/** Standard views that apply to the model. */
export function standardViews(db: SysmlDB): StandardViewId[] {
  const views: StandardViewId[] = [];
  const hasGeneral =
    db.getPackages().length > 0 ||
    db.getPartDefs().length > 0 ||
    db.getPortDefs().length > 0 ||
    db.getInterfaceDefs().length > 0 ||
    db.getConnectionDefs().length > 0 ||
    db.getEnumDefs().length > 0 ||
    db.getRequirements().length > 0 ||
    db.getSatisfactions().some((satisfaction) => satisfaction.usage) ||
    db.getActionDefs().length > 0 ||
    db.getActionUsages().length > 0 ||
    db.getStateDefs().length > 0 ||
    db.getStateUsages().length > 0 ||
    db.getConstructDefs().length > 0 ||
    db.getUsages().length > 0 ||
    db.getViewUsages().length > 0;
  if (hasGeneral) {
    views.push('gv');
  }
  if (
    db.getPartDefs().length > 0 ||
    db.getRootPartUsages().length > 0 ||
    db.getUsages().some((usage) => usage.kind === 'part')
  ) {
    views.push('iv');
  }
  if (db.getActionDefs().length > 0 || db.getActionUsages().length > 0) {
    views.push('afv');
  }
  if (db.getStateDefs().length > 0 || db.getStateUsages().length > 0) {
    views.push('stv');
  }
  if (db.getSequences().length > 0) {
    views.push('sv');
  }
  if (db.getSpatialItems().length > 0) {
    views.push('gev');
  }
  if (hasElementTable(db)) {
    views.push('grv');
  }
  if (hasBrowser(db)) {
    views.push('bv');
  }
  return views;
}

/** The switcher appears for several packages, several views, or several standard views. */
export function needsViewSwitcher(db: SysmlDB): boolean {
  return db.getPackages().length > 1 || viewNames(db).length > 1 || standardViews(db).length > 1;
}

function packageSubtree(db: SysmlDB, name: string): Set<string> {
  const names = new Set<string>([name]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const pkg of db.getPackages()) {
      if (pkg.parent && names.has(pkg.parent) && !names.has(pkg.name)) {
        names.add(pkg.name);
        grew = true;
      }
    }
  }
  return names;
}

function packageMembers(db: SysmlDB, packageName: string): string[] {
  const names: string[] = [];
  const owned = (owner: string | undefined) => owner === packageName;
  for (const definition of db.getPartDefs()) {
    if (owned(definition.packageName)) {
      names.push(definition.name);
    }
  }
  for (const definition of db.getConstructDefs()) {
    if (owned(definition.packageName)) {
      names.push(definition.name);
    }
  }
  for (const definition of db.getActionDefs()) {
    if (owned(definition.packageName)) {
      names.push(definition.name);
    }
  }
  for (const usage of db.getActionUsages()) {
    if (owned(usage.packageName) && !usage.owner) {
      names.push(usage.name);
    }
  }
  for (const definition of db.getStateDefs()) {
    if (owned(definition.packageName)) {
      names.push(definition.name);
    }
  }
  for (const usage of db.getStateUsages()) {
    if (owned(usage.packageName)) {
      names.push(usage.name);
    }
  }
  for (const usage of db.getUsages()) {
    if (usage.kind !== 'port' && usage.owner === undefined && owned(usage.packageName)) {
      names.push(usage.name);
    }
  }
  for (const usage of db.getViewUsages()) {
    if (owned(usage.packageName)) {
      names.push(usage.name);
    }
  }
  for (const usage of db.getConstructUsages()) {
    if (owned(usage.packageName)) {
      names.push(usage.name);
    }
  }
  return names;
}

/** Packages and views offered by the preview switcher, with All first. */
export function previewChoices(db: SysmlDB): PreviewChoice[] {
  if (!needsViewSwitcher(db)) {
    return [];
  }
  const choices: PreviewChoice[] = [{ id: 'all', group: 'all', label: 'All', scope: { kind: 'all' } }];
  for (const view of standardViews(db)) {
    choices.push({
      id: `standard:${view}`,
      group: 'standard',
      label: STANDARD_LABELS[view],
      scope: { kind: 'standard', view },
    });
  }
  if (db.getPackages().length > 1) {
    for (const pkg of db.getPackages()) {
      choices.push({
        id: `package:${pkg.name}`,
        group: 'package',
        label: pkg.name,
        scope: { kind: 'package', name: pkg.name },
      });
    }
  }
  if (viewNames(db).length > 1) {
    for (const definition of db.getConstructDefs()) {
      if (definition.kind === 'view') {
        choices.push({
          id: `view:${definition.name}`,
          group: 'view',
          label: definition.name,
          scope: { kind: 'view', name: definition.name },
        });
      }
    }
    for (const usage of db.getViewUsages()) {
      choices.push({
        id: `view:${usage.name}`,
        group: 'view',
        label: usage.typeName ? `${usage.name} : ${usage.typeName}` : usage.name,
        scope: { kind: 'view', name: usage.name },
      });
    }
  }
  return choices;
}

/** The preview opens on the full model. */
export function defaultPreviewChoice(choices: PreviewChoice[]): PreviewChoice | undefined {
  return choices.find((choice) => choice.id === 'all') ?? choices[0];
}

/** Elements kept for a view: the view, its type, exposes, and view usages typed by a view def. */
export function viewMemberIds(db: SysmlDB, name: string): Set<string> {
  const ids = new Set<string>([name]);
  const usage = db.getViewUsages().find((item) => item.name === name);
  if (usage?.typeName) {
    ids.add(simpleName(usage.typeName));
  }
  const viewUsages = db.getViewUsages().filter((item) => item.name === name || simpleName(item.typeName ?? '') === name);
  for (const item of viewUsages) {
    ids.add(item.name);
  }
  const exposes = db.getExposes().filter((expose) => ids.has(expose.view));
  for (const expose of exposes) {
    const target = simpleName(expose.target);
    ids.add(target);
    if (expose.kind === 'member') {
      continue;
    }
    for (const pkgName of packageSubtree(db, target)) {
      ids.add(pkgName);
      for (const member of packageMembers(db, pkgName)) {
        ids.add(member);
      }
    }
  }
  return ids;
}

function standardKeeps(box: ScopeBox, view: StandardViewId): boolean {
  if (box.kind === 'note' || box.kind === 'dot' || box.unresolved) {
    return view === 'gv';
  }
  if (view === 'gv') {
    return true;
  }
  if (view === 'iv') {
    return INTERCONNECTION_KINDS.has(box.kind);
  }
  if (view === 'afv') {
    return box.kind === 'action';
  }
  if (view === 'stv') {
    return box.kind === 'state';
  }
  if (view === 'sv') {
    return box.kind === 'occurrence';
  }
  if (view === 'gev') {
    return box.kind === 'geometry';
  }
  if (view === 'grv') {
    return box.kind === 'grid';
  }
  return box.kind === 'browser';
}

function hasElementTable(db: SysmlDB): boolean {
  return db.getViewUsages().some((usage) => usage.renderings.some((rendering) => rendering.includes('asElementTable')));
}

function hasBrowser(db: SysmlDB): boolean {
  return db.getViewUsages().some((usage) => usage.renderings.some((rendering) => rendering.includes('asTree')));
}

function boxInScope(box: ScopeBox, scope: PreviewScope, members: Set<string>, packages: Set<string>, roots: Map<string, ScopeBox>): boolean {
  if (scope.kind === 'all') {
    return true;
  }
  if (scope.kind === 'standard') {
    if (box.id.includes('/')) {
      const root = roots.get(box.id.slice(0, box.id.indexOf('/')));
      if (!root || !standardKeeps(root, scope.view)) {
        return false;
      }
      return !(scope.view === 'gv' && (root.kind === 'action' || root.kind === 'state'));
    }
    return standardKeeps(box, scope.view);
  }
  if (box.kind === 'note' || (box.kind === 'dot' && !box.id.includes('/')) || box.unresolved) {
    return false;
  }
  if (box.id.includes('/')) {
    const root = roots.get(box.id.slice(0, box.id.indexOf('/')));
    return root ? boxInScope(root, scope, members, packages, roots) : false;
  }
  if (scope.kind === 'package') {
    return box.packageName !== undefined && packages.has(box.packageName);
  }
  return members.has(box.id);
}

function endpointKept(id: string, ids: Set<string>): boolean {
  if (ids.has(id)) {
    return true;
  }
  const dot = id.indexOf('.');
  return dot > 0 && ids.has(id.slice(0, dot));
}

/** Keep the boxes, edges, and packages that belong to the preview scope. */
export function applyPreviewScope<B extends ScopeBox, E extends ScopeEdge, P extends { name: string; parent?: string }>(
  boxes: B[],
  edges: E[],
  packages: P[],
  scope: PreviewScope,
  members: Set<string>,
): { boxes: B[]; edges: E[]; packages: P[] } {
  if (scope.kind === 'all') {
    return { boxes, edges, packages };
  }
  const subtree = scope.kind === 'package' ? packageNames(packages, scope.name) : new Set<string>();
  const roots = new Map(boxes.filter((box) => !box.id.includes('/')).map((box) => [box.id, box]));
  const primary = boxes.filter((box) => boxInScope(box, scope, members, subtree, roots));
  const primaryIds = new Set(primary.map((box) => box.id));
  const linked = new Set<string>();
  for (const edge of edges) {
    const touches = [...edge.sources, ...edge.targets].some((id) => endpointKept(id, primaryIds));
    if (!touches) {
      continue;
    }
    for (const id of [...edge.sources, ...edge.targets]) {
      linked.add(id);
    }
  }
  const extra = boxes.filter(
    (box) => !primaryIds.has(box.id) && (box.unresolved || box.kind === 'note' || box.kind === 'dot') && linked.has(box.id),
  );
  const kept = [...primary, ...extra];
  const keptIds = new Set(kept.map((box) => box.id));
  const scopedEdges = edges.filter(
    (edge) => edge.sources.every((id) => endpointKept(id, keptIds) || packageEndpoint(id, subtree, members)) && edge.targets.every((id) => endpointKept(id, keptIds) || packageEndpoint(id, subtree, members)),
  );
  const packageNamesKept = new Set(kept.map((box) => box.packageName).filter((name): name is string => Boolean(name)));
  if (scope.kind === 'package') {
    for (const name of subtree) {
      packageNamesKept.add(name);
    }
  }
  if (scope.kind === 'view') {
    for (const name of members) {
      if (packages.some((pkg) => pkg.name === name)) {
        packageNamesKept.add(name);
      }
    }
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const pkg of packages) {
      if (pkg.parent && packageNamesKept.has(pkg.name) && !packageNamesKept.has(pkg.parent)) {
        packageNamesKept.add(pkg.parent);
        grew = true;
      }
    }
  }
  return {
    boxes: kept,
    edges: scopedEdges,
    packages: packages.filter((pkg) => packageNamesKept.has(pkg.name)),
  };
}

/**
 * Top-level packages whose frame adds no information: the only one in the model, or one that wraps
 * other packages. A top-level package beside others that holds its members directly is kept.
 */
export function redundantTopPackages(packages: { name: string; parent?: string }[]): Set<string> {
  const top = packages.filter((pkg) => !pkg.parent);
  return new Set(
    top.filter((pkg) => top.length === 1 || packages.some((child) => child.parent === pkg.name)).map((pkg) => pkg.name),
  );
}

function packageNames(packages: { name: string; parent?: string }[], name: string): Set<string> {
  const names = new Set<string>([name]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const pkg of packages) {
      if (pkg.parent && names.has(pkg.parent) && !names.has(pkg.name)) {
        names.add(pkg.name);
        grew = true;
      }
    }
  }
  return names;
}

function packageEndpoint(id: string, subtree: Set<string>, members: Set<string>): boolean {
  if (!id.startsWith('pkg:')) {
    return false;
  }
  const name = id.slice(4);
  return subtree.has(name) || members.has(name);
}

function ownerPackage(db: SysmlDB, name: string): string | undefined {
  const simple = simpleName(name);
  const named = [
    ...db.getPartDefs(),
    ...db.getConstructDefs(),
    ...db.getActionDefs(),
    ...db.getActionUsages(),
    ...db.getStateDefs(),
    ...db.getStateUsages(),
    ...db.getPortDefs(),
    ...db.getViewUsages(),
    ...db.getConstructUsages(),
    ...db.getUsages().flatMap((usage) => (usage.kind === 'part' || (usage.kind === 'attribute' && usage.owner === undefined) ? [usage] : [])),
  ].find((item) => item.name === simple);
  if (named?.packageName) {
    return named.packageName;
  }
  if (db.getPackages().some((pkg) => pkg.name === simple)) {
    return simple;
  }
  return undefined;
}

const DECLARATION =
  /\b(?:part|port|interface|connection|enum|item|attribute|individual|allocation|occurrence|action|state|flow|calc|constraint|analysis|requirement|verification|use case|case|view|viewpoint|rendering|concern|metadata|package)\b(?:\s+def)?\s+(?:<'[^']*'>\s*)?('[^']*'|[A-Za-z_][\w]*)/g;

/** Declaration that owns `line` (0-based), or the name declared on that line. */
export function enclosingElement(source: string, line: number): string | undefined {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const stack: { name: string; depth: number }[] = [];
  let depth = 0;
  let found: string | undefined;
  for (let index = 0; index <= line && index < lines.length; index += 1) {
    const text = lines[index] ?? '';
    DECLARATION.lastIndex = 0;
    let match: RegExpExecArray | null;
    let declared: string | undefined;
    while ((match = DECLARATION.exec(text)) !== null) {
      const raw = match[1] ?? '';
      declared = raw.startsWith("'") ? raw.slice(1, -1) : raw;
    }
    if (declared) {
      found = declared;
      if (text.includes('{')) {
        stack.push({ name: declared, depth });
      }
    }
    for (const char of text) {
      if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth = Math.max(0, depth - 1);
        while (stack.length > 0 && (stack[stack.length - 1]?.depth ?? 0) >= depth) {
          stack.pop();
        }
      }
    }
    if (index === line) {
      return declared ?? stack[stack.length - 1]?.name ?? found;
    }
  }
  return found;
}

/** Switcher entry for the package or view that owns `name`. */
export function choiceForElement(choices: PreviewChoice[], db: SysmlDB, name: string): PreviewChoice | undefined {
  const simple = simpleName(name);
  const view = choices.find((choice) => choice.scope.kind === 'view' && (choice.scope.name === simple || viewMemberIds(db, choice.scope.name).has(simple)));
  if (view) {
    return view;
  }
  const pkg = ownerPackage(db, simple);
  if (pkg) {
    const packageChoice = choices.find((choice) => choice.scope.kind === 'package' && choice.scope.name === pkg);
    if (packageChoice) {
      return packageChoice;
    }
  }
  const standard = standardViewFor(db, simple);
  if (standard) {
    const standardChoice = choices.find((choice) => choice.scope.kind === 'standard' && choice.scope.view === standard);
    if (standardChoice) {
      return standardChoice;
    }
  }
  return choices.find((choice) => choice.id === 'all');
}

function standardViewFor(db: SysmlDB, name: string): StandardViewId | undefined {
  if (db.getSequences().some((sequence) => sequence.name === name)) {
    return 'sv';
  }
  if (db.getSpatialItems().some((item) => item.name === name)) {
    return 'gev';
  }
  if (db.getViewUsages().some((usage) => usage.name === name && usage.renderings.some((rendering) => rendering.includes('asElementTable')))) {
    return 'grv';
  }
  if (db.getViewUsages().some((usage) => usage.name === name && usage.renderings.some((rendering) => rendering.includes('asTree')))) {
    return 'bv';
  }
  if (db.getActionDefs().some((definition) => definition.name === name) || db.getActionUsages().some((usage) => usage.name === name)) {
    return 'afv';
  }
  if (db.getStateDefs().some((definition) => definition.name === name) || db.getStateUsages().some((usage) => usage.name === name)) {
    return 'stv';
  }
  if (
    db.getPartDefs().some((definition) => definition.name === name) ||
    db.getPortDefs().some((definition) => definition.name === name) ||
    db.getInterfaceDefs().some((definition) => definition.name === name) ||
    db.getConnectionDefs().some((definition) => definition.name === name) ||
    db.getUsages().some((usage) => usage.kind === 'part' && usage.name === name)
  ) {
    return 'iv';
  }
  return standardViews(db).includes('gv') ? 'gv' : undefined;
}
