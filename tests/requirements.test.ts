/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

const source = `
sysml-beta
part def Sensor :> WirelessNode, BatteryPowered {
  attribute heartbeatInterval : ISQ::DurationValue;
}
part def Monitor {
  attribute weakAfter : ISQ::DurationValue;
}
connection def StatusLink {
  doc /* The monitor showing the connection status of one sensor. */
  end part sensor : Sensor;
  end part monitor : Monitor;
}
requirement <'R01'> reportedStatus {
  doc /* A sensor that is reporting on schedule is never shown as weak. */
  subject link : StatusLink;
  frame trustTheStatus;
  require constraint {
    link.monitor.weakAfter > link.sensor.heartbeatInterval
  }
}
part def RevSensor :> Sensor {
  attribute :>> heartbeatInterval = 300 [s];
}
part assembly : SensorSystem {
  part sensor1 : RevSensor :> sensors;
  part monitor : MonitorApp :> monitors {
    attribute :>> weakAfter = 30 [s];
  }
  connection status1 : StatusLink connect sensor1 to monitor;
}
satisfy reportedStatus by assembly.status1;
`;

describe('connection definitions and requirements', () => {
  it('parses connection ends, requirement features, redefinitions, subsetting, and satisfy', () => {
    const db = new SysmlDB();
    parseSysml(source, db);

    expect(db.getConnectionDefs()).toEqual([
      {
        name: 'StatusLink',
        doc: 'The monitor showing the connection status of one sensor.',
        ends: [
          { name: 'sensor', typeName: 'Sensor' },
          { name: 'monitor', typeName: 'Monitor' },
        ],
      },
    ]);
    expect(db.getRequirements()).toEqual([
      {
        name: 'reportedStatus',
        shortName: 'R01',
        doc: 'A sensor that is reporting on schedule is never shown as weak.',
        subject: { name: 'link', typeName: 'StatusLink' },
        frame: 'trustTheStatus',
        constraints: [{ kind: 'require', text: 'link.monitor.weakAfter > link.sensor.heartbeatInterval' }],
      },
    ]);
    expect(db.getUsages()).toContainEqual({
      kind: 'attribute',
      name: '',
      owner: 'RevSensor',
      redefines: 'heartbeatInterval',
      value: '300',
      unit: 's',
    });

    const assembly = db.getRootPartUsages().find((usage) => usage.name === 'assembly');
    expect(assembly?.children?.[0]).toMatchObject({ name: 'sensor1', typeName: 'RevSensor', subsets: 'sensors' });
    expect(assembly?.children?.[1]?.attributes?.[0]).toMatchObject({ redefines: 'weakAfter', value: '30', unit: 's' });
    expect(assembly?.connections).toEqual([
      { name: 'status1', typeName: 'StatusLink', source: 'sensor1', target: 'monitor' },
    ]);
    expect(db.getSatisfactions()).toEqual([{ requirement: 'reportedStatus', by: 'assembly.status1' }]);
    expect(db.getRelationships()).toContainEqual({
      kind: 'satisfy',
      source: 'assembly',
      target: 'reportedStatus',
      label: 'status1',
    });
  });

  it('renders the new elements without a diagram frame', async () => {
    const db = new SysmlDB();
    parseSysml(source, db);
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'requirements-render';
    document.body.append(host);
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('«connection def»');
      expect(text).toContain('«requirement»');
      expect(text).toContain("<'R01'> reportedStatus");
      expect(text).toContain('link : StatusLink');
      expect(text).toContain('trustTheStatus');
      expect(text).toContain('link.monitor.weakAfter > link.sensor.heartbeatInterval');
      expect(text).toContain(':>> heartbeatInterval = 300 [s]');
      expect(text).toContain('sensor1 : RevSensor :> sensors');
      expect(text).toContain('status1 : StatusLink');
      expect(text).toContain('«satisfy» status1');
      expect(host.querySelector('.sysml-edge-connect')).toBeTruthy();
      expect(host.querySelector('.sysml-edge-satisfy')).toBeTruthy();
      expect(host.querySelector('.sysml-diagram-frame')).toBeNull();
    } finally {
      host.remove();
    }
  });
});
