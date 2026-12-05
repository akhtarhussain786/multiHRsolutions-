import { AuditLog } from '../models/AuditLog.js';

export async function recordAudit({
  companyId = null,
  user = null,
  action,
  entityType,
  entityId = '',
  summary,
  metadata = {},
  req = null,
}) {
  try {
    await AuditLog.create({
      companyId,
      actorId: user?._id || user?.id || null,
      actorUsername: user?.username || 'system',
      actorRole: user?.role || 'system',
      action,
      entityType,
      entityId: entityId ? String(entityId) : '',
      summary,
      metadata,
      ipAddress: req?.ip || req?.headers?.['x-forwarded-for'] || '',
    });
  } catch (err) {
    console.error('[AuditLog] Failed to write audit entry:', err.message);
  }
}
