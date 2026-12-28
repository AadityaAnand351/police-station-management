/**
 * Organisational scope enforcement.
 *
 * Every data query is constrained by the caller's position in the hierarchy:
 *   IO  -> cases assigned to them (within their own police station)
 *   SHO -> their police station
 *   ACP -> their subdivision
 *   DCP -> their district
 *
 * Scope filters are always ANDed with any user-supplied filter, so changing a URL or API
 * parameter can only narrow results, never widen them. Explicit drill-down requests for an
 * out-of-scope station/subdivision are rejected with 403.
 */
const { ROLES } = require('../models/constants');
const { Case, PoliceStation, Subdivision } = require('../models');
const { forbidden, notFound, isId, toId, qid } = require('../utils/http');
const { audit } = require('../utils/audit');

function caseScope(user) {
  switch (user.role) {
    case ROLES.IO:
      return { assignedIO: user._id, policeStation: user.policeStation };
    case ROLES.SHO:
      return { policeStation: user.policeStation };
    case ROLES.ACP:
      return { subdivision: user.subdivision };
    case ROLES.DCP:
      return { district: user.district };
    default:
      return { _id: null }; // matches nothing
  }
}

function stationScope(user) {
  switch (user.role) {
    case ROLES.IO:
    case ROLES.SHO:
      return { _id: user.policeStation };
    case ROLES.ACP:
      return { subdivision: user.subdivision };
    case ROLES.DCP:
      return { district: user.district };
    default:
      return { _id: null };
  }
}

function subdivisionScope(user) {
  if (user.role === ROLES.DCP) return { district: user.district };
  return { _id: user.subdivision };
}

async function assertStationAccess(req, stationId) {
  if (!isId(String(stationId))) throw notFound('Police station not found');
  const station = await PoliceStation.findById(stationId).populate('subdivision', 'name code');
  if (!station) throw notFound('Police station not found');
  const allowed = await PoliceStation.exists({ $and: [{ _id: station._id }, stationScope(req.user)] });
  if (!allowed) {
    await audit(req, 'ACCESS_DENIED', { summary: `Out-of-scope station access: ${station.name}` });
    throw forbidden('This police station is outside your jurisdiction');
  }
  return station;
}

async function assertSubdivisionAccess(req, subId) {
  if (!isId(String(subId))) throw notFound('Subdivision not found');
  const sub = await Subdivision.findById(subId).populate('district', 'name code');
  if (!sub) throw notFound('Subdivision not found');
  if (![ROLES.ACP, ROLES.DCP].includes(req.user.role)) {
    throw forbidden('Subdivision views are available to ACP and DCP only');
  }
  const allowed = await Subdivision.exists({ $and: [{ _id: sub._id }, subdivisionScope(req.user)] });
  if (!allowed) {
    await audit(req, 'ACCESS_DENIED', { summary: `Out-of-scope subdivision access: ${sub.name}` });
    throw forbidden('This subdivision is outside your jurisdiction');
  }
  return sub;
}

/**
 * Builds the base case filter for list/analytics endpoints: caller scope plus optional
 * ?subdivision= / ?station= narrowing, each validated against the caller's jurisdiction.
 */
async function scopedCaseFilter(req) {
  const and = [caseScope(req.user)];
  const subdivision = qid(req, 'subdivision');
  const station = qid(req, 'station');
  if (subdivision) {
    if ([ROLES.IO, ROLES.SHO].includes(req.user.role)) {
      if (String(subdivision) !== String(req.user.subdivision)) throw forbidden('Outside your jurisdiction');
    } else {
      await assertSubdivisionAccess(req, subdivision);
    }
    and.push({ subdivision });
  }
  if (station) {
    await assertStationAccess(req, station);
    and.push({ policeStation: station });
  }
  return { $and: and };
}

/**
 * Loads :caseId within the caller's scope into req.caseDoc. A case outside scope responds 404
 * (indistinguishable from a non-existent case) and is recorded in the audit log.
 */
async function loadCase(req, res, next) {
  const id = req.params.caseId;
  if (!isId(id)) return next(notFound('Case not found'));
  const caseDoc = await Case.findOne({ $and: [{ _id: toId(id) }, caseScope(req.user)] });
  if (!caseDoc) {
    const exists = await Case.exists({ _id: toId(id) });
    if (exists) {
      await audit(req, 'ACCESS_DENIED', {
        entityType: 'Case',
        entityId: toId(id),
        summary: `Out-of-scope case access attempt by ${req.user.role}`,
      });
    }
    return next(notFound('Case not found or not within your jurisdiction'));
  }
  req.caseDoc = caseDoc;
  next();
}

/** For IO write actions: the IO must be the currently assigned officer on the case. */
function requireAssignedIO(req, res, next) {
  if (req.user.role !== ROLES.IO) return next(forbidden());
  if (!req.caseDoc.assignedIO || String(req.caseDoc.assignedIO) !== String(req.user._id)) {
    return next(forbidden('Only the assigned Investigating Officer may perform this action'));
  }
  next();
}

module.exports = {
  caseScope,
  stationScope,
  subdivisionScope,
  assertStationAccess,
  assertSubdivisionAccess,
  scopedCaseFilter,
  loadCase,
  requireAssignedIO,
};
