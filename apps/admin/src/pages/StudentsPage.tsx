import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Search, ShieldOff, UserCheck, UserX, X } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { adminFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface StudentRow {
  id: string;
  email: string;
  accountStatus: 'active' | 'inactive' | 'suspended';
  emailVerified: boolean;
  createdAt: string;
  fullName: string;
  username: string;
  mobileNumber: string;
  assignedCoursesCount: number;
  overallProgress: number;
  hasActiveSession: boolean;
}

interface StudentDetail {
  student: {
    id: string;
    email: string;
    accountStatus: 'active' | 'inactive' | 'suspended';
    emailVerified: boolean;
    createdAt: string;
    lastLoginAt: string | null;
    fullName: string;
    username: string;
    mobileNumber: string;
  };
  assignedCourses: Array<{
    courseId: string;
    title: string;
    isActive: boolean;
    completionPercentage: number;
  }>;
  lectureProgress: Array<{
    courseTitle: string;
    lectureTitle: string;
    watchedPercentage: number;
    isCompleted: boolean;
  }>;
  certificates: Array<{
    id: string;
    certificate_id: string;
    course_title: string;
    status: string;
  }>;
  sessions: Array<{
    id: string;
    device_info: string | null;
    is_active: boolean;
    invalidated_reason: string | null;
    last_seen_at: string;
  }>;
}

export function StudentsPage() {
  const { showToast } = useToast();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<StudentDetail | null>(null);
  const [resetPw, setResetPw] = useState('');

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, status: statusFilter });
      const res = await adminFetch<{ students: StudentRow[] }>(`/api/admin/students?${qs}`);
      setStudents(res.students);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Failed to load students', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, showToast]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const openDetail = async (id: string) => {
    try {
      const res = await adminFetch<StudentDetail>(`/api/admin/students/${id}`);
      setDetail(res);
      setResetPw('');
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not load student profile', 'error');
    }
  };

  const changeStatus = async (id: string, status: 'active' | 'inactive' | 'suspended') => {
    try {
      await adminFetch(`/api/admin/students/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Student status updated to ${status}`, 'success');
      await loadStudents();
      if (detail?.student.id === id) await openDetail(id);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Action failed', 'error');
    }
  };

  const revokeSessions = async (id: string) => {
    try {
      await adminFetch(`/api/admin/students/${id}/revoke-sessions`, { method: 'POST' });
      showToast('Active sessions revoked', 'success');
      await loadStudents();
      if (detail?.student.id === id) await openDetail(id);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Failed to revoke sessions', 'error');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    try {
      await adminFetch(`/api/admin/students/${detail.student.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPw }),
      });
      setResetPw('');
      showToast('Student password reset!', 'success');
    } catch (err: unknown) {
      showToast((err as Error).message || 'Reset failed', 'error');
    }
  };

  return (
    <AdminLayout title="Student Management">
      <div className="space-y-6">
        {/* Search & Filters */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, username, email, or mobile..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        {/* Table (Responsive) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Courses</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading students...
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No registered students match your filter.
                    </td>
                  </tr>
                ) : (
                  students.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-semibold">{s.fullName}</div>
                        <div className="text-xs text-slate-500">
                          Joined {new Date(s.createdAt).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#3155D9] dark:text-blue-400 font-semibold">
                        {s.username}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div>{s.email}</div>
                        <div className="text-slate-500">{s.mobileNumber}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
                            s.accountStatus === 'active'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : s.accountStatus === 'suspended'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {s.accountStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{s.assignedCoursesCount}</td>
                      <td className="px-4 py-3 font-mono text-xs">{s.overallProgress}%</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => openDetail(s.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#3155D9]/10 text-[#3155D9] dark:text-blue-300 text-xs font-semibold hover:bg-[#3155D9]/20"
                        >
                          View Profile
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

      {/* Student Detail Drawer */}
      {detail && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDetail(null)} />
          <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-slate-900 h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold">{detail.student.fullName}</h2>
                <div className="font-mono text-sm text-[#3155D9] dark:text-blue-400">
                  {detail.student.username}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {detail.student.email} • {detail.student.mobileNumber}
                </div>
              </div>
              <button onClick={() => setDetail(null)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Controls */}
            <div className="flex flex-wrap gap-2">
              {detail.student.accountStatus !== 'active' && (
                <button
                  onClick={() => changeStatus(detail.student.id, 'active')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16A36A] text-white text-xs font-semibold"
                >
                  <UserCheck className="w-3.5 h-3.5" /> Activate
                </button>
              )}
              {detail.student.accountStatus !== 'inactive' && (
                <button
                  onClick={() => changeStatus(detail.student.id, 'inactive')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-white text-xs font-semibold"
                >
                  <UserX className="w-3.5 h-3.5" /> Deactivate
                </button>
              )}
              {detail.student.accountStatus !== 'suspended' && (
                <button
                  onClick={() => changeStatus(detail.student.id, 'suspended')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                >
                  <ShieldOff className="w-3.5 h-3.5" /> Suspend
                </button>
              )}
              <button
                onClick={() => revokeSessions(detail.student.id)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Revoke Active Sessions
              </button>
            </div>

            {/* Reset Password */}
            <form onSubmit={handleResetPassword} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 space-y-2">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#3155D9]" /> Reset Student Password
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={resetPw}
                  onChange={(e) => setResetPw(e.target.value)}
                  placeholder="Enter new strong password"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#3155D9] text-white text-xs font-semibold"
                >
                  Reset
                </button>
              </div>
            </form>

            {/* Assigned Courses */}
            <div>
              <h3 className="font-display font-bold text-sm mb-2">Assigned Courses</h3>
              {detail.assignedCourses.length === 0 ? (
                <p className="text-xs text-slate-500">Zero courses assigned.</p>
              ) : (
                <div className="space-y-2">
                  {detail.assignedCourses.map((c) => (
                    <div
                      key={c.courseId}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold">{c.title}</div>
                        <div className={c.isActive ? 'text-[#16A36A]' : 'text-rose-500'}>
                          {c.isActive ? 'Active Access' : 'Access Revoked'}
                        </div>
                      </div>
                      <span className="font-mono font-bold">{c.completionPercentage}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Lecture Progress */}
            <div>
              <h3 className="font-display font-bold text-sm mb-2">Lecture-wise Activity</h3>
              {detail.lectureProgress.length === 0 ? (
                <p className="text-xs text-slate-500">No lecture progress recorded yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {detail.lectureProgress.map((lp, idx) => (
                    <div key={idx} className="flex justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="truncate pr-2">
                        {lp.courseTitle} → {lp.lectureTitle}
                      </span>
                      <span className="font-mono shrink-0">
                        {lp.isCompleted ? 'Completed' : `${lp.watchedPercentage}%`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sessions */}
            <div>
              <h3 className="font-display font-bold text-sm mb-2">Recent Login Sessions</h3>
              <div className="space-y-2">
                {detail.sessions.map((sess) => (
                  <div key={sess.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs flex justify-between">
                    <div>
                      <div className="font-semibold">{sess.device_info || 'Browser'}</div>
                      <div className="text-slate-500">
                        Last seen {new Date(sess.last_seen_at).toLocaleString()}
                      </div>
                    </div>
                    <span className={sess.is_active ? 'text-[#16A36A] font-semibold' : 'text-slate-400'}>
                      {sess.is_active ? 'Active' : sess.invalidated_reason || 'Ended'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
