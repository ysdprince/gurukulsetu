import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, withTransaction } from '../db/index.js';
import { env } from '../config/env.js';

export const STUDENT_COOKIE_NAME = 'gs_student_session';
export const ADMIN_COOKIE_NAME = 'gs_admin_session';

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function hashToken(rawToken: string): string {
  return crypto.createHmac('sha256', env.sessionSecret).update(rawToken).digest('hex');
}

export function generateRawToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.secureCookies || env.cookieSameSite === 'none',
    path: '/',
    maxAge: SESSION_TTL_MS,
    ...(env.cookieDomain ? { domain: env.cookieDomain } : {}),
  };
}

export function getClearCookieOptions() {
  return {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.secureCookies || env.cookieSameSite === 'none',
    path: '/',
    ...(env.cookieDomain ? { domain: env.cookieDomain } : {}),
  };
}

export interface AuthenticatedStudent {
  userId: string;
  email: string;
  fullName: string;
  username: string;
  mobileNumber: string;
  accountStatus: string;
  emailVerified: boolean;
  sessionId: string;
  sessionVersion: number;
}

export interface AuthenticatedAdmin {
  adminId: string;
  username: string;
  email: string | null;
  fullName: string;
  mustChangePassword: boolean;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      student?: AuthenticatedStudent;
      admin?: AuthenticatedAdmin;
      platform?: {
        id: string;
        platformKey: string;
        name: string;
        isActive: boolean;
      };
    }
  }
}

export async function createStudentSession(params: {
  userId: string;
  platformId?: string | null;
  deviceInfo?: string;
  userAgent?: string;
  ipAddress?: string;
}): Promise<{ rawToken: string; sessionId: string; sessionVersion: number }> {
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  return withTransaction(async (client) => {
    const updatedUser = await client.query<{ session_version: number }>(
      `UPDATE users
       SET session_version = session_version + 1,
           last_login_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
       RETURNING session_version`,
      [params.userId]
    );

    if (updatedUser.rows.length === 0) {
      throw new Error('User not found');
    }

    const newVersion = updatedUser.rows[0].session_version;

    // Invalidate ALL previous active sessions for this student (One-Device Login enforcement)
    await client.query(
      `UPDATE sessions
       SET is_active = FALSE,
           invalidated_reason = 'LOGGED_IN_ANOTHER_DEVICE',
           invalidated_at = NOW()
       WHERE subject_type = 'student' AND user_id = $1 AND is_active = TRUE`,
      [params.userId]
    );

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO sessions (
         subject_type, user_id, platform_id, token_hash, session_version,
         device_info, user_agent, ip_address, is_active, expires_at
       ) VALUES ('student', $1, $2, $3, $4, $5, $6, $7, TRUE, $8)
       RETURNING id`,
      [
        params.userId,
        params.platformId ?? null,
        tokenHash,
        newVersion,
        params.deviceInfo || 'Web Browser',
        params.userAgent || '',
        params.ipAddress || '',
        expiresAt,
      ]
    );

    return {
      rawToken,
      sessionId: inserted.rows[0].id,
      sessionVersion: newVersion,
    };
  });
}

export async function createAdminSession(params: {
  adminId: string;
  deviceInfo?: string;
  userAgent?: string;
  ipAddress?: string;
}): Promise<{ rawToken: string; sessionId: string }> {
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  return withTransaction(async (client) => {
    const adminRes = await client.query<{ session_version: number }>(
      `UPDATE admin_users
       SET last_login_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING session_version`,
      [params.adminId]
    );
    if (adminRes.rows.length === 0) {
      throw new Error('Admin not found');
    }
    const version = adminRes.rows[0].session_version;

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO sessions (
         subject_type, admin_user_id, token_hash, session_version,
         device_info, user_agent, ip_address, is_active, expires_at
       ) VALUES ('admin', $1, $2, $3, $4, $5, $6, TRUE, $7)
       RETURNING id`,
      [
        params.adminId,
        tokenHash,
        version,
        params.deviceInfo || 'Admin Portal',
        params.userAgent || '',
        params.ipAddress || '',
        expiresAt,
      ]
    );

    return { rawToken, sessionId: inserted.rows[0].id };
  });
}

