/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import {
  applyPreviewScope,
  choiceForElement,
  defaultPreviewChoice,
  enclosingElement,
  needsViewSwitcher,
  previewChoices,
  setPreviewScope,
  viewMemberIds,
  type PreviewScope,
} from '../src/previewView.js';
import { setPreviewDocumentation } from '../src/documentationOption.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

const source = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/element-table.sysml'), 'utf8')}`;
const exposeSource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/expose.sysml'), 'utf8')}`;
const documentationSource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/documentation.sysml'), 'utf8')}`;
const standardSource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/standard-views.sysml'), 'utf8')}`;

afterEach(() => {
  setPreviewScope({ kind: 'all' });
  setPreviewDocumentation(false);
});

function parse(text: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(text, db);
  return db;
}

async function render(text: string, id: string): Promise<SVGSVGElement> {
  const db = parse(text);
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = id;
  document.body.append(host);
  await renderer.draw(text, host.id, '11.0.0', { db } as never);
  return host;
}

describe('preview views', () => {
  it('shows the switcher only when there are several packages, views, or standard views', () => {
    const single = parse('sysml-beta\npackage ToasterViews {\n  view def TableView;\n}');
    expect(needsViewSwitcher(single)).toBe(false);
    expect(previewChoices(single)).toEqual([]);

    const views = parse(source);
    expect(views.getViewUsages()).toEqual([
      { name: 'parts', typeName: 'TableView', renderings: ['asElementTable'], packageName: 'ToasterViews' },
    ]);
    expect(needsViewSwitcher(views)).toBe(true);
    const choices = previewChoices(views);
    expect(choices.map((choice) => choice.id)).toEqual(['all', 'standard:gv', 'standard:iv', 'standard:grv', 'view:TableView', 'view:parts']);
    expect(defaultPreviewChoice(choices)?.id).toBe('all');

    const packages = parse(exposeSource);
    expect(needsViewSwitcher(packages)).toBe(true);
    expect(previewChoices(packages).map((choice) => choice.id)).toEqual([
      'all',
      'standard:gv',
      'standard:iv',
      'package:Heating',
      'package:ToasterViews',
      'view:ToasterStructure',
      'view:assembly',
    ]);

    const standard = parse(standardSource);
    expect(previewChoices(standard).map((choice) => choice.id)).toEqual([
      'all',
      'standard:gv',
      'standard:iv',
      'standard:afv',
      'standard:stv',
    ]);
  });

  it('keeps exposed members in a view scope and one package in a package scope', () => {
    const db = parse(source);
    const members = viewMemberIds(db, 'parts');
    expect(members.has('CrumbTray')).toBe(true);
    expect(members.has('Slot')).toBe(true);
    const scoped = applyPreviewScope(
      [
        { id: 'CrumbTray', kind: 'part', usage: false, packageName: 'ToasterViews' },
        { id: 'Slot', kind: 'part', usage: false, packageName: 'ToasterViews' },
        { id: 'tray', kind: 'part', usage: true, packageName: 'ToasterViews' },
        { id: 'TableView', kind: 'view', usage: false, packageName: 'ToasterViews' },
        { id: 'parts', kind: 'view', usage: true, packageName: 'ToasterViews' },
      ],
      [{ sources: ['CrumbTray'], targets: ['parts'] }],
      [{ name: 'ToasterViews' }],
      { kind: 'view', name: 'parts' },
      members,
    );
    expect(scoped.boxes.map((box) => box.id)).toEqual(['CrumbTray', 'Slot', 'TableView', 'parts']);
    expect(scoped.edges).toEqual([{ sources: ['CrumbTray'], targets: ['parts'] }]);

    const packaged = applyPreviewScope(
      [
        { id: 'Coil', kind: 'part', usage: false, packageName: 'Heating' },
        { id: 'CrumbTray', kind: 'part', usage: false, packageName: 'ToasterViews' },
      ],
      [],
      [{ name: 'ToasterViews' }, { name: 'Heating', parent: 'ToasterViews' }],
      { kind: 'package', name: 'Heating' },
      new Set(),
    );
    expect(packaged.boxes.map((box) => box.id)).toEqual(['Coil']);
    expect(packaged.packages.map((pkg) => pkg.name)).toEqual(['ToasterViews', 'Heating']);
  });

  it('finds the enclosing declaration and the package or view that shows it', () => {
    const text = ['package ToasterViews {', '    part def CrumbTray;', '    package Heating {', '        part def Coil;', '    }', '}'].join('\n');
    expect(enclosingElement(text, 3)).toBe('Coil');
    expect(enclosingElement(text, 1)).toBe('CrumbTray');
    const db = parse(`sysml-beta\n${text}`);
    const choices = previewChoices(db);
    expect(choiceForElement(choices, db, 'Coil')?.id).toBe('package:Heating');
    expect(choiceForElement(choices, db, 'CrumbTray')?.id).toBe('package:ToasterViews');

    const standard = parse(standardSource);
    const standardChoices = previewChoices(standard);
    expect(choiceForElement(standardChoices, standard, 'Toaster')?.id).toBe('standard:iv');
    expect(choiceForElement(standardChoices, standard, 'ToastBread')?.id).toBe('standard:afv');
    expect(choiceForElement(standardChoices, standard, 'ToasterOperatingState')?.id).toBe('standard:stv');
  });

  it('draws a dashed placeholder for an unresolved type', async () => {
    const host = await render(source, 'preview-unresolved');
    try {
      expect(host.textContent ?? '').toContain('MissingTray');
      expect(host.textContent ?? '').toContain('«unresolved»');
      expect(host.textContent ?? '').toContain('asElementTable');
      expect(host.querySelectorAll('.sysml-unresolved').length).toBe(1);
      expect(host.querySelectorAll('.sysml-composition-diamond').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('draws one package when the preview asks for it', async () => {
    setPreviewScope({ kind: 'package', name: 'Heating' });
    const host = await render(exposeSource, 'preview-package');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('Coil');
      expect(text).toContain('Heating');
      expect(text).not.toContain('CrumbTray');
    } finally {
      host.remove();
    }
  });

  it('keeps the start dot of a flow and its arrow in a package or view scope', async () => {
    const text = `sysml-beta
package Kitchen {
  package Flows {
    action def Toast { first start; then action load; then action heat; then done; }
    use case def Brew { first start; then action pour; then done; }
    state def Mode { entry; then idle; state idle; state hot; }
  }
  package Other { part def Rack; }
  view flows { expose Flows::Toast; expose Flows::Brew; expose Flows::Mode; }
}`;
    const drawn = async (scope: PreviewScope) => {
      setPreviewScope(scope);
      const host = await render(text, 'preview-start-dots');
      try {
        return {
          dots: host.querySelectorAll('.sysml-dependency-dot').length,
          arrows: host.querySelectorAll('path[marker-end]').length,
        };
      } finally {
        host.remove();
      }
    };
    expect(await drawn({ kind: 'package', name: 'Flows' })).toEqual({ dots: 3, arrows: 6 });
    expect(await drawn({ kind: 'view', name: 'flows' })).toEqual({ dots: 3, arrows: 9 });
    expect(await drawn({ kind: 'package', name: 'Other' })).toEqual({ dots: 0, arrows: 0 });
  });

  it('keeps a dependency dot only when it is linked to a visible box', () => {
    const scoped = applyPreviewScope(
      [
        { id: 'Rack', kind: 'part', usage: false, packageName: 'Other' },
        { id: 'dependency:0', kind: 'dot', usage: false },
        { id: 'dependency:1', kind: 'dot', usage: false, packageName: 'Other' },
      ],
      [{ sources: ['Rack'], targets: ['dependency:0'] }],
      [{ name: 'Other' }],
      { kind: 'package', name: 'Other' },
      new Set(),
    );
    expect(scoped.boxes.map((box) => box.id)).toEqual(['Rack', 'dependency:0']);
  });

  it('leaves documentation compartments off until the docs directive or the preview option is on', async () => {
    const hidden = await render(documentationSource, 'preview-docs-off');
    try {
      const text = hidden.textContent ?? '';
      expect(text).toContain('Toaster');
      expect(text).not.toContain('How the toaster is described.');
      expect(text).not.toContain('A household appliance for toasting bread.');
    } finally {
      hidden.remove();
    }

    const directed = await render(documentationSource.replace('sysml-beta\n', 'sysml-beta\ndocs\n'), 'preview-docs-directive');
    try {
      const text = directed.textContent ?? '';
      expect(text).toContain('doc');
      expect(text).toContain('Manual');
      expect(text).toContain('How the toaster is described.');
      expect(text).toContain('A household appliance for toasting bread.');
      expect(text).toContain('Removable tray for crumbs.');
    } finally {
      directed.remove();
    }

    setPreviewDocumentation(true);
    const preview = await render(documentationSource, 'preview-docs-on');
    try {
      expect(preview.textContent ?? '').toContain('Removable tray for crumbs.');
    } finally {
      preview.remove();
    }
  });

  it('draws the standard views of the toaster model', async () => {
    setPreviewScope({ kind: 'standard', view: 'iv' });
    const interconnection = await render(standardSource, 'preview-iv');
    try {
      const text = interconnection.textContent ?? '';
      expect(text).toContain('Toaster');
      expect(text).toContain('HeatingElement');
      expect(text).toContain('PowerPort');
      expect(text).not.toContain('ToastBread');
      expect(text).not.toContain('ToasterOperatingState');
    } finally {
      interconnection.remove();
    }

    setPreviewScope({ kind: 'standard', view: 'afv' });
    const actionFlow = await render(standardSource, 'preview-afv');
    try {
      const text = actionFlow.textContent ?? '';
      expect(text).toContain('ToastBread');
      expect(text).toContain('lowerBread');
      expect(text).toContain('heatElements');
      expect(text).not.toContain('HeatingElement');
      expect(text).not.toContain('ToasterOperatingState');
    } finally {
      actionFlow.remove();
    }

    setPreviewScope({ kind: 'standard', view: 'stv' });
    const states = await render(standardSource, 'preview-stv');
    try {
      const text = states.textContent ?? '';
      expect(text).toContain('ToasterOperatingState');
      expect(text).toContain('toasting');
      expect(text).not.toContain('ToastBread');
      expect(text).not.toContain('HeatingElement');
    } finally {
      states.remove();
    }

    setPreviewScope({ kind: 'standard', view: 'sv' });
    const sequenceSource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/sequence.sysml'), 'utf8')}`;
    const sequenceDb = parse(sequenceSource);
    expect(previewChoices(sequenceDb).map((choice) => choice.id)).toContain('standard:sv');
    expect(choiceForElement(previewChoices(sequenceDb), sequenceDb, 'toasting')?.id).toBe('standard:sv');
    const sequence = await render(sequenceSource, 'preview-sv');
    try {
      const text = sequence.textContent ?? '';
      expect(text).toContain('lever : Lever');
      expect(text).toContain('start');
      expect(text).toContain('pressed');
      expect(sequence.querySelectorAll('.sysml-lifeline').length).toBeGreaterThan(0);
      expect(text).not.toContain('«part def»');
    } finally {
      sequence.remove();
    }

    setPreviewScope({ kind: 'standard', view: 'gev' });
    const geometrySource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/geometry.sysml'), 'utf8')}`;
    const geometryDb = parse(geometrySource);
    expect(previewChoices(geometryDb).map((choice) => choice.id)).toContain('standard:gev');
    expect(choiceForElement(previewChoices(geometryDb), geometryDb, 'tray')?.id).toBe('standard:gev');
    const geometry = await render(geometrySource, 'preview-gev');
    try {
      const text = geometry.textContent ?? '';
      expect(text).toContain('coordinate frame');
      expect(text).toContain('tray : Cuboid');
      expect(text).toContain('temperature = 180');
      expect(geometry.querySelectorAll('.sysml-shape').length).toBeGreaterThan(0);
      expect(text).not.toContain('«item def»');
    } finally {
      geometry.remove();
    }

    setPreviewScope({ kind: 'standard', view: 'grv' });
    const gridSource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/grid.sysml'), 'utf8')}`;
    const gridDb = parse(gridSource);
    expect(previewChoices(gridDb).map((choice) => choice.id)).toContain('standard:grv');
    const grid = await render(gridSource, 'preview-grv');
    try {
      const text = grid.textContent ?? '';
      expect(text).toContain('table');
      expect(text).toContain('relationship matrix');
      expect(text).toContain('heater : HeatingElement');
      expect(text).toContain('×');
      expect(text).not.toContain('«part def»');
    } finally {
      grid.remove();
    }

    setPreviewScope({ kind: 'standard', view: 'bv' });
    const browserSource = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/browser.sysml'), 'utf8')}`;
    const browserDb = parse(browserSource);
    expect(previewChoices(browserDb).map((choice) => choice.id)).toContain('standard:bv');
    expect(choiceForElement(previewChoices(browserDb), browserDb, 'structure')?.id).toBe('standard:bv');
    expect(choiceForElement(previewChoices(browserDb), browserDb, 'Toaster')?.id).toBe('standard:iv');
    const browser = await render(browserSource, 'preview-bv');
    try {
      const text = browser.textContent ?? '';
      expect(text).toContain('«part def» Toaster');
      expect(text).toContain('«part» element : HeatingElement');
      expect(text).toContain('«port» inlet : PowerPort');
      expect(browser.querySelectorAll('.sysml-browser-row').length).toBeGreaterThan(3);
      expect(text).not.toContain('«view def»');
    } finally {
      browser.remove();
    }

    setPreviewScope({ kind: 'standard', view: 'gv' });
    const general = await render(standardSource, 'preview-gv');
    try {
      const text = general.textContent ?? '';
      expect(text).toContain('Toaster');
      expect(text).toContain('ToastBread');
      expect(text).toContain('ToasterOperatingState');
      expect(text).not.toContain('lowerBread');
      expect(text).not.toContain('toasting');
    } finally {
      general.remove();
    }
  });

  it('covers advanced previewView helper branches and edge cases', () => {
    const text = [
      'package RootPkg {',
      '    package ChildPkg {',
      '        part def PDef;',
      '        item def IDef;',
      '        action def ADef;',
      '        action aAct;',
      '        state def SDef;',
      '        exhibit state sState {',
      '            state nested;',
      '        }',
      '        part pPart;',
      '        view def VDef;',
      '        view vView;',
      '        calc def CDef;',
      '        calc cCalc;',
      '    }',
      '    package GrandchildPkg {',
      '    }',
      '    view def MyView;',
      '    view myView : MyView {',
      '        expose ChildPkg::*;',
      '    }',
      '    port def MyPort;',
      '    interface def MyIF;',
      '    connection def MyConn;',
      '    requirement def MyReq;',
      '}',
    ].join('\n');
    const db = parse(`sysml-beta\n${text}`);
    const members = viewMemberIds(db, 'myView');
    expect(members.has('myView')).toBe(true);
    expect(members.has('ChildPkg')).toBe(true);
    expect(members.has('PDef')).toBe(true);
    expect(members.has('IDef')).toBe(true);
    expect(members.has('ADef')).toBe(true);
    expect(members.has('aAct')).toBe(true);
    expect(members.has('SDef')).toBe(true);
    expect(members.has('sState')).toBe(true);
    expect(members.has('pPart')).toBe(true);
    expect(members.has('VDef')).toBe(true);
    expect(members.has('vView')).toBe(true);
    expect(members.has('cCalc')).toBe(true);

    const choices = previewChoices(db);
    expect(choiceForElement([], db, 'NonExistent')).toBeUndefined();
    expect(choiceForElement(choices, db, 'RootPkg')?.id).toBe('package:RootPkg');
    expect(choiceForElement(choices, db, 'MyPort')?.id).toBe('package:RootPkg');

    const topLevelDb = parse(`sysml-beta
part def TopPart;
port def TopPort;
interface def TopIF;
connection def TopConn;
requirement def TopReq;
view def TopElemView;
view topElemUsage : TopElemView {
  render asElementTable;
}
view def TopTreeView;
view topTreeUsage : TopTreeView {
  render asTree;
}
`);
    const topChoices = previewChoices(topLevelDb);
    expect(choiceForElement(topChoices, topLevelDb, 'TopPort')?.id).toBe('standard:iv');
    expect(choiceForElement(topChoices, topLevelDb, 'TopIF')?.id).toBe('standard:iv');
    expect(choiceForElement(topChoices, topLevelDb, 'TopConn')?.id).toBe('standard:iv');
    expect(choiceForElement(topChoices, topLevelDb, 'TopReq')?.id).toBe('standard:gv');
    expect(choiceForElement(topChoices, topLevelDb, 'topElemUsage')?.id).toBe('view:TopElemView');

    const standardOnlyChoices = topChoices.filter((c) => c.scope.kind === 'standard');
    expect(choiceForElement(standardOnlyChoices, topLevelDb, 'topElemUsage')?.id).toBe('standard:grv');
    expect(choiceForElement(standardOnlyChoices, topLevelDb, 'topTreeUsage')?.id).toBe('standard:bv');

    // Test boxInScope with various kinds (note, dot, unresolved, nested ids)
    const scoped = applyPreviewScope(
      [
        { id: 'note1', kind: 'note', usage: false },
        { id: 'dot1', kind: 'dot', usage: false },
        { id: 'unres1', kind: 'unresolved', usage: false, unresolved: true },
        { id: 'parent/child', kind: 'part', usage: true, packageName: 'ChildPkg' },
        { id: 'parent', kind: 'part', usage: false, packageName: 'ChildPkg' },
      ],
      [{ sources: ['pkg:ChildPkg'], targets: ['parent'] }],
      [
        { name: 'RootPkg' },
        { name: 'ChildPkg', parent: 'RootPkg' },
      ],
      { kind: 'package', name: 'RootPkg' },
      new Set(['parent']),
    );
    expect(scoped.boxes.length).toBeGreaterThan(0);
    expect(scoped.edges.length).toBe(1);

    // Test view scope keeping package names from members
    const viewScoped = applyPreviewScope(
      [{ id: 'pPart', kind: 'part', usage: true, packageName: 'ChildPkg' }],
      [],
      [
        { name: 'RootPkg' },
        { name: 'ChildPkg', parent: 'RootPkg' },
      ],
      { kind: 'view', name: 'myView' },
      new Set(['ChildPkg', 'pPart']),
    );
    expect(viewScoped.packages.some((pkg) => pkg.name === 'ChildPkg')).toBe(true);

    // Test standard scope with action/state roots in gv and other views
    const stdScoped = applyPreviewScope(
      [
        { id: 'action1/sub', kind: 'action', usage: true },
        { id: 'action1', kind: 'action', usage: false },
        { id: 'part1/port1', kind: 'port', usage: true },
        { id: 'part1', kind: 'part', usage: false },
      ],
      [],
      [],
      { kind: 'standard', view: 'gv' },
      new Set(),
    );
    expect(stdScoped.boxes.some((b) => b.id === 'action1')).toBe(true);
    expect(stdScoped.boxes.some((b) => b.id === 'action1/sub')).toBe(false);

    const ivScoped = applyPreviewScope(
      [
        { id: 'part1/port1', kind: 'port', usage: true },
        { id: 'part1', kind: 'part', usage: false },
      ],
      [],
      [],
      { kind: 'standard', view: 'iv' },
      new Set(),
    );
    expect(ivScoped.boxes.some((b) => b.id === 'part1/port1')).toBe(true);

    // Test enclosingElement with quoted name, inside-block line, and out-of-bounds line
    const quotedSource = [
      "package 'Custom Outer' {",
      '    // empty comment line',
      "    part def 'Custom Inner';",
      '}',
    ].join('\n');
    expect(enclosingElement(quotedSource, 0)).toBe('Custom Outer');
    expect(enclosingElement(quotedSource, 1)).toBe('Custom Outer');
    expect(enclosingElement(quotedSource, 2)).toBe('Custom Inner');
    expect(enclosingElement(quotedSource, 999)).toBe('Custom Inner');
  });
});
