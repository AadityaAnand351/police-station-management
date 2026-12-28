const express = require('express');
const A = require('../services/analytics');
const { AuditLog, Case, ProgressReport, SupervisoryInstruction, User } = require('../models');
const { ROLES, TIMELINE_ACTIONS } = require('../models/constants');
const { caseScope, stationScope, subdivisionScope } = require('../middleware/scope');

const router = express.Router();

const CASE_LIST_FIELDS = 'caseRef title category status registrationDate lastActivityAt assignedIO policeStation';

async function openInstructionsFor(user, limit = 10) {
  const myCases = await Case.distinct('_id', caseScope(user));
  return SupervisoryInstruction.find({
    case: { $in: myCases },
    issuedTo: user._id,
    type: { $in: ['INSTRUCTION', 'ACTION_REQUEST'] },
    status: 'OPEN',
  })
    .sort({ dueDate: 1, issuedAt: 1 })
    .limit(limit)
    .populate('issuedBy', 'name rank')
    .populate('case', 'caseRef title')
    .lean();
}

const RECENT_DAYS = 7;
const ACTIVITY_LIMIT = 6;

/**
 * Figures and events shown to every role, for the cases in `filter` (the caller's scope) only.
 * Events are the audit entries already shown on those cases' timelines. Status changes recorded
 * automatically alongside another event are left out so that one action gives one entry.
 */
async function recentWork(filter) {
  const now = new Date();
  const ids = await Case.distinct('_id', filter);
  const [updatedRecently, recentActivity] = await Promise.all([
    Case.countDocuments({ $and: [filter, { lastActivityAt: { $gte: new Date(now - RECENT_DAYS * 86400000) } }] }),
    AuditLog.find({ case: { $in: ids }, action: { $in: TIMELINE_ACTIONS }, 'details.auto': { $ne: true }, at: { $lte: now } })
      .sort({ at: -1, _id: -1 })
      .limit(ACTIVITY_LIMIT)
      .select('action summary userName role at case')
      .populate({ path: 'case', select: 'caseRef policeStation', populate: { path: 'policeStation', select: 'name' } })
      .lean(),
  ]);
  return { asOf: now, recentDays: RECENT_DAYS, updatedRecently, recentActivity };
}

router.get('/', async (req, res) => {
  const user = req.user;
  const filter = caseScope(user);
  const recent = recentWork(filter);
  recent.catch(() => {}); // a failure is reported where it is awaited below

  if (user.role === ROLES.IO) {
    const [ov, instructions, recentCases, activeCases] = await Promise.all([
      A.overview(filter),
      openInstructionsFor(user),
      Case.find(filter).sort({ lastActivityAt: -1 }).limit(6).select(CASE_LIST_FIELDS).lean(),
      Case.find({ ...filter, status: { $nin: ['COMPLETED', 'CLOSED'] } })
        .sort({ registrationDate: 1 })
        .limit(15)
        .select(CASE_LIST_FIELDS)
        .lean(),
    ]);
    return res.json({
      ...(await recent),
      role: user.role,
      totals: ov.totals,
      staleDays: ov.staleDays,
      statusDistribution: ov.statusDistribution,
      pendingInstructions: instructions,
      recentCases,
      activeCases,
    });
  }

  if (user.role === ROLES.SHO) {
    const ids = await Case.distinct('_id', filter);
    const [ov, officers, recentProgress, pendingReviews, unassigned, responded, ioCount] = await Promise.all([
      A.overview(filter),
      A.byOfficer(filter, { policeStation: user.policeStation }),
      ProgressReport.find({ case: { $in: ids } })
        .sort({ submittedAt: -1 })
        .limit(8)
        .populate('submittedBy', 'name rank')
        .populate('case', 'caseRef title')
        .select('reportNumber actionTaken submittedAt reviewStatus case submittedBy')
        .lean(),
      A.pendingReviewList(filter, 10),
      Case.find({ ...filter, assignedIO: null, status: 'PENDING_ASSIGNMENT' })
        .sort({ registrationDate: 1 })
        .limit(8)
        .select(CASE_LIST_FIELDS)
        .lean(),
      SupervisoryInstruction.find({ case: { $in: ids }, status: 'RESPONDED' })
        .sort({ updatedAt: -1 })
        .limit(8)
        .populate('issuedTo', 'name rank')
        .populate('case', 'caseRef title')
        .lean(),
      User.countDocuments({ role: ROLES.IO, policeStation: user.policeStation, isActive: true }),
    ]);
    return res.json({
      ...(await recent),
      role: user.role,
      totals: { ...ov.totals, ios: ioCount },
      staleDays: ov.staleDays,
      statusDistribution: ov.statusDistribution,
      officers: officers.map(({ beltNumber, pisNumber, phone, ...o }) => o), // identifiers belong to the station page
      recentProgress,
      pendingActions: { pendingReviews, unassigned, respondedInstructions: responded },
    });
  }

  // ACP and DCP: read-only supervisory overview.
  const [ov, stations, trend] = await Promise.all([
    A.overview(filter),
    A.byStation(filter, stationScope(user)),
    A.trend(filter, 6),
  ]);
  const payload = {
    ...(await recent),
    role: user.role,
    totals: { ...ov.totals, stations: stations.length },
    staleDays: ov.staleDays,
    statusDistribution: ov.statusDistribution,
    categoryDistribution: ov.categoryDistribution,
    stations,
    trend,
  };
  if (user.role === ROLES.DCP) {
    payload.subdivisions = await A.bySubdivision(filter, subdivisionScope(user));
    payload.totals.subdivisions = payload.subdivisions.length;
  }
  res.json(payload);
});

module.exports = router;
module.exports.openInstructionsFor = openInstructionsFor;
