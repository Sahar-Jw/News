import 'dotenv/config';
import 'reflect-metadata';
import { writeFileSync, mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import dataSource from './data-source';

/**
 * Writes the complete PostgreSQL schema (tables, indexes, constraints) that matches the entities to a .sql file, and runs NOTHING.
 *   npm run schema:sql                      -> sql/schema.postgres.sql
 *   npm run schema:sql -- path/to/out.sql
 * Point DB_* at an EMPTY database: the "differences" TypeORM reports against an empty database are exactly the full schema.
 */
(async () => {
  const out = resolve(process.argv[2] ?? 'sql/schema.postgres.sql');
  await dataSource.initialize();
  try {
    const log = await dataSource.driver.createSchemaBuilder().log();
    const body = log.upQueries.map((q) => `${q.query};`).join('\n\n');
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(
      out,
      `-- PostgreSQL schema generated from the TypeORM entities (npm run schema:sql). Do not edit by hand.\n` +
        `-- Load it into an EMPTY database, then record the migrations as applied:\n` +
        `--   psql "$DATABASE_URL" -f sql/schema.postgres.sql && npm run migration:baseline:prod -- all\n\n` +
        `${body}\n`,
    );
    console.log(`${log.upQueries.length} statements written to ${out}`);
  } finally {
    await dataSource.destroy();
  }
})().catch((e) => { console.error(e); process.exit(1); });
