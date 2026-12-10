import { DbClient, withTransaction } from '../db/index.js';

export interface ProgressSnapshot {
  lectureProgress: {
    contentId: string;
    watchedSeconds: number;
    lastPositionSeconds: number;
    watchedPercentage: number;
    isCompleted: boolean;
    completedAt: string | null;
  };
  sectionProgress: {
    sectionId: string;
    completedItems: number;
    totalRequiredItems: number;
    completionPercentage: number;
  };
  courseProgress: {
    courseId: string;
    completedItems: number;
    totalRequiredItems: number;
    completionPercentage: number;
    isCompleted: boolean;
  };
}

export async function recalculateSectionAndCourseProgress(
  client: DbClient,
  userId: string,
  courseId: string,
  sectionId: string
): Promise<{
  sectionProgress: ProgressSnapshot['sectionProgress'];
  courseProgress: ProgressSnapshot['courseProgress'];
}> {
  const secStats = await client.query<{ total_req: string; completed_req: string }>(
    `SELECT
       COUNT(*) FILTER (WHERE cc.is_required = TRUE)::text AS total_req,
       COUNT(*) FILTER (WHERE cc.is_required = TRUE AND COALESCE(lp.is_completed, FALSE) = TRUE)::text AS completed_req
     FROM course_content cc
     LEFT JOIN lecture_progress lp
       ON lp.content_id = cc.id AND lp.user_id = $1
     WHERE cc.section_id = $2`,
    [userId, sectionId]
  );

  const secTotal = Number(secStats.rows[0]?.total_req || 0);
  const secCompleted = Number(secStats.rows[0]?.completed_req || 0);
  const secPct = secTotal > 0 ? Math.round((secCompleted / secTotal) * 10000) / 100 : 0;

  await client.query(
    `INSERT INTO section_progress (user_id, course_id, section_id, completed_items, total_required_items, completion_percentage, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (user_id, section_id)
     DO UPDATE SET
       completed_items = EXCLUDED.completed_items,
       total_required_items = EXCLUDED.total_required_items,
       completion_percentage = EXCLUDED.completion_percentage,
       updated_at = NOW()`,
    [userId, courseId, sectionId, secCompleted, secTotal, secPct]
  );

  const courseStats = await client.query<{ total_req: string; completed_req: string }>(
    `SELECT
       COUNT(*) FILTER (WHERE cc.is_required = TRUE)::text AS total_req,
       COUNT(*) FILTER (WHERE cc.is_required = TRUE AND COALESCE(lp.is_completed, FALSE) = TRUE)::text AS completed_req
     FROM course_content cc
     LEFT JOIN lecture_progress lp
       ON lp.content_id = cc.id AND lp.user_id = $1
     WHERE cc.course_id = $2`,
    [userId, courseId]
  );

  const courseTotal = Number(courseStats.rows[0]?.total_req || 0);
  const courseCompleted = Number(courseStats.rows[0]?.completed_req || 0);
  const coursePct = courseTotal > 0 ? Math.round((courseCompleted / courseTotal) * 10000) / 100 : 0;
  const isCourseCompleted = courseTotal > 0 && courseCompleted >= courseTotal;

  await client.query(
    `INSERT INTO course_progress (
       user_id, course_id, completed_items, total_required_items,
       completion_percentage, is_completed, completed_at, last_accessed_at, updated_at
     )
     VALUES (
       $1, $2, $3, $4, $5, $6,
       CASE WHEN $6 THEN NOW() ELSE NULL END,
       NOW(), NOW()
     )
     ON CONFLICT (user_id, course_id)
     DO UPDATE SET
       completed_items = EXCLUDED.completed_items,
       total_required_items = EXCLUDED.total_required_items,
       completion_percentage = EXCLUDED.completion_percentage,
       is_completed = EXCLUDED.is_completed,
       completed_at = CASE
         WHEN EXCLUDED.is_completed AND course_progress.completed_at IS NULL THEN NOW()
         WHEN NOT EXCLUDED.is_completed THEN NULL
         ELSE course_progress.completed_at
       END,
       last_accessed_at = NOW(),
       updated_at = NOW()`,
    [userId, courseId, courseCompleted, courseTotal, coursePct, isCourseCompleted]
  );

  return {
    sectionProgress: {
      sectionId,
      completedItems: secCompleted,
      totalRequiredItems: secTotal,
      completionPercentage: secPct,
    },
    courseProgress: {
      courseId,
      completedItems: courseCompleted,
      totalRequiredItems: courseTotal,
      completionPercentage: coursePct,
      isCompleted: isCourseCompleted,
    },
  };
}

