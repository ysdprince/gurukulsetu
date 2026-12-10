import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Award,
  BookOpen,
  Plus,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { adminFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface AdminDashboardData {
  stats: {
    totalStudents: number;
    activeStudents: number;
    totalCourses: number;
    certificatesIssued: number;
  };
  recentActivity: Array<{
    id: string;
    actorType: string;
    action: string;
    studentName: string | null;
    studentUsername: string | null;
    createdAt: string;
  }>;
}

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminFetch<AdminDashboardData>('/api/admin/dashboard')
      .then(setData)
      .catch((err: unknown) => showToast((err as Error).message || 'Failed to load dashboard', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const statCards = [
    {
      label: 'Total Students',
      value: data?.stats.totalStudents ?? 0,
      icon: Users,
      accent: 'bg-[#3155D9]/10 text-[#3155D9] dark:text-blue-400',
    },
    {
      label: 'Total Courses',
      value: data?.stats.totalCourses ?? 0,
      icon: BookOpen,
      accent: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    },
    {
      label: 'Active Students',
      value: data?.stats.activeStudents ?? 0,
      icon: UserCheck,
      accent: 'bg-[#16A36A]/10 text-[#16A36A]',
    },
    {
      label: 'Certificates Issued',
      value: data?.stats.certificatesIssued ?? 0,
      icon: Award,
      accent: 'bg-[#F5A623]/15 text-[#F5A623]',
    },
  ];

  return (
    <AdminLayout title="Dashboard">
      <div className="space-y-8">
        {/* Prominent Quick Actions */}
        <div className="bg-gradient-to-r from-[#10192E] via-[#182647] to-[#3155D9] rounded-3xl p-6 sm:p-8 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#F5A623]">
              GurukulSetu Control Center
            </div>
            <h2 className="font-display text-2xl font-bold">Welcome back, Administrator</h2>
            <p className="text-sm text-slate-200">
              Create courses, upload lectures, and grant student course access in seconds.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link
              to="/courses?new=1"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-[#10192E] hover:bg-slate-100 font-semibold text-sm shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4 text-[#3155D9]" />
              <span>+ Add New Course</span>
            </Link>
            <Link
              to="/access"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F5A623] hover:bg-amber-500 text-[#10192E] font-semibold text-sm shadow-sm transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>+ Add New Student Access</span>
            </Link>
          </div>
        </div>

        {/* 4 Core Statistics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {statCards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.label}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {c.label}
                  </span>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${c.accent}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <div className="font-display text-3xl font-bold mt-3">
                  {loading ? '—' : c.value}
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean Recent Activity */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-bold text-lg flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#3155D9]" />
              <span>Recent Activity</span>
            </h3>
            <Link
              to="/students"
              className="text-xs font-semibold text-[#3155D9] dark:text-blue-400 hover:underline"
            >
              View Students
            </Link>
          </div>

          {!data?.recentActivity.length ? (
            <p className="text-sm text-slate-500 py-4">No recent activity logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentActivity.slice(0, 8).map((act) => (
                <div key={act.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div>
                    <span className="font-semibold text-[#10192E] dark:text-slate-100">
                      {act.action.replace(/_/g, ' ')}
                    </span>
                    {act.studentUsername && (
                      <span className="ml-2 text-xs font-mono text-[#3155D9] dark:text-blue-400">
                        {act.studentName} ({act.studentUsername})
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400">
                    {new Date(act.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
