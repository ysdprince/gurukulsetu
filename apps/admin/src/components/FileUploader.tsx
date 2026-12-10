import React, { useRef, useState } from 'react';
import { CheckCircle2, UploadCloud } from 'lucide-react';
import { formatFileSize } from '@gurukulsetu/shared';
import { API_URL, adminFetch } from '../lib/api';

export interface UploadedAsset {
  id: string;
  originalName: string;
  category: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl: string;
}

interface FileUploaderProps {
  category: 'video' | 'pdf' | 'image' | 'resource';
  label?: string;
  accept?: string;
  onUploaded: (asset: UploadedAsset) => void;
}

const CHUNK_THRESHOLD_BYTES = 10 * 1024 * 1024; // 10 MB
const CHUNK_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB chunks

export function FileUploader({ category, label, accept, onUploaded }: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    setUploading(true);
    setProgress(0);
    setStatusText(`Uploading ${file.name} (${formatFileSize(file.size)})...`);

    try {
      // Check if backend is configured for direct-to-S3 presigned uploads (bypasses serverless body limits)
      const presign = await adminFetch<{
        mode: 'server' | 's3_presigned';
        uploadUrl?: string;
        storageKey?: string;
      }>('/api/admin/uploads/presign', {
        method: 'POST',
        body: JSON.stringify({
          originalName: file.name,
          category,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
        }),
      }).catch(() => ({ mode: 'server' as const }));

      if (presign.mode === 's3_presigned' && presign.uploadUrl && presign.storageKey) {
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('PUT', presign.uploadUrl!);
          xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) setProgress(Math.round((ev.loaded / ev.total) * 92));
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) resolve();
            else reject(new Error(`Object storage upload failed (${xhr.status})`));
          };
          xhr.onerror = () => reject(new Error('Network error uploading to object storage'));
          xhr.send(file);
        });

        const registered = await adminFetch<{ asset: UploadedAsset }>('/api/admin/uploads/register-s3', {
          method: 'POST',
          body: JSON.stringify({
            originalName: file.name,
            storageKey: presign.storageKey,
            category,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
          }),
        });
        setProgress(100);
        setStatusText(`Uploaded: ${registered.asset.originalName}`);
        onUploaded(registered.asset);
        return;
      }

      if (file.size > CHUNK_THRESHOLD_BYTES) {
        // Resumable chunked upload for large videos/files
        const totalChunks = Math.ceil(file.size / CHUNK_SIZE_BYTES);
        const initRes = await adminFetch<{ uploadId: string }>('/api/admin/uploads/chunked/init', {
          method: 'POST',
          body: JSON.stringify({
            originalName: file.name,
            category,
            mimeType: file.type || 'application/octet-stream',
            totalSizeBytes: file.size,
            totalChunks,
          }),
        });

        for (let i = 0; i < totalChunks; i++) {
          const start = i * CHUNK_SIZE_BYTES;
          const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
          const chunk = file.slice(start, end);
          const fd = new FormData();
          fd.append('chunk', chunk, `${file.name}.part${i}`);

          await adminFetch(`/api/admin/uploads/chunked/${initRes.uploadId}/chunk/${i}`, {
            method: 'POST',
            body: fd,
          });
          setProgress(Math.round(((i + 1) / totalChunks) * 90));
        }

        setStatusText('Finalizing storage object...');
        const done = await adminFetch<{ asset: UploadedAsset }>(
          `/api/admin/uploads/chunked/${initRes.uploadId}/complete`,
          { method: 'POST' }
        );
        setProgress(100);
        setStatusText(`Uploaded: ${done.asset.originalName}`);
        onUploaded(done.asset);
      } else {
        // Direct multipart upload with XHR progress
        const fd = new FormData();
        fd.append('category', category);
        fd.append('file', file);

        const asset = await new Promise<UploadedAsset>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', `${API_URL}/api/admin/uploads/direct`);
          xhr.withCredentials = true;

          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) {
              setProgress(Math.round((ev.loaded / ev.total) * 100));
            }
          };

          xhr.onload = () => {
            try {
              const json = JSON.parse(xhr.responseText || '{}');
              if (xhr.status >= 200 && xhr.status < 300) {
                resolve(json.asset);
              } else {
                reject(new Error(json.message || 'Upload failed'));
              }
            } catch {
              reject(new Error('Upload failed'));
            }
          };
          xhr.onerror = () => reject(new Error('Network error during upload'));
          xhr.send(fd);
        });

        setProgress(100);
        setStatusText(`Uploaded: ${asset.originalName}`);
        onUploaded(asset);
      }
    } catch (err: unknown) {
      setError((err as Error).message || 'Upload failed');
      setStatusText(null);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {label || `Upload ${category.toUpperCase()} file`}
        </div>
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-xs font-semibold disabled:opacity-60"
        >
          <UploadCloud className="w-4 h-4" />
          <span>{uploading ? 'Uploading...' : 'Choose File'}</span>
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = '';
        }}
      />

      {uploading && (
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div className="h-full bg-[#3155D9] transition-all" style={{ width: `${progress}%` }} />
          </div>
          <div className="text-[11px] text-slate-500 flex justify-between">
            <span className="truncate">{statusText}</span>
            <span className="font-mono font-semibold">{progress}%</span>
          </div>
        </div>
      )}

      {!uploading && statusText && (
        <div className="text-xs text-[#16A36A] flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="truncate">{statusText}</span>
        </div>
      )}

      {error && <div className="text-xs text-rose-600 font-medium">{error}</div>}
    </div>
  );
}
