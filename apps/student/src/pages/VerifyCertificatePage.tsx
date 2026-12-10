import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import type { VerificationResultDTO } from '@gurukulsetu/shared';
import { BrandLogo } from '../components/BrandLogo';
import { apiFetch } from '../lib/api';

export function VerifyCertificatePage() {
  const { certId } = useParams();
  const navigate = useNavigate();
  const [queryId, setQueryId] = useState(certId || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResultDTO | null>(null);

  useEffect(() => {
    document.title = certId
      ? `GurukulSetu | Verify ${certId}`
      : 'GurukulSetu | Verify Certificate';
  }, [certId]);

  useEffect(() => {
    if (!certId) {
      setResult(null);
      return;
    }
    setQueryId(certId);
    setLoading(true);
    apiFetch<VerificationResultDTO>(`/api/public/verify/${encodeURIComponent(certId)}`)
      .then((res) => setResult(res))
      .catch(() =>
        setResult({
          verified: false,
          message: 'INVALID CERTIFICATE',
        })
      )
      .finally(() => setLoading(false));
  }, [certId]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryId.trim()) return;
    navigate(`/verify/${encodeURIComponent(queryId.trim())}`);
  };

  return (
    <div className="min-h-screen bg-[#F5F7FC] dark:bg-[#0B1120] py-12 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link to="/">
            <BrandLogo subtitle="Official Credential Verification" />
          </Link>
          <Link
            to="/login"
            className="text-sm font-semibold text-[#3155D9] dark:text-blue-400 hover:underline"
          >
            Student Portal
          </Link>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-lg space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold">Certificate Verification</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Enter a GurukulSetu Certificate ID or scan the certificate QR code to verify authenticity.
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={queryId}
                onChange={(e) => setQueryId(e.target.value)}
                placeholder="e.g. CERT-2026-9K4M7-X2P8Q"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#3155D9]"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white font-semibold text-sm transition-colors"
            >
              Verify
            </button>
          </form>

          {loading && (
            <div className="p-8 text-center text-slate-500 text-sm">Checking credential registry...</div>
          )}

          {!loading && result && (
            <div
              className={`rounded-2xl p-6 border ${
                result.verified
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
              }`}
            >
              <div className="flex items-start gap-3.5">
                {result.verified ? (
                  <CheckCircle2 className="w-7 h-7 text-[#16A36A] shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-7 h-7 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div
                    className={`font-display font-bold text-lg ${
                      result.verified
                        ? 'text-emerald-900 dark:text-emerald-100'
                        : 'text-rose-900 dark:text-rose-100'
                    }`}
                  >
                    {result.message}
                  </div>
                  {!result.verified && (
                    <div className="text-xs text-rose-700 dark:text-rose-300">
                      This certificate could not be verified or has been revoked.
                    </div>
                  )}
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Status:{' '}
                    <span className="font-semibold uppercase">
                      {result.verified ? 'Valid' : result.certificate?.status || 'Invalid'}
                    </span>
                  </div>
                </div>
              </div>

              {result.certificate && (
                <div className="mt-5 pt-5 border-t border-slate-200/70 dark:border-slate-700/70 grid sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Student Name</div>
                    <div className="font-semibold mt-0.5">{result.certificate.studentName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Student Email</div>
                    <div className="font-medium mt-0.5">{result.certificate.studentEmail}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Course Name</div>
                    <div className="font-semibold text-[#3155D9] dark:text-blue-400 mt-0.5">
                      {result.certificate.courseName}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Certificate ID</div>
                    <div className="font-mono font-semibold mt-0.5">{result.certificate.certificateId}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Issue Date</div>
                    <div className="font-medium mt-0.5">
                      {new Date(result.certificate.issueDate).toLocaleDateString('en-IN', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
