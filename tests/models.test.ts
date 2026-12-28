/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

function model(name: string): string {
  return `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models', name), 'utf8')}`;
}

async function render(source: string, id: string): Promise<SVGSVGElement> {
  const db = new SysmlDB();
  parseSysml(source, db);
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = id;
  document.body.append(host);
  await renderer.draw(source, host.id, '11.0.0', { db } as never);
  return host;
}

describe('reference models', () => {
  it('renders the action-flow model', async () => {
    const source = model('action-flow.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    const toast = db.getActionDefs().find((definition) => definition.name === 'ToastBread');
    expect(toast?.actions).toEqual(['lowerBread', 'heatElements', 'monitorTime', 'raiseToast']);
    expect(toast?.successions).toHaveLength(3);
    expect(db.getActionDefs().map((definition) => definition.name)).toEqual(['ToastBread', 'CleanToaster']);
    const host = await render(source, 'model-actions');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«action def»');
      expect(text).toContain('«action»');
      expect(text).toContain('«item def»');
      expect(text).toContain('raiseToast');
      expect(host.querySelectorAll('.sysml-edge-succession').length).toBe(5);
    } finally {
      host.remove();
    }
  });

  it('renders the state-transition model', async () => {
    const source = model('state-transition.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getStateDefs()).toEqual([
      {
        name: 'ToasterOperatingState',
        packageName: 'ToasterBehavior',
        entry: 'powerOn',
        do: 'toast',
        exit: 'powerOff',
        states: [{ name: 'off' }, { name: 'lowering' }, { name: 'toasting' }, { name: 'raising' }],
        transitions: [
          { source: 'off', target: 'lowering', trigger: 'StartSignal', guard: 'temp <= 250.0' },
          { source: 'lowering', target: 'toasting' },
          { source: 'toasting', target: 'raising', trigger: 'StopSignal' },
          { source: 'raising', target: 'off' },
        ],
      },
    ]);
    const host = await render(source, 'model-states');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«state def»');
      expect(text).toContain('«state»');
      expect(text).toContain('powerOn');
      expect(text).toContain('toast');
      expect(text).toContain('powerOff');
      expect(text).toContain('StartSignal [temp <= 250.0]');
      expect(text).toContain('StopSignal');
      expect(host.querySelectorAll('.sysml-edge-transition').length).toBe(4);
    } finally {
      host.remove();
    }
  });

  it('renders nested states', async () => {
    const source = model('state-nested.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getExhibits()).toEqual([{ source: 'Toaster', target: 'ToasterOperatingState', packageName: 'ToasterBehavior' }]);
    expect(db.getStateDefs()).toEqual([
      {
        name: 'ToasterOperatingState',
        packageName: 'ToasterBehavior',
        states: [
          { name: 'off' },
          {
            name: 'heating',
            parallel: true,
            entry: 'heatOn',
            do: 'toast',
            exit: 'heatOff',
            states: [{ name: 'warming' }, { name: 'hot' }, { name: 'browning', exhibit: true }],
            transitions: [{ source: 'warming', target: 'hot', trigger: 'Done', guard: 'crumb <= 1', effect: 'finish' }],
          },
        ],
        transitions: [{ source: 'off', target: 'heating' }],
      },
    ]);
    const host = await render(source, 'model-nested-states');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«parallel»');
      expect(text).toContain('«exhibit-state»');
      expect(text).toContain('«exhibit»');
      expect(text).toContain('heatOn');
      expect(text).toContain('Done [crumb <= 1] / finish');
      expect(host.querySelector('.sysml-ref')).toBeNull();
      expect(host.querySelectorAll('.sysml-edge-exhibit').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-transition').length).toBe(2);
    } finally {
      host.remove();
    }
  });

  it('renders the definition-constructs model', async () => {
    const source = model('definition-constructs.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.kind)).toEqual([
      'item',
      'calc',
      'analysis',
      'requirement',
      'allocation',
      'metadata',
    ]);
    const host = await render(source, 'model-constructs');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«calc def»');
      expect(text).toContain('«requirement def»');
      expect(text).toContain('«requirement»');
      expect(text).toContain('«allocation def»');
      expect(text).toContain('«metadata def»');
      expect(text).toContain('«analysis def»');
    } finally {
      host.remove();
    }
  });

  it('renders the constraint model', async () => {
    const source = model('constraint.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs()).toEqual([
      {
        kind: 'constraint',
        name: 'WithinLimit',
        packageName: 'ToasterLimits',
        attributes: [],
        parameters: [
          { direction: 'in', name: 'actual', typeName: 'Real' },
          { direction: 'in', name: 'limit', typeName: 'Real' },
        ],
        objectives: [],
        actors: [],
        verifies: [],
        includes: [],
        filters: [],
        renderings: [],
        stakeholders: [],
        calcs: [],
        requirements: [],
        constraints: [],
        result: 'actual <= limit',
      },
      {
        kind: 'constraint',
        name: 'TemperatureLimit',
        packageName: 'ToasterLimits',
        specializes: ['WithinLimit'],
        attributes: [],
        parameters: [{ direction: 'in', name: 'temp', typeName: 'Real' }],
        objectives: [],
        actors: [],
        verifies: [],
        includes: [],
        filters: [],
        renderings: [],
        stakeholders: [],
        calcs: [],
        requirements: [],
        constraints: [],
        result: 'temp <= 250.0',
        doc: 'Keep the heating element below the limit.',
      },
    ]);
    const host = await render(source, 'model-constraints');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«constraint def»');
      expect(text).toContain('actual <= limit');
      expect(text).toContain('temp <= 250.0');
      expect(text).not.toContain('Keep the heating element below the limit.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the case model', async () => {
    const source = model('case.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs()).toEqual([
      {
        kind: 'case',
        name: 'ToastSlice',
        packageName: 'ToasterCases',
        attributes: [],
        parameters: [],
        objectives: ['evenBrownness'],
        actors: ['user : User'],
        verifies: [],
        includes: [],
        filters: [],
        renderings: [],
        stakeholders: [],
        calcs: [],
        requirements: [],
        constraints: [],
        subject: { name: 'toaster', typeName: 'Toaster' },
        doc: 'Brown one slice for the user.',
      },
    ]);
    const host = await render(source, 'model-cases');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«case def»');
      expect(text).toContain('user : User');
      expect(text).toContain('evenBrownness');
      expect(text).toContain('toaster : Toaster');
      expect(text).not.toContain('Brown one slice for the user.');
    } finally {
      host.remove();
    }
  });

  it('renders the verification model', async () => {
    const source = model('verification.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().find((definition) => definition.kind === 'verification')).toEqual({
      kind: 'verification',
      name: 'HeatTest',
      packageName: 'ToasterChecks',
      attributes: [],
      parameters: [],
      objectives: ['withinLimit'],
      actors: ['technician : User'],
      verifies: ['SafetyRequirements'],
      includes: [],
      filters: [],
      renderings: [],
      stakeholders: [],
      calcs: [],
      requirements: [],
      constraints: [],
      subject: { name: 'toaster', typeName: 'Toaster' },
      doc: 'Confirm the element stays within the limit.',
    });
    const host = await render(source, 'model-verification');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«verification def»');
      expect(text).toContain('«requirement def»');
      expect(text).toContain('technician : User');
      expect(text).toContain('withinLimit');
      expect(text).toContain('SafetyRequirements');
      expect(text).toContain('«verify»');
      expect(text).not.toContain('Confirm the element stays within the limit.');
      expect(host.querySelectorAll('.sysml-edge-verify').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the use-case model', async () => {
    const source = model('use-case.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs()).toEqual([
      {
        kind: 'use case',
        name: 'MakeToast',
        packageName: 'ToasterUses',
        attributes: [],
        parameters: [],
        objectives: ['browned'],
        actors: ['user : User'],
        verifies: [],
        includes: ['InsertBread'],
        filters: [],
        renderings: [],
        stakeholders: [],
        calcs: [],
        requirements: [],
        constraints: [],
        subject: { name: 'toaster', typeName: 'Toaster' },
        doc: 'The user browns a slice.',
      },
      {
        kind: 'use case',
        name: 'InsertBread',
        packageName: 'ToasterUses',
        attributes: [],
        parameters: [],
        objectives: [],
        actors: [],
        verifies: [],
        includes: [],
        filters: [],
        renderings: [],
        stakeholders: [],
        calcs: [],
        requirements: [],
        constraints: [],
      },
    ]);
    const host = await render(source, 'model-use-cases');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«use case def»');
      expect(text).toContain('user : User');
      expect(text).toContain('browned');
      expect(text).toContain('InsertBread');
      expect(text).toContain('«include»');
      expect(text).not.toContain('The user browns a slice.');
      expect(host.querySelectorAll('.sysml-edge-include').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the view model', async () => {
    const source = model('view.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    const structure = db.getConstructDefs().find((definition) => definition.name === 'ToasterStructure');
    expect(structure).toMatchObject({
      kind: 'view',
      packageName: 'ToasterViews',
      specializes: ['GeneralView'],
      renderings: ['asTree'],
      doc: 'Structure of the toaster.',
    });
    expect(structure?.filters).toEqual([expect.stringContaining('PartUsage')]);
    const host = await render(source, 'model-views');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«view def»');
      expect(text).toContain('PartUsage');
      expect(text).toContain('asTree');
      expect(text).not.toContain('Structure of the toaster.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders construct usages', async () => {
    const source = model('construct-usage.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructUsages()).toEqual([
      { kind: 'item', name: 'crumb', typeName: 'Crumb', packageName: 'ToasterBehavior' },
      { kind: 'occurrence', name: 'cycle', typeName: 'HeatingCycle', packageName: 'ToasterBehavior' },
      { kind: 'individual', name: 'unit', typeName: 'ThisToaster', packageName: 'ToasterBehavior' },
      { kind: 'flow', name: 'elementHeat', typeName: 'HeatFlow', packageName: 'ToasterBehavior' },
      { kind: 'rendering', name: 'tree', typeName: 'AsTree', packageName: 'ToasterBehavior' },
      { kind: 'calc', name: 'bake', typeName: 'ToastTime', packageName: 'ToasterBehavior' },
      { kind: 'constraint', name: 'limit', typeName: 'TempLimit', packageName: 'ToasterBehavior' },
      { kind: 'concern', name: 'hot', typeName: 'Overheat', packageName: 'ToasterBehavior' },
      { kind: 'case', name: 'brown', typeName: 'Browning', packageName: 'ToasterBehavior' },
      { kind: 'analysis', name: 'study', typeName: 'HeatStudy', packageName: 'ToasterBehavior' },
      { kind: 'verification', name: 'check', typeName: 'TempCheck', packageName: 'ToasterBehavior' },
      { kind: 'use case', name: 'make', typeName: 'MakeToast', packageName: 'ToasterBehavior' },
      { kind: 'viewpoint', name: 'safety', typeName: 'SafetyViewpoint', packageName: 'ToasterBehavior' },
    ]);
    const host = await render(source, 'model-construct-usage');
    try {
      const text = host.textContent ?? '';
      for (const keyword of ['item', 'occurrence', 'individual', 'flow', 'rendering', 'calc', 'constraint', 'concern', 'case', 'analysis', 'verification', 'use case', 'viewpoint']) {
        expect(text).toContain(`«${keyword} def»`);
        expect(text).toContain(`«${keyword}»`);
      }
      const frames = [...host.querySelectorAll('.sysml-block-frame')];
      const rounded = frames.filter((frame) => frame.getAttribute('rx') === '16');
      const square = frames.filter((frame) => frame.getAttribute('rx') === '0');
      expect(rounded.length).toBe(13);
      expect(square.length).toBe(13);
    } finally {
      host.remove();
    }
  });

  it('renders the metadata-feature model', async () => {
    const source = model('metadata-feature.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().find((definition) => definition.name === 'Safety')).toMatchObject({ kind: 'metadata' });
    expect(db.getMetadataFeatures()).toEqual([
      { decl: 'hazard : Safety', values: ['severity = "high"'], about: ['CrumbTray'], packageName: 'ToasterViews' },
      { decl: 'Safety', values: [], about: ['HeatingElement'], packageName: 'ToasterViews' },
    ]);
    const host = await render(source, 'model-metadata-feature');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«metadata def»');
      expect(text).toContain('«metadata»');
      expect(text).toContain('hazard : Safety');
      expect(text).toContain('severity = "high"');
      expect(text).toContain('Safety');
      expect(host.querySelectorAll('.sysml-note').length).toBe(2);
      const annotations = [...host.querySelectorAll('.sysml-edge-annotation')];
      expect(annotations.length).toBe(2);
      expect(annotations.every((edge) => !edge.getAttribute('marker-end'))).toBe(true);
    } finally {
      host.remove();
    }
  });

  it('renders the expose model', async () => {
    const source = model('expose.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.name)).toEqual(['ToasterStructure']);
    expect(db.getExposes()).toEqual([
      { view: 'assembly', viewType: 'ToasterStructure', target: 'CrumbTray', path: 'CrumbTray', kind: 'member', packageName: 'ToasterViews' },
      { view: 'assembly', viewType: 'ToasterStructure', target: 'Heating', path: 'Heating::*', kind: 'toplevel', packageName: 'ToasterViews' },
      { view: 'assembly', viewType: 'ToasterStructure', target: 'Slot', path: 'Slot::**', kind: 'recursive', packageName: 'ToasterViews' },
    ]);
    const host = await render(source, 'model-expose');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«view def»');
      expect(text).toContain('«view»');
      expect(text).toContain('assembly : ToasterStructure');
      expect(text).toContain('CrumbTray');
      expect(text).toContain('Heating::*');
      expect(text).toContain('Slot::**');
      expect(text).toContain('«expose»');
      expect(text).toContain('«expose»*');
      expect(text).toContain('«expose»**');
      expect(host.querySelectorAll('.sysml-edge-expose').length).toBe(3);
    } finally {
      host.remove();
    }
  });

  it('renders the viewpoint model', async () => {
    const source = model('viewpoint.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().find((definition) => definition.name === 'SafetyViewpoint')).toEqual({
      kind: 'viewpoint',
      name: 'SafetyViewpoint',
      packageName: 'ToasterViews',
      specializes: ['GeneralViewpoint'],
      attributes: [],
      parameters: [],
      objectives: [],
      actors: [],
      verifies: [],
      includes: [],
      filters: [],
      renderings: [],
      stakeholders: ['engineer : User'],
      calcs: [],
      requirements: [],
      constraints: [{ kind: 'require', text: 'toaster :: maxTemp <= 250.0' }],
      subject: { name: 'toaster', typeName: 'Toaster' },
      doc: 'Who cares that the element stays cool.',
    });
    const host = await render(source, 'model-viewpoints');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«viewpoint def»');
      expect(text).toContain('engineer : User');
      expect(text).toContain('toaster : Toaster');
      expect(text).toContain('toaster :: maxTemp <= 250.0');
      expect(text).not.toContain('Who cares that the element stays cool.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the rendering model', async () => {
    const source = model('rendering.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.name)).toEqual(['TreeRendering', 'AsTree']);
    expect(db.getConstructDefs()[0]).toMatchObject({
      kind: 'rendering',
      packageName: 'ToasterViews',
      attributes: [{ name: 'style', typeName: 'String' }],
      doc: 'Draw the toaster structure as a tree.',
    });
    expect(db.getConstructDefs()[1]).toMatchObject({ kind: 'rendering', specializes: ['TreeRendering'] });
    const host = await render(source, 'model-renderings');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«rendering def»');
      expect(text).toContain('style : String');
      expect(text).not.toContain('Draw the toaster structure as a tree.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the concern model', async () => {
    const source = model('concern.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().find((definition) => definition.name === 'SafetyConcern')).toMatchObject({
      kind: 'concern',
      packageName: 'ToasterViews',
      specializes: ['GeneralConcern'],
      subject: { name: 'toaster', typeName: 'Toaster' },
      stakeholders: ['engineer : User'],
      constraints: [{ kind: 'require', text: 'toaster :: maxTemp <= 250.0' }],
      doc: 'The element must stay cool to the touch.',
    });
    const host = await render(source, 'model-concerns');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«concern def»');
      expect(text).toContain('engineer : User');
      expect(text).toContain('toaster : Toaster');
      expect(text).toContain('toaster :: maxTemp <= 250.0');
      expect(text).not.toContain('The element must stay cool to the touch.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the occurrence model', async () => {
    const source = model('occurrence.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.name)).toEqual(['HeatingCycle', 'QuickCycle']);
    expect(db.getConstructDefs()[0]).toMatchObject({
      kind: 'occurrence',
      packageName: 'ToasterBehavior',
      attributes: [{ name: 'duration', typeName: 'Real' }],
      doc: 'One heating of the elements.',
    });
    expect(db.getConstructDefs()[1]).toMatchObject({ kind: 'occurrence', specializes: ['HeatingCycle'] });
    const host = await render(source, 'model-occurrences');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«occurrence def»');
      expect(text).toContain('duration : Real');
      expect(text).not.toContain('One heating of the elements.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the flow model', async () => {
    const source = model('flow.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.name)).toEqual(['HeatFlow', 'ElementHeat']);
    expect(db.getConstructDefs()[0]).toMatchObject({
      kind: 'flow',
      packageName: 'ToasterBehavior',
      attributes: [{ name: 'rate', typeName: 'Real' }],
      doc: 'Heat moving into the bread.',
    });
    expect(db.getConstructDefs()[1]).toMatchObject({ kind: 'flow', specializes: ['HeatFlow'] });
    const host = await render(source, 'model-flows');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«flow def»');
      expect(text).toContain('rate : Real');
      expect(text).not.toContain('Heat moving into the bread.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the individual model', async () => {
    const source = model('individual.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.name)).toEqual(['ThisToaster', 'BenchUnit']);
    expect(db.getConstructDefs()[0]).toMatchObject({
      kind: 'individual',
      packageName: 'ToasterBehavior',
      attributes: [{ name: 'serial', typeName: 'String' }],
      doc: 'The toaster on the bench.',
    });
    expect(db.getConstructDefs()[1]).toMatchObject({ kind: 'individual', specializes: ['ThisToaster'] });
    const host = await render(source, 'model-individuals');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«individual def»');
      expect(text).toContain('serial : String');
      expect(text).not.toContain('The toaster on the bench.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the attribute model', async () => {
    const source = model('attribute.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.name)).toEqual(['Temperature', 'ElementTemperature']);
    expect(db.getConstructDefs()[0]).toMatchObject({
      kind: 'attribute',
      packageName: 'ToasterBehavior',
      attributes: [{ name: 'value', typeName: 'Real' }],
      doc: 'A temperature of the heating element.',
    });
    expect(db.getConstructDefs()[1]).toMatchObject({ kind: 'attribute', specializes: ['Temperature'] });
    const host = await render(source, 'model-attributes');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«attribute def»');
      expect(text).toContain('value : Real');
      expect(text).not.toContain('A temperature of the heating element.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the extended-definition model', async () => {
    const source = model('extended.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.name)).toEqual(['Hazard', 'Overheat']);
    expect(db.getConstructDefs()[0]).toMatchObject({
      kind: 'extended',
      keyword: '#Safety',
      packageName: 'ToasterViews',
      attributes: [{ name: 'severity', typeName: 'String' }],
      doc: 'A hazard of the heating element.',
    });
    expect(db.getConstructDefs()[1]).toMatchObject({ kind: 'extended', keyword: '#Safety', specializes: ['Hazard'] });
    const host = await render(source, 'model-extended');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«#Safety def»');
      expect(text).toContain('severity : String');
      expect(text).not.toContain('A hazard of the heating element.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the dependency model', async () => {
    const source = model('dependency.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getDependencies()).toEqual([
      {
        name: 'Heating',
        clients: ['CrumbTray'],
        suppliers: ['Hazard'],
        packageName: 'ToasterViews',
      },
    ]);
    const host = await render(source, 'model-dependency');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«part def»');
      expect(text).toContain('«#Safety def»');
      expect(text).toContain('Heating');
      expect(text).not.toContain('A hazard of the heating element.');
      expect(host.querySelectorAll('.sysml-edge-dependency').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-dependency[marker-end]').length).toBe(1);
      expect(host.querySelectorAll('.sysml-dependency-dot').length).toBe(0);
    } finally {
      host.remove();
    }
  });

  it('renders the comment model', async () => {
    const source = model('comment.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getComments()).toEqual([
      {
        name: 'HeatingNote',
        body: 'The tray catches crumbs.',
        about: ['CrumbTray'],
        keyword: true,
        packageName: 'ToasterViews',
      },
    ]);
    const host = await render(source, 'model-comment');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«comment»');
      expect(text).toContain('HeatingNote');
      expect(text).toContain('The tray catches crumbs.');
      expect(host.querySelectorAll('.sysml-note').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-annotation').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-annotation[marker-end]').length).toBe(0);
    } finally {
      host.remove();
    }
  });

  it('renders the textual-representation model', async () => {
    const source = model('representation.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getRepresentations()).toEqual([
      {
        name: 'Cleaning',
        language: 'text/plain',
        body: 'Empty the tray after each use.',
        owner: 'CrumbTray',
        packageName: 'ToasterViews',
      },
    ]);
    const host = await render(source, 'model-representation');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«rep»');
      expect(text).toContain('Cleaning');
      expect(text).toContain('language = "text/plain"');
      expect(text).toContain('Empty the tray after each use.');
      expect(host.querySelectorAll('.sysml-note').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-annotation').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-annotation[marker-end]').length).toBe(0);
    } finally {
      host.remove();
    }
  });

  it('renders the occurrence portion model', async () => {
    const source = model('portion.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs()[0]).toMatchObject({
      kind: 'occurrence',
      name: 'HeatingCycle',
      packageName: 'ToasterBehavior',
      members: [
        {
          kind: 'timeslice',
          name: 'warming',
          members: [{ kind: 'snapshot', name: 'start', members: [] }],
        },
        { kind: 'timeslice', name: 'browning', members: [] },
        { kind: 'snapshot', name: 'peak', members: [] },
        { kind: 'event', name: 'started', members: [] },
      ],
    });
    const host = await render(source, 'model-portion');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«occurrence def»');
      expect(text).toContain('«timeslice»');
      expect(text).toContain('«snapshot»');
      expect(text).toContain('«event occurrence»');
      expect(text).toContain('«event»');
      expect(text).toContain('warming');
      expect(text).toContain('started');
      expect(host.querySelectorAll('.sysml-portion-mark').length).toBe(4);
      expect(host.querySelectorAll('.sysml-edge-event').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the allocation model', async () => {
    const source = model('allocation.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getAllocations()).toEqual([
      {
        name: 'powerAlloc',
        source: 'ToastBread',
        target: 'HeatingElement',
        packageName: 'ToasterBehavior',
      },
    ]);
    const host = await render(source, 'model-allocation');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«allocation»');
      expect(text).toContain('«allocate»');
      expect(text).toContain('powerAlloc');
      expect(text).toContain('«action def»');
      expect(text).toContain('«part def»');
      expect(host.querySelectorAll('.sysml-edge-allocate').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-allocate[marker-end]').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders the action-control model', async () => {
    const source = model('action-control.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    const toast = db.getActionDefs().find((definition) => definition.name === 'ToastBread');
    expect(toast?.actions).toEqual(['lower']);
    expect(toast?.successions).toEqual([
      { source: 'lower', target: 'split' },
      { source: 'lower', target: 'watch' },
    ]);
    expect(toast?.controls).toEqual([
      { kind: 'fork', name: 'split' },
      { kind: 'decide', name: 'hot' },
      { kind: 'merge', name: 'done' },
      { kind: 'join', name: 'paths' },
      { kind: 'send', name: 'send', text: 'crumb to basket' },
      { kind: 'accept', name: 'accept', text: 'StartSignal' },
      { kind: 'assign', name: 'assign', text: 'temp := 0' },
      { kind: 'terminate', name: 'terminate' },
      {
        kind: 'if',
        name: 'if',
        sections: [
          { caption: 'if condition', lines: ['temp <= 250.0'] },
          { caption: 'then body', lines: ['action hold'] },
          { caption: 'else body', lines: ['action pop'] },
        ],
      },
      {
        kind: 'while',
        name: 'while',
        sections: [
          { caption: 'while condition', lines: ['temp <= 250.0'] },
          { caption: 'loop body', lines: ['action hold'] },
        ],
      },
      {
        kind: 'for',
        name: 'for',
        sections: [
          { caption: 'for iterator', lines: ['crumb in tray'] },
          { caption: 'loop body', lines: ['action clear'] },
        ],
      },
      {
        kind: 'while',
        name: 'watch',
        sections: [
          { caption: 'loop body', lines: ['assign level := level + 1'] },
          { caption: 'until condition', lines: ['level >= 3'] },
        ],
      },
    ]);
    const host = await render(source, 'model-action-control');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«send action»');
      expect(text).toContain('crumb to basket');
      expect(text).toContain('«accept action»');
      expect(text).toContain('StartSignal');
      expect(text).toContain('«assign»');
      expect(text).toContain('temp := 0');
      expect(text).toContain('«if»');
      expect(text).toContain('temp <= 250.0');
      expect(text).toContain('then body');
      expect(text).toContain('else body');
      expect(text).toContain('«loop»');
      expect(text).toContain('crumb in tray');
      expect(host.querySelectorAll('.sysml-control-fork').length).toBe(1);
      expect(host.querySelectorAll('.sysml-control-join').length).toBe(1);
      expect(host.querySelectorAll('.sysml-control-decide').length).toBe(1);
      expect(host.querySelectorAll('.sysml-control-merge').length).toBe(1);
      expect(host.querySelectorAll('.sysml-control-terminate').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-succession').length).toBeGreaterThan(0);
    } finally {
      host.remove();
    }
  });

  it('renders perform-action swimlanes', async () => {
    const source = model('swimlanes.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getPerforms()).toEqual([
      { performer: 'Lever', performed: 'ToastBread.lowerBread', name: 'lowerBread', packageName: 'ToasterBehavior' },
      { performer: 'Lever', performed: 'ToastBread.raiseToast', name: 'raiseToast', packageName: 'ToasterBehavior' },
      { performer: 'HeatingElement', performed: 'ToastBread.heatElements', name: 'heatElements', packageName: 'ToasterBehavior' },
    ]);
    const host = await render(source, 'model-swimlanes');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«action def»');
      expect(text).toContain('lowerBread');
      expect(text).toContain('heatElements');
      expect(text).toContain('raiseToast');
      expect(text).toContain('Lever');
      expect(text).toContain('HeatingElement');
      expect(host.querySelectorAll('.sysml-swimlane').length).toBe(2);
      expect(host.querySelectorAll('.sysml-edge-succession').length).toBe(2);
    } finally {
      host.remove();
    }
  });

  it('renders an action usage as an action flow', async () => {
    const source = model('action-usage.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getActionUsages().filter((usage) => !usage.owner).map((usage) => usage.name)).toEqual(['toastCycle']);
    expect(db.getActionUsages().find((usage) => usage.name === 'toastCycle')?.actions).toEqual([
      'lowerBread',
      'heatElements',
      'raiseToast',
    ]);
    expect(db.getActionUsages().find((usage) => usage.name === 'toastCycle')?.successions).toEqual([
      { source: 'lowerBread', target: 'heatElements' },
      { source: 'heatElements', target: 'raiseToast' },
    ]);
    expect(db.getFlowEdges()).toEqual([
      {
        kind: 'succession',
        payload: 'Crumb',
        source: 'lowerBread.crumb',
        target: 'heatElements.crumb',
        packageName: 'ToasterBehavior',
        owner: 'toastCycle',
      },
    ]);
    const host = await render(source, 'model-action-usage');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«action»');
      expect(text).toContain('toastCycle');
      expect(text).toContain('lowerBread');
      expect(text).toContain('heatElements');
      expect(text).toContain('raiseToast');
      expect(text).toContain('«succession flow»');
      expect(text).not.toContain('«unresolved»');
      expect(host.querySelectorAll('.sysml-swimlane').length).toBe(2);
      expect(host.querySelectorAll('.sysml-edge-succession').length).toBe(2);
      expect(host.querySelectorAll('.sysml-edge-succession-flow').length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('renders an exhibit-state usage and its transitions', async () => {
    const source = model('exhibit-state.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getExhibits()).toEqual([{ source: 'Toaster', target: 'toastingCycle', packageName: 'ToasterBehavior' }]);
    expect(db.getStateUsages()).toEqual([
      {
        name: 'toastingCycle',
        packageName: 'ToasterBehavior',
        usage: true,
        exhibit: true,
        entry: 'powerOn',
        states: [{ name: 'off' }, { name: 'toasting' }],
        transitions: [
          { source: 'off', target: 'toasting', trigger: 'StartSignal' },
          { source: 'toasting', target: 'off' },
        ],
      },
    ]);
    const host = await render(source, 'model-exhibit-state');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«exhibit-state»');
      expect(text).toContain('toastingCycle');
      expect(text).toContain('off');
      expect(text).toContain('toasting');
      expect(text).toContain('powerOn');
      expect(text).toContain('«exhibit»');
      expect(text).not.toContain('«unresolved»');
      expect(host.querySelectorAll('.sysml-edge-exhibit').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-transition').length).toBe(2);
      const stateY = (name: string): number => {
        const block = [...host.querySelectorAll('g.sysml-block')].find(
          (node) => node.textContent?.includes('«state»') && node.textContent?.includes(name),
        );
        const match = /translate\([^,]+,([^)]+)\)/.exec(block?.getAttribute('transform') ?? '');
        return Number(match?.[1]);
      };
      expect(stateY('off')).toBeLessThan(stateY('toasting'));
    } finally {
      host.remove();
    }
  });

  it('renders analysis, verification, and use-case usage bodies', async () => {
    const source = model('case-usage.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructUsages()).toEqual([
      {
        kind: 'use case',
        name: 'makeToast',
        packageName: 'ToasterCases',
        doc: 'The user browns a slice.',
        subject: { name: 'toaster', typeName: 'Toaster' },
        actors: ['user : User'],
        objectives: ['browned'],
        includes: ['InsertBread'],
        actions: ['lowerBread', 'raiseToast'],
        successions: [{ source: 'lowerBread', target: 'raiseToast' }],
      },
      {
        kind: 'analysis',
        name: 'heatStudy',
        packageName: 'ToasterCases',
        subject: { name: 'toaster', typeName: 'Toaster' },
        actors: ['bench : User'],
        objectives: ['heatDistribution'],
        calcs: ['power : PowerConsumption'],
        actions: ['measureTemp', 'recordHeat'],
        successions: [{ source: 'measureTemp', target: 'recordHeat' }],
      },
      {
        kind: 'verification',
        name: 'heatTest',
        packageName: 'ToasterCases',
        subject: { name: 'toaster', typeName: 'Toaster' },
        actors: ['technician : User'],
        objectives: ['withinLimit'],
        verifies: ['SafetyRequirements'],
        actions: ['probeElement', 'compareLimit'],
        successions: [{ source: 'probeElement', target: 'compareLimit' }],
      },
    ]);
    const host = await render(source, 'model-case-usage');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«use case»');
      expect(text).toContain('«analysis»');
      expect(text).toContain('«verification»');
      expect(text).toContain('makeToast');
      expect(text).toContain('toaster : Toaster');
      expect(text).toContain('user : User');
      expect(text).toContain('lowerBread');
      expect(text).toContain('power : PowerConsumption');
      expect(text).toContain('withinLimit');
      expect(text).toContain('«include»');
      expect(text).toContain('«verify»');
      expect(text).not.toContain('The user browns a slice.');
      expect(text).not.toContain('«unresolved»');
      expect(host.querySelectorAll('.sysml-edge-include').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-verify').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-succession').length).toBe(3);
      const rounded = [...host.querySelectorAll('.sysml-block-frame')].filter((frame) => frame.getAttribute('rx') === '16');
      expect(rounded.length).toBe(9);
    } finally {
      host.remove();
    }
  });

  it('renders concern and viewpoint usage compartments', async () => {
    const source = model('concern-usage.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructUsages()).toEqual([
      {
        kind: 'concern',
        name: 'hot',
        packageName: 'ToasterViews',
        doc: 'The element must stay cool to the touch.',
        subject: { name: 'toaster', typeName: 'Toaster' },
        stakeholders: ['engineer : User'],
        frames: ['Overheat'],
        constraints: [{ kind: 'require', text: 'toaster :: maxTemp <= 250.0' }],
      },
      {
        kind: 'viewpoint',
        name: 'safety',
        packageName: 'ToasterViews',
        subject: { name: 'toaster', typeName: 'Toaster' },
        stakeholders: ['engineer : User'],
        frames: ['Overheat'],
        constraints: [{ kind: 'require', text: 'toaster :: maxTemp <= 250.0' }],
      },
    ]);
    expect(db.getSatisfactions()).toEqual([{ requirement: 'safety', by: 'structure' }]);
    const host = await render(source, 'model-concern-usage');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«concern»');
      expect(text).toContain('«viewpoint»');
      expect(text).toContain('«view»');
      expect(text).toContain('toaster : Toaster');
      expect(text).toContain('engineer : User');
      expect(text).toContain('Overheat');
      expect(text).toContain('toaster :: maxTemp <= 250.0');
      expect(text).toContain('«satisfy»');
      expect(text).not.toContain('The element must stay cool to the touch.');
      expect(text).not.toContain('«unresolved»');
      expect(host.querySelectorAll('.sysml-edge-satisfy').length).toBe(1);
      const hot = [...host.querySelectorAll('g.sysml-block')].find((node) => node.textContent?.includes('«concern»'));
      expect(hot?.querySelector('.sysml-block-frame')?.getAttribute('rx')).toBe('16');
    } finally {
      host.remove();
    }
  });

  it('draws a feature-chain flow on nested ports', async () => {
    const source = model('feature-flow.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    const toaster = db.getRootPartUsages().find((usage) => usage.name === 'toaster');
    expect(toaster?.flows).toEqual([
      {
        kind: 'flow',
        payload: 'Crumb',
        source: 'slot.crumbOut',
        target: 'basket.crumbIn',
        packageName: 'ToasterBehavior',
      },
    ]);
    expect(toaster?.children?.find((child) => child.name === 'slot')?.ports?.map((port) => port.name)).toEqual(['crumbOut']);
    expect(toaster?.children?.find((child) => child.name === 'basket')?.ports?.map((port) => port.name)).toEqual(['crumbIn']);
    const host = await render(source, 'model-feature-flow');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«flow» Crumb');
      expect(text).toContain('crumbOut');
      expect(text).toContain('crumbIn');
      expect(text).not.toContain('«unresolved»');
      expect(host.querySelectorAll('.sysml-edge-flow').length).toBe(1);
      expect(host.querySelectorAll('.sysml-port').length).toBe(4);
      const filled = `${host.id}-sysml-end-filled`;
      expect(host.querySelectorAll(`.sysml-edge-flow[marker-end="url(#${filled})"]`).length).toBe(1);
    } finally {
      host.remove();
    }
  });

  it('draws a binding connection between two usages', async () => {
    const source = model('binding.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    const toaster = db.getRootPartUsages().find((usage) => usage.name === 'toaster');
    expect(toaster?.bindings).toEqual([
      { source: 'lever', target: 'control', packageName: 'ToasterBehavior' },
    ]);
    const host = await render(source, 'model-binding');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('lever');
      expect(text).toContain('control');
      expect(text).toContain('=');
      expect(text).not.toContain('«unresolved»');
      const edge = host.querySelector('.sysml-edge-bind');
      expect(edge).not.toBeNull();
      expect(edge?.getAttribute('marker-end')).toBeNull();
    } finally {
      host.remove();
    }
  });

  it('draws an assert edge from a definition to its constraint', async () => {
    const source = model('assert-constraint.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getAssertions()).toEqual([
      { source: 'HeatingElement', target: 'withinLimit', packageName: 'ToasterLimits' },
    ]);
    expect(db.getConstructUsages()).toEqual([
      {
        kind: 'constraint',
        name: 'withinLimit',
        keyword: 'assert constraint',
        typeName: 'WithinLimit',
        packageName: 'ToasterLimits',
      },
    ]);
    const host = await render(source, 'model-assert');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«assert»');
      expect(text).toContain('«assert constraint»');
      expect(text).toContain('withinLimit : WithinLimit');
      expect(text).toContain('«part def»');
      expect(text).not.toContain('«unresolved»');
      const edge = host.querySelector('.sysml-edge-assert');
      expect(edge).not.toBeNull();
      expect(edge?.getAttribute('marker-end')).toContain('url(#');
      expect(edge?.classList.contains('sysml-edge-assert')).toBe(true);
    } finally {
      host.remove();
    }
  });

  it('draws package import edges', async () => {
    const source = model('package-import.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getImports()).toEqual([
      { path: 'HeatingElements', packageName: 'ToasterCatalog' },
      { path: 'Slots::*', packageName: 'ToasterCatalog' },
      { path: 'Controls::**', visibility: 'private', packageName: 'ToasterCatalog' },
      { path: 'ScalarValues::*', visibility: 'private', packageName: 'ToasterCatalog' },
    ]);
    const host = await render(source, 'model-import');
    try {
      const text = host.textContent ?? '';
      const labels = [...host.querySelectorAll('.sysml-edge-label')].map((node) => node.textContent);
      expect(labels).toEqual(expect.arrayContaining(['«import»', '«import»*', '«private import»**', '«private import»*']));
      expect(text).not.toContain('«unresolved»');
      expect(host.querySelectorAll('.sysml-edge-import').length).toBe(4);
      for (const edge of host.querySelectorAll('.sysml-edge-import')) {
        expect(edge.getAttribute('marker-end')).toContain('url(#');
      }
      const imported = [...host.querySelectorAll('.sysml-imported')].map((node) => node.textContent ?? '');
      expect(imported.some((label) => label.includes('ScalarValues'))).toBe(true);
      expect(imported.some((label) => label.includes('HeatingElements'))).toBe(false);
    } finally {
      host.remove();
    }
  });

  it('draws aliases, subsetting, redefinition, and variants', async () => {
    const source = model('alias-variant.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getAliases()).toEqual([
      { name: 'Heat', target: 'HeatingElement', packageName: 'ToasterOptions' },
      { name: 'coil', target: 'heater', packageName: 'ToasterOptions' },
    ]);
    expect(db.getRootPartUsages().find((usage) => usage.name === 'breadSlot')).toMatchObject({
      typeName: 'Slot',
      subsets: 'slot',
    });
    expect(db.getRootPartUsages().find((usage) => usage.name === 'hotElement')).toMatchObject({
      typeName: 'HeatingElement',
      redefines: 'element',
    });
    expect(db.getRootPartUsages().find((usage) => usage.name === 'toasterChoice')?.variants).toEqual([
      'cheap : HeatingElement',
      'deluxe : HeatingElement',
    ]);
    const host = await render(source, 'model-alias');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«alias» Heat');
      expect(text).toContain('«alias» coil');
      expect(text).toContain('variants');
      expect(text).toContain('cheap : HeatingElement');
      expect(text).toContain('deluxe : HeatingElement');
      expect(text).not.toContain('«unresolved»');
      expect(host.querySelectorAll('.sysml-edge-subset').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-redefine').length).toBe(1);
      expect(host.querySelectorAll('.sysml-subset-triangle')).toHaveLength(1);
      expect(host.querySelectorAll('.sysml-redefine-triangle')).toHaveLength(1);
      expect(host.querySelector('.sysml-redefine-bar')).not.toBeNull();
    } finally {
      host.remove();
    }
  });

  it('draws a metadata prefix and short name on a part', async () => {
    const source = model('metadata-prefix.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getPartDefs()).toEqual([
      {
        name: 'HeatingElement',
        metadataKeyword: '#Safety',
        shortName: 'H1',
        packageName: 'ToasterLimits',
      },
    ]);
    expect(db.getRootPartUsages()).toEqual([
      {
        kind: 'part',
        name: 'element',
        typeName: 'HeatingElement',
        metadataKeyword: '#Safety',
        shortName: 'coil',
        packageName: 'ToasterLimits',
      },
    ]);
    const host = await render(source, 'model-metadata-prefix');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«#Safety part def»');
      expect(text).toContain("<'H1'> HeatingElement");
      expect(text).toContain('«#Safety part»');
      expect(text).toContain("<'coil'> element : HeatingElement");
      expect(text).toContain('«metadata def»');
      expect(text).not.toContain('«unresolved»');
    } finally {
      host.remove();
    }
  });

  it('draws lifelines and a message in the sequence compartment', async () => {
    const source = model('sequence.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getSequences()).toEqual([
      {
        name: 'toasting',
        packageName: 'ToasterTiming',
        lifelines: [
          { name: 'lever', typeName: 'Lever', events: ['pressed', 'released'] },
          { name: 'element', typeName: 'HeatingElement', events: ['heated'] },
        ],
        messages: [{ name: 'start', source: 'lever.pressed', target: 'element.heated' }],
        successions: [{ source: 'lever.pressed', target: 'lever.released' }],
      },
    ]);
    const host = await render(source, 'model-sequence');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«occurrence»');
      expect(text).toContain('toasting');
      expect(text).toContain('sequence');
      expect(text).toContain('«part»');
      expect(text).toContain('lever : Lever');
      expect(text).toContain('element : HeatingElement');
      expect(text).toContain('pressed');
      expect(text).toContain('heated');
      expect(text).toContain('start');
      expect(text).toContain('«succession»');
      expect(host.querySelectorAll('.sysml-lifeline')).toHaveLength(2);
      expect(host.querySelector('.sysml-edge-message')?.getAttribute('marker-end')).toContain('-message');
      expect(text).not.toContain('«unresolved»');
    } finally {
      host.remove();
    }
  });

  it('draws membership as an indented tree that collapses', async () => {
    const source = model('browser.sysml');
    const host = await render(source, 'model-browser');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«part def» Toaster');
      expect(text).toContain('«part» element : HeatingElement');
      expect(text).toContain('«part» tray');
      expect(text).toContain('«port» power : PowerPort');
      expect(text).toContain('«attribute» temperature : Real');
      expect(text).toContain('«part» spare : HeatingElement');
      expect(text).not.toContain('«unresolved»');
      const rows = [...host.querySelectorAll('.sysml-browser-row')];
      const xs = rows.map((row) => Number(row.querySelector('text')?.getAttribute('x')));
      const toaster = xs[rows.findIndex((row) => row.textContent?.includes('«part def» Toaster'))];
      const element = xs[rows.findIndex((row) => row.textContent?.includes('«part» element'))];
      const power = xs[rows.findIndex((row) => row.textContent?.includes('«port» power'))];
      expect(element).toBeGreaterThan(toaster ?? 0);
      expect(power).toBeGreaterThan(element ?? 0);
      const branch = host.querySelector('.sysml-browser-branch');
      expect(branch).toBeTruthy();
      branch?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const hidden = rows.filter((row) => (row as HTMLElement).style.display === 'none');
      expect(hidden.length).toBeGreaterThan(0);
      branch?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(rows.filter((row) => (row as HTMLElement).style.display === 'none')).toHaveLength(0);
      expect(branch?.querySelector('.sysml-browser-mark')?.getAttribute('points')).toBe('0,1 8,1 4,8');
    } finally {
      host.remove();
    }
  });

  it('draws an element table and a relationship matrix', async () => {
    const source = model('grid.sysml');
    const host = await render(source, 'model-grid');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('table');
      expect(text).toContain('relationship matrix');
      expect(text).toContain('heater : HeatingElement');
      expect(text).toContain('part def');
      expect(text).toContain('requirement');
      expect(text).toContain('limitHeat');
      expect(text).toContain('×');
      expect(host.querySelectorAll('.sysml-grid-cell').length).toBeGreaterThan(6);
      expect(text).not.toContain('«unresolved»');
    } finally {
      host.remove();
    }
  });

  it('draws spatial items on a coordinate frame', async () => {
    const source = model('geometry.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getSpatialItems()).toEqual([
      { name: 'tray', shape: 'Cuboid', quantity: 'temperature = 40', packageName: 'ToasterGeometry' },
      { name: 'slot', shape: 'Rectangle', quantity: 'temperature = 180', packageName: 'ToasterGeometry' },
    ]);
    const host = await render(source, 'model-geometry');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('coordinate frame');
      expect(text).toContain('tray : Cuboid');
      expect(text).toContain('slot : Rectangle');
      expect(text).toContain('temperature = 40');
      expect(text).toContain('temperature = 180');
      expect(host.querySelectorAll('.sysml-shape')).toHaveLength(2);
      expect(host.querySelectorAll('.sysml-axis')).toHaveLength(2);
      expect(text).not.toContain('«unresolved»');
    } finally {
      host.remove();
    }
  });

  it('keeps the conjugate mark on an interface end', async () => {
    const source = model('conjugated-end.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getInterfaceDefs()).toEqual([
      {
        name: 'ControlLink',
        packageName: 'ToasterLinks',
        ends: [
          { name: 'lever', typeName: 'SignalPort' },
          { name: 'base', typeName: 'SignalPort', conjugate: true },
        ],
        flows: [],
      },
    ]);
    const host = await render(source, 'model-conjugated-end');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«interface def»');
      expect(text).toContain('lever : SignalPort');
      expect(text).toContain('base : ~SignalPort');
      expect(text).not.toContain('«unresolved»');
      expect(host.querySelectorAll('.sysml-edge-end')).toHaveLength(2);
    } finally {
      host.remove();
    }
  });

  it('marks unrestricted names in the diagram', async () => {
    const source = model('quoted-names.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getPartDefs().map((definition) => definition.name)).toEqual(['Heating-Element', 'Toaster']);
    expect(db.isUnrestricted('Heating-Element')).toBe(true);
    expect(db.isUnrestricted('max-temp')).toBe(true);
    expect(db.getUsages().find((usage) => usage.name === 'heater')?.typeName).toBe('Heating-Element');
    const host = await render(source, 'model-quoted-names');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain("'Heating-Element'");
      expect(text).toContain("'max-temp'");
      expect(text).toContain('Toaster');
      expect(text).not.toContain('«unresolved»');
    } finally {
      host.remove();
    }
  });

  it('renders the flow-edge model', async () => {
    const source = model('flow-edge.sysml');
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getFlowEdges()).toEqual([
      { kind: 'flow', payload: 'Crumb', source: 'Slot.outlet', target: 'Basket.inlet', packageName: 'ToasterBehavior' },
      {
        kind: 'message',
        name: 'crumbMsg',
        payload: 'Crumb',
        source: 'Slot',
        target: 'Basket',
        packageName: 'ToasterBehavior',
      },
      { kind: 'succession', payload: 'Heat', source: 'Slot', target: 'Basket', packageName: 'ToasterBehavior' },
    ]);
    const host = await render(source, 'model-flow-edge');
    try {
      const text = host.textContent ?? '';
      expect(text).toContain('«flow» Crumb');
      expect(text).toContain('«message» crumbMsg of Crumb');
      expect(text).toContain('«succession flow» Heat');
      expect(host.querySelectorAll('.sysml-edge-flow').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-message').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-succession-flow').length).toBe(1);
      const filled = `${host.id}-sysml-end-filled`;
      expect(host.querySelectorAll(`.sysml-edge-flow[marker-end="url(#${filled})"]`).length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-succession-flow').length).toBe(1);
    } finally {
      host.remove();
    }
  });
});
