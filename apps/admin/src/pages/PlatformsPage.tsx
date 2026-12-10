import React, { useCallback, useEffect, useState } from 'react';
import { Globe, Plus, Power, X } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { adminFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface PlatformRow {
  id: string;
  platformKey: string;
  name: string;
  primaryUrl: string;
  isActive: boolean;
  description: string | null;
  domains: string[];
  courseIds: string[];
}

interface CourseOpt {
  id: string;
  title: string;
}

export function PlatformsPage() {
  const { showToast } = useToast();
  const [platforms, setPlatforms] = useState<PlatformRow[]>([]);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    platformKey: '',
    primaryUrl: 'https://',
    domainsText: '',
    description: '',
    courseIds: [] as string[],
  });

  const loadAll = useCallback(async () => {
    const [pRes, cRes] = await Promise.all([
      adminFetch<{ platforms: PlatformRow[] }>('/api/admin/platforms'),
      adminFetch<{ courses: CourseOpt[] }>('/api/admin/courses'),
    ]);
    setPlatforms(pRes.platforms);
    setCourses(cRes.courses);
  }, []);

  useEffect(() => {
    loadAll().catch((err: unknown) => showToast((err as Error).message, 'error'));
  }, [loadAll, showToast]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const domains = form.domainsText
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
      const res = await adminFetch<{ platform: { apiKey: string } }>('/api/admin/platforms', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          platformKey: form.platformKey,
          primaryUrl: form.primaryUrl,
          domains,
          description: form.description,
          courseIds: form.courseIds,
        }),
      });
      setCreatedKey(res.platform.apiKey);
      setShowAdd(false);
      setForm({ name: '', platformKey: '', primaryUrl: 'https://', domainsText: '', description: '', courseIds: [] });
      showToast('Student platform registered!', 'success');
      await loadAll();
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not register platform', 'error');
    }
  };

  const toggleActive = async (p: PlatformRow) => {
    await adminFetch(`/api/admin/platforms/${p.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !p.isActive }),
    });
    showToast(`${p.name} ${!p.isActive ? 'activated' : 'deactivated'}.`, 'info');
    await loadAll();
  };

  const toggleCourseForPlatform = async (p: PlatformRow, courseId: string) => {
    const exists = p.courseIds.includes(courseId);
    const next = exists ? p.courseIds.filter((id) => id !== courseId) : [...p.courseIds, courseId];
    await adminFetch(`/api/admin/platforms/${p.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ courseIds: next }),
    });
    await loadAll();
  };

  return (
    <AdminLayout title="Platform Management">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Manage multiple independent student portals (e.g. learn.gurukulsetu.com, academy.gurukulsetu.com) connected to this centralized backend.
          </p>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3155D9] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Register Student Platform
          </button>
        </div>

        {createdKey && (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-sm space-y-1">
            <div className="font-bold text-emerald-900 dark:text-emerald-100">
              Platform Registered! Save this API Key (shown once):
            </div>
            <div className="font-mono text-xs bg-white dark:bg-slate-900 p-2 rounded-lg border">
              {createdKey}
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-6">
          {platforms.map((p) => (
            <div
              key={p.id}
              className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#3155D9]/10 text-[#3155D9] flex items-center justify-center shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg">{p.name}</h3>
                    <div className="font-mono text-xs text-[#3155D9] dark:text-blue-400">
                      VITE_PLATFORM_ID={p.platformKey}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{p.primaryUrl}</div>
                  </div>
                </div>
                <button
                  onClick={() => toggleActive(p)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
                    p.isActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{p.isActive ? 'Active' : 'Inactive'}</span>
                </button>
              </div>

              {p.domains.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {p.domains.map((d) => (
                    <span
                      key={d}
                      className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-mono"
                    >
                      {d}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-bold uppercase text-slate-500 mb-2">
                  Permitted Courses on this Portal
                </div>
                <div className="flex flex-wrap gap-2">
                  {courses.map((c) => {
                    const enabled = p.courseIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        onClick={() => toggleCourseForPlatform(p, c.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                          enabled
                            ? 'bg-[#3155D9] text-white border-[#3155D9]'
                            : 'border-slate-300 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {c.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Register New Student Platform</h2>
              <button onClick={() => setShowAdd(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Platform Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="GurukulSetu Campus"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Platform Identifier (platform_key)</label>
                <input
                  type="text"
                  required
                  value={form.platformKey}
                  onChange={(e) => setForm({ ...form, platformKey: e.target.value })}
                  placeholder="campus-gurukulsetu"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Primary URL</label>
                <input
                  type="url"
                  required
                  value={form.primaryUrl}
                  onChange={(e) => setForm({ ...form, primaryUrl: e.target.value })}
                  placeholder="https://campus.gurukulsetu.com"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Additional Domains (comma-separated)</label>
                <input
                  type="text"
                  value={form.domainsText}
                  onChange={(e) => setForm({ ...form, domainsText: e.target.value })}
                  placeholder="localhost:5176, campus.gurukulsetu.com"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#3155D9] text-white text-xs font-semibold"
                >
                  Register Platform
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
