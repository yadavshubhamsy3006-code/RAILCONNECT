import { execute } from '../config/database.js';
import { logger } from '../utils/logger.js';

export async function recordAuditLog(params: {
  actorUserId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: string;
  ipAddress?: string;
}): Promise<void> {
  try {
    await execute(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        params.actorUserId ?? null,
        params.action,
        params.entityType,
        params.entityId != null ? String(params.entityId) : null,
        params.details ?? null,
        params.ipAddress ?? null,
      ]
    );
  } catch (err) {
    logger.warn('Failed to write audit log', {
      action: params.action,
      message: err instanceof Error ? err.message : String(err),
    });
  }
}