export async function requireStudentAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rawToken = req.cookies?.[STUDENT_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      res.status(401).json({ code: 'UNAUTHENTICATED', message: 'Authentication required' });
      return;
    }

    const tokenHash = hashToken(rawToken);
    const result = await db.query<{
      session_id: string;
      session_is_active: boolean;
      invalidated_reason: string | null;
      session_version: number;
      expires_at: string;
      user_id: string;
      email: string;
      account_status: string;
      email_verified: boolean;
      user_session_version: number;
      full_name: string;
      username: string;
      mobile_number: string;
    }>(
      `SELECT
         s.id AS session_id,
         s.is_active AS session_is_active,
         s.invalidated_reason,
         s.session_version,
         s.expires_at,
         u.id AS user_id,
         u.email,
         u.account_status,
         u.email_verified,
         u.session_version AS user_session_version,
         sp.full_name,
         sp.username,
         sp.mobile_number
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE s.token_hash = $1 AND s.subject_type = 'student'
       LIMIT 1`,
      [tokenHash]
    );

    if (result.rows.length === 0) {
      res.clearCookie(STUDENT_COOKIE_NAME, getClearCookieOptions());
      res.status(401).json({ code: 'INVALID_SESSION', message: 'Session is invalid or expired. Please log in again.' });
      return;
    }

    const row = result.rows[0];

    if (row.invalidated_reason === 'LOGGED_IN_ANOTHER_DEVICE' || (!row.session_is_active && row.session_version !== row.user_session_version)) {
      res.clearCookie(STUDENT_COOKIE_NAME, getClearCookieOptions());
      res.status(401).json({
        code: 'SESSION_REPLACED',
        message: 'Your account has been logged in on another device. Please log in again.',
      });
      return;
    }

    if (!row.session_is_active || new Date(row.expires_at).getTime() <= Date.now()) {
      res.clearCookie(STUDENT_COOKIE_NAME, getClearCookieOptions());
      res.status(401).json({
        code: 'SESSION_EXPIRED',
        message: 'Your session has expired or been revoked. Please log in again.',
      });
      return;
    }

    if (row.session_version !== row.user_session_version) {
      res.clearCookie(STUDENT_COOKIE_NAME, getClearCookieOptions());
      res.status(401).json({
        code: 'SESSION_REPLACED',
        message: 'Your account has been logged in on another device. Please log in again.',
      });
      return;
    }

    if (row.account_status !== 'active') {
      res.clearCookie(STUDENT_COOKIE_NAME, getClearCookieOptions());
      res.status(403).json({
        code: 'ACCOUNT_INACTIVE',
        message: `Your account is currently ${row.account_status}. Please contact GurukulSetu support.`,
      });
      return;
    }

    // Update last seen timestamp asynchronously
    db.query('UPDATE sessions SET last_seen_at = NOW() WHERE id = $1', [row.session_id]).catch(() => {});

    req.student = {
      userId: row.user_id,
      email: row.email,
      fullName: row.full_name,
      username: row.username,
      mobileNumber: row.mobile_number,
      accountStatus: row.account_status,
      emailVerified: row.email_verified,
      sessionId: row.session_id,
      sessionVersion: row.session_version,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdminAuth(options?: { allowMustChangePassword?: boolean }) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawToken = req.cookies?.[ADMIN_COOKIE_NAME];
      if (!rawToken || typeof rawToken !== 'string') {
        res.status(401).json({ code: 'ADMIN_UNAUTHENTICATED', message: 'Admin authentication required' });
        return;
      }

      const tokenHash = hashToken(rawToken);
      const result = await db.query<{
        session_id: string;
        session_is_active: boolean;
        session_version: number;
        expires_at: string;
        admin_id: string;
        username: string;
        email: string | null;
        full_name: string;
        must_change_password: boolean;
        admin_is_active: boolean;
        admin_session_version: number;
      }>(
        `SELECT
           s.id AS session_id,
           s.is_active AS session_is_active,
           s.session_version,
           s.expires_at,
           a.id AS admin_id,
           a.username,
           a.email,
           a.full_name,
           a.must_change_password,
           a.is_active AS admin_is_active,
           a.session_version AS admin_session_version
         FROM sessions s
         JOIN admin_users a ON a.id = s.admin_user_id
         WHERE s.token_hash = $1 AND s.subject_type = 'admin'
         LIMIT 1`,
        [tokenHash]
      );

      if (result.rows.length === 0) {
        res.clearCookie(ADMIN_COOKIE_NAME, getClearCookieOptions());
        res.status(401).json({ code: 'ADMIN_INVALID_SESSION', message: 'Admin session invalid' });
        return;
      }

      const row = result.rows[0];
      if (
        !row.session_is_active ||
        !row.admin_is_active ||
        row.session_version !== row.admin_session_version ||
        new Date(row.expires_at).getTime() <= Date.now()
      ) {
        res.clearCookie(ADMIN_COOKIE_NAME, getClearCookieOptions());
        res.status(401).json({ code: 'ADMIN_SESSION_EXPIRED', message: 'Admin session expired' });
        return;
      }

      if (row.must_change_password && !options?.allowMustChangePassword) {
        res.status(403).json({
          code: 'PASSWORD_CHANGE_REQUIRED',
          message: 'You must change your initial password before accessing the Admin dashboard.',
        });
        return;
      }

      db.query('UPDATE sessions SET last_seen_at = NOW() WHERE id = $1', [row.session_id]).catch(() => {});

      req.admin = {
        adminId: row.admin_id,
        username: row.username,
        email: row.email,
        fullName: row.full_name,
        mustChangePassword: row.must_change_password,
        sessionId: row.session_id,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}
