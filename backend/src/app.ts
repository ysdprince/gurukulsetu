import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { db } from './db/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import publicRoutes from './routes/public.js';
import authRoutes from './routes/auth.js';
import studentRoutes from './routes/student.js';
import storageRoutes from './routes/storage.js';
import adminAuthRoutes from './routes/adminAuth.js';
import adminRoutes from './routes/admin.js';
import adminUploadsRoutes from './routes/adminUploads.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      credentials: true,
      origin: async (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        try {
          const staticAllowed = new Set(
            [env.adminAppUrl, env.studentAppUrl]
              .flatMap((u) => u.split(','))
              .map((s) => s.trim())
              .filter(Boolean)
          );
          if (staticAllowed.has(origin)) {
            callback(null, true);
            return;
          }

          if (env.nodeEnv !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
            callback(null, true);
            return;
          }

          const host = new URL(origin).host.toLowerCase();
          const res = await db.query<{ id: string }>(
            'SELECT id FROM platform_domains WHERE LOWER(domain) = $1 LIMIT 1',
            [host]
          );
          if (res.rows.length > 0) {
            callback(null, true);
            return;
          }

          callback(new Error(`Origin ${origin} not allowed by GurukulSetu CORS policy`));
        } catch {
          callback(new Error('Invalid CORS origin'));
        }
      },
    })
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok', service: 'gurukulsetu-api' });
    } catch {
      res.status(500).json({ status: 'error' });
    }
  });

  app.use('/api/public', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/student', studentRoutes);
  app.use('/api/storage', storageRoutes);
  app.use('/api/admin/auth', adminAuthRoutes);
  app.use('/api/admin', adminUploadsRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(errorHandler);

  return app;
}
