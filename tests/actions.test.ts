/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

const source = `
sysml-beta
action def ToastBread {
  doc /* Main toasting operation */
  in item bread : Bread;
  out item toast : Toast;
  action lowerBread;
  action heatElements;
  action raiseToast;
  first lowerBread then heatElements;
  first heatElements then raiseToast;
}
`;

describe('action definitions', () => {
  it('records parameters, nested actions, and first/then succession', () => {
    const db = new SysmlDB();
    parseSysml(source, db);
    expect(db.getActionDefs()).toEqual([
      {
        name: 'ToastBread',
        doc: 'Main toasting operation',
        parameters: [
          { direction: 'in', name: 'bread', typeName: 'Bread' },
          { direction: 'out', name: 'toast', typeName: 'Toast' },
        ],
        actions: ['lowerBread', 'heatElements', 'raiseToast'],
        successions: [
          { source: 'lowerBread', target: 'heatElements' },
          { source: 'heatElements', target: 'raiseToast' },
        ],
      },
    ]);
  });

  it('draws the action definition, its steps, and succession arrows without the doc text', async () => {
    const db = new SysmlDB();
    parseSysml(source, db);
    const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.id = 'action-flow';
    document.body.append(host);
    try {
      await renderer.draw(source, host.id, '11.0.0', { db } as never);
      const text = host.textContent ?? '';
      expect(text).toContain('«action def»');
      expect(text).toContain('«action»');
      expect(text).toContain('ToastBread');
      expect(text).toContain('lowerBread');
      expect(text).toContain('in bread : Bread');
      expect(text).toContain('out toast : Toast');
      expect(text).not.toContain('Main toasting operation');
      expect(host.querySelectorAll('.sysml-edge-succession').length).toBe(2);
    } finally {
      host.remove();
    }
  });
});
