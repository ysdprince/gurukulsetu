import { db } from '../db/index.js';

export async function logActivity(params: {
  actorType: 'student' | 'admin' | 'system';
  actorUserId?: string | null;
  actorAdminId?: string | null;
  platformId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    await db.query(
      `INSERT INTO activity_logs (
         actor_type, actor_user_id, actor_admin_id, platform_id,
         action, entity_type, entity_id, metadata, ip_address
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
      [
        params.actorType,
        params.actorUserId ?? null,
        params.actorAdminId ?? null,
        params.platformId ?? null,
        params.action,
        params.entityType ?? null,
        params.entityId ?? null,
        JSON.stringify(params.metadata ?? {}),
        params.ipAddress ?? null,
      ]
    );
  } catch (err) {
    console.error('Failed to record activity log:', err);
  }
}
