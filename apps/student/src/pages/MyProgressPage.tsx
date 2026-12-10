import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, TrendingUp } from 'lucide-react';
import type { CourseSummary } from '@gurukulsetu/shared';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface ProgressPayload {
  courses: CourseSummary[];
  lectureDetails: Array<{
    courseId: string;
    sectionTitle: string;
    contentTitle: string;
    contentType: string;
    watchedPercentage: number;
    isCompleted: boolean;
    lastWatchedAt: string | null;
  }>;
}

export function MyProgressPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<ProgressPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<ProgressPayload>('/api/student/progress')
      .then(setData)
      .catch((err: unknown) => showToast((err as Error).message || 'Failed to load progress', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  return (
    <DashboardLayout title="My Progress">
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-40 rounded-2xl bg-white dark:bg-slate-900 animate-pulse border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
      ) : !data?.courses?.length ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-800">
          <TrendingUp className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold">No Progress Tracked Yet</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Progress will appear here once courses are assigned to your account.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {data.courses.map((course) => {
            const lectures = data.lectureDetails.filter((l) => l.courseId === course.id);
            return (
              <div
                key={course.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-lg">{course.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {course.completedItems} of {course.totalRequiredItems} required items completed
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-lg text-[#3155D9] dark:text-blue-400">
                      {course.completionPercentage}%
                    </span>
                    <Link
                      to={`/courses/${course.id}`}
                      className="px-4 py-2 rounded-xl bg-[#3155D9] text-white text-xs font-semibold"
                    >
                      Open Course
                    </Link>
                  </div>
                </div>

                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#16A36A] rounded-full"
                    style={{ width: `${Math.min(100, course.completionPercentage)}%` }}
                  />
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lectures.map((lec, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {lec.isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-[#16A36A] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-medium truncate">{lec.contentTitle}</div>
                          <div className="text-xs text-slate-500">{lec.sectionTitle}</div>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          lec.isCompleted
                            ? 'text-[#16A36A]'
                            : lec.watchedPercentage > 0
                              ? 'text-[#F5A623]'
                              : 'text-slate-400'
                        }`}
                      >
                        {lec.isCompleted
                          ? '100% Complete'
                          : lec.watchedPercentage > 0
                            ? `${Math.round(lec.watchedPercentage)}%`
                            : 'Not Started'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
