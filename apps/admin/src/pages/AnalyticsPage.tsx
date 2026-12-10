import React, { useEffect, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { adminFetch } from '../lib/api';

interface AnalyticsPayload {
  coursePerformance: Array<{
    id: string;
    title: string;
    status: string;
    enrolled: number;
    completed: number;
    avgProgress: number;
    certificatesCount: number;
  }>;
  contactMessages: Array<{
    id: string;
    name: string;
    email: string;
    subject: string;
    message: string;
    created_at: string;
  }>;
}

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);

  useEffect(() => {
    adminFetch<AnalyticsPayload>('/api/admin/analytics').then(setData).catch(() => {});
  }, []);

  return (
    <AdminLayout title="Reports & Analytics">
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display font-bold text-lg">Course Performance Report</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3">Completed</th>
                  <th className="px-4 py-3">Avg Progress</th>
                  <th className="px-4 py-3">Certificates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data?.coursePerformance.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold">{c.title}</td>
                    <td className="px-4 py-3 text-xs uppercase">{c.status}</td>
                    <td className="px-4 py-3 font-mono">{c.enrolled}</td>
                    <td className="px-4 py-3 font-mono">{c.completed}</td>
                    <td className="px-4 py-3 font-mono">{c.avgProgress}%</td>
                    <td className="px-4 py-3 font-mono">{c.certificatesCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="font-display font-bold text-lg">Student Contact Inquiries</h2>
          {!data?.contactMessages.length ? (
            <p className="text-sm text-slate-500">No inquiries submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {data.contactMessages.map((m) => (
                <div key={m.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-sm space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">{m.subject}</span>
                    <span className="text-xs text-slate-400">
                      {new Date(m.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-xs text-[#3155D9]">
                    {m.name} ({m.email})
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">{m.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
