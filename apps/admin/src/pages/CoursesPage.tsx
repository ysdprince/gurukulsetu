import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  ChevronDown,
  Edit3,
  Eye,
  FileText,
  Folder,
  FolderPlus,
  GripVertical,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  UserX,
  Video,
  X,
} from 'lucide-react';
import type { ContentType, SectionDTO } from '@gurukulsetu/shared';
import { AdminLayout } from '../components/AdminLayout';
import { FileUploader } from '../components/FileUploader';
import { adminFetch } from '../lib/api';
import { useToast } from '../components/Toast';

interface AdminCourseRow {
  id: string;
  title: string;
  slug: string;
  description: string;
  instructorName: string;
  category: string;
  durationLabel: string;
  status: 'draft' | 'published' | 'archived';
  visibility: 'private' | 'platform_assigned';
  thumbnailAssetId: string | null;
  thumbnailUrl: string | null;
  totalSections: number;
  totalLectures: number;
  assignedStudents: number;
  platformIds: string[];
}

interface PlatformOption {
  id: string;
  name: string;
  platformKey: string;
}

interface AssignedStudentRow {
  userId: string;
  fullName: string;
  username: string;
  email: string;
  isActive: boolean;
  completionPercentage: number;
}

interface SearchStudentResult {
  userId: string;
  fullName: string;
  username: string;
  email: string;
}

type WorkspaceTab = 'details' | 'content' | 'students';

