/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

// function distanceToPath(x: number, y: number, path: string): number {
//   const points = [...path.matchAll(/[ML]\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g)].map((match) => ({
//     x: Number(match[1]),
//     y: Number(match[2]),
//   }));
//   let best = Number.POSITIVE_INFINITY;
//   for (let index = 0; index < points.length - 1; index += 1) {
//     const start = points[index];
//     const end = points[index + 1];
//     if (!start || !end) {
//       continue;
//     }
//     const dx = end.x - start.x;
//     const dy = end.y - start.y;
//     const lengthSquared = dx * dx + dy * dy;
//     const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((x - start.x) * dx + (y - start.y) * dy) / lengthSquared));
//     const px = start.x + t * dx;
//     const py = start.y + t * dy;
//     best = Math.min(best, Math.hypot(x - px, y - py));
//   }
//   return best;
// }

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
        frames: ['trustTheStatus'],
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
      // const statusLabel = [...host.querySelectorAll('.sysml-edge-label')].find(
      //   (node) => node.textContent === 'status1 : StatusLink',
      // );
      // const connectPaths = [...host.querySelectorAll('.sysml-edge-connect')].map((node) => node.getAttribute('d') ?? '');
      // expect(statusLabel).toBeTruthy();
      // const labelX = Number(statusLabel?.getAttribute('x'));
      // const labelY = Number(statusLabel?.getAttribute('y'));
      // const nearItsWire = connectPaths.some((path) => distanceToPath(labelX, labelY, path) < 20);
      // expect(nearItsWire).toBe(true);
      expect(text).toContain('«satisfy» status1');
      expect(host.querySelector('.sysml-edge-connect')).toBeTruthy();
      expect(host.querySelector('.sysml-edge-satisfy')).toBeTruthy();
      expect(host.querySelector('.sysml-diagram-frame')).toBeNull();
    } finally {
      host.remove();
    }
  });
});

describe('negated satisfy', () => {
  const source = `sysml-beta
    requirement r; requirement ok; part p { part q; } viewpoint v;
    not satisfy r by p;
    assert not satisfy r by p.q;
    assert satisfy ok by p;
    view w { not satisfy v; }
    view g { expose r; expose ok; expose p; render asElementTable; }`;

  it('labels the arrow and leaves the statement out of the relationship matrix', async () => {
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getSatisfactions()).toEqual([
      { requirement: 'r', by: 'p', negated: true },
      { requirement: 'r', by: 'p.q', negated: true },
      { requirement: 'ok', by: 'p' },
      { requirement: 'v', by: 'w', negated: true },
    ]);
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'negated-satisfy';
    document.body.append(host);
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const labels = [...host.querySelectorAll('.sysml-edge-label')].map((label) => label.textContent);
      expect(labels.filter((label) => label?.includes('satisfy')).sort()).toEqual([
        '«not satisfy»',
        '«not satisfy»',
        '«not satisfy» q',
        '«satisfy»',
      ]);
      expect([...host.querySelectorAll('text')].filter((text) => text.textContent === '×')).toHaveLength(1);
    } finally {
      host.remove();
    }
  });
});

describe('a requirement nested in a requirement', () => {
  const nested = 'requirement inner { doc /* Inner. */ subject s : S; require constraint { x > 1 } frame c; }';

  it('keeps its contents out of the outer usage', () => {
    const db = new SysmlDB();
    parseSysml(`sysml-beta\nrequirement outer { doc /* Outer. */ ${nested} }`, db);
    expect(db.getRequirements()).toEqual([{ name: 'outer', constraints: [], doc: 'Outer.' }]);
  });

  it('keeps its documentation out of the outer definition', () => {
    const db = new SysmlDB();
    parseSysml(`sysml-beta\nrequirement def Outer { ${nested} }`, db);
    expect(db.getRequirements()).toMatchObject([{ name: 'inner', doc: 'Inner.' }]);
    expect(db.getConstructDefs()[0]?.doc).toBeUndefined();
  });
});
