import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { validateStrongPassword } from '@gurukulsetu/shared';
import { db, withTransaction } from '../db/index.js';
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  getClearCookieOptions,
  getCookieOptions,
  hashToken,
  requireAdminAuth,
} from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { HttpError } from '../middleware/errorHandler.js';
import { logActivity } from '../services/activity.js';

const router = Router();

const adminLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyPrefix: 'admin-auth',
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/login', adminLoginLimiter, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const found = await db.query<{
      id: string;
      username: string;
      email: string | null;
      full_name: string;
      password_hash: string;
      must_change_password: boolean;
      is_active: boolean;
      last_login_at: string | null;
    }>(
      `SELECT id, username, email, full_name, password_hash, must_change_password, is_active, last_login_at
       FROM admin_users
       WHERE LOWER(username) = LOWER($1)
       LIMIT 1`,
      [data.username]
    );

    if (found.rows.length === 0) {
      throw new HttpError(401, 'Invalid admin username or password.', 'INVALID_CREDENTIALS');
    }

    const admin = found.rows[0];
    if (!admin.is_active) {
      throw new HttpError(403, 'This administrator account is disabled.', 'ADMIN_DISABLED');
    }

    const valid = await bcrypt.compare(data.password, admin.password_hash);
    if (!valid) {
      throw new HttpError(401, 'Invalid admin username or password.', 'INVALID_CREDENTIALS');
    }

    const session = await createAdminSession({
      adminId: admin.id,
      deviceInfo: 'GurukulSetu Admin Portal',
      userAgent: req.header('user-agent') || '',
      ipAddress: req.ip || '',
    });

    await logActivity({
      actorType: 'admin',
      actorAdminId: admin.id,
      action: 'ADMIN_LOGIN',
      entityType: 'admin_user',
      entityId: admin.id,
      ipAddress: req.ip,
    });

    res.cookie(ADMIN_COOKIE_NAME, session.rawToken, getCookieOptions());
    res.json({
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        fullName: admin.full_name,
        role: 'admin',
        mustChangePassword: admin.must_change_password,
        lastLoginAt: admin.last_login_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[ADMIN_COOKIE_NAME];
    if (rawToken && typeof rawToken === 'string') {
      await db.query(
        `UPDATE sessions
         SET is_active = FALSE, invalidated_reason = 'ADMIN_LOGOUT', invalidated_at = NOW()
         WHERE token_hash = $1 AND subject_type = 'admin'`,
        [hashToken(rawToken)]
      );
    }
    res.clearCookie(ADMIN_COOKIE_NAME, getClearCookieOptions());
    res.json({ message: 'Admin logged out.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAdminAuth({ allowMustChangePassword: true }), async (req, res) => {
  res.json({
    admin: {
      id: req.admin!.adminId,
      username: req.admin!.username,
      email: req.admin!.email,
      fullName: req.admin!.fullName,
      role: 'admin',
      mustChangePassword: req.admin!.mustChangePassword,
    },
  });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string(),
});

router.post(
  '/change-password',
  requireAdminAuth({ allowMustChangePassword: true }),
  async (req, res, next) => {
    try {
      const data = changePasswordSchema.parse(req.body);
      const pw = validateStrongPassword(data.newPassword);
      if (!pw.valid) {
        throw new HttpError(400, pw.errors[0]);
      }

      if (data.currentPassword === data.newPassword) {
        throw new HttpError(400, 'New password must be different from your current password.');
      }

      await withTransaction(async (client) => {
        const resAdmin = await client.query<{ password_hash: string }>(
          'SELECT password_hash FROM admin_users WHERE id = $1',
          [req.admin!.adminId]
        );
        const ok = await bcrypt.compare(data.currentPassword, resAdmin.rows[0].password_hash);
        if (!ok) {
          throw new HttpError(400, 'Current password is incorrect.');
        }

        const nextHash = await bcrypt.hash(data.newPassword, 12);
        const updated = await client.query<{ session_version: number }>(
          `UPDATE admin_users
           SET password_hash = $1,
               must_change_password = FALSE,
               session_version = session_version + 1,
               updated_at = NOW()
           WHERE id = $2
           RETURNING session_version`,
          [nextHash, req.admin!.adminId]
        );

        const newVersion = updated.rows[0].session_version;
        await client.query('UPDATE sessions SET session_version = $1 WHERE id = $2', [
          newVersion,
          req.admin!.sessionId,
        ]);
        await client.query(
          `UPDATE sessions
           SET is_active = FALSE, invalidated_reason = 'PASSWORD_CHANGED', invalidated_at = NOW()
           WHERE subject_type = 'admin' AND admin_user_id = $1 AND id <> $2 AND is_active = TRUE`,
          [req.admin!.adminId, req.admin!.sessionId]
        );
      });

      await logActivity({
        actorType: 'admin',
        actorAdminId: req.admin!.adminId,
        action: 'ADMIN_PASSWORD_CHANGED',
        entityType: 'admin_user',
        entityId: req.admin!.adminId,
        ipAddress: req.ip,
      });

      res.json({ message: 'Admin password updated successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

const updateSettingsSchema = z.object({
  username: z.string().trim().min(3).max(100),
  fullName: z.string().trim().min(2).max(150),
  email: z.string().trim().email().optional().nullable(),
  currentPassword: z.string().optional(),
  newPassword: z.string().optional(),
});

router.patch('/settings', requireAdminAuth(), async (req, res, next) => {
  try {
    const data = updateSettingsSchema.parse(req.body);
    const adminRow = await db.query<{
      username: string;
      password_hash: string;
    }>('SELECT username, password_hash FROM admin_users WHERE id = $1', [req.admin!.adminId]);

    const changingUsername = data.username.toLowerCase() !== adminRow.rows[0].username.toLowerCase();
    const changingPassword = Boolean(data.newPassword && data.newPassword.length > 0);

    if (changingUsername || changingPassword) {
      if (!data.currentPassword) {
        throw new HttpError(400, 'Current password is required to change username or password.');
      }
      const valid = await bcrypt.compare(data.currentPassword, adminRow.rows[0].password_hash);
      if (!valid) {
        throw new HttpError(400, 'Current password is incorrect.');
      }
    }

    if (changingUsername) {
      const dup = await db.query<{ id: string }>(
        'SELECT id FROM admin_users WHERE LOWER(username) = LOWER($1) AND id <> $2',
        [data.username, req.admin!.adminId]
      );
      if (dup.rows.length > 0) {
        throw new HttpError(409, 'This admin username is already taken.');
      }
    }

    let nextHash: string | null = null;
    if (changingPassword && data.newPassword) {
      const pw = validateStrongPassword(data.newPassword);
      if (!pw.valid) {
        throw new HttpError(400, pw.errors[0]);
      }
      nextHash = await bcrypt.hash(data.newPassword, 12);
    }

    await db.query(
      `UPDATE admin_users
       SET username = $1,
           full_name = $2,
           email = $3,
           password_hash = COALESCE($4, password_hash),
           updated_at = NOW()
       WHERE id = $5`,
      [data.username, data.fullName, data.email ?? null, nextHash, req.admin!.adminId]
    );

    res.json({ message: 'Admin settings updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