export function CoursesPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [courses, setCourses] = useState<AdminCourseRow[]>([]);
  const [platforms, setPlatforms] = useState<PlatformOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Simple Add Course Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAdvancedAdd, setShowAdvancedAdd] = useState(false);
  const [addThumbnailPreview, setAddThumbnailPreview] = useState<string | null>(null);
  const [addForm, setAddForm] = useState({
    title: '',
    description: '',
    instructorName: '',
    durationLabel: 'Self-paced',
    category: 'General',
    status: 'published' as 'draft' | 'published' | 'archived',
    visibility: 'private' as 'private' | 'platform_assigned',
    thumbnailAssetId: null as string | null,
    platformIds: [] as string[],
  });

  // Active 3-Tab Course Workspace
  const [activeCourse, setActiveCourse] = useState<AdminCourseRow | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('content');
  const [editDetailsForm, setEditDetailsForm] = useState({
    title: '',
    description: '',
    instructorName: '',
    durationLabel: '',
    category: 'General',
    status: 'published' as 'draft' | 'published' | 'archived',
    visibility: 'private' as 'private' | 'platform_assigned',
    thumbnailAssetId: null as string | null,
    platformIds: [] as string[],
  });
  const [editThumbPreview, setEditThumbPreview] = useState<string | null>(null);
  const [showAdvancedEdit, setShowAdvancedEdit] = useState(false);

  // Tab 2: Course Content State
  const [sections, setSections] = useState<SectionDTO[]>([]);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [folderInputs, setFolderInputs] = useState<Record<string, string>>({});
  const [showFolderInputFor, setShowFolderInputFor] = useState<Record<string, boolean>>({});
  const [dragItemId, setDragItemId] = useState<string | null>(null);

  // Quick Add Content Modal
  const [contentModal, setContentModal] = useState<{
    sectionId: string;
    folderId?: string | null;
    contentType: ContentType;
  } | null>(null);
  const [showContentOptional, setShowContentOptional] = useState(false);
  const [contentForm, setContentForm] = useState({
    title: '',
    textContent: '',
    fileAssetId: null as string | null,
    durationSeconds: 0,
    isRequired: true,
    requireFullWatch: false,
    allowDownload: false,
  });

  // Tab 3: Assigned Students State
  const [assignedStudents, setAssignedStudents] = useState<AssignedStudentRow[]>([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [studentMatches, setStudentMatches] = useState<SearchStudentResult[]>([]);

  // Preview Modal
  const [previewData, setPreviewData] = useState<{
    course: { title: string; instructorName: string; description: string };
    sections: SectionDTO[];
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        adminFetch<{ courses: AdminCourseRow[] }>('/api/admin/courses'),
        adminFetch<{ platforms: PlatformOption[] }>('/api/admin/platforms'),
      ]);
      setCourses(cRes.courses);
      setPlatforms(pRes.platforms);
      return cRes.courses;
    } catch (err: unknown) {
      showToast((err as Error).message || 'Failed to load courses', 'error');
      return [];
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Open Add Course modal when navigated with ?new=1
  useEffect(() => {
    if (searchParams.get('new') === '1' && !loading) {
      openAddCourseModal();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, loading]);

  const openAddCourseModal = () => {
    setAddThumbnailPreview(null);
    setShowAdvancedAdd(false);
    setAddForm({
      title: '',
      description: '',
      instructorName: '',
      durationLabel: 'Self-paced',
      category: 'General',
      status: 'published',
      visibility: 'private',
      thumbnailAssetId: null,
      platformIds: platforms.map((p) => p.id),
    });
    setShowAddModal(true);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await adminFetch<{ id: string }>('/api/admin/courses', {
        method: 'POST',
        body: JSON.stringify(addForm),
      });
      showToast('Course created! Now add sections and lectures.', 'success');
      setShowAddModal(false);
      const updated = await loadAll();
      const found = updated.find((c) => c.id === created.id);
      if (found) {
        await openCourseWorkspace(found, 'content');
      }
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not create course', 'error');
    }
  };

  const loadCourseSections = async (courseId: string) => {
    const res = await adminFetch<{ sections: SectionDTO[] }>(`/api/admin/courses/${courseId}`);
    setSections(res.sections);
  };

  const loadAssignedStudents = async (courseId: string) => {
    const res = await adminFetch<{ assignments: AssignedStudentRow[] }>(
      `/api/admin/access/course/${courseId}`
    );
    setAssignedStudents(res.assignments);
  };

  const openCourseWorkspace = async (course: AdminCourseRow, tab: WorkspaceTab = 'details') => {
    setActiveCourse(course);
    setActiveTab(tab);
    setEditDetailsForm({
      title: course.title,
      description: course.description,
      instructorName: course.instructorName,
      durationLabel: course.durationLabel,
      category: course.category,
      status: course.status,
      visibility: course.visibility,
      thumbnailAssetId: course.thumbnailAssetId,
      platformIds: course.platformIds,
    });
    setEditThumbPreview(course.thumbnailUrl);
    setShowAdvancedEdit(false);
    await Promise.all([loadCourseSections(course.id), loadAssignedStudents(course.id)]);
  };

  const handleUpdateCourseDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    try {
      await adminFetch(`/api/admin/courses/${activeCourse.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editDetailsForm),
      });
      showToast('Course details saved!', 'success');
      const updated = await loadAll();
      const refreshed = updated.find((c) => c.id === activeCourse.id);
      if (refreshed) setActiveCourse(refreshed);
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not save changes', 'error');
    }
  };

  const handleDeleteCourse = async (course: AdminCourseRow) => {
    if (!window.confirm(`Delete "${course.title}" permanently?`)) return;
    await adminFetch(`/api/admin/courses/${course.id}`, { method: 'DELETE' });
    showToast('Course deleted.', 'info');
    if (activeCourse?.id === course.id) setActiveCourse(null);
    await loadAll();
  };

  // Curriculum Handlers
  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !newSectionTitle.trim()) return;
    await adminFetch(`/api/admin/courses/${activeCourse.id}/sections`, {
      method: 'POST',
      body: JSON.stringify({ title: newSectionTitle.trim() }),
    });
    setNewSectionTitle('');
    await loadCourseSections(activeCourse.id);
    await loadAll();
  };

  const moveSection = async (index: number, dir: -1 | 1) => {
    if (!activeCourse) return;
    const target = index + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setSections(copy);
    await adminFetch(`/api/admin/courses/${activeCourse.id}/sections/reorder`, {
      method: 'POST',
      body: JSON.stringify({ orderedIds: copy.map((s) => s.id) }),
    });
  };

  const handleAddFolder = async (sectionId: string) => {
    if (!activeCourse) return;
    const title = (folderInputs[sectionId] || '').trim();
    if (!title) return;
    await adminFetch(`/api/admin/sections/${sectionId}/folders`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
    setFolderInputs((p) => ({ ...p, [sectionId]: '' }));
    setShowFolderInputFor((p) => ({ ...p, [sectionId]: false }));
    await loadCourseSections(activeCourse.id);
  };

  const openQuickContentModal = (
    sectionId: string,
    contentType: ContentType,
    folderId: string | null = null
  ) => {
    setContentModal({ sectionId, folderId, contentType });
    setShowContentOptional(false);
    setContentForm({
      title: '',
      textContent: '',
      fileAssetId: null,
      durationSeconds: 0,
      isRequired: true,
      requireFullWatch: false,
      allowDownload: false,
    });
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !contentModal) return;
    try {
      await adminFetch(`/api/admin/sections/${contentModal.sectionId}/content`, {
        method: 'POST',
        body: JSON.stringify({
          folderId: contentModal.folderId ?? null,
          title: contentForm.title,
          contentType: contentModal.contentType,
          textContent: contentModal.contentType === 'text' ? contentForm.textContent : null,
          fileAssetId: contentForm.fileAssetId,
          durationSeconds: contentForm.durationSeconds,
          isRequired: contentForm.isRequired,
          requireFullWatch: contentForm.requireFullWatch,
          allowDownload: contentForm.allowDownload,
        }),
      });
      showToast('Lecture content added!', 'success');
      setContentModal(null);
      await loadCourseSections(activeCourse.id);
      await loadAll();
    } catch (err: unknown) {
      showToast((err as Error).message || 'Could not add content', 'error');
    }
  };

  const handleDropReorder = async (sectionId: string, targetItemId: string) => {
    if (!activeCourse || !dragItemId || dragItemId === targetItemId) return;
    const sec = sections.find((s) => s.id === sectionId);
    if (!sec) return;
    const items = [...sec.items];
    const fromIdx = items.findIndex((i) => i.id === dragItemId);
    const toIdx = items.findIndex((i) => i.id === targetItemId);
    if (fromIdx < 0 || toIdx < 0) return;

    const [moved] = items.splice(fromIdx, 1);
    items.splice(toIdx, 0, moved);

    await adminFetch(`/api/admin/sections/${sectionId}/content/reorder`, {
      method: 'POST',
      body: JSON.stringify({
        items: items.map((item, idx) => ({ id: item.id, sortOrder: idx + 1 })),
      }),
    });
    setDragItemId(null);
    await loadCourseSections(activeCourse.id);
  };

  // Tab 3: Search & Grant Student
  const handleSearchStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentQuery.trim()) return;
    const res = await adminFetch<{ students: SearchStudentResult[] }>(
      `/api/admin/access/search-student?q=${encodeURIComponent(studentQuery.trim())}`
    );
    setStudentMatches(res.students);
  };

  const grantToCourse = async (userId: string) => {
    if (!activeCourse) return;
    await adminFetch('/api/admin/access/grant', {
      method: 'POST',
      body: JSON.stringify({ userIds: [userId], courseIds: [activeCourse.id] }),
    });
    showToast('Student granted access to course!', 'success');
    await loadAssignedStudents(activeCourse.id);
    await loadAll();
  };

  const openPreview = async (courseId: string) => {
    const res = await adminFetch<{
      course: { title: string; instructorName: string; description: string };
      sections: SectionDTO[];
    }>(`/api/admin/courses/${courseId}/preview`);
    setPreviewData(res);
  };

  const contentTypeLabel: Record<string, string> = {
    video: 'Video Lecture',
    pdf: 'PDF Document',
    image: 'Image Lesson',
    text: 'Text Lesson',
  };

  return (
    <AdminLayout title={activeCourse ? activeCourse.title : 'Courses'}>
      {/* =========================================
          VIEW 1: CLEAN COURSE LIST
      ========================================= */}
      {!activeCourse ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Create courses, upload lectures, and manage enrolled students cleanly.
            </p>
            <button
              onClick={openAddCourseModal}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Course</span>
            </button>
          </div>

          {loading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-64 rounded-2xl bg-white dark:bg-slate-900 animate-pulse border border-slate-200 dark:border-slate-800"
                />
              ))}
            </div>
          ) : courses.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 space-y-4">
              <BookOpen className="w-10 h-10 text-[#3155D9] mx-auto" />
              <h2 className="font-display text-xl font-bold">No Courses Created Yet</h2>
              <p className="text-sm text-slate-500">
                Click &ldquo;Add New Course&rdquo; to create your first course.
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.map((c) => (
                <div
                  key={c.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div>
                    <div
                      onClick={() => openCourseWorkspace(c, 'content')}
                      className="h-40 bg-gradient-to-br from-[#10192E] via-[#1B2B52] to-[#3155D9] relative cursor-pointer overflow-hidden"
                    >
                      {c.thumbnailUrl ? (
                        <img
                          src={c.thumbnailUrl}
                          alt={c.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col justify-end p-5 text-white">
                          <span className="text-[11px] font-semibold text-[#F5A623] uppercase">
                            {c.durationLabel}
                          </span>
                          <div className="font-display font-bold text-lg line-clamp-2 mt-0.5">
                            {c.title}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="p-5 space-y-2">
                      <h3
                        onClick={() => openCourseWorkspace(c, 'content')}
                        className="font-display font-bold text-base cursor-pointer hover:text-[#3155D9] transition-colors"
                      >
                        {c.title}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Instructor: <span className="font-medium text-slate-700 dark:text-slate-200">{c.instructorName}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                        <div className="rounded-xl bg-[#F5F7FC] dark:bg-slate-800 p-2">
                          <div className="font-display font-bold text-sm">{c.totalSections}</div>
                          <div className="text-[10px] text-slate-500">Sections</div>
                        </div>
                        <div className="rounded-xl bg-[#F5F7FC] dark:bg-slate-800 p-2">
                          <div className="font-display font-bold text-sm">{c.totalLectures}</div>
                          <div className="text-[10px] text-slate-500">Lectures</div>
                        </div>
                        <div className="rounded-xl bg-[#F5F7FC] dark:bg-slate-800 p-2">
                          <div className="font-display font-bold text-sm text-[#3155D9] dark:text-blue-400">
                            {c.assignedStudents}
                          </div>
                          <div className="text-[10px] text-slate-500">Students</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                    <button
                      onClick={() => openCourseWorkspace(c, 'content')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-xs font-semibold transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => handleDeleteCourse(c)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 text-xs font-semibold transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* =========================================
           VIEW 2: SIMPLE 3-TAB COURSE WORKSPACE
        ========================================= */
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              onClick={() => setActiveCourse(null)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-white dark:hover:bg-slate-900"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>All Courses</span>
            </button>

            <button
              onClick={() => openPreview(activeCourse.id)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-[#3155D9]"
            >
              <Eye className="w-4 h-4 text-[#3155D9]" />
              <span>Preview as Student</span>
            </button>
          </div>

          {/* 3 Simple Tabs */}
          <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'details', label: '1. Course Details' },
                { id: 'content', label: '2. Course Content' },
                { id: 'students', label: `3. Assigned Students (${assignedStudents.filter((s) => s.isActive).length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-[#3155D9] text-[#3155D9] dark:text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: COURSE DETAILS */}
          {activeTab === 'details' && (
            <form
              onSubmit={handleUpdateCourseDetails}
              className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 max-w-2xl space-y-4"
            >
              <div>
                <label className="block text-sm font-medium mb-1">Course Name</label>
                <input
                  type="text"
                  required
                  value={editDetailsForm.title}
                  onChange={(e) => setEditDetailsForm({ ...editDetailsForm, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Short Description</label>
                <textarea
                  rows={3}
                  required
                  value={editDetailsForm.description}
                  onChange={(e) =>
                    setEditDetailsForm({ ...editDetailsForm, description: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium">Course Thumbnail</label>
                {editThumbPreview && (
                  <img
                    src={editThumbPreview}
                    alt="Course thumbnail"
                    className="w-48 h-28 object-cover rounded-xl border border-slate-200"
                  />
                )}
                <FileUploader
                  category="image"
                  label="Upload Course Thumbnail (JPG/PNG)"
                  accept=".jpg,.jpeg,.png,.webp"
                  onUploaded={(a) => {
                    setEditDetailsForm((f) => ({ ...f, thumbnailAssetId: a.id }));
                    setEditThumbPreview(a.previewUrl);
                  }}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Instructor Name</label>
                  <input
                    type="text"
                    required
                    value={editDetailsForm.instructorName}
                    onChange={(e) =>
                      setEditDetailsForm({ ...editDetailsForm, instructorName: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Course Duration</label>
                  <input
                    type="text"
                    required
                    value={editDetailsForm.durationLabel}
                    onChange={(e) =>
                      setEditDetailsForm({ ...editDetailsForm, durationLabel: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>

              {/* Optional Advanced Settings */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdvancedEdit((v) => !v)}
                  className="text-xs font-semibold text-slate-500 hover:text-[#3155D9] flex items-center gap-1"
                >
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvancedEdit ? 'rotate-180' : ''}`} />
                  <span>Advanced Settings (Optional)</span>
                </button>

                {showAdvancedEdit && (
                  <div className="mt-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-3 border border-slate-200 dark:border-slate-800">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Category</label>
                        <input
                          type="text"
                          value={editDetailsForm.category}
                          onChange={(e) =>
                            setEditDetailsForm({ ...editDetailsForm, category: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Publish Status</label>
                        <select
                          value={editDetailsForm.status}
                          onChange={(e) =>
                            setEditDetailsForm({
                              ...editDetailsForm,
                              status: e.target.value as 'draft' | 'published' | 'archived',
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        >
                          <option value="published">Published</option>
                          <option value="draft">Draft</option>
                          <option value="archived">Archived</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Student Portals</label>
                      <div className="flex flex-wrap gap-2">
                        {platforms.map((p) => {
                          const checked = editDetailsForm.platformIds.includes(p.id);
                          return (
                            <label
                              key={p.id}
                              className={`px-3 py-1 rounded-lg border text-xs cursor-pointer ${
                                checked
                                  ? 'bg-[#3155D9]/10 border-[#3155D9] text-[#3155D9] font-semibold'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="hidden"
                                checked={checked}
                                onChange={() =>
                                  setEditDetailsForm((f) => ({
                                    ...f,
                                    platformIds: checked
                                      ? f.platformIds.filter((x) => x !== p.id)
                                      : [...f.platformIds, p.id],
                                  }))
                                }
                              />
                              {p.name}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-semibold"
              >
                Save Course Details
              </button>
            </form>
          )}

          {/* TAB 2: SIMPLE TREE COURSE CONTENT BUILDER */}
          {activeTab === 'content' && (
            <div className="space-y-5">
              {/* + Add Section */}
              <form
                onSubmit={handleAddSection}
                className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  placeholder="Enter new section name (e.g. Section 1: Java Basics)"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-semibold shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Add Section</span>
                </button>
              </form>

              {sections.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500">
                  Add your first section above to start adding videos, PDFs, images, and lessons.
                </div>
              ) : (
                <div className="space-y-4">
                  {sections.map((sec, idx) => (
                    <div
                      key={sec.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="font-display font-bold text-base">{sec.title}</div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => moveSection(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                            title="Move section up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => moveSection(idx, 1)}
                            disabled={idx === sections.length - 1}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                            title="Move section down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              await adminFetch(`/api/admin/sections/${sec.id}`, { method: 'DELETE' });
                              await loadCourseSections(activeCourse.id);
                            }}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                            title="Delete section"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Quick Action Buttons Inside Section */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => openQuickContentModal(sec.id, 'video')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#3155D9]/10 text-[#3155D9] dark:text-blue-300 hover:bg-[#3155D9]/20 text-xs font-semibold"
                        >
                          <Video className="w-3.5 h-3.5" /> + Add Video
                        </button>
                        <button
                          onClick={() => openQuickContentModal(sec.id, 'pdf')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 text-xs font-semibold"
                        >
                          <FileText className="w-3.5 h-3.5" /> + Upload PDF
                        </button>
                        <button
                          onClick={() => openQuickContentModal(sec.id, 'image')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold"
                        >
                          <ImageIcon className="w-3.5 h-3.5" /> + Upload Image
                        </button>
                        <button
                          onClick={() => openQuickContentModal(sec.id, 'text')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 text-xs font-semibold"
                        >
                          <Plus className="w-3.5 h-3.5" /> + Add Text Lesson
                        </button>
                        <button
                          onClick={() =>
                            setShowFolderInputFor((p) => ({ ...p, [sec.id]: !p[sec.id] }))
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          <FolderPlus className="w-3.5 h-3.5 text-[#F5A623]" /> + Add Folder
                        </button>
                      </div>

                      {showFolderInputFor[sec.id] && (
                        <div className="flex gap-2 max-w-md">
                          <input
                            type="text"
                            value={folderInputs[sec.id] || ''}
                            onChange={(e) =>
                              setFolderInputs((p) => ({ ...p, [sec.id]: e.target.value }))
                            }
                            placeholder="Folder name (e.g. Notes & Practice)"
                            className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddFolder(sec.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#10192E] text-white text-xs font-semibold"
                          >
                            Create
                          </button>
                        </div>
                      )}

                      {/* Folders */}
                      {sec.folders.map((folder) => (
                        <div
                          key={folder.id}
                          className="ml-3 pl-4 border-l-2 border-[#F5A623] space-y-2 py-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10192E] dark:text-slate-200">
                              <Folder className="w-4 h-4 text-[#F5A623]" />
                              {folder.title}
                            </span>
                            <div className="flex items-center gap-2 text-[11px]">
                              <button
                                onClick={() => openQuickContentModal(sec.id, 'video', folder.id)}
                                className="text-[#3155D9] font-semibold hover:underline"
                              >
                                + Video
                              </button>
                              <button
                                onClick={() => openQuickContentModal(sec.id, 'pdf', folder.id)}
                                className="text-amber-600 font-semibold hover:underline"
                              >
                                + PDF
                              </button>
                              <button
                                onClick={() => openQuickContentModal(sec.id, 'text', folder.id)}
                                className="text-slate-600 dark:text-slate-300 font-semibold hover:underline"
                              >
                                + Text
                              </button>
                              <button
                                onClick={async () => {
                                  await adminFetch(`/api/admin/folders/${folder.id}`, {
                                    method: 'DELETE',
                                  });
                                  await loadCourseSections(activeCourse.id);
                                }}
                                className="text-rose-500"
                              >
                                Delete
                              </button>
                            </div>
                          </div>

                          {folder.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between bg-[#F5F7FC] dark:bg-slate-800/60 px-3 py-2 rounded-xl text-xs"
                            >
                              <span className="truncate pr-2">
                                <span className="uppercase font-bold text-[#3155D9] mr-2">
                                  {item.contentType}
                                </span>
                                {item.title}
                              </span>
                              <button
                                onClick={async () => {
                                  await adminFetch(`/api/admin/content/${item.id}`, {
                                    method: 'DELETE',
                                  });
                                  await loadCourseSections(activeCourse.id);
                                }}
                                className="text-rose-500 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ))}

                      {/* Drag-and-Drop Reorderable Lectures */}
                      <div className="space-y-2">
                        {sec.items.map((item) => (
                          <div
                            key={item.id}
                            draggable
                            onDragStart={() => setDragItemId(item.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => handleDropReorder(sec.id, item.id)}
                            className="flex items-center justify-between bg-[#F5F7FC] dark:bg-slate-800/60 px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700 text-xs cursor-move hover:border-[#3155D9] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                              <span className="uppercase font-bold text-[#3155D9] dark:text-blue-400 shrink-0">
                                {item.contentType}
                              </span>
                              <span className="font-medium truncate">{item.title}</span>
                            </div>
                            <button
                              onClick={async () => {
                                await adminFetch(`/api/admin/content/${item.id}`, {
                                  method: 'DELETE',
                                });
                                await loadCourseSections(activeCourse.id);
                              }}
                              className="text-rose-500 p-1 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ASSIGNED STUDENTS */}
          {activeTab === 'students' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#3155D9]" />
                  <span>Grant Access to This Course</span>
                </h3>
                <form onSubmit={handleSearchStudents} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={studentQuery}
                      onChange={(e) => setStudentQuery(e.target.value)}
                      placeholder="Search by username (e.g. rahul.gurukulsetu) or name..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#10192E] dark:bg-[#3155D9] text-white text-xs font-semibold"
                  >
                    Search
                  </button>
                </form>

                {studentMatches.length > 0 && (
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {studentMatches.map((m) => (
                      <div
                        key={m.userId}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{m.fullName}</div>
                          <div className="font-mono text-[#3155D9] truncate">{m.username}</div>
                        </div>
                        <button
                          onClick={() => grantToCourse(m.userId)}
                          className="px-3 py-1.5 rounded-lg bg-[#16A36A] text-white font-semibold shrink-0"
                        >
                          Grant Access
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Student</th>
                        <th className="px-4 py-3">Username</th>
                        <th className="px-4 py-3">Progress</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {assignedStudents.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-slate-500 text-xs">
                            No students assigned to this course yet.
                          </td>
                        </tr>
                      ) : (
                        assignedStudents.map((s) => (
                          <tr key={s.userId}>
                            <td className="px-4 py-3">
                              <div className="font-semibold">{s.fullName}</div>
                              <div className="text-xs text-slate-500">{s.email}</div>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-[#3155D9] dark:text-blue-400">
                              {s.username}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs">{s.completionPercentage}%</td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                  s.isActive
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {s.isActive ? 'Active' : 'Revoked'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {s.isActive ? (
                                <button
                                  onClick={async () => {
                                    await adminFetch('/api/admin/access/revoke', {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        userId: s.userId,
                                        courseId: activeCourse.id,
                                      }),
                                    });
                                    await loadAssignedStudents(activeCourse.id);
                                    await loadAll();
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold"
                                >
                                  <UserX className="w-3.5 h-3.5" /> Revoke
                                </button>
                              ) : (
                                <button
                                  onClick={async () => {
                                    await adminFetch('/api/admin/access/restore', {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        userId: s.userId,
                                        courseId: activeCourse.id,
                                      }),
                                    });
                                    await loadAssignedStudents(activeCourse.id);
                                    await loadAll();
                                  }}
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
            </div>
          )}
        </div>
      )}

      {/* =========================================
          SIMPLE ADD NEW COURSE MODAL (ONLY 1 IMAGE: THUMBNAIL)
      ========================================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold">Add New Course</h2>
                <p className="text-xs text-slate-500">Fill in the basic details to create your course.</p>
              </div>
              <button onClick={() => setShowAddModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCourse} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">1. Course Name</label>
                <input
                  type="text"
                  required
                  value={addForm.title}
                  onChange={(e) => setAddForm({ ...addForm, title: e.target.value })}
                  placeholder="e.g. Java Programming Mastery"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">2. Short Description</label>
                <textarea
                  rows={3}
                  required
                  value={addForm.description}
                  onChange={(e) => setAddForm({ ...addForm, description: e.target.value })}
                  placeholder="Briefly describe what students will learn..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium">3. Course Thumbnail</label>
                {addThumbnailPreview && (
                  <img
                    src={addThumbnailPreview}
                    alt="Thumbnail preview"
                    className="w-40 h-24 object-cover rounded-xl border border-slate-200"
                  />
                )}
                <FileUploader
                  category="image"
                  label="Upload Course Thumbnail (JPG / PNG)"
                  accept=".jpg,.jpeg,.png,.webp"
                  onUploaded={(a) => {
                    setAddForm((f) => ({ ...f, thumbnailAssetId: a.id }));
                    setAddThumbnailPreview(a.previewUrl);
                  }}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">4. Instructor Name</label>
                  <input
                    type="text"
                    required
                    value={addForm.instructorName}
                    onChange={(e) => setAddForm({ ...addForm, instructorName: e.target.value })}
                    placeholder="e.g. Acharya Vikram"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">5. Course Duration</label>
                  <input
                    type="text"
                    required
                    value={addForm.durationLabel}
                    onChange={(e) => setAddForm({ ...addForm, durationLabel: e.target.value })}
                    placeholder="e.g. 24 Hours"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              </div>

              {/* Optional Advanced Settings */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvancedAdd((v) => !v)}
                  className="text-xs font-semibold text-slate-500 hover:text-[#3155D9] flex items-center gap-1"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showAdvancedAdd ? 'rotate-180' : ''}`}
                  />
                  <span>Advanced Settings (Optional)</span>
                </button>
                {showAdvancedAdd && (
                  <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-3 border border-slate-200 dark:border-slate-800 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Category</label>
                        <input
                          type="text"
                          value={addForm.category}
                          onChange={(e) => setAddForm({ ...addForm, category: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Status</label>
                        <select
                          value={addForm.status}
                          onChange={(e) =>
                            setAddForm({
                              ...addForm,
                              status: e.target.value as 'draft' | 'published' | 'archived',
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <option value="published">Published</option>
                          <option value="draft">Draft</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#3155D9] hover:bg-[#2543B5] text-white text-sm font-semibold"
                >
                  Create Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================
          SIMPLE QUICK ADD CONTENT MODAL
      ========================================= */}
      {contentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                Add {contentTypeLabel[contentModal.contentType] || 'Content'}
              </h3>
              <button onClick={() => setContentModal(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveContent} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={contentForm.title}
                  onChange={(e) => setContentForm({ ...contentForm, title: e.target.value })}
                  placeholder="e.g. Lecture 1: Introduction"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>

              {['video', 'pdf', 'image'].includes(contentModal.contentType) && (
                <FileUploader
                  category={contentModal.contentType as 'video' | 'pdf' | 'image'}
                  onUploaded={(a) => setContentForm((f) => ({ ...f, fileAssetId: a.id }))}
                />
              )}

              {contentModal.contentType === 'text' && (
                <div>
                  <label className="block text-sm font-medium mb-1">Lesson Text</label>
                  <textarea
                    rows={5}
                    required
                    value={contentForm.textContent}
                    onChange={(e) => setContentForm({ ...contentForm, textContent: e.target.value })}
                    placeholder="Write your lesson notes here..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setShowContentOptional((v) => !v)}
                  className="text-xs font-semibold text-slate-500 hover:text-[#3155D9] flex items-center gap-1"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showContentOptional ? 'rotate-180' : ''}`}
                  />
                  <span>Optional Settings</span>
                </button>
                {showContentOptional && (
                  <div className="mt-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-2 text-xs">
                    {contentModal.contentType === 'video' && (
                      <>
                        <div>
                          <label className="block font-semibold mb-1">Duration (seconds)</label>
                          <input
                            type="number"
                            min={0}
                            value={contentForm.durationSeconds}
                            onChange={(e) =>
                              setContentForm({
                                ...contentForm,
                                durationSeconds: Number(e.target.value),
                              })
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={contentForm.requireFullWatch}
                            onChange={(e) =>
                              setContentForm({
                                ...contentForm,
                                requireFullWatch: e.target.checked,
                              })
                            }
                          />
                          <span>Require full video watch before marking complete</span>
                        </label>
                      </>
                    )}
                    {contentModal.contentType === 'pdf' && (
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={contentForm.allowDownload}
                          onChange={(e) =>
                            setContentForm({ ...contentForm, allowDownload: e.target.checked })
                          }
                        />
                        <span>Allow students to download this PDF</span>
                      </label>
                    )}
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={contentForm.isRequired}
                        onChange={(e) =>
                          setContentForm({ ...contentForm, isRequired: e.target.checked })
                        }
                      />
                      <span>Required for certificate completion</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setContentModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#3155D9] text-white text-xs font-semibold"
                >
                  Save Content
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Course Modal */}
      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#3155D9]" />
                <h2 className="font-display font-bold text-lg">
                  Student Preview: {previewData.course.title}
                </h2>
              </div>
              <button onClick={() => setPreviewData(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Instructor: {previewData.course.instructorName} — {previewData.course.description}
            </p>
            <div className="space-y-3">
              {previewData.sections.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2"
                >
                  <div className="font-bold text-sm">{s.title}</div>
                  {s.folders.map((f) => (
                    <div key={f.id} className="ml-3 text-xs space-y-1">
                      <div className="font-semibold text-[#F5A623]">📁 {f.title}</div>
                      {f.items.map((it) => (
                        <div key={it.id} className="ml-3 text-slate-600 dark:text-slate-300">
                          • [{it.contentType}] {it.title}
                        </div>
                      ))}
                    </div>
                  ))}
                  {s.items.map((it) => (
                    <div key={it.id} className="text-xs text-slate-600 dark:text-slate-300">
                      • [{it.contentType}] {it.title}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
