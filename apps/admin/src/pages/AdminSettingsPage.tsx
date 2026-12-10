import React, { useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { useAdminAuth } from '../context/AdminAuthContext';
import { adminFetch } from '../lib/api';
import { useToast } from '../components/Toast';

export function AdminSettingsPage() {
  const { admin, refreshAdmin } = useAdminAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    username: admin?.username || '',
    fullName: admin?.fullName || '',
    email: admin?.email || '',
    currentPassword: '',
    newPassword: '',
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminFetch('/api/admin/auth/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          username: form.username,
          fullName: form.fullName,
          email: form.email || null,
          currentPassword: form.currentPassword || undefined,
          newPassword: form.newPassword || undefined,
        }),
      });
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '' }));
      await refreshAdmin();
      showToast('Admin settings updated!', 'success');
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not update settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout title="Admin Settings">
      <div className="max-w-2xl bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800">
        <h2 className="font-display font-bold text-lg mb-4">Administrator Credentials & Profile</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Admin Username</label>
            <input
              type="text"
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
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
            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>

          <hr className="border-slate-200 dark:border-slate-800" />

          <div>
            <label className="block text-sm font-medium mb-1">
              Current Password (required when changing username or password)
            </label>
            <input
              type="password"
              value={form.currentPassword}
              onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">New Password (optional)</label>
            <input
              type="password"
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white font-semibold text-sm disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Admin Settings'}
          </button>
        </form>
      </div>
    </AdminLayout>
  );
}
