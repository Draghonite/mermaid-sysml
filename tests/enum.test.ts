/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { renderer } from '../src/sysmlRenderer.js';

describe('enum def', () => {
  it('parses enum definitions, literals, doc comments, and specialization into SysmlDB', () => {
    const db = new SysmlDB();
    parseSysml(
      `
      sysml-beta bdd
      package TransmissionTypes {
        enum def TransmissionMode;
        enum def GearPosition :> TransmissionMode {
          doc /* Standard automatic transmission selector states. */
          park;
          reverse;
          neutral;
          enum drive;
        }
      }
      `,
      db,
    );

    const enums = db.getEnumDefs();
    expect(enums).toHaveLength(2);
    expect(enums[1]).toEqual({
      name: 'GearPosition',
      specializes: ['TransmissionMode'],
      doc: 'Standard automatic transmission selector states.',
      packageName: 'TransmissionTypes',
      literals: ['park', 'reverse', 'neutral', 'drive'],
    });

    const relationships = db.getRelationships();
    expect(relationships).toContainEqual({
      kind: 'specialization',
      source: 'GearPosition',
      target: 'TransmissionMode',
    });
  });

  it('renders enum def blocks with SysML v2 and Cameo stereotypes', async () => {
    const source = `
      sysml-beta bdd
      enum def GearPosition {
        park;
        drive;
      }
    `;

    const db = new SysmlDB();
    parseSysml(source, db);

    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'test-enum-svg';
    document.body.appendChild(host);

    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('«enum def»');
      expect(text).toContain('GearPosition');
      expect(text).toContain('literals');
      expect(text).toContain('park');
      expect(text).toContain('drive');
    } finally {
      host.remove();
    }
  });
});
