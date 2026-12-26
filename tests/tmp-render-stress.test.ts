/**
 * @vitest-environment happy-dom
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';
import { styles } from '../src/styles.js';

it('writes the scalability stress diagram', async () => {
  const prototype = SVGElement.prototype as SVGElement & { getBBox?: () => DOMRect };
  if (typeof prototype.getBBox !== 'function') {
    prototype.getBBox = () =>
      ({
        x: 0,
        y: 0,
        width: 320,
        height: 240,
        top: 0,
        left: 0,
        right: 320,
        bottom: 240,
        toJSON() {
          return this;
        },
      }) as DOMRect;
  }

  const source = `sysml-beta\n${readFileSync(join(process.cwd(), 'dev/models/scalability-stress.sysml'), 'utf8')}`;
  const db = new SysmlDB();
  parseSysml(source, db);
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'stress';
  document.body.append(host);
  await renderer.draw(source, host.id, '11.0.0', { db });

  mkdirSync('/tmp/sysml-layout', { recursive: true });
  writeFileSync(
    '/tmp/sysml-layout/scalability.html',
    `<!doctype html><html><head><meta charset="utf-8"><style>${styles()}</style></head><body style="margin:0;background:#fff">${host.outerHTML}</body></html>`,
  );
});
