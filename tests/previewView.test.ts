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
    expect(choices.map((choice) => choice.id)).toEqual(['all', 'standard:gv', 'standard:iv', 'view:TableView', 'view:parts']);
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
});
