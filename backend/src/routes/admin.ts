import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { validateStrongPassword, type ContentItemDTO, type FolderDTO, type SectionDTO } from '@gurukulsetu/shared';
import { db, withTransaction } from '../db/index.js';
import { requireAdminAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import { generateSignedAssetUrl } from '../services/storage.js';
import { buildVerificationUrl, generateCertificatePdfBuffer } from '../services/certificate.js';
import { logActivity } from '../services/activity.js';

const router = Router();
router.use(requireAdminAuth());

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'course'}-${suffix}`;
}

async function buildCourseCurriculumTree(courseId: string) {
  const sectionsRes = await db.query<{
    id: string;
    course_id: string;
    title: string;
    description: string | null;
    sort_order: number;
  }>(
    `SELECT id, course_id, title, description, sort_order
     FROM course_sections WHERE course_id = $1 ORDER BY sort_order ASC, created_at ASC`,
    [courseId]
  );

  const foldersRes = await db.query<{
    id: string;
    section_id: string;
    parent_folder_id: string | null;
    title: string;
    sort_order: number;
  }>(
    `SELECT id, section_id, parent_folder_id, title, sort_order
     FROM course_folders WHERE course_id = $1 ORDER BY sort_order ASC, created_at ASC`,
    [courseId]
  );

  const contentRes = await db.query<{
    id: string;
    course_id: string;
    section_id: string;
    folder_id: string | null;
    title: string;
    description: string | null;
    content_type: ContentItemDTO['contentType'];
    sort_order: number;
    duration_seconds: number;
    is_required: boolean;
    require_full_watch: boolean;
    allow_download: boolean;
    text_content: string | null;
    external_url: string | null;
    file_asset_id: string | null;
    file_name: string | null;
    file_size_bytes: string | null;
    mime_type: string | null;
    storage_key: string | null;
    storage_provider: string | null;
  }>(
    `SELECT cc.id, cc.course_id, cc.section_id, cc.folder_id, cc.title, cc.description,
            cc.content_type, cc.sort_order, cc.duration_seconds, cc.is_required,
            cc.require_full_watch, cc.allow_download, cc.text_content, cc.external_url,
            cc.file_asset_id, fa.original_name AS file_name, fa.size_bytes::text AS file_size_bytes,
            fa.mime_type, fa.storage_key, fa.storage_provider
     FROM course_content cc
     LEFT JOIN file_assets fa ON fa.id = cc.file_asset_id
     WHERE cc.course_id = $1
     ORDER BY cc.sort_order ASC, cc.created_at ASC`,
    [courseId]
  );

  const folderMap = new Map<string, FolderDTO>();
  for (const f of foldersRes.rows) {
    folderMap.set(f.id, {
      id: f.id,
      sectionId: f.section_id,
      parentFolderId: f.parent_folder_id,
      title: f.title,
      sortOrder: f.sort_order,
      items: [],
      subfolders: [],
    });
  }

  const sectionItemsMap = new Map<string, ContentItemDTO[]>();
  const assetUrls: Record<string, string> = {};

  for (const c of contentRes.rows) {
    if (c.file_asset_id && c.storage_key) {
      assetUrls[c.id] = await generateSignedAssetUrl({
        assetId: c.file_asset_id,
        storageKey: c.storage_key,
        provider: c.storage_provider || 'local',
        mimeType: c.mime_type || 'application/octet-stream',
        originalName: c.file_name || 'file',
        allowDownload: c.allow_download,
      });
    }

    const dto: ContentItemDTO = {
      id: c.id,
      courseId: c.course_id,
      sectionId: c.section_id,
      folderId: c.folder_id,
      title: c.title,
      description: c.description,
      contentType: c.content_type,
      sortOrder: c.sort_order,
      durationSeconds: c.duration_seconds,
      isRequired: c.is_required,
      requireFullWatch: c.require_full_watch,
      allowDownload: c.allow_download,
      textContent: c.text_content,
      externalUrl: c.external_url,
      fileAssetId: c.file_asset_id,
      fileName: c.file_name,
      fileSizeBytes: c.file_size_bytes ? Number(c.file_size_bytes) : null,
      mimeType: c.mime_type,
    };

    if (c.folder_id && folderMap.has(c.folder_id)) {
      folderMap.get(c.folder_id)!.items.push(dto);
    } else {
      const arr = sectionItemsMap.get(c.section_id) || [];
      arr.push(dto);
      sectionItemsMap.set(c.section_id, arr);
    }
  }

  const rootFoldersBySection = new Map<string, FolderDTO[]>();
  for (const folder of folderMap.values()) {
    if (folder.parentFolderId && folderMap.has(folder.parentFolderId)) {
      folderMap.get(folder.parentFolderId)!.subfolders.push(folder);
    } else {
      const arr = rootFoldersBySection.get(folder.sectionId) || [];
      arr.push(folder);
      rootFoldersBySection.set(folder.sectionId, arr);
    }
  }

  const sections: SectionDTO[] = sectionsRes.rows.map((s) => ({
    id: s.id,
    courseId: s.course_id,
    title: s.title,
    description: s.description,
    sortOrder: s.sort_order,
    completionPercentage: 0,
    folders: rootFoldersBySection.get(s.id) || [],
    items: sectionItemsMap.get(s.id) || [],
  }));

  return { sections, assetUrls };
}

// ==========================================
// 1. ADMIN DASHBOARD
// ==========================================
router.get('/dashboard', async (_req, res, next) => {
  try {
    const statsRes = await db.query<{
      total_students: string;
      active_students: string;
      total_courses: string;
      total_assigned_courses: string;
      completed_courses: string;
      certificates_issued: string;
      total_watched_seconds: string;
    }>(`
      SELECT
        (SELECT COUNT(*)::text FROM users) AS total_students,
        (SELECT COUNT(*)::text FROM users WHERE account_status = 'active') AS active_students,
        (SELECT COUNT(*)::text FROM courses) AS total_courses,
        (SELECT COUNT(*)::text FROM course_access WHERE is_active = TRUE) AS total_assigned_courses,
        (SELECT COUNT(*)::text FROM course_progress WHERE is_completed = TRUE) AS completed_courses,
        (SELECT COUNT(*)::text FROM certificates WHERE status = 'valid') AS certificates_issued,
        (SELECT COALESCE(SUM(watched_seconds), 0)::text FROM lecture_progress) AS total_watched_seconds
    `);

    const s = statsRes.rows[0];
    const totalLearningHours = Math.round((Number(s.total_watched_seconds || 0) / 3600) * 10) / 10;

    const activityRes = await db.query<{
      id: string;
      actor_type: string;
      action: string;
      entity_type: string | null;
      metadata: Record<string, unknown>;
      created_at: string;
      student_name: string | null;
      student_username: string | null;
    }>(
      `SELECT al.id, al.actor_type, al.action, al.entity_type, al.metadata, al.created_at,
              sp.full_name AS student_name, sp.username AS student_username
       FROM activity_logs al
       LEFT JOIN student_profiles sp ON sp.user_id = al.actor_user_id
       ORDER BY al.created_at DESC
       LIMIT 15`
    );

    const courseChartRes = await db.query<{
      title: string;
      assigned_count: string;
      completed_count: string;
    }>(
      `SELECT c.title,
              COUNT(DISTINCT ca.user_id) FILTER (WHERE ca.is_active = TRUE)::text AS assigned_count,
              COUNT(DISTINCT cp.user_id) FILTER (WHERE cp.is_completed = TRUE)::text AS completed_count
       FROM courses c
       LEFT JOIN course_access ca ON ca.course_id = c.id
       LEFT JOIN course_progress cp ON cp.course_id = c.id
       GROUP BY c.id, c.title
       ORDER BY COUNT(DISTINCT ca.user_id) DESC
       LIMIT 6`
    );

    res.json({
      stats: {
        totalStudents: Number(s.total_students),
        activeStudents: Number(s.active_students),
        totalCourses: Number(s.total_courses),
        totalAssignedCourses: Number(s.total_assigned_courses),
        completedCourses: Number(s.completed_courses),
        certificatesIssued: Number(s.certificates_issued),
        totalLearningHours,
      },
      courseChart: courseChartRes.rows.map((r) => ({
        title: r.title,
        assignedCount: Number(r.assigned_count),
        completedCount: Number(r.completed_count),
      })),
      recentActivity: activityRes.rows.map((a) => ({
        id: a.id,
        actorType: a.actor_type,
        action: a.action,
        entityType: a.entity_type,
        metadata: a.metadata,
        studentName: a.student_name,
        studentUsername: a.student_username,
        createdAt: a.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 2. STUDENT MANAGEMENT
// ==========================================
router.get('/students', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'all').trim();

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(LOWER(sp.full_name) LIKE $${params.length} OR LOWER(sp.username) LIKE $${params.length} OR LOWER(u.email) LIKE $${params.length} OR sp.mobile_number LIKE $${params.length})`
      );
    }
    if (status !== 'all' && ['active', 'inactive', 'suspended'].includes(status)) {
      params.push(status);
      conditions.push(`u.account_status = $${params.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await db.query<{
      id: string;
      email: string;
      account_status: string;
      email_verified: boolean;
      created_at: string;
      last_login_at: string | null;
      full_name: string;
      username: string;
      mobile_number: string;
      assigned_courses_count: string;
      overall_progress: string;
      active_sessions_count: string;
    }>(
      `SELECT
         u.id, u.email, u.account_status, u.email_verified, u.created_at, u.last_login_at,
         sp.full_name, sp.username, sp.mobile_number,
         (SELECT COUNT(*)::text FROM course_access ca WHERE ca.user_id = u.id AND ca.is_active = TRUE) AS assigned_courses_count,
         (SELECT COALESCE(ROUND(AVG(cp.completion_percentage), 1), 0)::text
          FROM course_access ca
          LEFT JOIN course_progress cp ON cp.course_id = ca.course_id AND cp.user_id = ca.user_id
          WHERE ca.user_id = u.id AND ca.is_active = TRUE) AS overall_progress,
         (SELECT COUNT(*)::text FROM sessions s WHERE s.user_id = u.id AND s.is_active = TRUE AND s.expires_at > NOW()) AS active_sessions_count
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       ${whereSql}
       ORDER BY u.created_at DESC`,
      params
    );

    res.json({
      students: rows.rows.map((r) => ({
        id: r.id,
        email: r.email,
        accountStatus: r.account_status,
        emailVerified: r.email_verified,
        createdAt: r.created_at,
        lastLoginAt: r.last_login_at,
        fullName: r.full_name,
        username: r.username,
        mobileNumber: r.mobile_number,
        assignedCoursesCount: Number(r.assigned_courses_count),
        overallProgress: Number(r.overall_progress),
        hasActiveSession: Number(r.active_sessions_count) > 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/students/:studentId', async (req, res, next) => {
  try {
    const studentId = String(req.params.studentId);
    const studentRes = await db.query<{
      id: string;
      email: string;
      account_status: string;
      email_verified: boolean;
      created_at: string;
      last_login_at: string | null;
      full_name: string;
      username: string;
      mobile_number: string;
      bio: string | null;
    }>(
      `SELECT u.id, u.email, u.account_status, u.email_verified, u.created_at, u.last_login_at,
              sp.full_name, sp.username, sp.mobile_number, sp.bio
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1 LIMIT 1`,
      [studentId]
    );

    if (studentRes.rows.length === 0) {
      throw new HttpError(404, 'Student not found');
    }

    const coursesRes = await db.query<{
      course_id: string;
      title: string;
      is_active: boolean;
      granted_at: string;
      revoked_at: string | null;
      completion_percentage: string | null;
      completed_items: number | null;
      total_required_items: number | null;
    }>(
      `SELECT c.id AS course_id, c.title, ca.is_active, ca.granted_at, ca.revoked_at,
              cp.completion_percentage::text, cp.completed_items, cp.total_required_items
       FROM course_access ca
       JOIN courses c ON c.id = ca.course_id
       LEFT JOIN course_progress cp ON cp.course_id = c.id AND cp.user_id = ca.user_id
       WHERE ca.user_id = $1
       ORDER BY ca.granted_at DESC`,
      [studentId]
    );

    const lecturesRes = await db.query<{
      course_id: string;
      course_title: string;
      lecture_title: string;
      content_type: string;
      watched_percentage: string;
      is_completed: boolean;
      last_watched_at: string;
    }>(
      `SELECT c.id AS course_id, c.title AS course_title, cc.title AS lecture_title, cc.content_type,
              lp.watched_percentage::text, lp.is_completed, lp.last_watched_at
       FROM lecture_progress lp
       JOIN course_content cc ON cc.id = lp.content_id
       JOIN courses c ON c.id = lp.course_id
       WHERE lp.user_id = $1
       ORDER BY lp.last_watched_at DESC`,
      [studentId]
    );

    const certsRes = await db.query<{
      id: string;
      certificate_id: string;
      course_title: string;
      status: string;
      issued_at: string;
    }>(
      `SELECT id, certificate_id, course_title, status, issued_at
       FROM certificates WHERE user_id = $1 ORDER BY issued_at DESC`,
      [studentId]
    );

    const sessionsRes = await db.query<{
      id: string;
      device_info: string | null;
      ip_address: string | null;
      is_active: boolean;
      invalidated_reason: string | null;
      last_seen_at: string;
      created_at: string;
    }>(
      `SELECT id, device_info, ip_address, is_active, invalidated_reason, last_seen_at, created_at
       FROM sessions
       WHERE user_id = $1 AND subject_type = 'student'
       ORDER BY created_at DESC
       LIMIT 10`,
      [studentId]
    );

    const s = studentRes.rows[0];
    res.json({
      student: {
        id: s.id,
        email: s.email,
        accountStatus: s.account_status,
        emailVerified: s.email_verified,
        createdAt: s.created_at,
        lastLoginAt: s.last_login_at,
        fullName: s.full_name,
        username: s.username,
        mobileNumber: s.mobile_number,
        bio: s.bio,
      },
      assignedCourses: coursesRes.rows.map((c) => ({
        courseId: c.course_id,
        title: c.title,
        isActive: c.is_active,
        grantedAt: c.granted_at,
        revokedAt: c.revoked_at,
        completionPercentage: Number(c.completion_percentage || 0),
        completedItems: c.completed_items ?? 0,
        totalRequiredItems: c.total_required_items ?? 0,
      })),
      lectureProgress: lecturesRes.rows.map((l) => ({
        courseId: l.course_id,
        courseTitle: l.course_title,
        lectureTitle: l.lecture_title,
        contentType: l.content_type,
        watchedPercentage: Number(l.watched_percentage),
        isCompleted: l.is_completed,
        lastWatchedAt: l.last_watched_at,
      })),
      certificates: certsRes.rows,
      sessions: sessionsRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/students/:studentId/status', async (req, res, next) => {
  try {
    const studentId = String(req.params.studentId);
    const status = z.enum(['active', 'inactive', 'suspended']).parse(req.body?.status);

    await db.query('UPDATE users SET account_status = $1, updated_at = NOW() WHERE id = $2', [
      status,
      studentId,
    ]);

    if (status !== 'active') {
      await db.query(
        `UPDATE sessions
         SET is_active = FALSE, invalidated_reason = 'ACCOUNT_STATUS_CHANGED', invalidated_at = NOW()
         WHERE user_id = $1 AND subject_type = 'student' AND is_active = TRUE`,
        [studentId]
      );
    }

    await logActivity({
      actorType: 'admin',
      actorAdminId: req.admin!.adminId,
      action: 'STUDENT_STATUS_UPDATED',
      entityType: 'user',
      entityId: studentId,
      metadata: { status },
      ipAddress: req.ip,
    });

    res.json({ message: `Student account status updated to ${status}.` });
  } catch (err) {
    next(err);
  }
});

router.post('/students/:studentId/reset-password', async (req, res, next) => {
  try {
    const studentId = String(req.params.studentId);
    const newPassword = String(req.body?.newPassword || '');
    const pw = validateStrongPassword(newPassword);
    if (!pw.valid) {
      throw new HttpError(400, pw.errors[0]);
    }

    const hash = await bcrypt.hash(newPassword, 12);
    await db.query(
      `UPDATE users SET password_hash = $1, session_version = session_version + 1, updated_at = NOW() WHERE id = $2`,
      [hash, studentId]
    );
    await db.query(
      `UPDATE sessions SET is_active = FALSE, invalidated_reason = 'ADMIN_PASSWORD_RESET', invalidated_at = NOW()
       WHERE user_id = $1 AND subject_type = 'student' AND is_active = TRUE`,
      [studentId]
    );

    res.json({ message: 'Student password reset and active sessions revoked.' });
  } catch (err) {
    next(err);
  }
});

router.post('/students/:studentId/revoke-sessions', async (req, res, next) => {
  try {
    const studentId = String(req.params.studentId);
    await db.query(
      `UPDATE users SET session_version = session_version + 1, updated_at = NOW() WHERE id = $1`,
      [studentId]
    );
    await db.query(
      `UPDATE sessions SET is_active = FALSE, invalidated_reason = 'ADMIN_REVOKED', invalidated_at = NOW()
       WHERE user_id = $1 AND subject_type = 'student' AND is_active = TRUE`,
      [studentId]
    );
    res.json({ message: 'All active student sessions have been revoked.' });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 3. COURSE & CURRICULUM MANAGEMENT
// ==========================================
router.get('/courses', async (_req, res, next) => {
  try {
    const rows = await db.query<{
      id: string;
      title: string;
      slug: string;
      description: string;
      instructor_name: string;
      category: string;
      duration_label: string;
      status: string;
      visibility: string;
      thumbnail_asset_id: string | null;
      thumb_key: string | null;
      thumb_provider: string | null;
      thumb_mime: string | null;
      thumb_name: string | null;
      banner_asset_id: string | null;
      banner_key: string | null;
      banner_provider: string | null;
      banner_mime: string | null;
      banner_name: string | null;
      total_sections: string;
      total_lectures: string;
      assigned_students: string;
      created_at: string;
    }>(`
      SELECT
        c.*,
        ta.storage_key AS thumb_key, ta.storage_provider AS thumb_provider, ta.mime_type AS thumb_mime, ta.original_name AS thumb_name,
        ba.storage_key AS banner_key, ba.storage_provider AS banner_provider, ba.mime_type AS banner_mime, ba.original_name AS banner_name,
        (SELECT COUNT(*)::text FROM course_sections cs WHERE cs.course_id = c.id) AS total_sections,
        (SELECT COUNT(*)::text FROM course_content cc WHERE cc.course_id = c.id) AS total_lectures,
        (SELECT COUNT(*)::text FROM course_access ca WHERE ca.course_id = c.id AND ca.is_active = TRUE) AS assigned_students
      FROM courses c
      LEFT JOIN file_assets ta ON ta.id = c.thumbnail_asset_id
      LEFT JOIN file_assets ba ON ba.id = c.banner_asset_id
      ORDER BY c.created_at DESC
    `);

    const pcRes = await db.query<{ course_id: string; platform_id: string }>(
      'SELECT course_id, platform_id FROM platform_courses WHERE is_enabled = TRUE'
    );
    const platformsByCourse = new Map<string, string[]>();
    for (const r of pcRes.rows) {
      const list = platformsByCourse.get(r.course_id) || [];
      list.push(r.platform_id);
      platformsByCourse.set(r.course_id, list);
    }

    const courses = await Promise.all(
      rows.rows.map(async (r) => ({
        id: r.id,
        title: r.title,
        slug: r.slug,
        description: r.description,
        instructorName: r.instructor_name,
        category: r.category,
        durationLabel: r.duration_label,
        status: r.status,
        visibility: r.visibility,
        thumbnailAssetId: r.thumbnail_asset_id,
        thumbnailUrl:
          r.thumbnail_asset_id && r.thumb_key
            ? await generateSignedAssetUrl({
                assetId: r.thumbnail_asset_id,
                storageKey: r.thumb_key,
                provider: r.thumb_provider || 'local',
                mimeType: r.thumb_mime || 'image/jpeg',
                originalName: r.thumb_name || 'thumb.jpg',
              })
            : null,
        bannerAssetId: r.banner_asset_id,
        bannerUrl:
          r.banner_asset_id && r.banner_key
            ? await generateSignedAssetUrl({
                assetId: r.banner_asset_id,
                storageKey: r.banner_key,
                provider: r.banner_provider || 'local',
                mimeType: r.banner_mime || 'image/jpeg',
                originalName: r.banner_name || 'banner.jpg',
              })
            : null,
        totalSections: Number(r.total_sections),
        totalLectures: Number(r.total_lectures),
        assignedStudents: Number(r.assigned_students),
        platformIds: platformsByCourse.get(r.id) || [],
        createdAt: r.created_at,
      }))
    );

    res.json({ courses });
  } catch (err) {
    next(err);
  }
});

const courseSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().min(5),
  instructorName: z.string().trim().min(2).max(150),
  category: z.string().trim().min(1).max(100).default('General'),
  durationLabel: z.string().trim().min(1).max(80).default('Self-paced'),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  visibility: z.enum(['private', 'platform_assigned']).default('private'),
  thumbnailAssetId: z.string().uuid().nullable().optional(),
  bannerAssetId: z.string().uuid().nullable().optional(),
  platformIds: z.array(z.string().uuid()).optional(),
});

router.post('/courses', async (req, res, next) => {
  try {
    const data = courseSchema.parse(req.body);
    const slug = slugify(data.title);

    const courseId = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO courses (
           title, slug, description, thumbnail_asset_id, banner_asset_id,
           instructor_name, category, duration_label, status, visibility, created_by_admin_id
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id`,
        [
          data.title,
          slug,
          data.description,
          data.thumbnailAssetId ?? null,
          data.bannerAssetId ?? null,
          data.instructorName,
          data.category,
          data.durationLabel,
          data.status,
          data.visibility,
          req.admin!.adminId,
        ]
      );
      const id = inserted.rows[0].id;

      if (data.platformIds && data.platformIds.length > 0) {
        for (const pid of data.platformIds) {
          await client.query(
            `INSERT INTO platform_courses (platform_id, course_id, is_enabled)
             VALUES ($1, $2, TRUE) ON CONFLICT (platform_id, course_id) DO UPDATE SET is_enabled = TRUE`,
            [pid, id]
          );
        }
      } else {
        await client.query(
          `INSERT INTO platform_courses (platform_id, course_id, is_enabled)
           SELECT id, $1, TRUE FROM platforms WHERE is_active = TRUE ON CONFLICT DO NOTHING`,
          [id]
        );
      }
      return id;
    });

    await logActivity({
      actorType: 'admin',
      actorAdminId: req.admin!.adminId,
      action: 'COURSE_CREATED',
      entityType: 'course',
      entityId: courseId,
      metadata: { title: data.title },
      ipAddress: req.ip,
    });

    res.status(201).json({ id: courseId, slug });
  } catch (err) {
    next(err);
  }
});