export async function updateVideoWatchProgress(params: {
  userId: string;
  contentId: string;
  currentPositionSeconds: number;
  watchedSeconds: number;
  durationSeconds?: number;
}): Promise<ProgressSnapshot> {
  return withTransaction(async (client) => {
    const contentRes = await client.query<{
      id: string;
      course_id: string;
      section_id: string;
      duration_seconds: number;
      require_full_watch: boolean;
      content_type: string;
    }>(
      `SELECT id, course_id, section_id, duration_seconds, require_full_watch, content_type
       FROM course_content WHERE id = $1`,
      [params.contentId]
    );
    if (contentRes.rows.length === 0) {
      throw new Error('Content item not found');
    }
    const item = contentRes.rows[0];
    const effectiveDuration = Math.max(
      1,
      item.duration_seconds > 0 ? item.duration_seconds : Math.round(params.durationSeconds || 0)
    );

    if (item.duration_seconds <= 0 && params.durationSeconds && params.durationSeconds > 0) {
      await client.query('UPDATE course_content SET duration_seconds = $1 WHERE id = $2', [
        Math.round(params.durationSeconds),
        item.id,
      ]);
    }

    const existingRes = await client.query<{
      watched_seconds: number;
      watched_percentage: string;
      is_completed: boolean;
      completed_at: string | null;
    }>('SELECT watched_seconds, watched_percentage, is_completed, completed_at FROM lecture_progress WHERE user_id = $1 AND content_id = $2', [
      params.userId,
      params.contentId,
    ]);

    const prevWatched = existingRes.rows[0]?.watched_seconds || 0;
    const newWatched = Math.min(effectiveDuration, Math.max(prevWatched, Math.round(params.watchedSeconds)));
    const newPos = Math.min(effectiveDuration, Math.max(0, Math.round(params.currentPositionSeconds)));
    const newPct = Math.min(100, Math.round((newWatched / effectiveDuration) * 10000) / 100);

    // Auto-complete video if watched >= 95% (or within 3s of end)
    const reachedEnd = newPct >= 95 || (effectiveDuration > 3 && newWatched >= effectiveDuration - 3);
    const prevCompleted = existingRes.rows[0]?.is_completed ?? false;
    const isCompleted = prevCompleted || reachedEnd;

    const upserted = await client.query<{
      watched_seconds: number;
      last_position_seconds: number;
      watched_percentage: string;
      is_completed: boolean;
      completed_at: string | null;
    }>(
      `INSERT INTO lecture_progress (
         user_id, course_id, section_id, content_id,
         watched_seconds, last_position_seconds, watched_percentage,
         is_completed, completed_at, last_watched_at, updated_at
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8,
         CASE WHEN $8 THEN NOW() ELSE NULL END,
         NOW(), NOW()
       )
       ON CONFLICT (user_id, content_id)
       DO UPDATE SET
         watched_seconds = GREATEST(lecture_progress.watched_seconds, EXCLUDED.watched_seconds),
         last_position_seconds = EXCLUDED.last_position_seconds,
         watched_percentage = GREATEST(lecture_progress.watched_percentage, EXCLUDED.watched_percentage),
         is_completed = lecture_progress.is_completed OR EXCLUDED.is_completed,
         completed_at = COALESCE(lecture_progress.completed_at, EXCLUDED.completed_at),
         last_watched_at = NOW(),
         updated_at = NOW()
       RETURNING watched_seconds, last_position_seconds, watched_percentage, is_completed, completed_at`,
      [params.userId, item.course_id, item.section_id, item.id, newWatched, newPos, newPct, isCompleted]
    );

    const { sectionProgress, courseProgress } = await recalculateSectionAndCourseProgress(
      client,
      params.userId,
      item.course_id,
      item.section_id
    );

    const row = upserted.rows[0];
    return {
      lectureProgress: {
        contentId: item.id,
        watchedSeconds: row.watched_seconds,
        lastPositionSeconds: row.last_position_seconds,
        watchedPercentage: Number(row.watched_percentage),
        isCompleted: row.is_completed,
        completedAt: row.completed_at,
      },
      sectionProgress,
      courseProgress,
    };
  });
}

