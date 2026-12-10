import { DbClient } from '../db/index.js';

export function normalizeBaseName(fullName: string): string {
  const ascii = fullName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ');

  const tokens = ascii.split(/\s+/).filter(Boolean);
  let base = tokens[0] || 'student';
  if (base.length < 2) {
    base = tokens.join('') || 'student';
  }
  return base.slice(0, 24);
}

export async function generateUniqueUsername(
  client: DbClient,
  fullName: string,
  attemptOffset = 0
): Promise<string> {
  const base = normalizeBaseName(fullName);
  const rootCandidate = `${base}.gurukulsetu`;

  const existingRes = await client.query<{ username: string }>(
    `SELECT username FROM student_profiles
     WHERE username = $1 OR username LIKE $2`,
    [rootCandidate, `${rootCandidate}%`]
  );

  const existingSet = new Set(existingRes.rows.map((r) => r.username.toLowerCase()));

  if (attemptOffset === 0 && !existingSet.has(rootCandidate)) {
    return rootCandidate;
  }

  let nextNum = Math.max(1, attemptOffset);
  for (let i = 0; i < 1000; i++) {
    const suffix = String(nextNum).padStart(2, '0');
    const candidate = `${rootCandidate}${suffix}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
    nextNum++;
  }

  const randomSuffix = Math.floor(100000 + Math.random() * 900000);
  return `${rootCandidate}${randomSuffix}`;
}
