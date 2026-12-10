import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';

export async function resolveStudentPlatform(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const headerKey = (req.header('x-platform-id') || '').trim();
    const originHeader = (req.header('origin') || '').trim();

    let hostFromOrigin = '';
    if (originHeader) {
      try {
        hostFromOrigin = new URL(originHeader).host.toLowerCase();
      } catch {
        hostFromOrigin = '';
      }
    }

    let row:
      | { id: string; platform_key: string; name: string; is_active: boolean }
      | undefined;

    if (headerKey) {
      const byKey = await db.query<{
        id: string;
        platform_key: string;
        name: string;
        is_active: boolean;
      }>(
        `SELECT id, platform_key, name, is_active
         FROM platforms
         WHERE platform_key = $1 OR id::text = $1
         LIMIT 1`,
        [headerKey]
      );
      row = byKey.rows[0];
    }

    if (!row && hostFromOrigin) {
      const byDomain = await db.query<{
        id: string;
        platform_key: string;
        name: string;
        is_active: boolean;
      }>(
        `SELECT p.id, p.platform_key, p.name, p.is_active
         FROM platform_domains pd
         JOIN platforms p ON p.id = pd.platform_id
         WHERE LOWER(pd.domain) = $1
         LIMIT 1`,
        [hostFromOrigin]
      );
      row = byDomain.rows[0];
    }

    // Fallback to primary default platform if none specified in local dev
    if (!row && !headerKey) {
      const fallback = await db.query<{
        id: string;
        platform_key: string;
        name: string;
        is_active: boolean;
      }>(
        `SELECT id, platform_key, name, is_active
         FROM platforms
         ORDER BY created_at ASC
         LIMIT 1`
      );
      row = fallback.rows[0];
    }

    if (row && !row.is_active) {
      res.status(503).json({
        code: 'PLATFORM_DISABLED',
        message: `${row.name} is currently undergoing maintenance or has been deactivated.`,
      });
      return;
    }

    if (row) {
      req.platform = {
        id: row.id,
        platformKey: row.platform_key,
        name: row.name,
        isActive: row.is_active,
      };
    }

    next();
  } catch (err) {
    next(err);
  }
}
