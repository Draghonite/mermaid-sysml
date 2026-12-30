/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

const source = `
sysml-beta
item def Bread {
  attribute slices : Integer;
}
calc def PowerConsumption {
  in elementPower : Real[2];
  return totalPower : Real;
}
analysis def ThermalAnalysis {
  subject toaster : Toaster;
  objective heatDistribution;
  calc powerCalc : PowerConsumption;
}
requirement def SafetyRequirements {
  doc /* Safety specifications */
  subject toaster : Toaster;
  requirement autoShutoff {
    require constraint { toaster::maxTemp <= 250.0 }
  }
}
allocation def FunctionAllocation;
metadata def Manufacturer {
  attribute company : String;
}
constraint def WithinLimit {
  in actual : Real;
  in limit : Real;
  actual <= limit
}
constraint def TemperatureLimit :> WithinLimit {
  doc /* Keep the heating element below the limit. */
  in temp : Real;
  temp <= 250.0
}
constraint def Bare;
case def ToastSlice {
  doc /* Brown one slice for the user. */
  subject toaster : Toaster;
  actor user : User;
  objective evenBrownness;
}
case def BareCase;
verification def HeatTest {
  doc /* Confirm the element stays within the limit. */
  subject toaster : Toaster;
  actor technician : User;
  objective withinLimit {
    verify SafetyRequirements;
  }
}
verification def BareVerification;
use case def MakeToast {
  doc /* The user browns a slice. */
  subject toaster : Toaster;
  actor user : User;
  objective browned;
  include use case InsertBread;
}
use case def InsertBread {
  include LoadSlot;
}
use case def LoadSlot;
use case def BareUseCase;
view def GeneralView;
view def ToasterStructure :> GeneralView {
  doc /* Structure of the toaster. */
  filter @SysML::PartUsage;
  render asTree;
}
view def Tabular {
  render rendering tree : asTree;
}
view def BareView;
viewpoint def GeneralViewpoint;
viewpoint def SafetyViewpoint :> GeneralViewpoint {
  doc /* Who cares that the element stays cool. */
  subject toaster : Toaster;
  stakeholder engineer : User;
  require constraint { toaster::maxTemp <= 250.0 }
}
viewpoint def BareViewpoint;
rendering def TreeRendering {
  doc /* Draw the toaster structure as a tree. */
  attribute style : String;
}
rendering def AsTree :> TreeRendering;
rendering def BareRendering;
concern def GeneralConcern;
concern def SafetyConcern :> GeneralConcern {
  doc /* The element must stay cool to the touch. */
  subject toaster : Toaster;
  stakeholder engineer : User;
  require constraint { toaster::maxTemp <= 250.0 }
}
concern def BareConcern;
occurrence def HeatingCycle {
  doc /* One heating of the elements. */
  attribute duration : Real;
}
occurrence def QuickCycle :> HeatingCycle;
occurrence def BareOccurrence;
flow def HeatFlow {
  doc /* Heat moving into the bread. */
  attribute rate : Real;
}
flow def ElementHeat :> HeatFlow;
flow def BareFlow;
individual def ThisToaster {
  doc /* The toaster on the bench. */
  attribute serial : String;
}
individual def BenchUnit :> ThisToaster;
individual def BareIndividual;
attribute def Temperature {
  doc /* A temperature of the heating element. */
  attribute value : Real;
}
attribute def ElementTemperature :> Temperature;
attribute def BareAttribute;
#Safety def Hazard {
  doc /* A hazard of the heating element. */
  attribute severity : String;
}
#Safety def Overheat :> Hazard;
#Safety def BareExtended;
occurrence def PortionCycle {
  timeslice warming {
    snapshot start;
  }
  timeslice browning;
  snapshot peak;
  event occurrence started;
  event leverPressed;
  event occurrence request references leverPressed;
}
action def MonitorTime;
allocation powerAlloc allocate MonitorTime to HeatingElement;
allocate MonitorTime to MissingTarget;
part def Slot {
  port outlet;
}
part def Basket {
  port inlet;
}
flow of Crumb from Slot.outlet to Basket.inlet;
message crumbMsg of Crumb from Slot to Basket;
succession flow of Heat from Slot to Basket;
part def CrumbTray {
  rep language "text/plain" /* Empty the tray after each use. */
  rep Cleaning language "text/html" /* Wash the tray. */
}
part def HeatingElement;
dependency from CrumbTray to Views::HeatingElement;
dependency <'H'> Shared from CrumbTray, HeatingElement to Hazard;
dependency CrumbTray to MissingPart;
comment HeatingNote about CrumbTray /* The tray catches crumbs. */
comment about MissingPart /* Nobody. */
/* Loose crumbs. */
comment locale "en" /* English note. */
rep language "text/plain" /* Sitting beside the parts. */
`;