router.get('/courses/:courseId', async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const cRes = await db.query<{
      id: string;
      title: string;
      slug: string;
      description: string;
      instructor_name: string;
      category: string;
      duration_label: string;
      status: string;
      visibility: string;
      thumbnail_asset_id: string | null;
      banner_asset_id: string | null;
    }>('SELECT * FROM courses WHERE id = $1 LIMIT 1', [courseId]);

    if (cRes.rows.length === 0) {
      throw new HttpError(404, 'Course not found');
    }

    const pcRes = await db.query<{ platform_id: string }>(
      'SELECT platform_id FROM platform_courses WHERE course_id = $1 AND is_enabled = TRUE',
      [courseId]
    );
    const { sections, assetUrls } = await buildCourseCurriculumTree(courseId);

    const c = cRes.rows[0];
    res.json({
      course: {
        id: c.id,
        title: c.title,
        slug: c.slug,
        description: c.description,
        instructorName: c.instructor_name,
        category: c.category,
        durationLabel: c.duration_label,
        status: c.status,
        visibility: c.visibility,
        thumbnailAssetId: c.thumbnail_asset_id,
        bannerAssetId: c.banner_asset_id,
        platformIds: pcRes.rows.map((p) => p.platform_id),
      },
      sections,
      assetUrls,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/courses/:courseId', async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const data = courseSchema.partial().parse(req.body);

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE courses
         SET title = COALESCE($1, title),
             description = COALESCE($2, description),
             instructor_name = COALESCE($3, instructor_name),
             category = COALESCE($4, category),
             duration_label = COALESCE($5, duration_label),
             status = COALESCE($6, status),
             visibility = COALESCE($7, visibility),
             thumbnail_asset_id = CASE WHEN $8::boolean THEN $9 ELSE thumbnail_asset_id END,
             banner_asset_id = CASE WHEN $10::boolean THEN $11 ELSE banner_asset_id END,
             updated_at = NOW()
         WHERE id = $12`,
        [
          data.title ?? null,
          data.description ?? null,
          data.instructorName ?? null,
          data.category ?? null,
          data.durationLabel ?? null,
          data.status ?? null,
          data.visibility ?? null,
          data.thumbnailAssetId !== undefined,
          data.thumbnailAssetId ?? null,
          data.bannerAssetId !== undefined,
          data.bannerAssetId ?? null,
          courseId,
        ]
      );

      if (data.platformIds) {
        await client.query('DELETE FROM platform_courses WHERE course_id = $1', [courseId]);
        for (const pid of data.platformIds) {
          await client.query(
            `INSERT INTO platform_courses (platform_id, course_id, is_enabled) VALUES ($1, $2, TRUE)`,
            [pid, courseId]
          );
        }
      }
    });

    res.json({ message: 'Course updated successfully.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/courses/:courseId', async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    await db.query('DELETE FROM courses WHERE id = $1', [courseId]);
    res.json({ message: 'Course deleted.' });
  } catch (err) {
    next(err);
  }
});

router.get('/courses/:courseId/preview', async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const cRes = await db.query<{
      id: string;
      title: string;
      slug: string;
      description: string;
      instructor_name: string;
      category: string;
      duration_label: string;
      status: string;
    }>('SELECT * FROM courses WHERE id = $1 LIMIT 1', [courseId]);
    if (cRes.rows.length === 0) throw new HttpError(404, 'Course not found');

    const { sections, assetUrls } = await buildCourseCurriculumTree(courseId);
    const c = cRes.rows[0];
    res.json({
      course: {
        id: c.id,
        title: c.title,
        slug: c.slug,
        description: c.description,
        instructorName: c.instructor_name,
        category: c.category,
        durationLabel: c.duration_label,
        status: c.status,
      },
      sections,
      assetUrls,
    });
  } catch (err) {
    next(err);
  }
});

// Sections
router.post('/courses/:courseId/sections', async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const body = z
      .object({
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().optional().nullable(),
      })
      .parse(req.body);

    const maxRes = await db.query<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM course_sections WHERE course_id = $1',
      [courseId]
    );
    const nextOrder = (maxRes.rows[0]?.max_order ?? 0) + 1;

    const inserted = await db.query<{ id: string }>(
      `INSERT INTO course_sections (course_id, title, description, sort_order)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [courseId, body.title, body.description ?? null, nextOrder]
    );
    res.status(201).json({ id: inserted.rows[0].id });
  } catch (err) {
    next(err);
  }
});

