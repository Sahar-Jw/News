// Restore drill: dumps the database of DB_NAME, restores it into RESTORE_DB_NAME (same server, schema already loaded) and compares every table's row count.
// Run after `npm run build`. It only READS from DB_NAME. RESTORE_DB_NAME is overwritten, so it must be a spare database.
import { createRequire } from 'node:module';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
const require = createRequire(import.meta.url);
const { DataSource } = require('typeorm');
const { dumpDatabase, restoreDatabase, tableOrder } = require('../dist/modules/backup/backup-core');

const { DB_NAME, RESTORE_DB_NAME } = process.env;
if (!RESTORE_DB_NAME || RESTORE_DB_NAME === DB_NAME) throw new Error('Set RESTORE_DB_NAME to a spare database, different from DB_NAME');
const base = require('../dist/database/data-source').default.options;
const source = await new DataSource(base).initialize();
const target = await new DataSource({ ...base, database: RESTORE_DB_NAME }).initialize();
const file = `${tmpdir()}/restore-drill-${Date.now()}.json.gz`;
const counts = async (ds) => {
  const { schema, tables } = await tableOrder(ds);
  const out = {};
  for (const t of tables) out[t] = Number((await ds.query(`SELECT COUNT(*) AS n FROM "${schema}"."${t}"`))[0].n);
  return out;
};
try {
  await dumpDatabase(source, file, null);
  await restoreDatabase(target, file, null);
  const [a, b] = [await counts(source), await counts(target)];
  const bad = Object.keys(a).filter((t) => a[t] !== b[t]);
  if (bad.length) throw new Error(`Row counts differ: ${bad.map((t) => `${t} ${a[t]} != ${b[t]}`).join(', ')}`);
  console.log(`Restore drill passed: ${Object.keys(a).length} tables, ${Object.values(a).reduce((x, y) => x + y, 0)} rows.`);
} finally {
  rmSync(file, { force: true });
  await source.destroy();
  await target.destroy();
}
