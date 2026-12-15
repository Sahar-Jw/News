import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { migrationsInCode, parseBaselineSetting } from './migration-history';

const DIR = join(__dirname, 'migrations');

describe('parseBaselineSetting (MIGRATIONS_BASELINE)', () => {
  it.each([[undefined], [''], ['false'], ['0'], ['no'], ['  FALSE ']])('%p switches it off', (v) => {
    expect(parseBaselineSetting(v)).toEqual({ on: false });
  });
  it('"all" / "true" baseline everything', () => {
    expect(parseBaselineSetting('all')).toEqual({ on: true });
    expect(parseBaselineSetting('true')).toEqual({ on: true });
  });
  it('a long number is a timestamp limit', () => {
    expect(parseBaselineSetting('1767500000000')).toEqual({ on: true, upTo: 1767500000000 });
  });
});

describe('migrations shipped with the code', () => {
  const list = migrationsInCode();

  // Two older pairs already share a timestamp (their names differ, so TypeORM records both). Do not add new ones: with equal
  // timestamps the run order between the two is not something to rely on.
  const LEGACY_SHARED = new Set([1765800000000, 1766700000000]);

  it('are found, in timestamp order, with unique names', () => {
    expect(list.length).toBeGreaterThan(10);
    const stamps = list.map((m) => m.timestamp);
    expect(stamps).toEqual([...stamps].sort((a, b) => a - b));
    const names = list.map((m) => m.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('do not reuse a timestamp (except the two legacy pairs)', () => {
    const seen = new Set<number>();
    const clash = list.filter((m) => (seen.has(m.timestamp) ? true : (seen.add(m.timestamp), false))).filter((m) => !LEGACY_SHARED.has(m.timestamp));
    expect(clash.map((m) => m.name)).toEqual([]);
  });

  it('each file declares the class TypeORM will record (Name + timestamp) with a matching `name`', () => {
    for (const f of readdirSync(DIR).filter((x) => /^\d+-.+\.ts$/.test(x))) {
      const [, ts, name] = /^(\d+)-([A-Za-z0-9]+)\.ts$/.exec(f)!;
      const src = readFileSync(join(DIR, f), 'utf8');
      expect(src).toContain(`export class ${name}${ts} `);
      expect(src).toContain(`name = '${name}${ts}'`);
      expect(src).toMatch(/async down\(/); // every migration can be reverted
    }
  });
});
