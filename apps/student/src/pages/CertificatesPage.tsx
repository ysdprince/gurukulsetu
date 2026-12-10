import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Download, ExternalLink } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import type { CertificateDTO, CourseSummary } from '@gurukulsetu/shared';
import { DashboardLayout } from '../components/DashboardLayout';
import { API_URL, apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';

export function CertificatesPage() {
  const { student } = useAuth();
  const { showToast } = useToast();

  const [certificates, setCertificates] = useState<CertificateDTO[]>([]);
  const [eligibleCourses, setEligibleCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState<CourseSummary | null>(null);
  const [confirmForm, setConfirmForm] = useState({
    fullName: student?.fullName || '',
    email: student?.email || '',
  });
  const [generating, setGenerating] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await apiFetch<{
        certificates: CertificateDTO[];
        eligibleCourses: CourseSummary[];
      }>('/api/student/certificates');
      setCertificates(res.certificates);
      setEligibleCourses(res.eligibleCourses);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Failed to load certificates', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (student) {
      setConfirmForm({ fullName: student.fullName, email: student.email });
    }
  }, [student]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    setGenerating(true);
    try {
      await apiFetch('/api/student/certificates/generate', {
        method: 'POST',
        body: JSON.stringify({
          courseId: selectedCourse.id,
          fullName: confirmForm.fullName,
          email: confirmForm.email,
        }),
      });
      showToast('Certificate generated successfully!', 'success');
      setSelectedCourse(null);
      await loadData();
    } catch (err: unknown) {
      showToast((err as Error).message || 'Certificate generation failed', 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <DashboardLayout title="Certificates">
      <div className="space-y-8">
        {eligibleCourses.length > 0 && (
          <div className="space-y-4">
            <h2 className="font-display font-bold text-lg">Ready to Claim</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              {eligibleCourses.map((c) => (
                <div
                  key={c.id}
                  className="bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/40 dark:to-slate-900 rounded-2xl p-6 border border-emerald-200 dark:border-emerald-800 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A36A] uppercase">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>100% Course Completed</span>
                    </div>
                    <h3 className="font-display font-bold text-lg mt-2">{c.title}</h3>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedCourse(c);
                      setConfirmForm({
                        fullName: student?.fullName || '',
                        email: student?.email || '',
                      });
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-semibold transition-colors"
                  >
                    Generate Certificate
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {selectedCourse && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border-2 border-[#3155D9] shadow-lg max-w-xl">
            <h3 className="font-display font-bold text-lg">Confirm Certificate Details</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Course: <span className="font-semibold">{selectedCourse.title}</span>. Please confirm your name and email for your official A4 PDF certificate.
            </p>
            <form onSubmit={handleGenerate} className="space-y-4 mt-4">
              <div>
                <label className="block text-sm font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={confirmForm.fullName}
                  onChange={(e) => setConfirmForm({ ...confirmForm, fullName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={confirmForm.email}
                  onChange={(e) => setConfirmForm({ ...confirmForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={generating}
                  className="px-5 py-2.5 rounded-xl bg-[#16A36A] hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {generating ? 'Generating...' : 'Confirm & Issue Certificate'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCourse(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="space-y-4">
          <h2 className="font-display font-bold text-lg">Issued Credentials</h2>

          {loading ? (
            <div className="h-44 rounded-2xl bg-white dark:bg-slate-900 animate-pulse border border-slate-200 dark:border-slate-800" />
          ) : certificates.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-800">
              <Award className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <div className="font-display font-bold text-lg">No Certificates Issued Yet</div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Complete 100% of an assigned course to unlock your official QR-verified certificate.
              </p>
            </div>
          ) : (
            <div className="grid lg:grid-cols-2 gap-6">
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="bg-[#FCFBF7] dark:bg-slate-900 rounded-2xl border-2 border-[#10192E] dark:border-slate-700 overflow-hidden shadow-md flex flex-col"
                >
                  {/* University-style Framed Credential Preview */}
                  <div className="m-2 rounded-xl border border-[#C9972C]/70 bg-white dark:bg-slate-950 p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                      <div className="flex items-center gap-2.5">
                        <BrandLogo variant="icon" size="sm" />
                        <div>
                          <div className="text-[10px] font-bold tracking-widest uppercase text-[#C9972C]">
                            GURUKULSETU • CERTIFICATE OF COMPLETION
                          </div>
                          <div className="font-display font-bold text-sm text-[#10192E] dark:text-white">
                            This certificate is proudly presented to
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          cert.status === 'valid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {cert.status}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="font-serif font-bold text-xl text-[#10192E] dark:text-white">
                          {cert.studentName}
                        </div>
                        <div className="text-xs text-slate-500">{cert.studentEmail}</div>
                        <div className="text-[11px] text-slate-500 pt-1">
                          For successfully completing the course
                        </div>
                        <div className="font-display font-bold text-sm text-[#3155D9] dark:text-blue-400">
                          {cert.courseTitle}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 pt-1">
                          ID: {cert.certificateId} •{' '}
                          {new Date(cert.issuedAt).toLocaleDateString('en-IN', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </div>
                      </div>

                      {cert.qrCodeDataUrl && (
                        <div className="p-1.5 rounded-xl border border-slate-200 bg-white shrink-0 text-center">
                          <img
                            src={cert.qrCodeDataUrl}
                            alt="Verification QR Code"
                            className="w-20 h-20"
                          />
                          <div className="text-[9px] font-bold text-slate-500 mt-0.5">
                            SCAN TO VERIFY
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 italic">
                      <span>Congratulations on your learning achievement!</span>
                      <span className="not-italic font-semibold text-[#10192E] dark:text-slate-300">
                        GurukulSetu Academic Board
                      </span>
                    </div>
                  </div>

                  <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-3">
                    {cert.status === 'valid' && (
                      <a
                        href={`${API_URL}/api/student/certificates/${encodeURIComponent(cert.certificateId)}/pdf`}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-xs font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download A4 PDF</span>
                      </a>
                    )}
                    <Link
                      to={`/verify/${encodeURIComponent(cert.certificateId)}`}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Verify Public Link</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
