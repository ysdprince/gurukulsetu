import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { isValidMobile, validateStrongPassword } from '@gurukulsetu/shared';
import { db, withTransaction } from '../db/index.js';
import { env } from '../config/env.js';
import {
  STUDENT_COOKIE_NAME,
  createStudentSession,
  getClearCookieOptions,
  getCookieOptions,
  hashToken,
  requireStudentAuth,
} from '../middleware/auth.js';
import { resolveStudentPlatform } from '../middleware/platform.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { HttpError } from '../middleware/errorHandler.js';
import { generateUniqueUsername } from '../services/username.js';
import { sendVerificationEmail } from '../services/email.js';
import { logActivity } from '../services/activity.js';

const router = Router();

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  keyPrefix: 'student-auth',
});

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full Name must be at least 2 characters').max(150),
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
    mobileNumber: z.string().trim().refine(isValidMobile, 'Please enter a valid mobile number (10-15 digits)'),
    password: z.string(),
    confirmPassword: z.string(),
  })
  .superRefine((val, ctx) => {
    const pw = validateStrongPassword(val.password);
    if (!pw.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['password'],
        message: pw.errors[0],
      });
    }
    if (val.password !== val.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }
  });

router.post('/register', authLimiter, resolveStudentPlatform, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(data.password, 12);
    const rawVerifyToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawVerifyToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    let created: { userId: string; username: string; createdAt: string } | null = null;
    const maxAttempts = 6;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        created = await withTransaction(async (client) => {
          const existingEmail = await client.query<{ id: string }>(
            'SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
            [data.email]
          );
          if (existingEmail.rows.length > 0) {
            throw new HttpError(409, 'An account with this email address already exists.', 'DUPLICATE_EMAIL');
          }

          const username = await generateUniqueUsername(client, data.fullName, attempt);

          const userRes = await client.query<{ id: string; created_at: string }>(
            `INSERT INTO users (email, password_hash, role, account_status, email_verified, registered_platform_id)
             VALUES ($1, $2, 'student', 'active', FALSE, $3)
             RETURNING id, created_at`,
            [data.email, passwordHash, req.platform?.id ?? null]
          );
          const userId = userRes.rows[0].id;

          await client.query(
            `INSERT INTO student_profiles (user_id, full_name, username, mobile_number)
             VALUES ($1, $2, $3, $4)`,
            [userId, data.fullName, username, data.mobileNumber]
          );

          await client.query(
            `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
             VALUES ($1, $2, $3)`,
            [userId, tokenHash, expiresAt]
          );

          return {
            userId,
            username,
            createdAt: userRes.rows[0].created_at,
          };
        });
        break;
      } catch (txErr: unknown) {
        const pgErr = txErr as { code?: string; constraint?: string; detail?: string; message?: string };
        const isUniqueViolation = pgErr?.code === '23505';
        const isUsernameConflict =
          isUniqueViolation &&
          (String(pgErr.constraint || '').includes('username') ||
            String(pgErr.detail || '').includes('username') ||
            String(pgErr.message || '').includes('username'));

        if (isUsernameConflict && attempt < maxAttempts - 1) {
          continue;
        }
        if (
          isUniqueViolation &&
          (String(pgErr.constraint || '').includes('email') ||
            String(pgErr.detail || '').includes('email'))
        ) {
          throw new HttpError(409, 'An account with this email address already exists.', 'DUPLICATE_EMAIL');
        }
        throw txErr;
      }
    }

    if (!created) {
      throw new HttpError(500, 'Could not allocate a unique username. Please try again.');
    }

    const origin = req.header('origin') || env.studentAppUrl;
    const verificationUrl = `${origin.replace(/\/+$/, '')}/verify-email?token=${rawVerifyToken}`;

    await sendVerificationEmail({
      email: data.email,
      fullName: data.fullName,
      username: created.username,
      verificationUrl,
    });

    await logActivity({
      actorType: 'student',
      actorUserId: created.userId,
      platformId: req.platform?.id ?? null,
      action: 'STUDENT_REGISTERED',
      entityType: 'user',
      entityId: created.userId,
      metadata: { username: created.username, email: data.email },
      ipAddress: req.ip,
    });

    res.status(201).json({
      message: 'Registration successful! Please check your email to verify your account.',
      student: {
        id: created.userId,
        email: data.email,
        fullName: data.fullName,
        username: created.username,
        mobileNumber: data.mobileNumber,
      },
      ...(env.nodeEnv !== 'production' ? { devVerificationToken: rawVerifyToken } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-email', async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token) {
      throw new HttpError(400, 'Verification token is required.', 'INVALID_TOKEN');
    }

    const tokenHash = hashToken(token);
    await withTransaction(async (client) => {
      const found = await client.query<{
        id: string;
        user_id: string;
        expires_at: string;
        used_at: string | null;
      }>(
        `SELECT id, user_id, expires_at, used_at
         FROM email_verification_tokens
         WHERE token_hash = $1
         LIMIT 1`,
        [tokenHash]
      );

      if (found.rows.length === 0) {
        throw new HttpError(400, 'Invalid or expired verification link.', 'INVALID_TOKEN');
      }
      const row = found.rows[0];
      if (row.used_at) {
        throw new HttpError(400, 'This verification link has already been used.', 'TOKEN_USED');
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        throw new HttpError(400, 'Verification link has expired. Please request a new one.', 'TOKEN_EXPIRED');
      }

      await client.query('UPDATE users SET email_verified = TRUE, updated_at = NOW() WHERE id = $1', [
        row.user_id,
      ]);
      await client.query('UPDATE email_verification_tokens SET used_at = NOW() WHERE id = $1', [row.id]);
    });

    res.json({ message: 'Email address verified successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
});

router.post('/resend-verification', authLimiter, resolveStudentPlatform, async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      throw new HttpError(400, 'Email is required.');
    }

    const found = await db.query<{
      id: string;
      email_verified: boolean;
      full_name: string;
      username: string;
    }>(
      `SELECT u.id, u.email_verified, sp.full_name, sp.username
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE LOWER(u.email) = LOWER($1)
       LIMIT 1`,
      [email]
    );

    if (found.rows.length > 0 && !found.rows[0].email_verified) {
      const u = found.rows[0];
      const rawVerifyToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawVerifyToken);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await db.query(
        `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [u.id, tokenHash, expiresAt]
      );

      const origin = req.header('origin') || env.studentAppUrl;
      await sendVerificationEmail({
        email,
        fullName: u.full_name,
        username: u.username,
        verificationUrl: `${origin.replace(/\/+$/, '')}/verify-email?token=${rawVerifyToken}`,
      });
    }

    res.json({
      message: 'If your account exists and is unverified, a verification link has been sent.',
    });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Email or Username is required'),
  password: z.string().min(1, 'Password is required'),
  deviceName: z.string().trim().max(120).optional(),
});

router.post('/login', authLimiter, resolveStudentPlatform, async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const identifier = data.identifier.toLowerCase();

    const found = await db.query<{
      id: string;
      email: string;
      password_hash: string;
      account_status: string;
      email_verified: boolean;
      created_at: string;
      full_name: string;
      username: string;
      mobile_number: string;
      bio: string | null;
      avatar_url: string | null;
    }>(
      `SELECT
         u.id, u.email, u.password_hash, u.account_status, u.email_verified, u.created_at,
         sp.full_name, sp.username, sp.mobile_number, sp.bio, sp.avatar_url
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE LOWER(u.email) = $1 OR LOWER(sp.username) = $1
       LIMIT 1`,
      [identifier]
    );

    if (found.rows.length === 0) {
      throw new HttpError(401, 'Invalid email/username or password.', 'INVALID_CREDENTIALS');
    }

    const student = found.rows[0];
    const passwordMatches = await bcrypt.compare(data.password, student.password_hash);
    if (!passwordMatches) {
      throw new HttpError(401, 'Invalid email/username or password.', 'INVALID_CREDENTIALS');
    }

    if (student.account_status !== 'active') {
      throw new HttpError(
        403,
        `Your account is currently ${student.account_status}. Please contact GurukulSetu administration.`,
        'ACCOUNT_INACTIVE'
      );
    }

    const ua = req.header('user-agent') || '';
    const session = await createStudentSession({
      userId: student.id,
      platformId: req.platform?.id ?? null,
      deviceInfo: data.deviceName || summarizeUserAgent(ua),
      userAgent: ua,
      ipAddress: req.ip || '',
    });

    await logActivity({
      actorType: 'student',
      actorUserId: student.id,
      platformId: req.platform?.id ?? null,
      action: 'STUDENT_LOGIN',
      entityType: 'session',
      entityId: session.sessionId,
      metadata: { sessionVersion: session.sessionVersion },
      ipAddress: req.ip,
    });

    res.cookie(STUDENT_COOKIE_NAME, session.rawToken, getCookieOptions());
    res.json({
      student: {
        id: student.id,
        email: student.email,
        fullName: student.full_name,
        mobileNumber: student.mobile_number,
        username: student.username,
        role: 'student',
        accountStatus: student.account_status,
        emailVerified: student.email_verified,
        bio: student.bio,
        avatarUrl: student.avatar_url,
        createdAt: student.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', resolveStudentPlatform, async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[STUDENT_COOKIE_NAME];
    if (rawToken && typeof rawToken === 'string') {
      const tokenHash = hashToken(rawToken);
      await db.query(
        `UPDATE sessions
         SET is_active = FALSE, invalidated_reason = 'USER_LOGOUT', invalidated_at = NOW()
         WHERE token_hash = $1 AND subject_type = 'student'`,
        [tokenHash]
      );
    }
    res.clearCookie(STUDENT_COOKIE_NAME, getClearCookieOptions());
    res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', resolveStudentPlatform, requireStudentAuth, async (req, res, next) => {
  try {
    const rowRes = await db.query<{
      id: string;
      email: string;
      account_status: string;
      email_verified: boolean;
      created_at: string;
      full_name: string;
      username: string;
      mobile_number: string;
      bio: string | null;
      avatar_url: string | null;
    }>(
      `SELECT u.id, u.email, u.account_status, u.email_verified, u.created_at,
              sp.full_name, sp.username, sp.mobile_number, sp.bio, sp.avatar_url
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1`,
      [req.student!.userId]
    );

    const s = rowRes.rows[0];
    res.json({
      student: {
        id: s.id,
        email: s.email,
        fullName: s.full_name,
        mobileNumber: s.mobile_number,
        username: s.username,
        role: 'student',
        accountStatus: s.account_status,
        emailVerified: s.email_verified,
        bio: s.bio,
        avatarUrl: s.avatar_url,
        createdAt: s.created_at,
      },
      session: {
        id: req.student!.sessionId,
        version: req.student!.sessionVersion,
      },
    });
  } catch (err) {
    next(err);
  }
});

function summarizeUserAgent(ua: string): string {
  if (!ua) return 'Web Browser';
  const mobile = /mobile|android|iphone|ipad/i.test(ua) ? 'Mobile' : 'Desktop';
  if (/edg/i.test(ua)) return `${mobile} · Edge`;
  if (/chrome/i.test(ua)) return `${mobile} · Chrome`;
  if (/firefox/i.test(ua)) return `${mobile} · Firefox`;
  if (/safari/i.test(ua)) return `${mobile} · Safari`;
  return `${mobile} Browser`;
}

export default router;
