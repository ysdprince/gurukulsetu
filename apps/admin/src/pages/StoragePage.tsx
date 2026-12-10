import React, { useCallback, useEffect, useState } from 'react';
import { HardDrive, Trash2 } from 'lucide-react';
import { formatFileSize } from '@gurukulsetu/shared';
import { AdminLayout } from '../components/AdminLayout';
import { adminFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface StoragePayload {
  totalBytes: number;
  breakdown: Array<{ category: string; totalBytes: number; fileCount: number }>;
  assets: Array<{
    id: string;
    originalName: string;
    storageProvider: string;
    category: string;
    mimeType: string;
    sizeBytes: number;
    usageCount: number;
    createdAt: string;
  }>;
}

export function StoragePage() {
  const { showToast } = useToast();
  const [data, setData] = useState<StoragePayload | null>(null);

  const load = useCallback(async () => {
    const res = await adminFetch<StoragePayload>('/api/admin/storage');
    setData(res);
  }, []);

  useEffect(() => {
    load().catch((err: unknown) => showToast((err as Error).message, 'error'));
  }, [load, showToast]);

  const deleteAsset = async (id: string) => {
    if (!window.confirm('Delete this stored file asset?')) return;
    await adminFetch(`/api/admin/storage/${id}`, { method: 'DELETE' });
    showToast('Asset deleted from storage.', 'info');
    await load();
  };

  return (
    <AdminLayout title="Storage Management">
      <div className="space-y-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-[#10192E] text-white rounded-2xl p-5">
            <div className="flex items-center justify-between text-[#F5A623]">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="font-display text-2xl font-bold mt-2">
              {formatFileSize(data?.totalBytes)}
            </div>
            <div className="text-xs text-slate-300 mt-1">Total Storage Used</div>
          </div>
          {data?.breakdown.map((b) => (
            <div
              key={b.category}
              className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800"
            >
              <div className="text-xs uppercase font-bold text-[#3155D9]">{b.category}</div>
              <div className="font-display text-xl font-bold mt-1">{formatFileSize(b.totalBytes)}</div>
              <div className="text-xs text-slate-500 mt-1">{b.fileCount} file(s)</div>
            </div>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Refs</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {!data?.assets.length ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500 text-xs">
                      No uploaded files yet.
                    </td>
                  </tr>
                ) : (
                  data.assets.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-medium truncate max-w-xs">{a.originalName}</td>
                      <td className="px-4 py-3 text-xs uppercase">{a.category}</td>
                      <td className="px-4 py-3 text-xs uppercase">{a.storageProvider}</td>
                      <td className="px-4 py-3 font-mono text-xs">{formatFileSize(a.sizeBytes)}</td>
                      <td className="px-4 py-3 font-mono text-xs">{a.usageCount}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => deleteAsset(a.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="Delete asset"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
