import React, { useState } from 'react';
import { Copy, ShieldCheck } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { useToast } from '../components/Toast';

export function ProfilePage() {
  const { student, refreshStudent } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    fullName: student?.fullName || '',
    mobileNumber: student?.mobileNumber || '',
    bio: student?.bio || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/student/profile', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      await refreshStudent();
      showToast('Profile updated!', 'success');
    } catch (err: unknown) {
      showToast((err as Error).message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout title="My Profile">
      <div className="max-w-2xl space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500">Permanent GurukulSetu Username</div>
              <div className="flex items-center gap-2 mt-1">
                <span className="font-mono font-bold text-lg text-[#3155D9] dark:text-blue-400">
                  {student?.username}
                </span>
                <button
                  onClick={() => {
                    if (student?.username) {
                      navigator.clipboard.writeText(student.username);
                      showToast('Username copied!', 'success');
                    }
                  }}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950 text-[#16A36A] text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>{student?.emailVerified ? 'Email Verified' : 'Email Pending Verification'}</span>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={student?.email || ''}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Mobile Number</label>
              <input
                type="tel"
                required
                value={form.mobileNumber}
                onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">About / Bio</label>
              <textarea
                rows={3}
                value={form.bio || ''}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                placeholder="Share your learning goals..."
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white font-semibold text-sm disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
