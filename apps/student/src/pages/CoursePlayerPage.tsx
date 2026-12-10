import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
} from 'lucide-react';
import {
  formatDuration,
  type ContentItemDTO,
  type CoursePlayerDTO,
  type FolderDTO,
} from '@gurukulsetu/shared';
import { apiFetch } from '../lib/api';
import { BrandLogo } from '../components/BrandLogo';
import { useToast } from '../components/Toast';
import { VideoPlayer } from '../components/VideoPlayer';
import { PdfViewer } from '../components/PdfViewer';

function flattenSectionItems(
  sectionItems: ContentItemDTO[],
  folders: FolderDTO[]
): ContentItemDTO[] {
  const result = [...sectionItems];
  for (const folder of folders) {
    result.push(...folder.items);
    if (folder.subfolders.length > 0) {
      result.push(...flattenSectionItems([], folder.subfolders));
    }
  }
  return result;
}

export function CoursePlayerPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { showToast } = useToast();

  const [data, setData] = useState<CoursePlayerDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [activeContentId, setActiveContentId] = useState<string | null>(null);
  const [signedAssetUrl, setSignedAssetUrl] = useState<string | null>(null);
  const [loadingAsset, setLoadingAsset] = useState(false);

  const loadCourse = useCallback(async () => {
    if (!courseId) return;
    try {
      const res = await apiFetch<CoursePlayerDTO>(`/api/student/courses/${courseId}`);
      setData(res);
      const secState: Record<string, boolean> = {};
      res.sections.forEach((s, idx) => {
        secState[s.id] = idx === 0;
      });
      setExpandedSections((prev) => ({ ...secState, ...prev }));

      // Pick first incomplete item, or very first item
      const all: ContentItemDTO[] = [];
      for (const s of res.sections) {
        all.push(...flattenSectionItems(s.items, s.folders));
      }
      if (!activeContentId && all.length > 0) {
        const nextUp = all.find((i) => !i.progress?.isCompleted) || all[0];
        setActiveContentId(nextUp.id);
      }
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not load course');
    } finally {
      setLoading(false);
    }
  }, [courseId, activeContentId]);

  useEffect(() => {
    document.title = data?.course?.title
      ? `GurukulSetu | Learning — ${data.course.title}`
      : 'GurukulSetu | Learning';
  }, [data?.course?.title]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  const flatItems = useMemo(() => {
    if (!data) return [];
    const list: ContentItemDTO[] = [];
    for (const s of data.sections) {
      list.push(...flattenSectionItems(s.items, s.folders));
    }
    return list;
  }, [data]);

  const activeIndex = flatItems.findIndex((i) => i.id === activeContentId);
  const activeItem = activeIndex >= 0 ? flatItems[activeIndex] : null;

  useEffect(() => {
    if (!activeItem || !activeItem.fileAssetId) {
      setSignedAssetUrl(null);
      return;
    }
    setLoadingAsset(true);
    apiFetch<{ url: string }>(`/api/student/content/${activeItem.id}/asset-url`)
      .then((res) => setSignedAssetUrl(res.url))
      .catch((err: unknown) => {
        setSignedAssetUrl(null);
        showToast((err as Error).message || 'Failed to get media URL', 'error');
      })
      .finally(() => setLoadingAsset(false));
  }, [activeItem?.id, activeItem?.fileAssetId, showToast]);

  const updateLocalProgress = (
    contentId: string,
    nextLecture: {
      watchedSeconds: number;
      lastPositionSeconds: number;
      watchedPercentage: number;
      isCompleted: boolean;
      completedAt: string | null;
    },
    sectionPct: { sectionId: string; completionPercentage: number },
    coursePct: { completionPercentage: number; completedItems: number; totalRequiredItems: number }
  ) => {
    setData((prev) => {
      if (!prev) return prev;
      const updateItems = (items: ContentItemDTO[]): ContentItemDTO[] =>
        items.map((item) =>
          item.id === contentId ? { ...item, progress: nextLecture } : item
        );
      const updateFolders = (folders: FolderDTO[]): FolderDTO[] =>
        folders.map((f) => ({
          ...f,
          items: updateItems(f.items),
          subfolders: updateFolders(f.subfolders),
        }));

      return {
        ...prev,
        course: {
          ...prev.course,
          completionPercentage: coursePct.completionPercentage,
          completedItems: coursePct.completedItems,
          totalRequiredItems: coursePct.totalRequiredItems,
        },
        canGenerateCertificate: coursePct.completionPercentage >= 100 && !prev.certificate,
        sections: prev.sections.map((s) => ({
          ...s,
          completionPercentage:
            s.id === sectionPct.sectionId ? sectionPct.completionPercentage : s.completionPercentage,
          items: updateItems(s.items),
          folders: updateFolders(s.folders),
        })),
      };
    });
  };

  const handleVideoProgress = async (payload: {
    currentPositionSeconds: number;
    watchedSeconds: number;
    durationSeconds: number;
  }) => {
    if (!activeItem) return;
    try {
      const res = await apiFetch<{
        lectureProgress: {
          watchedSeconds: number;
          lastPositionSeconds: number;
          watchedPercentage: number;
          isCompleted: boolean;
          completedAt: string | null;
        };
        sectionProgress: { sectionId: string; completionPercentage: number };
        courseProgress: {
          completionPercentage: number;
          completedItems: number;
          totalRequiredItems: number;
        };
      }>('/api/student/progress/video', {
        method: 'POST',
        body: JSON.stringify({
          contentId: activeItem.id,
          ...payload,
        }),
      });
      updateLocalProgress(activeItem.id, res.lectureProgress, res.sectionProgress, res.courseProgress);
    } catch {
      // silent background retry on next interval
    }
  };

  const handleMarkComplete = async (completed = true) => {
    if (!activeItem) return;
    try {
      const res = await apiFetch<{
        lectureProgress: {
          watchedSeconds: number;
          lastPositionSeconds: number;
          watchedPercentage: number;
          isCompleted: boolean;
          completedAt: string | null;
        };
        sectionProgress: { sectionId: string; completionPercentage: number };
        courseProgress: {
          completionPercentage: number;
          completedItems: number;
          totalRequiredItems: number;
        };
      }>('/api/student/progress/complete', {
        method: 'POST',
        body: JSON.stringify({ contentId: activeItem.id, completed }),
      });
      updateLocalProgress(activeItem.id, res.lectureProgress, res.sectionProgress, res.courseProgress);
      showToast(completed ? 'Marked as complete!' : 'Marked as incomplete', 'success');
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not update completion', 'error');
    }
  };

  const handleDownloadAsset = async () => {
    if (!activeItem) return;
    try {
      const res = await apiFetch<{ url: string }>(
        `/api/student/content/${activeItem.id}/asset-url?download=true`
      );
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err: unknown) {
      showToast((err as Error).message || 'Download is disabled', 'error');
    }
  };

  const renderContentRow = (item: ContentItemDTO, depth = 0) => {
    const isActive = item.id === activeContentId;
    const isDone = item.progress?.isCompleted;
    const pct = item.progress?.watchedPercentage ?? 0;

    return (
      <button
        key={item.id}
        onClick={() => setActiveContentId(item.id)}
        style={{ paddingLeft: `${12 + depth * 14}px` }}
        className={`w-full text-left pr-3 py-2.5 rounded-xl flex items-start gap-2.5 text-xs transition-colors ${
          isActive
            ? 'bg-[#3155D9] text-white'
            : 'hover:bg-white/10 text-slate-300'
        }`}
      >
        <div className="mt-0.5 shrink-0">
          {isDone ? (
            <CheckCircle2 className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#16A36A]'}`} />
          ) : (
            <Circle className={`w-4 h-4 ${isActive ? 'text-white/80' : 'text-slate-500'}`} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-medium leading-snug line-clamp-2">{item.title}</div>
          <div className={`flex items-center gap-2 mt-1 text-[10px] ${isActive ? 'text-blue-100' : 'text-slate-400'}`}>
            <span className="uppercase">{item.contentType}</span>
            {item.durationSeconds > 0 && <span>• {formatDuration(item.durationSeconds)}</span>}
            {!isDone && pct > 0 && item.contentType === 'video' && (
              <span className="text-[#F5A623] font-semibold">• {Math.round(pct)}%</span>
            )}
          </div>
        </div>
      </button>
    );
  };

  const renderFolder = (folder: FolderDTO, depth = 0): React.ReactNode => {
    const open = expandedFolders[folder.id] ?? true;
    return (
      <div key={folder.id} className="space-y-1">
        <button
          onClick={() => setExpandedFolders((p) => ({ ...p, [folder.id]: !open }))}
          style={{ paddingLeft: `${12 + depth * 12}px` }}
          className="w-full flex items-center gap-2 pr-3 py-2 text-xs font-semibold text-slate-300 hover:text-white rounded-lg hover:bg-white/5"
        >
          {open ? (
            <FolderOpen className="w-4 h-4 text-[#F5A623] shrink-0" />
          ) : (
            <Folder className="w-4 h-4 text-[#F5A623] shrink-0" />
          )}
          <span className="truncate flex-1 text-left">{folder.title}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <div className="space-y-1">
            {folder.subfolders.map((sub) => renderFolder(sub, depth + 1))}
            {folder.items.map((item) => renderContentRow(item, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F7FC] dark:bg-[#0B1120] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading learning workspace...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F5F7FC] dark:bg-[#0B1120] flex flex-col items-center justify-center p-4 text-center space-y-4">
        <h2 className="font-display text-2xl font-bold text-rose-600">Access Denied</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
          {error || 'You do not have permission to view this course.'}
        </p>
        <Link
          to="/courses"
          className="px-5 py-2.5 rounded-xl bg-[#3155D9] text-white text-sm font-semibold"
        >
          Back to My Courses
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FC] dark:bg-[#0B1120] text-[#10192E] dark:text-slate-100">
      {/* Top Learning Header */}
      <header className="h-14 bg-[#10192E] text-white border-b border-white/10 px-4 flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/courses"
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white"
            title="Back to My Courses"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white"
            aria-label="Toggle curriculum sidebar"
          >
            {sidebarOpen ? <PanelLeftClose className="w-5 h-5" /> : <PanelLeftOpen className="w-5 h-5" />}
          </button>
          <Link to="/dashboard" className="hidden sm:flex shrink-0">
            <BrandLogo variant="white" size="sm" subtitle={null} />
          </Link>
          <div className="font-display font-bold text-sm sm:text-base truncate sm:border-l sm:border-white/15 sm:pl-3">
            {data.course.title}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-xs">
            <div className="w-28 h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[#16A36A] transition-all"
                style={{ width: `${Math.min(100, data.course.completionPercentage)}%` }}
              />
            </div>
            <span className="font-mono font-semibold text-[#F5A623]">
              {data.course.completionPercentage}%
            </span>
          </div>
          {data.course.completionPercentage >= 100 && (
            <Link
              to="/certificates"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5A623] text-[#10192E] text-xs font-bold"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Certificate</span>
            </Link>
          )}
        </div>
      </header>

      {/* Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row relative">
        {/* Left Curriculum Sidebar (Alpha Batch 3.0 inspired) */}
        {sidebarOpen && (
          <aside className="w-full lg:w-80 xl:w-96 bg-[#10192E] text-white border-b lg:border-b-0 lg:border-r border-white/10 shrink-0 lg:h-[calc(100vh-3.5rem)] lg:sticky lg:top-14 flex flex-col">
            <div className="p-4 border-b border-white/10">
              <div className="text-xs text-slate-400">Course Curriculum</div>
              <div className="font-display font-bold text-sm mt-0.5 line-clamp-2">
                {data.course.title}
              </div>
              <div className="text-xs text-slate-300 mt-2 flex items-center justify-between">
                <span>
                  {data.course.completedItems} / {data.course.totalRequiredItems} required completed
                </span>
                <span className="font-mono font-bold text-[#F5A623]">
                  {data.course.completionPercentage}%
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[50vh] lg:max-h-none">
              {data.sections.map((section) => {
                const isExpanded = expandedSections[section.id] ?? false;
                return (
                  <div
                    key={section.id}
                    className="rounded-xl bg-white/5 border border-white/10 overflow-hidden"
                  >
                    <button
                      onClick={() =>
                        setExpandedSections((p) => ({ ...p, [section.id]: !isExpanded }))
                      }
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs sm:text-sm text-white truncate">
                          {section.title}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {section.completionPercentage}% section complete
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isExpanded && (
                      <div className="px-2 pb-2 space-y-1 border-t border-white/10 pt-2">
                        {section.folders.map((folder) => renderFolder(folder, 0))}
                        {section.items.map((item) => renderContentRow(item, 0))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Right Content Viewer */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-5xl w-full mx-auto space-y-6">
          {!activeItem ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800">
              <p className="text-slate-500">Select a lecture from the sidebar to begin.</p>
            </div>
          ) : (
            <>
              {/* Media / Content Area */}
              {activeItem.contentType === 'video' && (
                <div>
                  {loadingAsset ? (
                    <div className="aspect-video rounded-2xl bg-slate-900 flex items-center justify-center text-slate-300 text-sm">
                      Loading protected video stream...
                    </div>
                  ) : signedAssetUrl ? (
                    <VideoPlayer
                      src={signedAssetUrl}
                      initialPositionSeconds={activeItem.progress?.lastPositionSeconds || 0}
                      initialWatchedSeconds={activeItem.progress?.watchedSeconds || 0}
                      onSaveProgress={handleVideoProgress}
                    />
                  ) : (
                    <div className="aspect-video rounded-2xl bg-slate-900 flex items-center justify-center text-slate-400 text-sm">
                      No video file attached to this lecture yet.
                    </div>
                  )}
                </div>
              )}

              {activeItem.contentType === 'pdf' && (
                <div>
                  {loadingAsset ? (
                    <div className="h-96 rounded-2xl bg-slate-900 flex items-center justify-center text-slate-300 text-sm">
                      Loading protected PDF...
                    </div>
                  ) : signedAssetUrl ? (
                    <PdfViewer
                      url={signedAssetUrl}
                      title={activeItem.title}
                      allowDownload={activeItem.allowDownload}
                      onDownload={handleDownloadAsset}
                    />
                  ) : (
                    <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                      PDF document not attached.
                    </div>
                  )}
                </div>
              )}

              {activeItem.contentType === 'image' && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                  {signedAssetUrl ? (
                    <img
                      src={signedAssetUrl}
                      alt={activeItem.title}
                      className="max-h-[70vh] mx-auto rounded-xl object-contain"
                    />
                  ) : (
                    <div className="py-12 text-center text-slate-400 flex flex-col items-center gap-2">
                      <ImageIcon className="w-8 h-8" />
                      <span>Image not available</span>
                    </div>
                  )}
                </div>
              )}

              {(activeItem.contentType === 'text' || activeItem.contentType === 'assignment') && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3155D9]/10 text-[#3155D9] dark:text-blue-400 text-xs font-semibold uppercase">
                    <FileText className="w-3.5 h-3.5" />
                    <span>{activeItem.contentType}</span>
                  </div>
                  <div className="prose dark:prose-invert max-w-none whitespace-pre-wrap text-sm sm:text-base leading-relaxed">
                    {activeItem.textContent || activeItem.description || 'No content body provided.'}
                  </div>
                </div>
              )}

              {activeItem.contentType === 'resource' && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#3155D9] uppercase">Downloadable Resource</div>
                    <div className="font-display font-bold text-lg mt-1">
                      {activeItem.fileName || activeItem.title}
                    </div>
                  </div>
                  {activeItem.allowDownload && (
                    <button
                      onClick={handleDownloadAsset}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-semibold"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download</span>
                    </button>
                  )}
                </div>
              )}

              {activeItem.contentType === 'link' && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#3155D9] uppercase">External Learning Resource</div>
                    <div className="font-display font-bold text-lg mt-1">{activeItem.title}</div>
                  </div>
                  {activeItem.externalUrl && (
                    <a
                      href={activeItem.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-semibold"
                    >
                      <span>Open Resource</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              )}

              {/* Lecture Details & Navigation Controls */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#3155D9] dark:text-blue-400 uppercase">
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>{activeItem.contentType}</span>
                      {activeItem.requireFullWatch && activeItem.contentType === 'video' && (
                        <span className="text-amber-600 dark:text-amber-400">
                          • Full watch required ({Math.round(activeItem.progress?.watchedPercentage || 0)}%)
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold">{activeItem.title}</h2>
                    {activeItem.description && (
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {activeItem.description}
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => handleMarkComplete(!activeItem.progress?.isCompleted)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 shrink-0 transition-colors ${
                      activeItem.progress?.isCompleted
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-[#16A36A] border border-emerald-300 dark:border-emerald-800'
                        : 'bg-[#16A36A] hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {activeItem.progress?.isCompleted ? 'Completed' : 'Mark as Complete'}
                    </span>
                  </button>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <button
                    onClick={() => activeIndex > 0 && setActiveContentId(flatItems[activeIndex - 1].id)}
                    disabled={activeIndex <= 0}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous Lecture</span>
                  </button>

                  <button
                    onClick={() =>
                      activeIndex < flatItems.length - 1 &&
                      setActiveContentId(flatItems[activeIndex + 1].id)
                    }
                    disabled={activeIndex >= flatItems.length - 1}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-medium disabled:opacity-40"
                  >
                    <span>Next Lecture</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
