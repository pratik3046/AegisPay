import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { Database } from './types';

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
  kyselyDb?: Kysely<Database>;
};

const pool =
  globalForDb.pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 20,
  });

export const db =
  globalForDb.kyselyDb ??
  new Kysely<Database>({
    dialect: new PostgresDialect({ pool }),
  });

if (process.env.NODE_ENV !== 'production') {
  globalForDb.pgPool = pool;
  globalForDb.kyselyDb = db;
}