/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSysml } from '../src/parser/sysmlParser.js';
import { styles } from '../src/styles.js';
import { renderer } from '../src/sysmlRenderer.js';
import { SysmlDB } from '../src/sysmlDb.js';

function parse(body: string): SysmlDB {
  const db = new SysmlDB();
  parseSysml(`sysml-beta\npackage Prefixes {\n${body}\n}`, db);
  return db;
}

async function draw(db: SysmlDB, check: (host: SVGSVGElement) => void): Promise<void> {
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  host.id = 'prefixes';
  document.body.append(host);
  try {
    await renderer.draw('', host.id, '11.0.0', { db } as never);
    check(host);
  } finally {
    host.remove();
  }
}

function blockOf(host: SVGSVGElement, title: string): Element {
  const block = [...host.querySelectorAll('.sysml-block')].find((candidate) =>
    [...candidate.querySelectorAll('.sysml-usage-name, .sysml-block-name')].some((name) => name.textContent === title),
  );
  expect(block, title).toBeDefined();
  return block as Element;
}

function stereotypesOf(block: Element): string[] {
  return [...block.querySelectorAll('.sysml-block-stereotype')].map((line) => line.textContent ?? '');
}

function outlineOf(block: Element): { dash?: string; stroke?: string } {
  const classes = [...(block.querySelector('.sysml-block-frame')?.classList ?? [])];
  const outline: { dash?: string; stroke?: string } = {};
  for (const [, selectors, body] of styles().matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const names = (selectors ?? '').split(',').map((selector) => selector.trim().replace(/^\./, ''));
    if (names.some((name) => classes.includes(name))) {
      outline.dash = /stroke-dasharray:\s*([^;]+)/.exec(body ?? '')?.[1] ?? outline.dash;
      outline.stroke = /stroke:\s*([^;]+)/.exec(body ?? '')?.[1] ?? outline.stroke;
    }
  }
  return outline;
}

describe('declaration prefixes (8.2.3.6)', () => {
  it.each([
    ['abstract part def A;', 'A', '«abstract part def»'],
    ['variation part def A;', 'A', '«variation part def»'],
    ['abstract part a;', 'a', '«abstract part»'],
    ['variation part a;', 'a', '«variation part»'],
    ['ref part a;', 'a', '«ref part»'],
    ['abstract ref part a;', 'a', '«abstract ref part»'],
    ['part a;', 'a', '«part»'],
    ['abstract action def A;', 'A', '«abstract action def»'],
    ['ref action a;', 'a', '«ref action»'],
    ['abstract state def A;', 'A', '«abstract state def»'],
    ['abstract item def A;', 'A', '«abstract item def»'],
    ['ref item a;', 'a', '«ref item»'],
    ['abstract requirement def A;', 'A', '«abstract requirement def»'],
    ['abstract requirement a;', 'a', '«abstract requirement»'],
    ['abstract port def A;', 'A', '«abstract port def»'],
    ['abstract connection def A { end part x : B; end part y : B; } part def B;', 'A', '«abstract connection def»'],
    ['abstract interface def A;', 'A', '«abstract interface def»'],
    ['abstract metadata def A;', 'A', '«abstract metadata def»'],
    ['abstract use case def A;', 'A', '«abstract use case def»'],
    ['ref use case a;', 'a', '«ref use case»'],
    ['abstract calc def A;', 'A', '«abstract calc def»'],
    ['abstract view def A;', 'A', '«abstract view def»'],
    ['abstract view a;', 'a', '«abstract view»'],
    ['abstract view a { expose B; } part def B;', 'a', '«abstract view»'],
    ['abstract allocation a;', 'a', '«abstract allocation»'],
  ])('draws %s with one keyword line', async (body, name, keyword) => {
    await draw(parse(body), (host) => {
      expect(stereotypesOf(blockOf(host, name))).toEqual([keyword]);
    });
  });

  it.each([
    ['#Safety part def A;', 'A', '«#Safety part def»'],
    ['#Safety #Critical part def A;', 'A', '«#Safety #Critical part def»'],
    ['abstract #Safety part def A;', 'A', '«abstract #Safety part def»'],
    ['#Safety part a;', 'a', '«#Safety part»'],
    ['ref #Safety part a;', 'a', '«ref #Safety part»'],
    ['#Safety enum def A { enum x; }', 'A', '«#Safety enum def»'],
    ['#Safety def A;', 'A', '«#Safety def»'],
    ['abstract #Safety def A;', 'A', '«abstract #Safety def»'],
    ['#Safety action def A;', 'A', '«#Safety action def»'],
  ])('puts metadata inside the guillemets of %s', async (body, name, keyword) => {
    await draw(parse(body), (host) => {
      expect(stereotypesOf(blockOf(host, name))).toEqual([keyword]);
    });
  });

  it('keeps the prefix of nested steps and states', async () => {
    const body = `action def Stop { #Safety action sense; ref action press { action hold; } first sense then press; }
      use case def Drive { ref action steer; }
      state def Driving { abstract state idle; ref state cruising; transition first idle then cruising; }`;
    await draw(parse(body), (host) => {
      expect(stereotypesOf(blockOf(host, 'sense'))).toEqual(['«#Safety action»']);
      expect(stereotypesOf(blockOf(host, 'press'))[0]).toBe('«ref action»');
      expect(stereotypesOf(blockOf(host, 'steer'))).toEqual(['«ref action»']);
      expect(stereotypesOf(blockOf(host, 'idle'))).toEqual(['«abstract state»']);
      expect(stereotypesOf(blockOf(host, 'cruising'))).toEqual(['«ref state»']);
    });
  });

  it('does not give an owner the prefixes of its members', () => {
    const db = parse('part def Car { abstract ref part owner; ref attribute plate; } part van { ref #Safety part owner; }');
    expect(db.getPartDefs()[0]).not.toHaveProperty('prefixes');
    expect(db.getRootPartUsages()[0]).not.toHaveProperty('prefixes');
    expect(db.getRootPartUsages()[0]).not.toHaveProperty('metadataKeyword');
    expect(db.getRootPartUsages()[0]?.children?.[0]).toMatchObject({ prefixes: ['ref'], metadataKeyword: '#Safety' });
  });

  it('shows prefixes in compartment rows', async () => {
    const body = `part def Person;
      part def Car { ref part driver : Person; #Safety part belt : Person; ref attribute plate : String; }
      variation part def Engine { variant part petrol : Person; variant ref part shared : Person; }`;
    await draw(parse(body), (host) => {
      const rows = (title: string): string[] =>
        [...blockOf(host, title).querySelectorAll('.sysml-item')].map((row) => row.textContent ?? '');
      expect(rows('Car')).toEqual(['ref driver : Person', '#Safety belt : Person', 'ref plate : String']);
      expect(rows('Engine')).toEqual(['petrol : Person', 'ref shared : Person']);
    });
  });
});

