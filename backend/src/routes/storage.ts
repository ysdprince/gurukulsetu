import fs from 'node:fs';
import { Router } from 'express';
import { db } from '../db/index.js';
import { getLocalAssetPath, verifyLocalAssetToken } from '../services/storage.js';

const router = Router();

router.get('/signed/:assetId', async (req, res, next) => {
  try {
    const assetId = String(req.params.assetId || '');
    const exp = Number(req.query.exp || 0);
    const dl = String(req.query.dl || '0') === '1';
    const sig = String(req.query.sig || '');

    if (!assetId || !exp || !sig) {
      res.status(403).json({ message: 'Missing signed URL parameters.' });
      return;
    }

    const ok = verifyLocalAssetToken({
      assetId,
      expiresAtUnix: exp,
      download: dl,
      signature: sig,
    });
    if (!ok) {
      res.status(403).json({ message: 'Signed URL is invalid or has expired.' });
      return;
    }

    const assetRes = await db.query<{
      id: string;
      original_name: string;
      storage_key: string;
      storage_provider: string;
      mime_type: string;
      size_bytes: string;
    }>(
      `SELECT id, original_name, storage_key, storage_provider, mime_type, size_bytes
       FROM file_assets WHERE id = $1 LIMIT 1`,
      [assetId]
    );

    if (assetRes.rows.length === 0) {
      res.status(404).json({ message: 'Asset not found.' });
      return;
    }

    const asset = assetRes.rows[0];
    const filePath = getLocalAssetPath(asset.storage_key);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ message: 'File missing from storage.' });
      return;
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const disposition = dl
      ? `attachment; filename="${encodeURIComponent(asset.original_name)}"`
      : 'inline';

    res.setHeader('Content-Type', asset.mime_type);
    res.setHeader('Content-Disposition', disposition);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (isNaN(start) || isNaN(end) || start > end || end >= fileSize) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Content-Length': chunkSize,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', fileSize);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    next(err);
  }
});

export default router;
