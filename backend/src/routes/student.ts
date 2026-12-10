import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { isValidMobile, validateStrongPassword, type FolderDTO, type SectionDTO, type ContentItemDTO } from '@gurukulsetu/shared';
import { db } from '../db/index.js';
import { requireStudentAuth } from '../middleware/auth.js';
import { resolveStudentPlatform } from '../middleware/platform.js';
import { HttpError } from '../middleware/errorHandler.js';
import { generateSignedAssetUrl } from '../services/storage.js';
import { markContentComplete, updateVideoWatchProgress } from '../services/progress.js';
import {
  buildVerificationUrl,
  generateCertificatePdfBuffer,
  generateQrCodeDataUrl,
  generateUnguessableCertificateId,
} from '../services/certificate.js';
import { logActivity } from '../services/activity.js';

const router = Router();

router.use(resolveStudentPlatform);
router.use(requireStudentAuth);

async function assertStudentCourseAccess(userId: string, courseId: string, platformId?: string): Promise<void> {
  const res = await db.query<{ id: string }>(
    `SELECT c.id
     FROM courses c
     JOIN course_access ca ON ca.course_id = c.id AND ca.user_id = $1 AND ca.is_active = TRUE
     WHERE c.id = $2
       AND c.status = 'published'
       ${
         platformId
           ? `AND EXISTS (
                SELECT 1 FROM platform_courses pc
                WHERE pc.course_id = c.id AND pc.platform_id = $3 AND pc.is_enabled = TRUE
              )`
           : ''
       }
     LIMIT 1`,
    platformId ? [userId, courseId, platformId] : [userId, courseId]
  );

  if (res.rows.length === 0) {
    throw new HttpError(403, 'You do not have access to this course.', 'COURSE_ACCESS_DENIED');
  }
}

