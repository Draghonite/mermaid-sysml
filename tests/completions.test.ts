import { describe, expect, it } from 'vitest';
import { suggestFileSymbols } from '../extensions/vscode-sysml/completions.js';

const source = `package VehicleDefinitions {
  // Vehicle in a comment
  doc /* mass is not a symbol here */
  part def Vehicle {
    attribute mass :> ISQ::mass;
  }
  part def Wheel;
  attribute note = "Vehicle spare";
  attribute label = 'AxleAssembly';
}
`;

function at(marker: string): number {
  const index = source.indexOf(marker);
  if (index < 0) {
    throw new Error(`missing marker ${marker}`);
  }
  return index;
}

describe('symbols already in the file', () => {
  it('suggests an earlier name from the prefix being typed', () => {
    const cursor = source.length - 2;
    const edited = `${source.slice(0, cursor)}Veh${source.slice(cursor)}`;
    const suggestion = suggestFileSymbols(edited, cursor + 3);
    expect(suggestion?.names).toEqual(['Vehicle', 'VehicleDefinitions']);
    expect(suggestion?.prefix).toBe('Veh');
  });

  it('lists each name once and skips the token under the cursor', () => {
    const suggestion = suggestFileSymbols(source, at('part def Wheel'));
    expect(suggestion?.prefix).toBe('');
    expect(suggestion?.names).toContain('Vehicle');
    expect(suggestion?.names).toContain('Wheel');
    expect(suggestion?.names).toContain('ISQ');
    expect(suggestion?.names.filter((name) => name === 'mass')).toEqual(['mass']);
    const atWheelEnd = suggestFileSymbols(source, at('Wheel;') + 'Wheel'.length);
    expect(atWheelEnd?.names).not.toContain('Wheel');
  });

  it('ignores words that only appear in comments or strings', () => {
    const suggestion = suggestFileSymbols(source, at('package'));
    expect(suggestion?.names).not.toContain('spare');
    expect(suggestion?.names).not.toContain('AxleAssembly');
    expect(suggestion?.names).not.toContain('symbol');
  });

  it('offers nothing inside a comment or string', () => {
    expect(suggestFileSymbols(source, at('Vehicle in a comment') + 3)).toBeNull();
    expect(suggestFileSymbols(source, at('Vehicle spare') + 3)).toBeNull();
  });

  it('matches prefixes case-sensitively', () => {
    const cursor = at('part def Wheel');
    const edited = `${source.slice(0, cursor)}veh`;
    const suggestion = suggestFileSymbols(edited, cursor + 3);
    expect(suggestion?.names).toEqual([]);
  });
});
