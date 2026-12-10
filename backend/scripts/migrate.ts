import { initDbConnection, closeDbConnection } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrator.js';

async function main() {
  await initDbConnection();
  const applied = await runMigrations();
  console.log('Migrations completed. Newly applied:', applied.length ? applied : 'none (up to date)');
  await closeDbConnection();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
