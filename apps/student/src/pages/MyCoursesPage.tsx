import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FolderKanban, PlayCircle, User } from 'lucide-react';
import type { CourseSummary } from '@gurukulsetu/shared';
import { DashboardLayout } from '../components/DashboardLayout';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';

export function MyCoursesPage() {
  const { student } = useAuth();
  const { showToast } = useToast();
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ courses: CourseSummary[] }>('/api/student/courses')
      .then((res) => setCourses(res.courses))
      .catch((err: unknown) => showToast((err as Error).message || 'Failed to load courses', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  return (
    <DashboardLayout title="My Courses">
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 rounded-2xl bg-white dark:bg-slate-900 animate-pulse border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
      ) : courses.length === 0 ? (
        <div className="max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 rounded-3xl p-8 sm:p-12 text-center border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[#3155D9]/10 text-[#3155D9] mx-auto flex items-center justify-center">
            <BookOpen className="w-8 h-8" />
          </div>
          <h2 className="font-display text-2xl font-bold">No Courses Assigned Yet</h2>
          <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
            Your learning journey will begin when a course is assigned to your account.
          </p>
          <div className="inline-block px-4 py-2.5 rounded-xl bg-[#F5F7FC] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
            Share your username{' '}
            <span className="font-mono font-bold text-[#3155D9] dark:text-blue-400">
              {student?.username}
            </span>{' '}
            with your administrator for course access.
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => (
            <div
              key={course.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
            >
              <div className="h-44 bg-gradient-to-br from-[#10192E] via-[#1D3264] to-[#3155D9] relative overflow-hidden">
                {course.thumbnailUrl || course.bannerUrl ? (
                  <img
                    src={course.thumbnailUrl || course.bannerUrl || ''}
                    alt={course.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col justify-end p-5 text-white">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F5A623]">
                      {course.category}
                    </span>
                    <div className="font-display font-bold text-lg line-clamp-2 mt-1">
                      {course.title}
                    </div>
                  </div>
                )}
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-xs text-white text-xs font-semibold">
                  {course.completionPercentage}% Complete
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#3155D9] dark:text-blue-400">
                    {course.category} • {course.durationLabel}
                  </div>
                  <h3 className="font-display font-bold text-lg leading-snug">{course.title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                    {course.description}
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5" />
                      {course.instructorName}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <FolderKanban className="w-3.5 h-3.5" />
                      {course.totalSections} Sections • {course.totalLectures} Lectures
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#16A36A] rounded-full transition-all"
                      style={{ width: `${Math.min(100, course.completionPercentage)}%` }}
                    />
                  </div>

                  <Link
                    to={`/courses/${course.id}`}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-semibold transition-colors"
                  >
                    <PlayCircle className="w-4 h-4" />
                    <span>Continue Learning</span>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