describe('reference and unresolved outlines', () => {
  it('dashes references, dots unresolved names, and leaves other usages solid', async () => {
    const body = `part def Person;
      part car { ref part owner : Person; part seat : Person; }
      part wheel : MissingWheel;
      state def Park;
      state def Driving { ref state cruising : Park; state parked : Park; }`;
    await draw(parse(body), (host) => {
      const reference = { dash: '6 4', stroke: '#1e293b' };
      const solid = { dash: undefined, stroke: '#1e293b' };
      expect(outlineOf(blockOf(host, 'owner : Person'))).toEqual(reference);
      expect(outlineOf(blockOf(host, 'cruising'))).toEqual(reference);
      expect(outlineOf(blockOf(host, 'seat : Person'))).toEqual(solid);
      expect(outlineOf(blockOf(host, 'parked'))).toEqual(solid);
      expect(outlineOf(blockOf(host, 'car'))).toEqual(solid);
      expect(outlineOf(blockOf(host, 'MissingWheel'))).toEqual({ dash: '1 4', stroke: '#64748b' });
    });
  });

  it('fits the longest keyword line inside its frame', async () => {
    await draw(parse('abstract #RadioRegulated #HandSoldered part def A; abstract ref #RadioRegulated #HandSoldered part b;'), (host) => {
      for (const name of ['A', 'b']) {
        const block = blockOf(host, name);
        const width = Number(block.querySelector('.sysml-block-frame')?.getAttribute('width'));
        expect(width).toBeGreaterThan((stereotypesOf(block)[0] ?? '').length * 6.5);
      }
    });
  });

  it('draws every form in the reference model', async () => {
    const db = new SysmlDB();
    parseSysml(readFileSync('dev/models/prefixes.sysml', 'utf8'), db);
    await draw(db, (host) => {
      expect(host.querySelectorAll('.sysml-ref')).toHaveLength(2);
      expect(host.querySelector('.sysml-unresolved')).not.toBeNull();
      expect(host.textContent).toContain('«#Safety #Critical part def»');
    });
  });
});