router.patch('/sections/:sectionId', async (req, res, next) => {
  try {
    const sectionId = String(req.params.sectionId);
    const body = z
      .object({
        title: z.string().trim().min(1).max(200).optional(),
        description: z.string().trim().optional().nullable(),
      })
      .parse(req.body);

    await db.query(
      `UPDATE course_sections
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           updated_at = NOW()
       WHERE id = $3`,
      [body.title ?? null, body.description ?? null, sectionId]
    );
    res.json({ message: 'Section updated.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/sections/:sectionId', async (req, res, next) => {
  try {
    await db.query('DELETE FROM course_sections WHERE id = $1', [String(req.params.sectionId)]);
    res.json({ message: 'Section deleted.' });
  } catch (err) {
    next(err);
  }
});

router.post('/courses/:courseId/sections/reorder', async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const orderedIds = z.array(z.string().uuid()).parse(req.body?.orderedIds);
    await withTransaction(async (client) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await client.query(
          'UPDATE course_sections SET sort_order = $1, updated_at = NOW() WHERE id = $2 AND course_id = $3',
          [i + 1, orderedIds[i], courseId]
        );
      }
    });
    res.json({ message: 'Sections reordered.' });
  } catch (err) {
    next(err);
  }
});

// Nested Folders
router.post('/sections/:sectionId/folders', async (req, res, next) => {
  try {
    const sectionId = String(req.params.sectionId);
    const body = z
      .object({
        title: z.string().trim().min(1).max(200),
        parentFolderId: z.string().uuid().optional().nullable(),
      })
      .parse(req.body);

    const secRes = await db.query<{ course_id: string }>(
      'SELECT course_id FROM course_sections WHERE id = $1 LIMIT 1',
      [sectionId]
    );
    if (secRes.rows.length === 0) throw new HttpError(404, 'Section not found');

    const maxRes = await db.query<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM course_folders WHERE section_id = $1',
      [sectionId]
    );

    const inserted = await db.query<{ id: string }>(
      `INSERT INTO course_folders (course_id, section_id, parent_folder_id, title, sort_order)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [
        secRes.rows[0].course_id,
        sectionId,
        body.parentFolderId ?? null,
        body.title,
        (maxRes.rows[0]?.max_order ?? 0) + 1,
      ]
    );
    res.status(201).json({ id: inserted.rows[0].id });
  } catch (err) {
    next(err);
  }
});

router.delete('/folders/:folderId', async (req, res, next) => {
  try {
    await db.query('DELETE FROM course_folders WHERE id = $1', [String(req.params.folderId)]);
    res.json({ message: 'Folder deleted.' });
  } catch (err) {
    next(err);
  }
});

// Content Items
const contentItemSchema = z.object({
  folderId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().optional().nullable(),
  contentType: z.enum(['video', 'pdf', 'image', 'text', 'assignment', 'resource', 'link']),
  durationSeconds: z.number().int().min(0).default(0),
  isRequired: z.boolean().default(true),
  requireFullWatch: z.boolean().default(false),
  allowDownload: z.boolean().default(false),
  textContent: z.string().optional().nullable(),
  externalUrl: z.string().trim().optional().nullable(),
  fileAssetId: z.string().uuid().optional().nullable(),
});

router.post('/sections/:sectionId/content', async (req, res, next) => {
  try {
    const sectionId = String(req.params.sectionId);
    const data = contentItemSchema.parse(req.body);

    const secRes = await db.query<{ course_id: string }>(
      'SELECT course_id FROM course_sections WHERE id = $1 LIMIT 1',
      [sectionId]
    );
    if (secRes.rows.length === 0) throw new HttpError(404, 'Section not found');

    const maxRes = await db.query<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM course_content WHERE section_id = $1',
      [sectionId]
    );

    const inserted = await db.query<{ id: string }>(
      `INSERT INTO course_content (
         course_id, section_id, folder_id, title, description, content_type,
         sort_order, duration_seconds, is_required, require_full_watch, allow_download,
         text_content, external_url, file_asset_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id`,
      [
        secRes.rows[0].course_id,
        sectionId,
        data.folderId ?? null,
        data.title,
        data.description ?? null,
        data.contentType,
        (maxRes.rows[0]?.max_order ?? 0) + 1,
        data.durationSeconds,
        data.isRequired,
        data.requireFullWatch,
        data.allowDownload,
        data.textContent ?? null,
        data.externalUrl ?? null,
        data.fileAssetId ?? null,
      ]
    );
    res.status(201).json({ id: inserted.rows[0].id });
  } catch (err) {
    next(err);
  }
});

router.patch('/content/:contentId', async (req, res, next) => {
  try {
    const contentId = String(req.params.contentId);
    const data = contentItemSchema.partial().parse(req.body);
    await db.query(
      `UPDATE course_content
       SET folder_id = CASE WHEN $1::boolean THEN $2 ELSE folder_id END,
           title = COALESCE($3, title),
           description = COALESCE($4, description),
           duration_seconds = COALESCE($5, duration_seconds),
           is_required = COALESCE($6, is_required),
           require_full_watch = COALESCE($7, require_full_watch),
           allow_download = COALESCE($8, allow_download),
           text_content = COALESCE($9, text_content),
           external_url = COALESCE($10, external_url),
           file_asset_id = COALESCE($11, file_asset_id),
           updated_at = NOW()
       WHERE id = $12`,
      [
        data.folderId !== undefined,
        data.folderId ?? null,
        data.title ?? null,
        data.description ?? null,
        data.durationSeconds ?? null,
        data.isRequired ?? null,
        data.requireFullWatch ?? null,
        data.allowDownload ?? null,
        data.textContent ?? null,
        data.externalUrl ?? null,
        data.fileAssetId ?? null,
        contentId,
      ]
    );
    res.json({ message: 'Content item updated.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/content/:contentId', async (req, res, next) => {
  try {
    await db.query('DELETE FROM course_content WHERE id = $1', [String(req.params.contentId)]);
    res.json({ message: 'Content item deleted.' });
  } catch (err) {
    next(err);
  }
});

router.post('/sections/:sectionId/content/reorder', async (req, res, next) => {
  try {
    const sectionId = String(req.params.sectionId);
    const items = z
      .array(
        z.object({
          id: z.string().uuid(),
          folderId: z.string().uuid().nullable().optional(),
          sortOrder: z.number().int().min(0),
        })
      )
      .parse(req.body?.items);

    await withTransaction(async (client) => {
      for (const item of items) {
        await client.query(
          `UPDATE course_content
           SET sort_order = $1,
               folder_id = CASE WHEN $2::boolean THEN $3 ELSE folder_id END,
               updated_at = NOW()
           WHERE id = $4 AND section_id = $5`,
          [item.sortOrder, item.folderId !== undefined, item.folderId ?? null, item.id, sectionId]
        );
      }
    });
    res.json({ message: 'Lectures reordered.' });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 4. COURSE ACCESS MANAGEMENT ("Assign Course Access")
// ==========================================
router.get('/access/search-student', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (!q) {
      res.json({ students: [] });
      return;
    }

    const resStudents = await db.query<{
      user_id: string;
      full_name: string;
      username: string;
      email: string;
      mobile_number: string;
      account_status: string;
    }>(
      `SELECT u.id AS user_id, sp.full_name, sp.username, u.email, sp.mobile_number, u.account_status
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE LOWER(sp.username) = $1
          OR LOWER(sp.username) LIKE $2
          OR LOWER(u.email) LIKE $2
          OR LOWER(sp.full_name) LIKE $2
       ORDER BY (LOWER(sp.username) = $1) DESC, sp.full_name ASC
       LIMIT 15`,
      [q, `%${q}%`]
    );

    const students = await Promise.all(
      resStudents.rows.map(async (s) => {
        const accessRes = await db.query<{
          course_id: string;
          title: string;
          is_active: boolean;
          granted_at: string;
          revoked_at: string | null;
        }>(
          `SELECT ca.course_id, c.title, ca.is_active, ca.granted_at, ca.revoked_at
           FROM course_access ca
           JOIN courses c ON c.id = ca.course_id
           WHERE ca.user_id = $1
           ORDER BY ca.granted_at DESC`,
          [s.user_id]
        );
        return {
          userId: s.user_id,
          fullName: s.full_name,
          username: s.username,
          email: s.email,
          mobileNumber: s.mobile_number,
          accountStatus: s.account_status,
          courses: accessRes.rows.map((c) => ({
            courseId: c.course_id,
            title: c.title,
            isActive: c.is_active,
            grantedAt: c.granted_at,
            revokedAt: c.revoked_at,
          })),
        };
      })
    );

    res.json({ students });
  } catch (err) {
    next(err);
  }
});

router.post('/access/grant', async (req, res, next) => {
  try {
    const body = z
      .object({
        userIds: z.array(z.string().uuid()).min(1),
        courseIds: z.array(z.string().uuid()).min(1),
        notes: z.string().trim().max(500).optional(),
      })
      .parse(req.body);

    let grantedCount = 0;
    await withTransaction(async (client) => {
      for (const userId of body.userIds) {
        for (const courseId of body.courseIds) {
          await client.query(
            `INSERT INTO course_access (user_id, course_id, granted_by_admin_id, is_active, granted_at, revoked_at, revoked_by_admin_id, notes)
             VALUES ($1, $2, $3, TRUE, NOW(), NULL, NULL, $4)
             ON CONFLICT (user_id, course_id)
             DO UPDATE SET
               is_active = TRUE,
               granted_by_admin_id = EXCLUDED.granted_by_admin_id,
               granted_at = NOW(),
               revoked_at = NULL,
               revoked_by_admin_id = NULL,
               notes = COALESCE(EXCLUDED.notes, course_access.notes),
               updated_at = NOW()`,
            [userId, courseId, req.admin!.adminId, body.notes ?? null]
          );
          grantedCount++;
        }
      }
    });

    await logActivity({
      actorType: 'admin',
      actorAdminId: req.admin!.adminId,
      action: 'COURSE_ACCESS_GRANTED',
      entityType: 'course_access',
      metadata: { userIds: body.userIds, courseIds: body.courseIds, grantedCount },
      ipAddress: req.ip,
    });

    res.status(201).json({
      message: `Course access granted (${grantedCount} assignment${grantedCount === 1 ? '' : 's'}).`,
      grantedCount,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/access/revoke', async (req, res, next) => {
  try {
    const body = z
      .object({
        userId: z.string().uuid(),
        courseId: z.string().uuid(),
      })
      .parse(req.body);

    await db.query(
      `UPDATE course_access
       SET is_active = FALSE,
           revoked_at = NOW(),
           revoked_by_admin_id = $1,
           updated_at = NOW()
       WHERE user_id = $2 AND course_id = $3`,
      [req.admin!.adminId, body.userId, body.courseId]
    );

    await logActivity({
      actorType: 'admin',
      actorAdminId: req.admin!.adminId,
      action: 'COURSE_ACCESS_REVOKED',
      entityType: 'course_access',
      metadata: { userId: body.userId, courseId: body.courseId },
      ipAddress: req.ip,
    });

    res.json({ message: 'Course access revoked. Historical student progress has been preserved.' });
  } catch (err) {
    next(err);
  }
});

router.post('/access/restore', async (req, res, next) => {
  try {
    const body = z
      .object({
        userId: z.string().uuid(),
        courseId: z.string().uuid(),
      })
      .parse(req.body);

    await db.query(
      `UPDATE course_access
       SET is_active = TRUE,
           revoked_at = NULL,
           revoked_by_admin_id = NULL,
           granted_by_admin_id = $1,
           updated_at = NOW()
       WHERE user_id = $2 AND course_id = $3`,
      [req.admin!.adminId, body.userId, body.courseId]
    );

    res.json({ message: 'Course access restored.' });
  } catch (err) {
    next(err);
  }
});

router.get('/access/course/:courseId', async (req, res, next) => {
  try {
    const courseId = String(req.params.courseId);
    const rows = await db.query<{
      user_id: string;
      full_name: string;
      username: string;
      email: string;
      is_active: boolean;
      granted_at: string;
      revoked_at: string | null;
      completion_percentage: string | null;
    }>(
      `SELECT u.id AS user_id, sp.full_name, sp.username, u.email,
              ca.is_active, ca.granted_at, ca.revoked_at,
              cp.completion_percentage::text
       FROM course_access ca
       JOIN users u ON u.id = ca.user_id
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN course_progress cp ON cp.course_id = ca.course_id AND cp.user_id = ca.user_id
       WHERE ca.course_id = $1
       ORDER BY ca.is_active DESC, ca.granted_at DESC`,
      [courseId]
    );

    res.json({
      assignments: rows.rows.map((r) => ({
        userId: r.user_id,
        fullName: r.full_name,
        username: r.username,
        email: r.email,
        isActive: r.is_active,
        grantedAt: r.granted_at,
        revokedAt: r.revoked_at,
        completionPercentage: Number(r.completion_percentage || 0),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/access/bulk-csv', async (req, res, next) => {
  try {
    const body = z
      .object({
        csvText: z.string().min(1),
        defaultCourseId: z.string().uuid().optional(),
      })
      .parse(req.body);

    const lines = body.csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const results: Array<{ line: string; status: 'granted' | 'error'; reason?: string }> = [];

    for (const line of lines) {
      if (line.toLowerCase().startsWith('username')) continue; // skip header
      const [rawUsername, rawCourseSlug] = line.split(',').map((s) => s.trim());
      if (!rawUsername) {
        results.push({ line, status: 'error', reason: 'Missing username' });
        continue;
      }

      const stu = await db.query<{ user_id: string }>(
        'SELECT user_id FROM student_profiles WHERE LOWER(username) = LOWER($1) LIMIT 1',
        [rawUsername]
      );
      if (stu.rows.length === 0) {
        results.push({ line, status: 'error', reason: `Username "${rawUsername}" not found` });
        continue;
      }

      let targetCourseId = body.defaultCourseId;
      if (rawCourseSlug) {
        const c = await db.query<{ id: string }>(
          'SELECT id FROM courses WHERE slug = $1 OR id::text = $1 LIMIT 1',
          [rawCourseSlug]
        );
        if (c.rows.length === 0) {
          results.push({ line, status: 'error', reason: `Course "${rawCourseSlug}" not found` });
          continue;
        }
        targetCourseId = c.rows[0].id;
      }

      if (!targetCourseId) {
        results.push({ line, status: 'error', reason: 'No course specified' });
        continue;
      }

      await db.query(
        `INSERT INTO course_access (user_id, course_id, granted_by_admin_id, is_active, granted_at)
         VALUES ($1, $2, $3, TRUE, NOW())
         ON CONFLICT (user_id, course_id)
         DO UPDATE SET is_active = TRUE, revoked_at = NULL, granted_at = NOW(), updated_at = NOW()`,
        [stu.rows[0].user_id, targetCourseId, req.admin!.adminId]
      );
      results.push({ line, status: 'granted' });
    }

    res.json({
      summary: {
        total: results.length,
        granted: results.filter((r) => r.status === 'granted').length,
        failed: results.filter((r) => r.status === 'error').length,
      },
      results,
    });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 5. MULTI-PLATFORM MANAGEMENT
// ==========================================
router.get('/platforms', async (_req, res, next) => {
  try {
    const platformsRes = await db.query<{
      id: string;
      platform_key: string;
      name: string;
      primary_url: string;
      is_active: boolean;
      description: string | null;
      created_at: string;
    }>('SELECT * FROM platforms ORDER BY created_at ASC');

    const domainsRes = await db.query<{ platform_id: string; domain: string }>(
      'SELECT platform_id, domain FROM platform_domains'
    );
    const coursesRes = await db.query<{ platform_id: string; course_id: string }>(
      'SELECT platform_id, course_id FROM platform_courses WHERE is_enabled = TRUE'
    );

    const platforms = platformsRes.rows.map((p) => ({
      id: p.id,
      platformKey: p.platform_key,
      name: p.name,
      primaryUrl: p.primary_url,
      isActive: p.is_active,
      description: p.description,
      createdAt: p.created_at,
      domains: domainsRes.rows.filter((d) => d.platform_id === p.id).map((d) => d.domain),
      courseIds: coursesRes.rows.filter((c) => c.platform_id === p.id).map((c) => c.course_id),
    }));

    res.json({ platforms });
  } catch (err) {
    next(err);
  }
});

router.post('/platforms', async (req, res, next) => {
  try {
    const body = z
      .object({
        name: z.string().trim().min(2).max(150),
        platformKey: z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[a-z0-9-]+$/, 'Platform identifier must use lowercase letters, numbers, and hyphens'),
        primaryUrl: z.string().trim().url('Valid URL is required'),
        domains: z.array(z.string().trim().min(1)).optional(),
        description: z.string().trim().optional(),
        courseIds: z.array(z.string().uuid()).optional(),
      })
      .parse(req.body);

    const rawApiKey = `gsk_${crypto.randomBytes(24).toString('hex')}`;
    const apiKeyHash = crypto.createHash('sha256').update(rawApiKey).digest('hex');

    const platformId = await withTransaction(async (client) => {
      const dup = await client.query<{ id: string }>(
        'SELECT id FROM platforms WHERE platform_key = $1',
        [body.platformKey]
      );
      if (dup.rows.length > 0) {
        throw new HttpError(409, 'A platform with this identifier already exists.');
      }

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO platforms (platform_key, name, primary_url, api_key_hash, is_active, description)
         VALUES ($1, $2, $3, $4, TRUE, $5) RETURNING id`,
        [body.platformKey, body.name, body.primaryUrl, apiKeyHash, body.description ?? null]
      );
      const pid = inserted.rows[0].id;

      const host = new URL(body.primaryUrl).host.toLowerCase();
      const domainSet = new Set<string>([host, ...(body.domains || []).map((d) => d.toLowerCase())]);
      let first = true;
      for (const dom of domainSet) {
        await client.query(
          `INSERT INTO platform_domains (platform_id, domain, is_primary)
           VALUES ($1, $2, $3) ON CONFLICT (domain) DO NOTHING`,
          [pid, dom, first]
        );
        first = false;
      }

      if (body.courseIds && body.courseIds.length > 0) {
        for (const cid of body.courseIds) {
          await client.query(
            `INSERT INTO platform_courses (platform_id, course_id, is_enabled) VALUES ($1, $2, TRUE)`,
            [pid, cid]
          );
        }
      }

      return pid;
    });

    res.status(201).json({
      platform: {
        id: platformId,
        platformKey: body.platformKey,
        name: body.name,
        primaryUrl: body.primaryUrl,
        apiKey: rawApiKey,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/platforms/:platformId', async (req, res, next) => {
  try {
    const platformId = String(req.params.platformId);
    const body = z
      .object({
        name: z.string().trim().min(2).max(150).optional(),
        primaryUrl: z.string().trim().url().optional(),
        isActive: z.boolean().optional(),
        description: z.string().trim().optional().nullable(),
        domains: z.array(z.string().trim().min(1)).optional(),
        courseIds: z.array(z.string().uuid()).optional(),
      })
      .parse(req.body);

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE platforms
         SET name = COALESCE($1, name),
             primary_url = COALESCE($2, primary_url),
             is_active = COALESCE($3, is_active),
             description = COALESCE($4, description),
             updated_at = NOW()
         WHERE id = $5`,
        [body.name ?? null, body.primaryUrl ?? null, body.isActive ?? null, body.description ?? null, platformId]
      );

      if (body.domains) {
        await client.query('DELETE FROM platform_domains WHERE platform_id = $1', [platformId]);
        for (let i = 0; i < body.domains.length; i++) {
          await client.query(
            `INSERT INTO platform_domains (platform_id, domain, is_primary)
             VALUES ($1, $2, $3) ON CONFLICT (domain) DO NOTHING`,
            [platformId, body.domains[i].toLowerCase(), i === 0]
          );
        }
      }

      if (body.courseIds) {
        await client.query('DELETE FROM platform_courses WHERE platform_id = $1', [platformId]);
        for (const cid of body.courseIds) {
          await client.query(
            `INSERT INTO platform_courses (platform_id, course_id, is_enabled) VALUES ($1, $2, TRUE)`,
            [platformId, cid]
          );
        }
      }
    });

    res.json({ message: 'Platform configuration updated.' });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 6. CERTIFICATE ADMINISTRATION
// ==========================================
router.get('/certificates', async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'all').trim();

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(
        `(LOWER(c.student_name) LIKE $${params.length} OR LOWER(c.student_email) LIKE $${params.length} OR LOWER(c.certificate_id) LIKE $${params.length})`
      );
    }
    if (status === 'valid' || status === 'revoked') {
      params.push(status);
      conditions.push(`c.status = $${params.length}`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.query<{
      id: string;
      certificate_id: string;
      user_id: string;
      course_id: string;
      student_name: string;
      student_email: string;
      course_title: string;
      status: 'valid' | 'revoked';
      issued_at: string;
      revoked_at: string | null;
      revoke_reason: string | null;
      student_username: string;
      verification_count: string;
    }>(
      `SELECT c.*, sp.username AS student_username,
              (SELECT COUNT(*)::text FROM certificate_verification_logs cvl WHERE cvl.certificate_ref_id = c.id) AS verification_count
       FROM certificates c
       JOIN student_profiles sp ON sp.user_id = c.user_id
       ${whereSql}
       ORDER BY c.issued_at DESC`,
      params
    );

    res.json({
      certificates: rows.rows.map((r) => ({
        id: r.id,
        certificateId: r.certificate_id,
        userId: r.user_id,
        courseId: r.course_id,
        studentName: r.student_name,
        studentEmail: r.student_email,
        studentUsername: r.student_username,
        courseTitle: r.course_title,
        status: r.status,
        issuedAt: r.issued_at,
        revokedAt: r.revoked_at,
        revokeReason: r.revoke_reason,
        verificationCount: Number(r.verification_count),
        verificationUrl: buildVerificationUrl(r.certificate_id),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/certificates/:certificateId/revoke', async (req, res, next) => {
  try {
    const certId = String(req.params.certificateId);
    const reason = String(req.body?.reason || 'Revoked by administrator').trim();

    const updated = await db.query<{ id: string }>(
      `UPDATE certificates
       SET status = 'revoked',
           revoked_at = NOW(),
           revoked_by_admin_id = $1,
           revoke_reason = $2
       WHERE certificate_id = $3
       RETURNING id`,
      [req.admin!.adminId, reason, certId]
    );

    if (updated.rows.length === 0) {
      throw new HttpError(404, 'Certificate not found.');
    }

    await logActivity({
      actorType: 'admin',
      actorAdminId: req.admin!.adminId,
      action: 'CERTIFICATE_REVOKED',
      entityType: 'certificate',
      entityId: updated.rows[0].id,
      metadata: { certificateId: certId, reason },
      ipAddress: req.ip,
    });

    res.json({ message: 'Certificate revoked successfully.' });
  } catch (err) {
    next(err);
  }
});

router.get('/certificates/:certificateId/pdf', async (req, res, next) => {
  try {
    const certId = String(req.params.certificateId);
    const found = await db.query<{
      certificate_id: string;
      student_name: string;
      student_email: string;
      course_title: string;
      issued_at: string;
    }>(
      `SELECT certificate_id, student_name, student_email, course_title, issued_at
       FROM certificates WHERE certificate_id = $1 LIMIT 1`,
      [certId]
    );
    if (found.rows.length === 0) throw new HttpError(404, 'Certificate not found');

    const c = found.rows[0];
    const pdfBuffer = await generateCertificatePdfBuffer({
      certificateId: c.certificate_id,
      studentName: c.student_name,
      studentEmail: c.student_email,
      courseTitle: c.course_title,
      issuedAt: c.issued_at,
      verificationUrl: buildVerificationUrl(c.certificate_id),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="GurukulSetu-${c.certificate_id}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

router.get('/certificates/:certificateId/logs', async (req, res, next) => {
  try {
    const certId = String(req.params.certificateId);
    const logs = await db.query<{
      id: string;
      verification_result: string;
      ip_address: string | null;
      user_agent: string | null;
      verified_at: string;
    }>(
      `SELECT id, verification_result, ip_address, user_agent, verified_at
       FROM certificate_verification_logs
       WHERE queried_certificate_id = $1
       ORDER BY verified_at DESC
       LIMIT 50`,
      [certId]
    );
    res.json({ logs: logs.rows });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 7. REPORTS & ANALYTICS
// ==========================================
router.get('/analytics', async (_req, res, next) => {
  try {
    const coursePerformance = await db.query<{
      id: string;
      title: string;
      status: string;
      enrolled: string;
      completed: string;
      avg_progress: string;
      certificates_count: string;
    }>(`
      SELECT
        c.id, c.title, c.status,
        COUNT(DISTINCT ca.user_id) FILTER (WHERE ca.is_active = TRUE)::text AS enrolled,
        COUNT(DISTINCT cp.user_id) FILTER (WHERE cp.is_completed = TRUE)::text AS completed,
        COALESCE(ROUND(AVG(cp.completion_percentage), 1), 0)::text AS avg_progress,
        (SELECT COUNT(*)::text FROM certificates cert WHERE cert.course_id = c.id AND cert.status = 'valid') AS certificates_count
      FROM courses c
      LEFT JOIN course_access ca ON ca.course_id = c.id
      LEFT JOIN course_progress cp ON cp.course_id = c.id AND cp.user_id = ca.user_id
      GROUP BY c.id, c.title, c.status
      ORDER BY enrolled DESC
    `);

    const messages = await db.query<{
      id: string;
      name: string;
      email: string;
      subject: string;
      message: string;
      created_at: string;
    }>('SELECT id, name, email, subject, message, created_at FROM contact_messages ORDER BY created_at DESC LIMIT 20');

    res.json({
      coursePerformance: coursePerformance.rows.map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        enrolled: Number(r.enrolled),
        completed: Number(r.completed),
        avgProgress: Number(r.avg_progress),
        certificatesCount: Number(r.certificates_count),
      })),
      contactMessages: messages.rows,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
