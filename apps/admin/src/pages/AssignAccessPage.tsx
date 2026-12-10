import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, KeyRound, RotateCcw, Search, UserX } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { adminFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface SearchStudentResult {
  userId: string;
  fullName: string;
  username: string;
  email: string;
  mobileNumber: string;
  accountStatus: string;
  courses: Array<{
    courseId: string;
    title: string;
    isActive: boolean;
    grantedAt: string;
  }>;
}

interface CourseOption {
  id: string;
  title: string;
  slug: string;
  status: string;
}

interface CourseAssignmentRow {
  userId: string;
  fullName: string;
  username: string;
  email: string;
  isActive: boolean;
  grantedAt: string;
  revokedAt: string | null;
  completionPercentage: number;
}

export function AssignAccessPage() {
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<SearchStudentResult[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [granting, setGranting] = useState(false);

  const [rosterCourseId, setRosterCourseId] = useState('');
  const [roster, setRoster] = useState<CourseAssignmentRow[]>([]);

  const [csvText, setCsvText] = useState('');
  const [csvDefaultCourseId, setCsvDefaultCourseId] = useState('');
  const [csvReport, setCsvReport] = useState<{
    summary: { total: number; granted: number; failed: number };
    results: Array<{ line: string; status: string; reason?: string }>;
  } | null>(null);

  useEffect(() => {
    adminFetch<{ courses: CourseOption[] }>('/api/admin/courses').then((res) => {
      setCourses(res.courses);
      if (res.courses.length > 0) {
        setRosterCourseId(res.courses[0].id);
        setCsvDefaultCourseId(res.courses[0].id);
      }
    });
  }, []);

  const searchStudent = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!query.trim()) return;
    try {
      const res = await adminFetch<{ students: SearchStudentResult[] }>(
        `/api/admin/access/search-student?q=${encodeURIComponent(query.trim())}`
      );
      setMatches(res.students);
      if (res.students.length === 1) {
        setSelectedUserIds([res.students[0].userId]);
      }
    } catch (err: unknown) {
      showToast((err as Error).message || 'Search failed', 'error');
    }
  };

  const loadRoster = useCallback(async (cid: string) => {
    if (!cid) return;
    try {
      const res = await adminFetch<{ assignments: CourseAssignmentRow[] }>(
        `/api/admin/access/course/${cid}`
      );
      setRoster(res.assignments);
    } catch {
      setRoster([]);
    }
  }, []);

  useEffect(() => {
    if (rosterCourseId) loadRoster(rosterCourseId);
  }, [rosterCourseId, loadRoster]);

  const handleGrantAccess = async () => {
    if (selectedUserIds.length === 0 || selectedCourseIds.length === 0) {
      showToast('Select at least one student and one course.', 'error');
      return;
    }
    setGranting(true);
    try {
      const res = await adminFetch<{ message: string }>('/api/admin/access/grant', {
        method: 'POST',
        body: JSON.stringify({
          userIds: selectedUserIds,
          courseIds: selectedCourseIds,
          notes: notes || undefined,
        }),
      });
      showToast(res.message, 'success');
      if (query.trim()) await searchStudent();
      if (rosterCourseId) await loadRoster(rosterCourseId);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Grant failed', 'error');
    } finally {
      setGranting(false);
    }
  };

  const handleRevoke = async (userId: string, courseId: string) => {
    await adminFetch('/api/admin/access/revoke', {
      method: 'POST',
      body: JSON.stringify({ userId, courseId }),
    });
    showToast('Course access revoked (progress preserved).', 'info');
    if (query.trim()) await searchStudent();
    if (rosterCourseId) await loadRoster(rosterCourseId);
  };

  const handleRestore = async (userId: string, courseId: string) => {
    await adminFetch('/api/admin/access/restore', {
      method: 'POST',
      body: JSON.stringify({ userId, courseId }),
    });
    showToast('Course access restored!', 'success');
    if (query.trim()) await searchStudent();
    if (rosterCourseId) await loadRoster(rosterCourseId);
  };

  const handleBulkCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await adminFetch<{
        summary: { total: number; granted: number; failed: number };
        results: Array<{ line: string; status: string; reason?: string }>;
      }>('/api/admin/access/bulk-csv', {
        method: 'POST',
        body: JSON.stringify({
          csvText,
          defaultCourseId: csvDefaultCourseId || undefined,
        }),
      });
      setCsvReport(res);
      showToast(`Bulk processed: ${res.summary.granted} granted, ${res.summary.failed} failed.`, 'success');
      if (rosterCourseId) await loadRoster(rosterCourseId);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Bulk CSV failed', 'error');
    }
  };

  return (
    <AdminLayout title="Assign Course Access">
      <div className="space-y-8">
        {/* Primary Assign Course Access Panel */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 space-y-6">
          <div>
            <h2 className="font-display text-xl font-bold flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#3155D9]" />
              <span>Assign Course Access</span>
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Search a student by their GurukulSetu username (e.g. rahul.gurukulsetu), select one or more courses, and grant immediate access.
            </p>
          </div>

          <form onSubmit={searchStudent} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter Student Username (e.g. rahul.gurukulsetu)"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#10192E] dark:bg-[#3155D9] text-white text-sm font-semibold"
            >
              Search Student
            </button>
          </form>

          {matches.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-bold uppercase text-slate-500">
                Matching Students (Select one or more)
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                {matches.map((m) => {
                  const selected = selectedUserIds.includes(m.userId);
                  return (
                    <div
                      key={m.userId}
                      onClick={() =>
                        setSelectedUserIds((p) =>
                          selected ? p.filter((x) => x !== m.userId) : [...p, m.userId]
                        )
                      }
                      className={`p-4 rounded-2xl border cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#3155D9] bg-[#3155D9]/5'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-bold text-sm">{m.fullName}</div>
                          <div className="font-mono text-xs text-[#3155D9] dark:text-blue-400">
                            {m.username}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {m.email} • {m.mobileNumber}
                          </div>
                        </div>
                        {selected && <CheckCircle2 className="w-5 h-5 text-[#3155D9]" />}
                      </div>

                      {m.courses.length > 0 && (
                        <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                          {m.courses.map((c) => (
                            <div
                              key={c.courseId}
                              className="flex items-center justify-between text-xs"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="truncate pr-2">{c.title}</span>
                              {c.isActive ? (
                                <button
                                  onClick={() => handleRevoke(m.userId, c.courseId)}
                                  className="text-rose-600 font-semibold hover:underline shrink-0"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleRestore(m.userId, c.courseId)}
                                  className="text-[#16A36A] font-semibold hover:underline shrink-0"
                                >
                                  Restore
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Course Picker */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase text-slate-500">Select Course(s) to Grant</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {courses.map((c) => {
                const checked = selectedCourseIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-sm cursor-pointer ${
                      checked
                        ? 'border-[#3155D9] bg-[#3155D9]/10 font-semibold'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedCourseIds((p) =>
                          checked ? p.filter((x) => x !== c.id) : [...p, c.id]
                        )
                      }
                    />
                    <span className="truncate flex-1">{c.title}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional enrollment note (e.g. Batch 2026)"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
            <button
              onClick={handleGrantAccess}
              disabled={granting}
              className="px-6 py-3 rounded-xl bg-[#16A36A] hover:bg-emerald-700 text-white font-semibold text-sm disabled:opacity-60"
            >
              {granting ? 'Granting...' : 'Grant Course Access'}
            </button>
          </div>
        </div>

        {/* Assigned Students per Course */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Course Roster & Access Control</h2>
            <select
              value={rosterCourseId}
              onChange={(e) => setRosterCourseId(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Student</th>
                  <th className="px-4 py-2.5">Username</th>
                  <th className="px-4 py-2.5">Progress</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {roster.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500 text-xs">
                      No students assigned to this course yet.
                    </td>
                  </tr>
                ) : (
                  roster.map((r) => (
                    <tr key={r.userId}>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold">{r.fullName}</div>
                        <div className="text-xs text-slate-500">{r.email}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-[#3155D9] dark:text-blue-400">
                        {r.username}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs">{r.completionPercentage}%</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            r.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {r.isActive ? 'Active' : 'Revoked'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {r.isActive ? (
                          <button
                            onClick={() => handleRevoke(r.userId, rosterCourseId)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold"
                          >
                            <UserX className="w-3.5 h-3.5" /> Revoke
                          </button>
                        ) : (
                          <button
                            onClick={() => handleRestore(r.userId, rosterCourseId)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-50 text-[#16A36A] text-xs font-semibold"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Restore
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

        {/* Bulk CSV Assignment */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#3155D9]" />
            <h2 className="font-display text-lg font-bold">Bulk Course Assignment (CSV)</h2>
          </div>
          <p className="text-xs text-slate-500">
            Paste CSV lines formatted as <code className="font-mono">username</code> (using default course below) or <code className="font-mono">username,course_slug</code>.
          </p>

          <form onSubmit={handleBulkCsv} className="space-y-3">
            <select
              value={csvDefaultCourseId}
              onChange={(e) => setCsvDefaultCourseId(e.target.value)}
              className="w-full sm:w-96 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  Default Course: {c.title}
                </option>
              ))}
            </select>

            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'username,course_slug\nrahul.gurukulsetu\nanita.gurukulsetu'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent font-mono text-xs"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#3155D9] text-white text-sm font-semibold"
            >
              Process CSV Bulk Grant
            </button>
          </form>

          {csvReport && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
              <div className="font-bold">
                Granted: {csvReport.summary.granted} | Failed: {csvReport.summary.failed}
              </div>
              {csvReport.results.map((r, i) => (
                <div key={i} className={r.status === 'granted' ? 'text-[#16A36A]' : 'text-rose-500'}>
                  {r.line} — {r.status} {r.reason ? `(${r.reason})` : ''}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