async function getAssignedCourseRows(userId: string, platformId?: string) {
  const result = await db.query<{
    id: string;
    title: string;
    slug: string;
    description: string;
    instructor_name: string;
    category: string;
    duration_label: string;
    status: string;
    granted_at: string;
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
    completion_percentage: string | null;
    completed_items: number | null;
    total_required_items: number | null;
    last_accessed_at: string | null;
  }>(
    `SELECT
       c.id, c.title, c.slug, c.description, c.instructor_name, c.category, c.duration_label, c.status,
       ca.granted_at,
       c.thumbnail_asset_id,
       ta.storage_key AS thumb_key, ta.storage_provider AS thumb_provider, ta.mime_type AS thumb_mime, ta.original_name AS thumb_name,
       c.banner_asset_id,
       ba.storage_key AS banner_key, ba.storage_provider AS banner_provider, ba.mime_type AS banner_mime, ba.original_name AS banner_name,
       (SELECT COUNT(*)::text FROM course_sections cs WHERE cs.course_id = c.id) AS total_sections,
       (SELECT COUNT(*)::text FROM course_content cc WHERE cc.course_id = c.id) AS total_lectures,
       cp.completion_percentage::text,
       cp.completed_items,
       cp.total_required_items,
       cp.last_accessed_at
     FROM course_access ca
     JOIN courses c ON c.id = ca.course_id
     LEFT JOIN file_assets ta ON ta.id = c.thumbnail_asset_id
     LEFT JOIN file_assets ba ON ba.id = c.banner_asset_id
     LEFT JOIN course_progress cp ON cp.course_id = c.id AND cp.user_id = ca.user_id
     WHERE ca.user_id = $1
       AND ca.is_active = TRUE
       AND c.status = 'published'
       ${
         platformId
           ? `AND EXISTS (
                SELECT 1 FROM platform_courses pc
                WHERE pc.course_id = c.id AND pc.platform_id = $2 AND pc.is_enabled = TRUE
              )`
           : ''
       }
     ORDER BY ca.granted_at DESC`,
    platformId ? [userId, platformId] : [userId]
  );

  return Promise.all(
    result.rows.map(async (r) => {
      const thumbnailUrl =
        r.thumbnail_asset_id && r.thumb_key
          ? await generateSignedAssetUrl({
              assetId: r.thumbnail_asset_id,
              storageKey: r.thumb_key,
              provider: r.thumb_provider || 'local',
              mimeType: r.thumb_mime || 'image/jpeg',
              originalName: r.thumb_name || 'thumbnail.jpg',
            })
          : null;

      const bannerUrl =
        r.banner_asset_id && r.banner_key
          ? await generateSignedAssetUrl({
              assetId: r.banner_asset_id,
              storageKey: r.banner_key,
              provider: r.banner_provider || 'local',
              mimeType: r.banner_mime || 'image/jpeg',
              originalName: r.banner_name || 'banner.jpg',
            })
          : null;

      return {
        id: r.id,
        title: r.title,
        slug: r.slug,
        description: r.description,
        thumbnailUrl,
        bannerUrl,
        instructorName: r.instructor_name,
        category: r.category,
        durationLabel: r.duration_label,
        status: r.status as 'published',
        totalSections: Number(r.total_sections || 0),
        totalLectures: Number(r.total_lectures || 0),
        completionPercentage: Number(r.completion_percentage || 0),
        completedItems: r.completed_items ?? 0,
        totalRequiredItems: r.total_required_items ?? 0,
        lastAccessedAt: r.last_accessed_at,
        grantedAt: r.granted_at,
      };
    })
  );
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const userId = req.student!.userId;
    const courses = await getAssignedCourseRows(userId, req.platform?.id);

    const totalAssignedCourses = courses.length;
    const completedCourses = courses.filter((c) => c.completionPercentage >= 100).length;
    const inProgressCourses = courses.filter(
      (c) => c.completionPercentage > 0 && c.completionPercentage < 100
    ).length;
    const overallProgress =
      totalAssignedCourses > 0
        ? Math.round(
            (courses.reduce((acc, c) => acc + c.completionPercentage, 0) / totalAssignedCourses) * 10
          ) / 10
        : 0;

    const activityRes = await db.query<{
      id: string;
      action: string;
      entity_type: string | null;
      metadata: Record<string, unknown>;
      created_at: string;
    }>(
      `SELECT id, action, entity_type, metadata, created_at
       FROM activity_logs
       WHERE actor_user_id = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [userId]
    );

    const certsCountRes = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM certificates WHERE user_id = $1 AND status = 'valid'`,
      [userId]
    );

    res.json({
      stats: {
        totalAssignedCourses,
        completedCourses,
        inProgressCourses,
        overallProgress,
        certificatesEarned: Number(certsCountRes.rows[0]?.cnt || 0),
      },
      courses: courses.slice(0, 4),
      recentActivity: activityRes.rows.map((a) => ({
        id: a.id,
        action: a.action,
        entityType: a.entity_type,
        metadata: a.metadata,
        createdAt: a.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/courses', async (req, res, next) => {
  try {
    const courses = await getAssignedCourseRows(req.student!.userId, req.platform?.id);
    res.json({ courses });
  } catch (err) {
    next(err);
  }
});

router.get('/courses/:courseId', async (req, res, next) => {
  try {
    const userId = req.student!.userId;
    const courseId = String(req.params.courseId);
    await assertStudentCourseAccess(userId, courseId, req.platform?.id);

    const courses = await getAssignedCourseRows(userId, req.platform?.id);
    const course = courses.find((c) => c.id === courseId);
    if (!course) {
      throw new HttpError(404, 'Course not found');
    }

    const sectionsRes = await db.query<{
      id: string;
      course_id: string;
      title: string;
      description: string | null;
      sort_order: number;
      completion_percentage: string | null;
    }>(
      `SELECT cs.id, cs.course_id, cs.title, cs.description, cs.sort_order, sp.completion_percentage::text
       FROM course_sections cs
       LEFT JOIN section_progress sp ON sp.section_id = cs.id AND sp.user_id = $1
       WHERE cs.course_id = $2
       ORDER BY cs.sort_order ASC, cs.created_at ASC`,
      [userId, courseId]
    );

    const foldersRes = await db.query<{
      id: string;
      section_id: string;
      parent_folder_id: string | null;
      title: string;
      sort_order: number;
    }>(
      `SELECT id, section_id, parent_folder_id, title, sort_order
       FROM course_folders
       WHERE course_id = $1
       ORDER BY sort_order ASC, created_at ASC`,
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
      watched_seconds: number | null;
      last_position_seconds: number | null;
      watched_percentage: string | null;
      is_completed: boolean | null;
      completed_at: string | null;
    }>(
      `SELECT
         cc.id, cc.course_id, cc.section_id, cc.folder_id, cc.title, cc.description,
         cc.content_type, cc.sort_order, cc.duration_seconds, cc.is_required,
         cc.require_full_watch, cc.allow_download, cc.text_content, cc.external_url,
         cc.file_asset_id, fa.original_name AS file_name, fa.size_bytes::text AS file_size_bytes, fa.mime_type,
         lp.watched_seconds, lp.last_position_seconds, lp.watched_percentage::text, lp.is_completed, lp.completed_at
       FROM course_content cc
       LEFT JOIN file_assets fa ON fa.id = cc.file_asset_id
       LEFT JOIN lecture_progress lp ON lp.content_id = cc.id AND lp.user_id = $1
       WHERE cc.course_id = $2
       ORDER BY cc.sort_order ASC, cc.created_at ASC`,
      [userId, courseId]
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
    for (const c of contentRes.rows) {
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
        progress: {
          watchedSeconds: c.watched_seconds ?? 0,
          lastPositionSeconds: c.last_position_seconds ?? 0,
          watchedPercentage: Number(c.watched_percentage ?? 0),
          isCompleted: Boolean(c.is_completed),
          completedAt: c.completed_at,
        },
      };

      if (c.folder_id && folderMap.has(c.folder_id)) {
        folderMap.get(c.folder_id)!.items.push(dto);
      } else {
        const list = sectionItemsMap.get(c.section_id) || [];
        list.push(dto);
        sectionItemsMap.set(c.section_id, list);
      }
    }

    const rootFoldersBySection = new Map<string, FolderDTO[]>();
    for (const folder of folderMap.values()) {
      if (folder.parentFolderId && folderMap.has(folder.parentFolderId)) {
        folderMap.get(folder.parentFolderId)!.subfolders.push(folder);
      } else {
        const list = rootFoldersBySection.get(folder.sectionId) || [];
        list.push(folder);
        rootFoldersBySection.set(folder.sectionId, list);
      }
    }

    const sections: SectionDTO[] = sectionsRes.rows.map((s) => ({
      id: s.id,
      courseId: s.course_id,
      title: s.title,
      description: s.description,
      sortOrder: s.sort_order,
      completionPercentage: Number(s.completion_percentage || 0),
      folders: rootFoldersBySection.get(s.id) || [],
      items: sectionItemsMap.get(s.id) || [],
    }));

    const certRes = await db.query<{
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
    }>(
      `SELECT id, certificate_id, user_id, course_id, student_name, student_email,
              course_title, status, issued_at, revoked_at, revoke_reason
       FROM certificates
       WHERE user_id = $1 AND course_id = $2
       LIMIT 1`,
      [userId, courseId]
    );

    let certificate = null;
    if (certRes.rows.length > 0) {
      const c = certRes.rows[0];
      const verificationUrl = buildVerificationUrl(c.certificate_id);
      certificate = {
        id: c.id,
        certificateId: c.certificate_id,
        userId: c.user_id,
        courseId: c.course_id,
        courseTitle: c.course_title,
        studentName: c.student_name,
        studentEmail: c.student_email,
        studentUsername: req.student!.username,
        status: c.status,
        issuedAt: c.issued_at,
        revokedAt: c.revoked_at,
        revokeReason: c.revoke_reason,
        verificationUrl,
        qrCodeDataUrl: await generateQrCodeDataUrl(verificationUrl),
      };
    }

    res.json({
      course,
      sections,
      certificate,
      canGenerateCertificate: course.completionPercentage >= 100 && !certificate,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/content/:contentId/asset-url', async (req, res, next) => {
  try {
    const contentId = String(req.params.contentId);
    const wantDownload = String(req.query.download || 'false') === 'true';

    const found = await db.query<{
      id: string;
      course_id: string;
      allow_download: boolean;
      file_asset_id: string | null;
      storage_key: string | null;
      storage_provider: string | null;
      mime_type: string | null;
      original_name: string | null;
    }>(
      `SELECT cc.id, cc.course_id, cc.allow_download, cc.file_asset_id,
              fa.storage_key, fa.storage_provider, fa.mime_type, fa.original_name
       FROM course_content cc
       LEFT JOIN file_assets fa ON fa.id = cc.file_asset_id
       WHERE cc.id = $1
       LIMIT 1`,
      [contentId]
    );

    if (found.rows.length === 0) {
      throw new HttpError(404, 'Content item not found');
    }

    const row = found.rows[0];
    await assertStudentCourseAccess(req.student!.userId, row.course_id, req.platform?.id);

    if (!row.file_asset_id || !row.storage_key) {
      throw new HttpError(404, 'No file attached to this lecture');
    }

    if (wantDownload && !row.allow_download) {
      throw new HttpError(403, 'Downloading this file is disabled by the administrator.', 'DOWNLOAD_DISABLED');
    }

    const url = await generateSignedAssetUrl({
      assetId: row.file_asset_id,
      storageKey: row.storage_key,
      provider: row.storage_provider || 'local',
      mimeType: row.mime_type || 'application/octet-stream',
      originalName: row.original_name || 'resource',
      allowDownload: wantDownload && row.allow_download,
    });

    res.json({ url, allowDownload: row.allow_download });
  } catch (err) {
    next(err);
  }
});

const videoProgressSchema = z.object({
  contentId: z.string().uuid(),
  currentPositionSeconds: z.number().min(0),
  watchedSeconds: z.number().min(0),
  durationSeconds: z.number().min(0).optional(),
});

router.post('/progress/video', async (req, res, next) => {
  try {
    const data = videoProgressSchema.parse(req.body);
    const contentRow = await db.query<{ course_id: string }>(
      'SELECT course_id FROM course_content WHERE id = $1 LIMIT 1',
      [data.contentId]
    );
    if (contentRow.rows.length === 0) {
      throw new HttpError(404, 'Lecture not found');
    }
    await assertStudentCourseAccess(req.student!.userId, contentRow.rows[0].course_id, req.platform?.id);

    const snapshot = await updateVideoWatchProgress({
      userId: req.student!.userId,
      contentId: data.contentId,
      currentPositionSeconds: data.currentPositionSeconds,
      watchedSeconds: data.watchedSeconds,
      durationSeconds: data.durationSeconds,
    });

    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

const completeSchema = z.object({
  contentId: z.string().uuid(),
  completed: z.boolean().optional(),
});

router.post('/progress/complete', async (req, res, next) => {
  try {
    const data = completeSchema.parse(req.body);
    const contentRow = await db.query<{ course_id: string; title: string; content_type: string }>(
      'SELECT course_id, title, content_type FROM course_content WHERE id = $1 LIMIT 1',
      [data.contentId]
    );
    if (contentRow.rows.length === 0) {
      throw new HttpError(404, 'Content item not found');
    }

    await assertStudentCourseAccess(req.student!.userId, contentRow.rows[0].course_id, req.platform?.id);

    const snapshot = await markContentComplete({
      userId: req.student!.userId,
      contentId: data.contentId,
      completed: data.completed,
    });

    if (data.completed !== false) {
      await logActivity({
        actorType: 'student',
        actorUserId: req.student!.userId,
        platformId: req.platform?.id ?? null,
        action: 'CONTENT_COMPLETED',
        entityType: 'course_content',
        entityId: data.contentId,
        metadata: {
          title: contentRow.rows[0].title,
          contentType: contentRow.rows[0].content_type,
          courseCompletion: snapshot.courseProgress.completionPercentage,
        },
        ipAddress: req.ip,
      });
    }

    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

router.get('/progress', async (req, res, next) => {
  try {
    const courses = await getAssignedCourseRows(req.student!.userId, req.platform?.id);
    const courseIds = courses.map((c) => c.id);
    let lectureDetails: Array<{
      courseId: string;
      sectionTitle: string;
      contentTitle: string;
      contentType: string;
      watchedPercentage: number;
      isCompleted: boolean;
      lastWatchedAt: string | null;
    }> = [];

    if (courseIds.length > 0) {
      const lpRes = await db.query<{
        course_id: string;
        section_title: string;
        content_title: string;
        content_type: string;
        watched_percentage: string | null;
        is_completed: boolean | null;
        last_watched_at: string | null;
      }>(
        `SELECT
           cc.course_id,
           cs.title AS section_title,
           cc.title AS content_title,
           cc.content_type,
           lp.watched_percentage::text,
           lp.is_completed,
           lp.last_watched_at
         FROM course_content cc
         JOIN course_sections cs ON cs.id = cc.section_id
         LEFT JOIN lecture_progress lp ON lp.content_id = cc.id AND lp.user_id = $1
         WHERE cc.course_id = ANY($2::uuid[])
         ORDER BY cs.sort_order ASC, cc.sort_order ASC`,
        [req.student!.userId, courseIds]
      );
      lectureDetails = lpRes.rows.map((r) => ({
        courseId: r.course_id,
        sectionTitle: r.section_title,
        contentTitle: r.content_title,
        contentType: r.content_type,
        watchedPercentage: Number(r.watched_percentage || 0),
        isCompleted: Boolean(r.is_completed),
        lastWatchedAt: r.last_watched_at,
      }));
    }

    res.json({ courses, lectureDetails });
  } catch (err) {
    next(err);
  }
});

router.get('/certificates', async (req, res, next) => {
  try {
    const userId = req.student!.userId;
    const certsRes = await db.query<{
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
    }>(
      `SELECT id, certificate_id, user_id, course_id, student_name, student_email,
              course_title, status, issued_at, revoked_at, revoke_reason
       FROM certificates
       WHERE user_id = $1
       ORDER BY issued_at DESC`,
      [userId]
    );

    const certificates = await Promise.all(
      certsRes.rows.map(async (c) => {
        const verificationUrl = buildVerificationUrl(c.certificate_id);
        return {
          id: c.id,
          certificateId: c.certificate_id,
          userId: c.user_id,
          courseId: c.course_id,
          courseTitle: c.course_title,
          studentName: c.student_name,
          studentEmail: c.student_email,
          studentUsername: req.student!.username,
          status: c.status,
          issuedAt: c.issued_at,
          revokedAt: c.revoked_at,
          revokeReason: c.revoke_reason,
          verificationUrl,
          qrCodeDataUrl: await generateQrCodeDataUrl(verificationUrl),
        };
      })
    );

    // Also include courses eligible for certificate generation (100% completed, no cert yet)
    const assigned = await getAssignedCourseRows(userId, req.platform?.id);
    const issuedCourseIds = new Set(certificates.map((c) => c.courseId));
    const eligibleCourses = assigned.filter(
      (c) => c.completionPercentage >= 100 && !issuedCourseIds.has(c.id)
    );

    res.json({ certificates, eligibleCourses });
  } catch (err) {
    next(err);
  }
});

const generateCertSchema = z.object({
  courseId: z.string().uuid(),
  fullName: z.string().trim().min(2, 'Full Name is required').max(150),
  email: z.string().trim().email('Valid email address is required'),
});

router.post('/certificates/generate', async (req, res, next) => {
  try {
    const userId = req.student!.userId;
    const data = generateCertSchema.parse(req.body);

    await assertStudentCourseAccess(userId, data.courseId, req.platform?.id);

    const existing = await db.query<{ id: string }>(
      'SELECT id FROM certificates WHERE user_id = $1 AND course_id = $2 LIMIT 1',
      [userId, data.courseId]
    );
    if (existing.rows.length > 0) {
      throw new HttpError(409, 'A certificate has already been issued for this course.', 'DUPLICATE_CERTIFICATE');
    }

    const progressRes = await db.query<{
      completion_percentage: string;
      is_completed: boolean;
      course_title: string;
    }>(
      `SELECT cp.completion_percentage::text, cp.is_completed, c.title AS course_title
       FROM course_progress cp
       JOIN courses c ON c.id = cp.course_id
       WHERE cp.user_id = $1 AND cp.course_id = $2
       LIMIT 1`,
      [userId, data.courseId]
    );

    if (
      progressRes.rows.length === 0 ||
      Number(progressRes.rows[0].completion_percentage) < 100 ||
      !progressRes.rows[0].is_completed
    ) {
      throw new HttpError(
        400,
        'You must complete 100% of required course content before generating a certificate.',
        'COURSE_NOT_COMPLETED'
      );
    }

    const courseTitle = progressRes.rows[0].course_title;
    const certificateId = generateUnguessableCertificateId();

    const inserted = await db.query<{
      id: string;
      certificate_id: string;
      issued_at: string;
      status: 'valid';
    }>(
      `INSERT INTO certificates (certificate_id, user_id, course_id, student_name, student_email, course_title, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'valid')
       RETURNING id, certificate_id, issued_at, status`,
      [certificateId, userId, data.courseId, data.fullName, data.email, courseTitle]
    );

    const cert = inserted.rows[0];
    const verificationUrl = buildVerificationUrl(cert.certificate_id);
    const qrCodeDataUrl = await generateQrCodeDataUrl(verificationUrl);

    await logActivity({
      actorType: 'student',
      actorUserId: userId,
      platformId: req.platform?.id ?? null,
      action: 'CERTIFICATE_GENERATED',
      entityType: 'certificate',
      entityId: cert.id,
      metadata: { certificateId: cert.certificate_id, courseTitle },
      ipAddress: req.ip,
    });

    res.status(201).json({
      certificate: {
        id: cert.id,
        certificateId: cert.certificate_id,
        userId,
        courseId: data.courseId,
        courseTitle,
        studentName: data.fullName,
        studentEmail: data.email,
        studentUsername: req.student!.username,
        status: cert.status,
        issuedAt: cert.issued_at,
        revokedAt: null,
        revokeReason: null,
        verificationUrl,
        qrCodeDataUrl,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/certificates/:certificateId/pdf', async (req, res, next) => {
  try {
    const certId = String(req.params.certificateId);
    const found = await db.query<{
      certificate_id: string;
      user_id: string;
      student_name: string;
      student_email: string;
      course_title: string;
      status: string;
      issued_at: string;
    }>(
      `SELECT certificate_id, user_id, student_name, student_email, course_title, status, issued_at
       FROM certificates
       WHERE certificate_id = $1 AND user_id = $2
       LIMIT 1`,
      [certId, req.student!.userId]
    );

    if (found.rows.length === 0) {
      throw new HttpError(404, 'Certificate not found');
    }

    const c = found.rows[0];
    if (c.status === 'revoked') {
      throw new HttpError(403, 'This certificate has been revoked and cannot be downloaded.');
    }

    const pdfBuffer = await generateCertificatePdfBuffer({
      certificateId: c.certificate_id,
      studentName: c.student_name,
      studentEmail: c.student_email,
      courseTitle: c.course_title,
      issuedAt: c.issued_at,
      verificationUrl: buildVerificationUrl(c.certificate_id),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="GurukulSetu-${c.certificate_id}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  mobileNumber: z.string().trim().refine(isValidMobile, 'Valid mobile number required'),
  bio: z.string().trim().max(500).optional().nullable(),
});

router.patch('/profile', async (req, res, next) => {
  try {
    const data = profileUpdateSchema.parse(req.body);
    await db.query(
      `UPDATE student_profiles
       SET full_name = $1, mobile_number = $2, bio = $3, updated_at = NOW()
       WHERE user_id = $4`,
      [data.fullName, data.mobileNumber, data.bio ?? null, req.student!.userId]
    );
    res.json({ message: 'Profile updated successfully.' });
  } catch (err) {
    next(err);
  }
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string(),
});

router.post('/change-password', async (req, res, next) => {
  try {
    const data = changePasswordSchema.parse(req.body);
    const pw = validateStrongPassword(data.newPassword);
    if (!pw.valid) {
      throw new HttpError(400, pw.errors[0]);
    }

    const userRes = await db.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [req.student!.userId]
    );
    const validCurrent = await bcrypt.compare(data.currentPassword, userRes.rows[0].password_hash);
    if (!validCurrent) {
      throw new HttpError(400, 'Current password is incorrect.');
    }

    const nextHash = await bcrypt.hash(data.newPassword, 12);
    await db.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      nextHash,
      req.student!.userId,
    ]);

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

export default router;
