import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.s3Region,
      endpoint: env.s3Endpoint || undefined,
      forcePathStyle: env.s3ForcePathStyle,
      credentials:
        env.s3AccessKeyId && env.s3SecretAccessKey
          ? {
              accessKeyId: env.s3AccessKeyId,
              secretAccessKey: env.s3SecretAccessKey,
            }
          : undefined,
    });
  }
  return s3Client;
}

export function ensureLocalStorageDirs(): void {
  const base = path.resolve(env.localStorageDir);
  fs.mkdirSync(path.join(base, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(base, 'chunks'), { recursive: true });
}

export function generateStorageKey(category: string, originalName: string): string {
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const rand = crypto.randomBytes(12).toString('hex');
  return `${category}/${Date.now()}-${rand}-${safeName}`;
}

export async function saveObject(params: {
  storageKey: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<{ provider: 'local' | 's3'; checksumSha256: string }> {
  const checksumSha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

  if (env.storageDriver === 's3') {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.s3Bucket,
        Key: params.storageKey,
        Body: params.buffer,
        ContentType: params.mimeType,
      })
    );
    return { provider: 's3', checksumSha256 };
  }

  ensureLocalStorageDirs();
  const targetPath = getLocalAssetPath(params.storageKey);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, params.buffer);
  return { provider: 'local', checksumSha256 };
}

export async function saveObjectFromFile(params: {
  storageKey: string;
  filePath: string;
  mimeType: string;
}): Promise<{ provider: 'local' | 's3'; checksumSha256: string; sizeBytes: number }> {
  const stat = fs.statSync(params.filePath);
  const hash = crypto.createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(params.filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve());
    stream.on('error', reject);
  });
  const checksumSha256 = hash.digest('hex');

  if (env.storageDriver === 's3') {
    const client = getS3Client();
    const stream = fs.createReadStream(params.filePath);
    await client.send(
      new PutObjectCommand({
        Bucket: env.s3Bucket,
        Key: params.storageKey,
        Body: stream,
        ContentType: params.mimeType,
        ContentLength: stat.size,
      })
    );
    fs.unlinkSync(params.filePath);
    return { provider: 's3', checksumSha256, sizeBytes: stat.size };
  }

  ensureLocalStorageDirs();
  const targetPath = getLocalAssetPath(params.storageKey);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.renameSync(params.filePath, targetPath);
  return { provider: 'local', checksumSha256, sizeBytes: stat.size };
}

export async function deleteStoredObject(storageKey: string, provider: string): Promise<void> {
  if (provider === 's3') {
    const client = getS3Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: env.s3Bucket,
        Key: storageKey,
      })
    );
    return;
  }
  const targetPath = getLocalAssetPath(storageKey);
  if (fs.existsSync(targetPath)) {
    fs.unlinkSync(targetPath);
  }
}

export function getLocalAssetPath(storageKey: string): string {
  const base = path.resolve(env.localStorageDir, 'assets');
  const resolved = path.resolve(base, storageKey);
  if (!resolved.startsWith(base)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

export function signLocalAssetToken(params: {
  assetId: string;
  expiresAtUnix: number;
  download: boolean;
}): string {
  const payload = `${params.assetId}:${params.expiresAtUnix}:${params.download ? '1' : '0'}`;
  return crypto.createHmac('sha256', env.signedUrlSecret).update(payload).digest('hex');
}

export function verifyLocalAssetToken(params: {
  assetId: string;
  expiresAtUnix: number;
  download: boolean;
  signature: string;
}): boolean {
  if (Date.now() / 1000 > params.expiresAtUnix) {
    return false;
  }
  const expected = signLocalAssetToken({
    assetId: params.assetId,
    expiresAtUnix: params.expiresAtUnix,
    download: params.download,
  });
  const sigBuf = Buffer.from(params.signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function generateSignedAssetUrl(params: {
  assetId: string;
  storageKey: string;
  provider: string;
  mimeType: string;
  originalName: string;
  allowDownload?: boolean;
  expiresInSeconds?: number;
}): Promise<string> {
  const ttl = params.expiresInSeconds ?? 1800; // 30 minutes
  const dl = Boolean(params.allowDownload);

  if (params.provider === 's3') {
    const client = getS3Client();
    const disposition = dl
      ? `attachment; filename="${encodeURIComponent(params.originalName)}"`
      : 'inline';
    const command = new GetObjectCommand({
      Bucket: env.s3Bucket,
      Key: params.storageKey,
      ResponseContentDisposition: disposition,
      ResponseContentType: params.mimeType,
    });
    return getSignedUrl(client, command, { expiresIn: ttl });
  }

  const expiresAtUnix = Math.floor(Date.now() / 1000) + ttl;
  const sig = signLocalAssetToken({
    assetId: params.assetId,
    expiresAtUnix,
    download: dl,
  });
  return `${env.apiBaseUrl}/api/storage/signed/${params.assetId}?exp=${expiresAtUnix}&dl=${dl ? '1' : '0'}&sig=${sig}`;
}

export async function generatePresignedS3UploadUrl(params: {
  storageKey: string;
  mimeType: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const client = getS3Client();
  const command = new PutObjectCommand({
    Bucket: env.s3Bucket,
    Key: params.storageKey,
    ContentType: params.mimeType,
  });
  return getSignedUrl(client, command, { expiresIn: params.expiresInSeconds ?? 900 });
}
