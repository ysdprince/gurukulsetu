import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
}

let pgPool: pg.Pool | null = null;
let pgliteInstance: PGlite | null = null;
let activeDriver: 'pg' | 'pglite' = env.dbDriver;

export async function initDbConnection(options?: { memory?: boolean }): Promise<void> {
  if (options?.memory) {
    activeDriver = 'pglite';
    pgliteInstance = new PGlite();
    await pgliteInstance.waitReady;
    return;
  }

  if (env.dbDriver === 'pg' && env.databaseUrl) {
    activeDriver = 'pg';
    const needsSsl =
      env.databaseSsl ||
      env.databaseUrl.includes('sslmode=require') ||
      (env.isProd && !env.databaseUrl.includes('localhost'));
    pgPool = new pg.Pool({
      connectionString: env.databaseUrl,
      max: process.env.VERCEL ? 5 : 20,
      idleTimeoutMillis: 30000,
      ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    await pgPool.query('SELECT 1');
    return;
  }

  activeDriver = 'pglite';
  const dir = path.resolve(env.pgliteDataDir);
  fs.mkdirSync(dir, { recursive: true });
  pgliteInstance = new PGlite(dir);
  await pgliteInstance.waitReady;
}

export async function closeDbConnection(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
  }
}

export const db: DbClient = {
  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    if (activeDriver === 'pg') {
      if (!pgPool) {
        await initDbConnection();
      }
      const res = await pgPool!.query(sql, params);
      return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
    }
    if (!pgliteInstance) {
      await initDbConnection();
    }
    const res = await pgliteInstance!.query<T>(sql, params);
    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
  },
};

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  if (activeDriver === 'pg') {
    if (!pgPool) await initDbConnection();
    const client = await pgPool!.connect();
    try {
      await client.query('BEGIN');
      const wrapped: DbClient = {
        async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
          const res = await client.query(sql, params);
          return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
        },
      };
      const result = await fn(wrapped);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  if (!pgliteInstance) await initDbConnection();
  return pgliteInstance!.transaction(async (tx) => {
    const wrapped: DbClient = {
      async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
        const res = await tx.query<R>(sql, params);
        return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
      },
    };
    return fn(wrapped);
  });
}
