import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { resolveStudentPlatform } from '../middleware/platform.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { BRAND } from '@gurukulsetu/shared';

const router = Router();

const verifyLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  keyPrefix: 'verify-cert',
});

router.get('/platform-info', resolveStudentPlatform, async (req, res, next) => {
  try {
    res.json({
      brandName: BRAND.name,
      hindiName: BRAND.hindiName,
      tagline: BRAND.tagline,
      platform: req.platform || {
        platformKey: 'learn-gurukulsetu',
        name: 'GurukulSetu Learning',
        isActive: true,
      },
    });
  } catch (err) {
    next(err);
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(150),
  email: z.string().trim().email('Valid email is required'),
  subject: z.string().trim().min(2, 'Subject is required').max(200),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(4000),
});

router.post('/contact', resolveStudentPlatform, async (req, res, next) => {
  try {
    const parsed = contactSchema.parse(req.body);
    await db.query(
      `INSERT INTO contact_messages (platform_id, name, email, subject, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [req.platform?.id ?? null, parsed.name, parsed.email, parsed.subject, parsed.message]
    );
    res.status(201).json({
      message: 'Thank you for contacting GurukulSetu. Our academic team will respond shortly.',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/verify/:certId', verifyLimiter, async (req, res, next) => {
  try {
    const certId = String(req.params.certId || '').trim();
    if (!certId || certId.length > 64) {
      res.status(400).json({
        verified: false,
        message: 'INVALID CERTIFICATE',
      });
      return;
    }

    const found = await db.query<{
      id: string;
      certificate_id: string;
      student_name: string;
      student_email: string;
      course_title: string;
      status: 'valid' | 'revoked';
      issued_at: string;
    }>(
      `SELECT id, certificate_id, student_name, student_email, course_title, status, issued_at
       FROM certificates
       WHERE certificate_id = $1
       LIMIT 1`,
      [certId]
    );

    const ip = req.ip || req.socket.remoteAddress || '';
    const ua = req.header('user-agent') || '';

    if (found.rows.length === 0) {
      await db.query(
        `INSERT INTO certificate_verification_logs (
           certificate_ref_id, queried_certificate_id, verification_result, ip_address, user_agent
         ) VALUES (NULL, $1, 'not_found', $2, $3)`,
        [certId, ip, ua]
      );
      res.json({
        verified: false,
        message: 'INVALID CERTIFICATE',
      });
      return;
    }

    const cert = found.rows[0];
    const isValid = cert.status === 'valid';

    await db.query(
      `INSERT INTO certificate_verification_logs (
         certificate_ref_id, queried_certificate_id, verification_result, ip_address, user_agent
       ) VALUES ($1, $2, $3, $4, $5)`,
      [cert.id, certId, isValid ? 'valid' : 'revoked', ip, ua]
    );

    if (!isValid) {
      res.json({
        verified: false,
        message: 'INVALID CERTIFICATE',
        certificate: {
          certificateId: cert.certificate_id,
          studentName: cert.student_name,
          studentEmail: cert.student_email,
          courseName: cert.course_title,
          issueDate: cert.issued_at,
          status: cert.status,
        },
      });
      return;
    }

    res.json({
      verified: true,
      message: 'VERIFIED – This certificate was officially issued by GurukulSetu.',
      certificate: {
        certificateId: cert.certificate_id,
        studentName: cert.student_name,
        studentEmail: cert.student_email,
        courseName: cert.course_title,
        issueDate: cert.issued_at,
        status: cert.status,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