export async function markContentComplete(params: {
  userId: string;
  contentId: string;
  completed?: boolean;
}): Promise<ProgressSnapshot> {
  const shouldComplete = params.completed !== false;

  return withTransaction(async (client) => {
    const contentRes = await client.query<{
      id: string;
      course_id: string;
      section_id: string;
      content_type: string;
      duration_seconds: number;
      require_full_watch: boolean;
    }>(
      `SELECT id, course_id, section_id, content_type, duration_seconds, require_full_watch
       FROM course_content WHERE id = $1`,
      [params.contentId]
    );

    if (contentRes.rows.length === 0) {
      throw new Error('Content item not found');
    }

    const item = contentRes.rows[0];
    const existingRes = await client.query<{
      watched_seconds: number;
      last_position_seconds: number;
      watched_percentage: string;
      is_completed: boolean;
    }>(
      'SELECT watched_seconds, last_position_seconds, watched_percentage, is_completed FROM lecture_progress WHERE user_id = $1 AND content_id = $2',
      [params.userId, params.contentId]
    );

    if (shouldComplete && item.content_type === 'video' && item.require_full_watch) {
      const currentPct = Number(existingRes.rows[0]?.watched_percentage || 0);
      if (currentPct < 95) {
        const err = new Error('This video must be watched completely before marking it as complete.');
        (err as Error & { status?: number }).status = 400;
        throw err;
      }
    }

    const watchedSecs = shouldComplete
      ? Math.max(existingRes.rows[0]?.watched_seconds || 0, item.duration_seconds || 0)
      : existingRes.rows[0]?.watched_seconds || 0;
    const watchedPct = shouldComplete ? 100 : Number(existingRes.rows[0]?.watched_percentage || 0);

    const upserted = await client.query<{
      watched_seconds: number;
      last_position_seconds: number;
      watched_percentage: string;
      is_completed: boolean;
      completed_at: string | null;
    }>(
      `INSERT INTO lecture_progress (
         user_id, course_id, section_id, content_id,
         watched_seconds, last_position_seconds, watched_percentage,
         is_completed, completed_at, last_watched_at, updated_at
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8,
         CASE WHEN $8 THEN NOW() ELSE NULL END,
         NOW(), NOW()
       )
       ON CONFLICT (user_id, content_id)
       DO UPDATE SET
         watched_seconds = GREATEST(lecture_progress.watched_seconds, EXCLUDED.watched_seconds),
         watched_percentage = CASE WHEN $8 THEN 100 ELSE lecture_progress.watched_percentage END,
         is_completed = $8,
         completed_at = CASE
           WHEN $8 THEN COALESCE(lecture_progress.completed_at, NOW())
           ELSE NULL
         END,
         updated_at = NOW()
       RETURNING watched_seconds, last_position_seconds, watched_percentage, is_completed, completed_at`,
      [
        params.userId,
        item.course_id,
        item.section_id,
        item.id,
        watchedSecs,
        existingRes.rows[0]?.last_position_seconds || 0,
        watchedPct,
        shouldComplete,
      ]
    );

    const { sectionProgress, courseProgress } = await recalculateSectionAndCourseProgress(
      client,
      params.userId,
      item.course_id,
      item.section_id
    );

    const row = upserted.rows[0];
    return {
      lectureProgress: {
        contentId: item.id,
        watchedSeconds: row.watched_seconds,
        lastPositionSeconds: row.last_position_seconds,
        watchedPercentage: Number(row.watched_percentage),
        isCompleted: row.is_completed,
        completedAt: row.completed_at,
      },
      sectionProgress,
      courseProgress,
    };
  });
}
