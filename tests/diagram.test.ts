/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { diagram } from '../src/diagram.js';
import { sysmlNotation } from '../src/sysmlConfig.js';
import { SysmlDB } from '../src/sysmlDb.js';

describe('diagram definition', () => {
  it('creates an isolated SysmlDB instance on every access', () => {
    const first = diagram.db;
    const second = diagram.db;

    expect(first).toBeInstanceOf(SysmlDB);
    expect(second).toBeInstanceOf(SysmlDB);
    expect(first).not.toBe(second);
  });

  it('binds Mermaid config via injectUtils', () => {
    diagram.injectUtils?.(
      () => {},
      () => {},
      () => ({ sysml: { notation: 'cameo' } }),
    );
    expect(sysmlNotation()).toBe('cameo');

    diagram.injectUtils?.(
      () => {},
      () => {},
      () => ({ sysml: { notation: 'sysmlv2' } }),
    );
    expect(sysmlNotation()).toBe('sysmlv2');
  });
});
