import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { env } from '../config/env.js';
import { requireAdminAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import {
  deleteStoredObject,
  ensureLocalStorageDirs,
  generatePresignedS3UploadUrl,
  generateSignedAssetUrl,
  generateStorageKey,
  saveObject,
  saveObjectFromFile,
} from '../services/storage.js';
import { logActivity } from '../services/activity.js';

const router = Router();
router.use(requireAdminAuth());

const ALLOWED_EXTENSIONS: Record<string, string[]> = {
  video: ['.mp4', '.webm', '.mov', '.m4v'],
  pdf: ['.pdf'],
  image: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
  resource: ['.pdf', '.zip', '.txt', '.md', '.csv', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.java', '.py', '.js', '.ts'],
};

const MAX_DIRECT_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB direct; larger videos use chunked upload

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DIRECT_UPLOAD_BYTES },
});

const chunkUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function validateAssetType(category: string, originalName: string, mimeType: string) {
  const allowedExts = ALLOWED_EXTENSIONS[category];
  if (!allowedExts) {
    throw new HttpError(400, 'Invalid asset category.');
  }
  const ext = path.extname(originalName).toLowerCase();
  if (!allowedExts.includes(ext)) {
    throw new HttpError(
      400,
      `File type "${ext || mimeType}" is not permitted for ${category} uploads. Allowed: ${allowedExts.join(', ')}`
    );
  }
}

router.post('/uploads/presign', async (req, res, next) => {
  try {
    if (env.storageDriver !== 's3') {
      res.json({ mode: 'server' });
      return;
    }

    const body = z
      .object({
        originalName: z.string().min(1).max(255),
        category: z.enum(['video', 'pdf', 'image', 'resource']),
        mimeType: z.string().min(1).max(128),
        sizeBytes: z.number().int().positive().max(2 * 1024 * 1024 * 1024),
      })
      .parse(req.body);

    validateAssetType(body.category, body.originalName, body.mimeType);
    const storageKey = generateStorageKey(body.category, body.originalName);
    const uploadUrl = await generatePresignedS3UploadUrl({
      storageKey,
      mimeType: body.mimeType,
    });

    res.json({ mode: 's3_presigned', uploadUrl, storageKey });
  } catch (err) {
    next(err);
  }
});

