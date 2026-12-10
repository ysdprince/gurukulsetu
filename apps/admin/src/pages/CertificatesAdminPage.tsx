import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Download, History, Search, X } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { API_URL, adminFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface CertRow {
  id: string;
  certificateId: string;
  studentName: string;
  studentEmail: string;
  studentUsername: string;
  courseTitle: string;
  status: 'valid' | 'revoked';
  issuedAt: string;
  verificationCount: number;
}

interface VerifyLog {
  id: string;
  verification_result: string;
  ip_address: string | null;
  verified_at: string;
}

export function CertificatesAdminPage() {
  const { showToast } = useToast();
  const [certs, setCerts] = useState<CertRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [logsModal, setLogsModal] = useState<{ certId: string; logs: VerifyLog[] } | null>(null);

  const loadCerts = useCallback(async () => {
    const qs = new URLSearchParams({ search, status: statusFilter });
    const res = await adminFetch<{ certificates: CertRow[] }>(`/api/admin/certificates?${qs}`);
    setCerts(res.certificates);
  }, [search, statusFilter]);

  useEffect(() => {
    loadCerts().catch((err: unknown) => showToast((err as Error).message, 'error'));
  }, [loadCerts, showToast]);

  const handleRevoke = async (certId: string) => {
    const reason = window.prompt('Reason for revoking this certificate:', 'Revoked by administrator');
    if (reason === null) return;
    await adminFetch(`/api/admin/certificates/${encodeURIComponent(certId)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    showToast('Certificate revoked.', 'info');
    await loadCerts();
  };

  const openLogs = async (certId: string) => {
    const res = await adminFetch<{ logs: VerifyLog[] }>(
      `/api/admin/certificates/${encodeURIComponent(certId)}/logs`
    );
    setLogsModal({ certId, logs: res.logs });
  };

  return (
    <AdminLayout title="Certificates">
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name, email, or Certificate ID..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="valid">Valid</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Certificate ID</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Scans</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {certs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500 text-xs">
                      No certificates found.
                    </td>
                  </tr>
                ) : (
                  certs.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#3155D9] dark:text-blue-400">
                        {c.certificateId}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{c.studentName}</div>
                        <div className="text-xs text-slate-500">{c.studentEmail}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">{c.courseTitle}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                            c.status === 'valid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{c.verificationCount}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <a
                          href={`${API_URL}/api/admin/certificates/${encodeURIComponent(c.certificateId)}/pdf`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" /> PDF
                        </a>
                        <button
                          onClick={() => openLogs(c.certificateId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                        >
                          <History className="w-3.5 h-3.5" /> History
                        </button>
                        {c.status === 'valid' && (
                          <button
                            onClick={() => handleRevoke(c.certificateId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold"
                          >
                            <Ban className="w-3.5 h-3.5" /> Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {logsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Verification History: {logsModal.certId}
              </h3>
              <button onClick={() => setLogsModal(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {logsModal.logs.length === 0 ? (
              <p className="text-sm text-slate-500">No verification scans logged yet.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {logsModal.logs.map((l) => (
                  <div key={l.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs flex justify-between">
                    <div>
                      <span className="font-bold uppercase">{l.verification_result}</span>
                      <div className="text-slate-500">IP: {l.ip_address || 'unknown'}</div>
                    </div>
                    <div className="text-slate-400">{new Date(l.verified_at).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
