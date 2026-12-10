import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  TrendingUp,
} from 'lucide-react';
import type { CourseSummary } from '@gurukulsetu/shared';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface DashboardData {
  stats: {
    totalAssignedCourses: number;
    completedCourses: number;
    inProgressCourses: number;
    overallProgress: number;
    certificatesEarned: number;
  };
  courses: CourseSummary[];
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
}

export function DashboardPage() {
  const { student } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<DashboardData>('/api/student/dashboard')
      .then((res) => setData(res))
      .catch((err: unknown) => showToast((err as Error).message || 'Failed to load dashboard', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const copyUsername = () => {
    if (!student?.username) return;
    navigator.clipboard.writeText(student.username);
    showToast('Username copied to clipboard!', 'success');
  };

  return (
    <DashboardLayout title="Student Dashboard">
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="bg-gradient-to-r from-[#10192E] via-[#1B2B52] to-[#3155D9] text-white rounded-3xl p-6 sm:p-8 shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#F5A623]">
              Seekho. Badho. Safal Bano.
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              Namaste, {student?.fullName}!
            </h2>
            <p className="text-sm text-slate-200 max-w-xl">
              Track your assigned courses, continue lectures right where you paused, and earn QR-verified GurukulSetu certificates.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 min-w-[240px]">
            <div className="text-xs text-slate-300">Permanent Student Username</div>
            <div className="flex items-center justify-between gap-3 mt-1">
              <span className="font-mono font-bold text-base text-[#F5A623] truncate">
                {student?.username}
              </span>
              <button
                onClick={copyUsername}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                title="Copy username"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Stat Cards */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-2xl bg-white dark:bg-slate-900 animate-pulse border border-slate-200 dark:border-slate-800" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Assigned Courses',
                value: data?.stats.totalAssignedCourses ?? 0,
                icon: BookOpen,
                color: 'text-[#3155D9] bg-[#3155D9]/10',
              },
              {
                label: 'Completed Courses',
                value: data?.stats.completedCourses ?? 0,
                icon: CheckCircle2,
                color: 'text-[#16A36A] bg-[#16A36A]/10',
              },
              {
                label: 'In Progress',
                value: data?.stats.inProgressCourses ?? 0,
                icon: Clock,
                color: 'text-[#F5A623] bg-[#F5A623]/15',
              },
              {
                label: 'Overall Progress',
                value: `${data?.stats.overallProgress ?? 0}%`,
                icon: TrendingUp,
                color: 'text-indigo-600 bg-indigo-500/10',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {card.label}
                    </span>
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="font-display text-2xl sm:text-3xl font-bold mt-2">{card.value}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* Courses & Recent Activity */}
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display font-bold text-lg">Continue Learning</h3>
              <Link
                to="/courses"
                className="text-sm font-semibold text-[#3155D9] dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <span>My Courses</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {!loading && (!data?.courses || data.courses.length === 0) ? (
              <div className="text-center py-10 px-4 rounded-2xl bg-[#F5F7FC] dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700">
                <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <div className="font-display font-bold text-base">No Courses Assigned Yet</div>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                  Your learning journey will begin when a course is assigned to your account.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {data?.courses.map((course) => (
                  <div
                    key={course.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-[#3155D9]/40 transition-colors"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#3155D9] dark:text-blue-400">
                        {course.category} • {course.instructorName}
                      </div>
                      <div className="font-display font-bold text-base truncate">{course.title}</div>
                      <div className="flex items-center gap-3 mt-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-[#3155D9] rounded-full transition-all"
                            style={{ width: `${Math.min(100, course.completionPercentage)}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold font-mono">
                          {course.completionPercentage}%
                        </span>
                      </div>
                    </div>
                    <Link
                      to={`/courses/${course.id}`}
                      className="px-4 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-xs font-semibold shrink-0 text-center transition-colors"
                    >
                      Continue Learning
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display font-bold text-lg flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#3155D9]" />
                  <span>Recent Activity</span>
                </h3>
              </div>

              {!data?.recentActivity?.length ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No recent learning activity yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.recentActivity.map((act) => (
                    <div
                      key={act.id}
                      className="text-xs border-l-2 border-[#3155D9] pl-3 py-1 space-y-0.5"
                    >
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {act.action.replace(/_/g, ' ')}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {new Date(act.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Link
              to="/certificates"
              className="block bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 hover:border-[#F5A623] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F5A623]/15 text-[#F5A623] flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-display font-bold text-sm">Certificates Earned</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {data?.stats.certificatesEarned ?? 0} verified credential(s)
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