router.post('/uploads/register-s3', async (req, res, next) => {
  try {
    if (env.storageDriver !== 's3') {
      throw new HttpError(400, 'S3 storage driver is not active.');
    }

    const body = z
      .object({
        originalName: z.string().min(1).max(255),
        storageKey: z.string().min(1).max(500),
        category: z.enum(['video', 'pdf', 'image', 'resource']),
        mimeType: z.string().min(1).max(128),
        sizeBytes: z.number().int().positive(),
      })
      .parse(req.body);

    validateAssetType(body.category, body.originalName, body.mimeType);

    const inserted = await db.query<{
      id: string;
      original_name: string;
      asset_category: string;
      mime_type: string;
      size_bytes: string;
      created_at: string;
    }>(
      `INSERT INTO file_assets (
         original_name, storage_key, storage_provider, asset_category,
         mime_type, size_bytes, uploaded_by_admin_id
       ) VALUES ($1, $2, 's3', $3, $4, $5, $6)
       RETURNING id, original_name, asset_category, mime_type, size_bytes::text, created_at`,
      [body.originalName, body.storageKey, body.category, body.mimeType, body.sizeBytes, req.admin!.adminId]
    );

    const asset = inserted.rows[0];
    const previewUrl = await generateSignedAssetUrl({
      assetId: asset.id,
      storageKey: body.storageKey,
      provider: 's3',
      mimeType: asset.mime_type,
      originalName: asset.original_name,
    });

    await logActivity({
      actorType: 'admin',
      actorAdminId: req.admin!.adminId,
      action: 'ASSET_UPLOADED',
      entityType: 'file_asset',
      entityId: asset.id,
      metadata: { originalName: asset.original_name, category: body.category, sizeBytes: body.sizeBytes, provider: 's3' },
      ipAddress: req.ip,
    });

    res.status(201).json({
      asset: {
        id: asset.id,
        originalName: asset.original_name,
        category: asset.asset_category,
        mimeType: asset.mime_type,
        sizeBytes: Number(asset.size_bytes),
        previewUrl,
        createdAt: asset.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/uploads/direct', upload.single('file'), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      throw new HttpError(400, 'No file uploaded.');
    }

    const category = String(req.body.category || 'resource');
    validateAssetType(category, file.originalname, file.mimetype);

    const storageKey = generateStorageKey(category, file.originalname);
    const saved = await saveObject({
      storageKey,
      buffer: file.buffer,
      mimeType: file.mimetype || 'application/octet-stream',
    });

    const inserted = await db.query<{
      id: string;
      original_name: string;
      asset_category: string;
      mime_type: string;
      size_bytes: string;
      created_at: string;
    }>(
      `INSERT INTO file_assets (
         original_name, storage_key, storage_provider, asset_category,
         mime_type, size_bytes, checksum_sha256, uploaded_by_admin_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, original_name, asset_category, mime_type, size_bytes::text, created_at`,
      [
        file.originalname,
        storageKey,
        saved.provider,
        category,
        file.mimetype || 'application/octet-stream',
        file.size,
        saved.checksumSha256,
        req.admin!.adminId,
      ]
    );

    const asset = inserted.rows[0];
    const previewUrl = await generateSignedAssetUrl({
      assetId: asset.id,
      storageKey,
      provider: saved.provider,
      mimeType: asset.mime_type,
      originalName: asset.original_name,
    });

    await logActivity({
      actorType: 'admin',
      actorAdminId: req.admin!.adminId,
      action: 'ASSET_UPLOADED',
      entityType: 'file_asset',
      entityId: asset.id,
      metadata: { originalName: asset.original_name, category, sizeBytes: file.size },
      ipAddress: req.ip,
    });

    res.status(201).json({
      asset: {
        id: asset.id,
        originalName: asset.original_name,
        category: asset.asset_category,
        mimeType: asset.mime_type,
        sizeBytes: Number(asset.size_bytes),
        previewUrl,
        createdAt: asset.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

const initChunkedSchema = z.object({
  originalName: z.string().min(1).max(255),
  category: z.enum(['video', 'pdf', 'image', 'resource']),
  mimeType: z.string().min(1).max(128),
  totalSizeBytes: z.number().int().positive().max(2 * 1024 * 1024 * 1024), // up to 2GB
  totalChunks: z.number().int().positive().max(2000),
});

router.post('/uploads/chunked/init', async (req, res, next) => {
  try {
    const data = initChunkedSchema.parse(req.body);
    validateAssetType(data.category, data.originalName, data.mimeType);

    ensureLocalStorageDirs();
    const inserted = await db.query<{ id: string }>(
      `INSERT INTO upload_sessions (
         original_name, asset_category, mime_type, total_size_bytes, total_chunks, admin_user_id
       ) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        data.originalName,
        data.category,
        data.mimeType,
        data.totalSizeBytes,
        data.totalChunks,
        req.admin!.adminId,
      ]
    );

    const uploadId = inserted.rows[0].id;
    const chunkDir = path.resolve(env.localStorageDir, 'chunks', uploadId);
    fs.mkdirSync(chunkDir, { recursive: true });

    res.status(201).json({ uploadId });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/uploads/chunked/:uploadId/chunk/:chunkIndex',
  chunkUpload.single('chunk'),
  async (req, res, next) => {
    try {
      const uploadId = String(req.params.uploadId);
      const chunkIndex = Number(req.params.chunkIndex);
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
        throw new HttpError(400, 'Invalid chunk index.');
      }
      if (!req.file) {
        throw new HttpError(400, 'Missing chunk payload.');
      }

      const sessionRes = await db.query<{ id: string; total_chunks: number; status: string }>(
        'SELECT id, total_chunks, status FROM upload_sessions WHERE id = $1 LIMIT 1',
        [uploadId]
      );
      if (sessionRes.rows.length === 0 || sessionRes.rows[0].status !== 'in_progress') {
        throw new HttpError(404, 'Upload session not found or already closed.');
      }
      if (chunkIndex >= sessionRes.rows[0].total_chunks) {
        throw new HttpError(400, 'Chunk index out of bounds.');
      }

      const chunkDir = path.resolve(env.localStorageDir, 'chunks', uploadId);
      fs.mkdirSync(chunkDir, { recursive: true });
      fs.writeFileSync(path.join(chunkDir, `${chunkIndex}.part`), req.file.buffer);

      await db.query(
        'UPDATE upload_sessions SET received_chunks = received_chunks + 1, updated_at = NOW() WHERE id = $1',
        [uploadId]
      );

      res.json({ chunkIndex, received: true });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/uploads/chunked/:uploadId/complete', async (req, res, next) => {
  try {
    const uploadId = String(req.params.uploadId);
    const sessionRes = await db.query<{
      id: string;
      original_name: string;
      asset_category: string;
      mime_type: string;
      total_chunks: number;
      status: string;
    }>('SELECT * FROM upload_sessions WHERE id = $1 LIMIT 1', [uploadId]);

    if (sessionRes.rows.length === 0 || sessionRes.rows[0].status !== 'in_progress') {
      throw new HttpError(404, 'Active upload session not found.');
    }

    const s = sessionRes.rows[0];
    const chunkDir = path.resolve(env.localStorageDir, 'chunks', uploadId);
    const assembledPath = path.join(chunkDir, 'assembled.bin');

    const writeStream = fs.createWriteStream(assembledPath);
    for (let i = 0; i < s.total_chunks; i++) {
      const partPath = path.join(chunkDir, `${i}.part`);
      if (!fs.existsSync(partPath)) {
        writeStream.close();
        throw new HttpError(400, `Missing chunk ${i}. Please retry upload.`);
      }
      const buf = fs.readFileSync(partPath);
      writeStream.write(buf);
    }
    await new Promise<void>((resolve, reject) => {
      writeStream.end(() => resolve());
      writeStream.on('error', reject);
    });

    const storageKey = generateStorageKey(s.asset_category, s.original_name);
    const saved = await saveObjectFromFile({
      storageKey,
      filePath: assembledPath,
      mimeType: s.mime_type,
    });

    fs.rmSync(chunkDir, { recursive: true, force: true });

    const inserted = await db.query<{
      id: string;
      original_name: string;
      asset_category: string;
      mime_type: string;
      size_bytes: string;
      created_at: string;
    }>(
      `INSERT INTO file_assets (
         original_name, storage_key, storage_provider, asset_category,
         mime_type, size_bytes, checksum_sha256, uploaded_by_admin_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, original_name, asset_category, mime_type, size_bytes::text, created_at`,
      [
        s.original_name,
        storageKey,
        saved.provider,
        s.asset_category,
        s.mime_type,
        saved.sizeBytes,
        saved.checksumSha256,
        req.admin!.adminId,
      ]
    );

    const asset = inserted.rows[0];
    await db.query(
      `UPDATE upload_sessions SET status = 'completed', file_asset_id = $1, updated_at = NOW() WHERE id = $2`,
      [asset.id, uploadId]
    );

    const previewUrl = await generateSignedAssetUrl({
      assetId: asset.id,
      storageKey,
      provider: saved.provider,
      mimeType: asset.mime_type,
      originalName: asset.original_name,
    });

    res.status(201).json({
      asset: {
        id: asset.id,
        originalName: asset.original_name,
        category: asset.asset_category,
        mimeType: asset.mime_type,
        sizeBytes: Number(asset.size_bytes),
        previewUrl,
        createdAt: asset.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/storage', async (_req, res, next) => {
  try {
    const assetsRes = await db.query<{
      id: string;
      original_name: string;
      storage_key: string;
      storage_provider: string;
      asset_category: string;
      mime_type: string;
      size_bytes: string;
      created_at: string;
      usage_count: string;
    }>(
      `SELECT
         fa.id, fa.original_name, fa.storage_key, fa.storage_provider,
         fa.asset_category, fa.mime_type, fa.size_bytes::text, fa.created_at,
         (
           (SELECT COUNT(*) FROM course_content cc WHERE cc.file_asset_id = fa.id) +
           (SELECT COUNT(*) FROM courses c WHERE c.thumbnail_asset_id = fa.id OR c.banner_asset_id = fa.id)
         )::text AS usage_count
       FROM file_assets fa
       ORDER BY fa.created_at DESC`
    );

    const breakdownRes = await db.query<{
      asset_category: string;
      total_bytes: string;
      file_count: string;
    }>(
      `SELECT asset_category, COALESCE(SUM(size_bytes), 0)::text AS total_bytes, COUNT(*)::text AS file_count
       FROM file_assets
       GROUP BY asset_category`
    );

    const assets = await Promise.all(
      assetsRes.rows.map(async (a) => ({
        id: a.id,
        originalName: a.original_name,
        storageProvider: a.storage_provider,
        category: a.asset_category,
        mimeType: a.mime_type,
        sizeBytes: Number(a.size_bytes),
        usageCount: Number(a.usage_count),
        createdAt: a.created_at,
        previewUrl: await generateSignedAssetUrl({
          assetId: a.id,
          storageKey: a.storage_key,
          provider: a.storage_provider,
          mimeType: a.mime_type,
          originalName: a.original_name,
        }),
      }))
    );

    const breakdown = breakdownRes.rows.map((b) => ({
      category: b.asset_category,
      totalBytes: Number(b.total_bytes),
      fileCount: Number(b.file_count),
    }));

    const totalBytes = breakdown.reduce((acc, b) => acc + b.totalBytes, 0);

    res.json({ assets, breakdown, totalBytes });
  } catch (err) {
    next(err);
  }
});

router.delete('/storage/:assetId', async (req, res, next) => {
  try {
    const assetId = String(req.params.assetId);
    const assetRes = await db.query<{
      id: string;
      storage_key: string;
      storage_provider: string;
    }>('SELECT id, storage_key, storage_provider FROM file_assets WHERE id = $1 LIMIT 1', [assetId]);

    if (assetRes.rows.length === 0) {
      throw new HttpError(404, 'File asset not found.');
    }

    const asset = assetRes.rows[0];
    await db.query('DELETE FROM file_assets WHERE id = $1', [assetId]);
    await deleteStoredObject(asset.storage_key, asset.storage_provider).catch(() => {});

    res.json({ message: 'File asset deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
