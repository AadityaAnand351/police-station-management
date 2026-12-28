const { AuditLog } = require('../models');

/**
 * Records an action in the audit log. Case-related entries double as the case timeline.
 * Never throws: an audit-write failure is logged but does not break the request.
 */
async function audit(req, action, { entityType, entityId, caseDoc, summary, details, at } = {}) {
  try {
    const u = req && req.user;
    await AuditLog.create({
      user: u ? u._id : undefined,
      userName: u ? u.name : undefined,
      role: u ? u.role : undefined,
      action,
      entityType,
      entityId,
      case: caseDoc ? caseDoc._id : undefined,
      policeStation: caseDoc ? caseDoc.policeStation : u ? u.policeStation : undefined,
      summary,
      details,
      ip: req ? req.ip : undefined,
      at: at || new Date(),
    });
  } catch (err) {
    console.error('[audit] failed to write audit log:', err.message);
  }
}

module.exports = { audit };
