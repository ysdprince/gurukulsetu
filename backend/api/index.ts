import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../src/app.js';
import { initDbConnection } from '../src/db/index.js';
import { env } from '../src/config/env.js';

const app = createApp();
let readyPromise: Promise<void> | null = null;

async function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      if (env.dbDriver === 'pg' && !env.databaseUrl) {
        throw new Error('DATABASE_URL must be configured for production deployment.');
      }
      await initDbConnection();
    })();
  }
  return readyPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await ensureReady();
  return app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1]);
}
