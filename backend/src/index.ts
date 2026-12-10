import { env } from './config/env.js';
import { initDbConnection } from './db/index.js';
import { runMigrations } from './db/migrator.js';
import { ensureLocalStorageDirs } from './services/storage.js';
import { createApp } from './app.js';

async function bootstrap() {
  await initDbConnection();
  await runMigrations();
  ensureLocalStorageDirs();

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`GurukulSetu Central API running on ${env.apiBaseUrl} (port ${env.port}, db=${env.dbDriver})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start GurukulSetu API:', err);
  process.exit(1);
});
