import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { db } from './index.js';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

export async function runMigrations(): Promise<string[]> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(64) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedRows = await db.query<{ version: string }>('SELECT version FROM schema_migrations');
  const applied = new Set(appliedRows.rows.map((r) => r.version));
  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    // Execute statements cleanly for both pg and pglite
    const statements = splitSqlStatements(sql);
    for (const stmt of statements) {
      if (stmt.trim()) {
        await db.query(stmt);
      }
    }
    await db.query('INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING', [file]);
    newlyApplied.push(file);
  }

  await ensureInitialAdmin();
  return newlyApplied;
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        current += ch;
      }
      continue;
    }

    if (!inSingleQuote && ch === '-' && next === '-') {
      inLineComment = true;
      i++;
      continue;
    }

    if (ch === "'") {
      if (inSingleQuote && next === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      current += ch;
      continue;
    }

    if (!inSingleQuote && ch === ';') {
      if (current.trim()) {
        statements.push(current.trim());
      }
      current = '';
      continue;
    }

    current += ch;
  }

  if (current.trim()) {
    statements.push(current.trim());
  }

  return statements;
}

export async function ensureInitialAdmin(): Promise<void> {
  const existing = await db.query<{ id: string }>('SELECT id FROM admin_users LIMIT 1');
  if (existing.rows.length > 0) return;

  if (!env.adminInitialUsername || !env.adminInitialPassword) {
    return;
  }

  const passwordHash = await bcrypt.hash(env.adminInitialPassword, 12);
  await db.query(
    `INSERT INTO admin_users (username, email, full_name, password_hash, must_change_password)
     VALUES ($1, $2, $3, $4, TRUE)
     ON CONFLICT (username) DO NOTHING`,
    [env.adminInitialUsername, env.adminInitialEmail, env.adminInitialName, passwordHash]
  );
}
