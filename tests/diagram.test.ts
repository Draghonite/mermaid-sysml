/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { diagram } from '../src/diagram.js';
import { SysmlDB } from '../src/sysmlDb.js';

describe('diagram definition', () => {
  it('creates an isolated SysmlDB instance on every access', () => {
    const first = diagram.db;
    const second = diagram.db;

    expect(first).toBeInstanceOf(SysmlDB);
    expect(second).toBeInstanceOf(SysmlDB);
    expect(first).not.toBe(second);
  });
});