describe('additional definition nodes', () => {
  it('records item, calc, analysis, requirement, allocation, metadata, constraint, and case definitions', () => {
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getConstructDefs().map((definition) => definition.kind + ' ' + definition.name)).toEqual([
      'item Bread',
      'calc PowerConsumption',
      'analysis ThermalAnalysis',
      'requirement SafetyRequirements',
      'allocation FunctionAllocation',
      'metadata Manufacturer',
      'constraint WithinLimit',
      'constraint TemperatureLimit',
      'constraint Bare',
      'case ToastSlice',
      'case BareCase',
      'verification HeatTest',
      'verification BareVerification',
      'use case MakeToast',
      'use case InsertBread',
      'use case LoadSlot',
      'use case BareUseCase',
      'view GeneralView',
      'view ToasterStructure',
      'view Tabular',
      'view BareView',
      'viewpoint GeneralViewpoint',
      'viewpoint SafetyViewpoint',
      'viewpoint BareViewpoint',
      'rendering TreeRendering',
      'rendering AsTree',
      'rendering BareRendering',
      'concern GeneralConcern',
      'concern SafetyConcern',
      'concern BareConcern',
      'occurrence HeatingCycle',
      'occurrence QuickCycle',
      'occurrence BareOccurrence',
      'flow HeatFlow',
      'flow ElementHeat',
      'flow BareFlow',
      'individual ThisToaster',
      'individual BenchUnit',
      'individual BareIndividual',
      'attribute Temperature',
      'attribute ElementTemperature',
      'attribute BareAttribute',
      'extended Hazard',
      'extended Overheat',
      'extended BareExtended',
      'occurrence PortionCycle',
    ]);
    expect(db.getConstructDefs()[0]?.attributes[0]).toMatchObject({ name: 'slices', typeName: 'Integer' });
    expect(db.getConstructDefs()[1]).toMatchObject({
      parameters: [
        { direction: 'in', name: 'elementPower', typeName: 'Real', multiplicity: '2' },
        { direction: 'out', name: 'totalPower', typeName: 'Real' },
      ],
    });
    expect(db.getConstructDefs()[1]).not.toHaveProperty('result');
    expect(db.getConstructDefs()[2]).toMatchObject({
      subject: { name: 'toaster', typeName: 'Toaster' },
      objectives: ['heatDistribution'],
      calcs: ['powerCalc : PowerConsumption'],
    });
    expect(db.getConstructDefs()[3]).toMatchObject({
      subject: { name: 'toaster', typeName: 'Toaster' },
      requirements: ['autoShutoff'],
      doc: 'Safety specifications',
    });
    expect(db.getRequirements()[0]).toMatchObject({
      name: 'autoShutoff',
      constraints: [{ kind: 'require', text: 'toaster :: maxTemp <= 250.0' }],
    });
    expect(db.getConstructDefs()[5]?.attributes[0]).toMatchObject({ name: 'company', typeName: 'String' });
    expect(db.getConstructDefs()[6]).toMatchObject({
      parameters: [
        { direction: 'in', name: 'actual', typeName: 'Real' },
        { direction: 'in', name: 'limit', typeName: 'Real' },
      ],
      result: 'actual <= limit',
    });
    expect(db.getConstructDefs()[7]).toMatchObject({
      specializes: ['WithinLimit'],
      parameters: [{ direction: 'in', name: 'temp', typeName: 'Real' }],
      result: 'temp <= 250.0',
      doc: 'Keep the heating element below the limit.',
    });
    expect(db.getConstructDefs()[8]).toMatchObject({ name: 'Bare', parameters: [] });
    expect(db.getConstructDefs()[8]).not.toHaveProperty('result');
    expect(db.getConstructDefs()[9]).toMatchObject({
      subject: { name: 'toaster', typeName: 'Toaster' },
      actors: ['user : User'],
      objectives: ['evenBrownness'],
      doc: 'Brown one slice for the user.',
    });
    expect(db.getConstructDefs()[10]).toMatchObject({ name: 'BareCase', actors: [], objectives: [] });
    expect(db.getConstructDefs()[11]).toMatchObject({
      subject: { name: 'toaster', typeName: 'Toaster' },
      actors: ['technician : User'],
      objectives: ['withinLimit'],
      verifies: ['SafetyRequirements'],
      doc: 'Confirm the element stays within the limit.',
    });
    expect(db.getConstructDefs()[12]).toMatchObject({ name: 'BareVerification', verifies: [] });
    expect(db.getConstructDefs()[13]).toMatchObject({
      subject: { name: 'toaster', typeName: 'Toaster' },
      actors: ['user : User'],
      objectives: ['browned'],
      includes: ['InsertBread'],
      doc: 'The user browns a slice.',
    });
    expect(db.getConstructDefs()[14]).toMatchObject({ includes: ['LoadSlot'] });
    expect(db.getConstructDefs()[16]).toMatchObject({ name: 'BareUseCase', includes: [] });
    const structure = db.getConstructDefs()[18];
    expect(structure).toMatchObject({
      specializes: ['GeneralView'],
      doc: 'Structure of the toaster.',
      renderings: ['asTree'],
    });
    expect(structure?.filters).toEqual([expect.stringContaining('PartUsage')]);
    expect(db.getConstructDefs()[19]).toMatchObject({ renderings: ['tree : asTree'] });
    expect(db.getConstructDefs()[20]).toMatchObject({ name: 'BareView', filters: [], renderings: [] });
    expect(db.getConstructDefs()[22]).toMatchObject({
      specializes: ['GeneralViewpoint'],
      subject: { name: 'toaster', typeName: 'Toaster' },
      stakeholders: ['engineer : User'],
      constraints: [{ kind: 'require', text: 'toaster :: maxTemp <= 250.0' }],
      doc: 'Who cares that the element stays cool.',
    });
    expect(db.getConstructDefs()[23]).toMatchObject({ name: 'BareViewpoint', stakeholders: [] });
    expect(db.getConstructDefs()[24]).toMatchObject({
      attributes: [{ name: 'style', typeName: 'String' }],
      doc: 'Draw the toaster structure as a tree.',
    });
    expect(db.getConstructDefs()[25]).toMatchObject({ specializes: ['TreeRendering'] });
    expect(db.getConstructDefs()[26]).toMatchObject({ name: 'BareRendering', attributes: [] });
    expect(db.getConstructDefs()[28]).toMatchObject({
      specializes: ['GeneralConcern'],
      subject: { name: 'toaster', typeName: 'Toaster' },
      stakeholders: ['engineer : User'],
      constraints: [{ kind: 'require', text: 'toaster :: maxTemp <= 250.0' }],
      doc: 'The element must stay cool to the touch.',
    });
    expect(db.getConstructDefs()[29]).toMatchObject({ name: 'BareConcern', stakeholders: [] });
    expect(db.getConstructDefs()[30]).toMatchObject({
      attributes: [{ name: 'duration', typeName: 'Real' }],
      doc: 'One heating of the elements.',
    });
    expect(db.getConstructDefs()[31]).toMatchObject({ specializes: ['HeatingCycle'] });
    expect(db.getConstructDefs()[32]).toMatchObject({ name: 'BareOccurrence', attributes: [] });
    expect(db.getConstructDefs()[33]).toMatchObject({
      attributes: [{ name: 'rate', typeName: 'Real' }],
      doc: 'Heat moving into the bread.',
    });
    expect(db.getConstructDefs()[34]).toMatchObject({ specializes: ['HeatFlow'] });
    expect(db.getConstructDefs()[35]).toMatchObject({ name: 'BareFlow', attributes: [] });
    expect(db.getConstructDefs()[36]).toMatchObject({
      attributes: [{ name: 'serial', typeName: 'String' }],
      doc: 'The toaster on the bench.',
    });
    expect(db.getConstructDefs()[37]).toMatchObject({ specializes: ['ThisToaster'] });
    expect(db.getConstructDefs()[38]).toMatchObject({ name: 'BareIndividual', attributes: [] });
    expect(db.getConstructDefs()[39]).toMatchObject({
      attributes: [{ name: 'value', typeName: 'Real' }],
      doc: 'A temperature of the heating element.',
    });
    expect(db.getConstructDefs()[40]).toMatchObject({ specializes: ['Temperature'] });
    expect(db.getConstructDefs()[41]).toMatchObject({ name: 'BareAttribute', attributes: [] });
    expect(db.getConstructDefs()[42]).toMatchObject({
      keyword: '#Safety',
      attributes: [{ name: 'severity', typeName: 'String' }],
      doc: 'A hazard of the heating element.',
    });
    expect(db.getConstructDefs()[43]).toMatchObject({ keyword: '#Safety', specializes: ['Hazard'] });
    expect(db.getConstructDefs()[44]).toMatchObject({ name: 'BareExtended', keyword: '#Safety', attributes: [] });
    expect(db.getConstructDefs()[45]).toMatchObject({
      name: 'PortionCycle',
      members: [
        {
          kind: 'timeslice',
          name: 'warming',
          members: [{ kind: 'snapshot', name: 'start', members: [] }],
        },
        { kind: 'timeslice', name: 'browning', members: [] },
        { kind: 'snapshot', name: 'peak', members: [] },
        { kind: 'event', name: 'started', members: [] },
        { kind: 'event', name: 'leverPressed', members: [] },
        { kind: 'event', name: 'request', eventer: 'leverPressed', members: [] },
      ],
    });
    expect(db.getAllocations()).toEqual([
      { name: 'powerAlloc', source: 'MonitorTime', target: 'HeatingElement' },
      { source: 'MonitorTime', target: 'MissingTarget' },
    ]);
    expect(db.getFlowEdges()).toEqual([
      { kind: 'flow', payload: 'Crumb', source: 'Slot.outlet', target: 'Basket.inlet' },
      { kind: 'message', name: 'crumbMsg', payload: 'Crumb', source: 'Slot', target: 'Basket' },
      { kind: 'succession', payload: 'Heat', source: 'Slot', target: 'Basket' },
    ]);
    expect(db.getDependencies()).toEqual([
      { clients: ['CrumbTray'], suppliers: ['Views::HeatingElement'] },
      { name: 'Shared', shortName: 'H', clients: ['CrumbTray', 'HeatingElement'], suppliers: ['Hazard'] },
      { clients: ['CrumbTray'], suppliers: ['MissingPart'] },
    ]);
    expect(db.getComments()).toEqual([
      { name: 'HeatingNote', body: 'The tray catches crumbs.', about: ['CrumbTray'], keyword: true },
      { body: 'Nobody.', about: ['MissingPart'], keyword: true },
      { body: 'Loose crumbs.', about: [], keyword: false },
      { locale: 'en', body: 'English note.', about: [], keyword: true },
    ]);
    expect(db.getRepresentations()).toEqual([
      { language: 'text/plain', body: 'Empty the tray after each use.', owner: 'CrumbTray' },
      { name: 'Cleaning', language: 'text/html', body: 'Wash the tray.', owner: 'CrumbTray' },
      { language: 'text/plain', body: 'Sitting beside the parts.' },
    ]);
  });

  it('draws square definition keywords and leaves documentation out of the blocks', async () => {
    const db = new SysmlDB();
    parseSysml(source, db);
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'constructs';
    document.body.append(host);
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('«item def»');
      expect(text).toContain('«calc def»');
      expect(text).toContain('«analysis def»');
      expect(text).toContain('«requirement def»');
      expect(text).toContain('«requirement»');
      expect(text).toContain('«allocation def»');
      expect(text).toContain('«metadata def»');
      expect(text).toContain('«constraint def»');
      expect(text).toContain('«case def»');
      expect(text).toContain('«verification def»');
      expect(text).toContain('technician : User');
      expect(text).toContain('withinLimit');
      expect(text).toContain('«verify»');
      expect(text).not.toContain('Confirm the element stays within the limit.');
      expect(host.querySelectorAll('.sysml-edge-verify').length).toBe(1);
      expect(text).toContain('«use case def»');
      expect(text).toContain('browned');
      expect(text).toContain('«include»');
      expect(text).not.toContain('The user browns a slice.');
      expect(host.querySelectorAll('.sysml-edge-include').length).toBe(2);
      expect(text).toContain('«view def»');
      expect(text).toContain('PartUsage');
      expect(text).toContain('asTree');
      expect(text).toContain('tree : asTree');
      expect(text).not.toContain('Structure of the toaster.');
      expect(text).toContain('«viewpoint def»');
      expect(text).toContain('engineer : User');
      expect(text).toContain('toaster :: maxTemp <= 250.0');
      expect(text).not.toContain('Who cares that the element stays cool.');
      expect(text).toContain('«rendering def»');
      expect(text).toContain('style : String');
      expect(text).not.toContain('Draw the toaster structure as a tree.');
      expect(text).toContain('«concern def»');
      expect(text).not.toContain('The element must stay cool to the touch.');
      expect(text).toContain('«occurrence def»');
      expect(text).toContain('duration : Real');
      expect(text).not.toContain('One heating of the elements.');
      expect(text).toContain('«flow def»');
      expect(text).toContain('rate : Real');
      expect(text).not.toContain('Heat moving into the bread.');
      expect(text).toContain('«individual def»');
      expect(text).toContain('serial : String');
      expect(text).not.toContain('The toaster on the bench.');
      expect(text).toContain('«attribute def»');
      expect(text).toContain('value : Real');
      expect(text).not.toContain('A temperature of the heating element.');
      expect(text).toContain('«#Safety def»');
      expect(text).toContain('severity : String');
      expect(text).not.toContain('A hazard of the heating element.');
      expect(host.querySelectorAll('.sysml-specialization-triangle').length).toBe(10);
      expect(text).toContain("<'H'> Shared");
      expect(host.querySelectorAll('.sysml-dependency-dot').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-dependency').length).toBe(5);
      expect(host.querySelectorAll('.sysml-edge-dependency[marker-end]').length).toBe(3);
      expect(text).toContain('«comment»');
      expect(text).toContain('The tray catches crumbs.');
      expect(text).toContain('Loose crumbs.');
      expect(text).toContain('locale "en"');
      expect(host.querySelectorAll('.sysml-note').length).toBe(7);
      expect(text).toContain('«rep»');
      expect(text).toContain('language = "text/plain"');
      expect(text).toContain('language = "text/html"');
      expect(text).toContain('Empty the tray after each use.');
      expect(text).toContain('Wash the tray.');
      expect(text).toContain('Sitting beside the parts.');
      expect(host.querySelectorAll('.sysml-edge-annotation').length).toBe(4);
      expect(text).toContain('«timeslice»');
      expect(text).toContain('«snapshot»');
      expect(text).toContain('«event occurrence»');
      expect(text).toContain('«event»');
      expect(host.querySelectorAll('.sysml-portion-mark').length).toBe(4);
      expect(host.querySelectorAll('.sysml-edge-event').length).toBe(3);
      expect(host.querySelectorAll('.sysml-edge-event[marker-end]').length).toBe(3);
      expect(text).toContain('«allocation»');
      expect(text).toContain('«allocate»');
      expect(text).toContain('powerAlloc');
      expect(host.querySelectorAll('.sysml-edge-allocate').length).toBe(2);
      expect(host.querySelectorAll('.sysml-edge-allocate[marker-end]').length).toBe(2);
      expect(text).toContain('«flow» Crumb');
      expect(text).toContain('«message» crumbMsg of Crumb');
      expect(text).toContain('«succession flow» Heat');
      expect(host.querySelectorAll('.sysml-edge-flow').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-message').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-succession-flow').length).toBe(1);
      expect(host.querySelectorAll('.sysml-edge-annotation[marker-end]').length).toBe(0);
      expect(text).toContain('user : User');
      expect(text).toContain('evenBrownness');
      expect(text).not.toContain('Brown one slice for the user.');
      expect(text).toContain('in actual : Real');
      expect(text).toContain('actual <= limit');
      expect(text).toContain('temp <= 250.0');
      expect(text).not.toContain('Keep the heating element below the limit.');
      expect(text).toContain('in elementPower : Real [2]');
      expect(text).toContain('totalPower : Real');
      expect(text).toContain('powerCalc : PowerConsumption');
      expect(text).not.toContain('Safety specifications');
    } finally {
      host.remove();
    }
  });

  it('handles connection specialization, enum docs, aliases in defs, and flow directions', () => {
    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta
      connection def WiredLink;
      connection def OpticalLink :> WiredLink;
      enum def Status {
        doc /* Status indicator */
        Off;
        On;
      }
      part def Device {
        alias Gadget for Device;
        perform action initialize;
      }
      port def DualPort {
        inout packet : Real;
      }
      `,
      db,
    );

    expect(db.getConnectionDefs()).toContainEqual(
      expect.objectContaining({ name: 'OpticalLink', specializes: ['WiredLink'] }),
    );
    expect(db.getRelationships()).toContainEqual({
      kind: 'specialization',
      source: 'OpticalLink',
      target: 'WiredLink',
    });
    expect(db.getEnumDefs()).toContainEqual(
      expect.objectContaining({ name: 'Status', doc: 'Status indicator' }),
    );
    expect(db.getAliases()).toContainEqual(
      expect.objectContaining({ name: 'Gadget', target: 'Device' }),
    );
    expect(db.getPortDefs()).toContainEqual(
      expect.objectContaining({
        name: 'DualPort',
        flows: [{ direction: 'inout', name: 'packet', typeName: 'Real' }],
      }),
    );
    expect(db.getPerforms()).toContainEqual(
      expect.objectContaining({ performer: 'Device', name: 'initialize' }),
    );

    // Direct coverage for empty satisfaction and flow edge retrieval
    expect(db.getFlowEdges()).toEqual([]);
    db.addBinding({ source: 'portA', target: 'portB' });
    expect(db.getBindings()).toEqual([{ source: 'portA', target: 'portB' }]);
    db.addSatisfaction({ requirement: '', by: 'part.elem' });
    db.addSatisfaction({ requirement: 'req1', by: '' });
    expect(db.getRelationships().filter((r) => r.kind === 'satisfy')).toEqual([]);

    const extraDb = new SysmlDB();
    parseSysml(
      `
      sysml-beta
      occurrence CommSeq {
        part server : Server {
          event occurrence ping;
        }
      }
      item myBox {
        item :>> shape : Box;
      }
      part def Tank {
        assert constraint limit : Limit;
        assert constraint safety;
      }
      `,
      extraDb,
    );
    expect(extraDb.getSequences()).toContainEqual(
      expect.objectContaining({
        name: 'CommSeq',
        lifelines: [expect.objectContaining({ name: 'server', events: ['ping'] })],
      }),
    );
    expect(extraDb.getSpatialItems()).toContainEqual(
      expect.objectContaining({ name: 'myBox', shape: 'Box' }),
    );
    expect(extraDb.getAssertions()).toContainEqual(
      expect.objectContaining({ source: 'Tank', target: 'limit' }),
    );
    expect(extraDb.getAssertions()).toContainEqual(
      expect.objectContaining({ source: 'Tank', target: 'safety' }),
    );
  });
});
