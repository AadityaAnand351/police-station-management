/**
 * Analytics computed from live MongoDB records with aggregation pipelines.
 * Every function receives a case filter that already includes the caller's scope.
 */
const env = require('../config/env');
const { Case, PoliceStation, Subdivision, User, ProgressReport, SupervisoryInstruction } = require('../models');
const { ACTIVE_STATUSES, CLOSED_STATUSES, CASE_STATUS, ROLES, CASE_STATUSES } = require('../models/constants');

const DAY = 86400000;
const staleCutoff = (days = env.STALE_DAYS) => new Date(Date.now() - days * DAY);

// Aggregation expressions reused across pipelines.
const isActiveExpr = { $in: ['$status', ACTIVE_STATUSES] };
const isClosedExpr = { $in: ['$status', CLOSED_STATUSES] };
const isStaleExpr = (cutoff) => ({
  $and: [
    { $in: ['$status', ACTIVE_STATUSES.filter((s) => s !== CASE_STATUS.PENDING_ASSIGNMENT)] },
    { $lt: [{ $ifNull: ['$lastProgressAt', { $ifNull: ['$assignedAt', '$registrationDate'] }] }, cutoff] },
  ],
});
// Combine the scoped filter with extra conditions without ever overwriting scope keys.
const and = (filter, extra) => ({ $and: [filter, extra] });
const countIf = (expr) => ({ $sum: { $cond: [expr, 1, 0] } });

const caseCounters = (cutoff) => ({
  total: { $sum: 1 },
  active: countIf(isActiveExpr),
  completed: countIf(isClosedExpr),
  pendingAssignment: countIf({ $eq: ['$status', CASE_STATUS.PENDING_ASSIGNMENT] }),
  underInvestigation: countIf({ $in: ['$status', [CASE_STATUS.ASSIGNED, CASE_STATUS.UNDER_INVESTIGATION]] }),
  awaitingReview: countIf({ $eq: ['$status', CASE_STATUS.AWAITING_REVIEW] }),
  actionRequired: countIf({ $eq: ['$status', CASE_STATUS.ACTION_REQUIRED] }),
  stale: countIf(isStaleExpr(cutoff)),
  critical: countIf({ $and: [isActiveExpr, { $in: ['$priority', ['HIGH', 'CRITICAL']] }] }),
});

const emptyCounters = () => ({
  total: 0, active: 0, completed: 0, pendingAssignment: 0, underInvestigation: 0,
  awaitingReview: 0, actionRequired: 0, stale: 0, critical: 0, pendingReviews: 0,
});

/** Pending (un-reviewed) progress reports for cases matching the filter, grouped by `groupBy`. */
async function pendingReviewCounts(filter, groupBy) {
  const ids = await Case.distinct('_id', filter);
  if (!ids.length) return groupBy ? new Map() : 0;
  if (!groupBy) return ProgressReport.countDocuments({ case: { $in: ids }, reviewStatus: 'PENDING' });
  const rows = await ProgressReport.aggregate([
    { $match: { case: { $in: ids }, reviewStatus: 'PENDING' } },
    { $lookup: { from: 'cases', localField: 'case', foreignField: '_id', as: 'c', pipeline: [{ $project: { [groupBy]: 1 } }] } },
    { $unwind: '$c' },
    { $group: { _id: `$c.${groupBy}`, n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

async function overview(filter) {
  const cutoff = staleCutoff();
  const [counts] = await Case.aggregate([{ $match: filter }, { $group: { _id: null, ...caseCounters(cutoff) } }]);
  const [byStatus, byCategory, byPriority, pendingReviews, ids] = await Promise.all([
    Case.aggregate([{ $match: filter }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Case.aggregate([{ $match: filter }, { $group: { _id: '$category', count: { $sum: 1 }, active: countIf(isActiveExpr) } }, { $sort: { count: -1 } }]),
    Case.aggregate([{ $match: filter }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    pendingReviewCounts(filter),
    Case.distinct('_id', filter),
  ]);
  const openInstructions = await SupervisoryInstruction.countDocuments({
    case: { $in: ids },
    type: { $in: ['INSTRUCTION', 'ACTION_REQUEST'] },
    status: 'OPEN',
  });
  const statusMap = new Map(byStatus.map((s) => [s._id, s.count]));
  return {
    totals: { ...emptyCounters(), ...(counts || {}), _id: undefined, pendingReviews, openInstructions },
    statusDistribution: CASE_STATUSES.map((s) => ({ status: s, count: statusMap.get(s) || 0 })),
    categoryDistribution: byCategory.map((c) => ({ category: c._id, count: c.count, active: c.active })),
    priorityDistribution: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((p) => ({
      priority: p,
      count: (byPriority.find((x) => x._id === p) || {}).count || 0,
    })),
    staleDays: env.STALE_DAYS,
  };
}

/** Monthly registrations and completions for the last `months` months. */
async function trend(filter, months = 12) {
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  start.setMonth(start.getMonth() - (months - 1));
  const fmt = (field) => ({ $dateToString: { format: '%Y-%m', date: field } });
  const [registered, completed] = await Promise.all([
    Case.aggregate([
      { $match: and(filter, { registrationDate: { $gte: start } }) },
      { $group: { _id: fmt('$registrationDate'), n: { $sum: 1 } } },
    ]),
    Case.aggregate([
      { $match: and(filter, { completedAt: { $gte: start } }) },
      { $group: { _id: fmt('$completedAt'), n: { $sum: 1 } } },
    ]),
  ]);
  const reg = new Map(registered.map((r) => [r._id, r.n]));
  const comp = new Map(completed.map((r) => [r._id, r.n]));
  const out = [];
  const d = new Date(start);
  for (let i = 0; i < months; i++) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    out.push({
      month: key,
      label: d.toLocaleString('en-GB', { month: 'short', year: '2-digit' }),
      registered: reg.get(key) || 0,
      completed: comp.get(key) || 0,
    });
    d.setMonth(d.getMonth() + 1);
  }
  return out;
}

/** Per-station statistics, including stations with no matching cases. */
async function byStation(filter, stationFilter) {
  const cutoff = staleCutoff();
  const stations = await PoliceStation.find(stationFilter).populate('subdivision', 'name code').sort({ code: 1 }).lean();
  const [rows, pending, ioCounts, shos] = await Promise.all([
    Case.aggregate([{ $match: filter }, { $group: { _id: '$policeStation', ...caseCounters(cutoff) } }]),
    pendingReviewCounts(filter, 'policeStation'),
    User.aggregate([
      { $match: { role: ROLES.IO, isActive: true, policeStation: { $in: stations.map((s) => s._id) } } },
      { $group: { _id: '$policeStation', n: { $sum: 1 } } },
    ]),
    User.find({ role: ROLES.SHO, policeStation: { $in: stations.map((s) => s._id) } }).select('name rank policeStation').lean(),
  ]);
  const map = new Map(rows.map((r) => [String(r._id), r]));
  const ios = new Map(ioCounts.map((r) => [String(r._id), r.n]));
  return stations.map((s) => {
    const r = map.get(String(s._id)) || {};
    const sho = shos.find((u) => String(u.policeStation) === String(s._id));
    return {
      stationId: s._id,
      name: s.name,
      code: s.code,
      subdivision: s.subdivision,
      sho: sho ? `${sho.rank} ${sho.name}` : null,
      ...emptyCounters(),
      ...r,
      _id: undefined,
      pendingReviews: pending.get(String(s._id)) || 0,
      ios: ios.get(String(s._id)) || 0,
    };
  });
}

/** Per-subdivision statistics. */
async function bySubdivision(filter, subFilter) {
  const cutoff = staleCutoff();
  const subs = await Subdivision.find(subFilter).sort({ code: 1 }).lean();
  const [rows, pending, stationCounts] = await Promise.all([
    Case.aggregate([{ $match: filter }, { $group: { _id: '$subdivision', ...caseCounters(cutoff) } }]),
    pendingReviewCounts(filter, 'subdivision'),
    PoliceStation.aggregate([
      { $match: { subdivision: { $in: subs.map((s) => s._id) } } },
      { $group: { _id: '$subdivision', n: { $sum: 1 } } },
    ]),
  ]);
  const map = new Map(rows.map((r) => [String(r._id), r]));
  const sc = new Map(stationCounts.map((r) => [String(r._id), r.n]));
  return subs.map((s) => ({
    subdivisionId: s._id,
    name: s.name,
    code: s.code,
    ...emptyCounters(),
    ...(map.get(String(s._id)) || {}),
    _id: undefined,
    pendingReviews: pending.get(String(s._id)) || 0,
    stations: sc.get(String(s._id)) || 0,
  }));
}

/** Officer-wise workload. `officerFilter` selects the IOs to include (with zero rows kept). */
async function byOfficer(filter, officerFilter) {
  const cutoff = staleCutoff();
  const officers = await User.find({ role: ROLES.IO, isActive: true, ...officerFilter })
    .populate('policeStation', 'name code')
    .sort({ name: 1 })
    .lean();
  const ids = officers.map((o) => o._id);
  const [rows, pending] = await Promise.all([
    Case.aggregate([
      { $match: and(filter, { assignedIO: { $in: ids } }) },
      {
        $group: {
          _id: '$assignedIO',
          ...caseCounters(cutoff),
          openDays: {
            $avg: { $cond: [isActiveExpr, { $divide: [{ $subtract: ['$$NOW', '$registrationDate'] }, DAY] }, null] },
          },
        },
      },
    ]),
    pendingReviewCounts(and(filter, { assignedIO: { $in: ids } }), 'assignedIO'),
  ]);
  const map = new Map(rows.map((r) => [String(r._id), r]));
  return officers.map((o) => {
    const r = map.get(String(o._id)) || {};
    return {
      officerId: o._id,
      name: o.name,
      rank: o.rank,
      role: o.role,
      badgeNumber: o.badgeNumber,
      beltNumber: o.beltNumber,
      pisNumber: o.pisNumber,
      phone: o.phone,
      station: o.policeStation,
      ...emptyCounters(),
      ...r,
      _id: undefined,
      avgOpenDays: r.openDays ? Math.round(r.openDays) : 0,
      openDays: undefined,
      pendingReviews: pending.get(String(o._id)) || 0,
    };
  });
}

/** Investigation duration: completion time for closed cases, and age of open cases. */
async function duration(filter) {
  const daysBetween = (a, b) => ({ $divide: [{ $subtract: [a, b] }, DAY] });
  const [byCategory, overall, ages] = await Promise.all([
    Case.aggregate([
      { $match: and(filter, { status: { $in: CLOSED_STATUSES }, completedAt: { $ne: null } }) },
      { $group: { _id: '$category', avgDays: { $avg: daysBetween('$completedAt', '$registrationDate') }, completed: { $sum: 1 } } },
      { $sort: { avgDays: -1 } },
    ]),
    Case.aggregate([
      { $match: and(filter, { status: { $in: CLOSED_STATUSES }, completedAt: { $ne: null } }) },
      {
        $group: {
          _id: null,
          avgDays: { $avg: daysBetween('$completedAt', '$registrationDate') },
          minDays: { $min: daysBetween('$completedAt', '$registrationDate') },
          maxDays: { $max: daysBetween('$completedAt', '$registrationDate') },
          n: { $sum: 1 },
        },
      },
    ]),
    Case.aggregate([
      { $match: and(filter, { status: { $in: ACTIVE_STATUSES } }) },
      {
        $bucket: {
          groupBy: daysBetween('$$NOW', '$registrationDate'),
          boundaries: [0, 30, 60, 90, 180, 100000],
          default: 'other',
          output: { count: { $sum: 1 } },
        },
      },
    ]),
  ]);
  const labels = { 0: '0–30 days', 30: '31–60 days', 60: '61–90 days', 90: '91–180 days', 180: 'Over 180 days' };
  const ageMap = new Map(ages.map((a) => [a._id, a.count]));
  const o = overall[0];
  return {
    averageCompletionDays: o ? Math.round(o.avgDays) : null,
    fastestDays: o ? Math.round(o.minDays) : null,
    slowestDays: o ? Math.round(o.maxDays) : null,
    completedCount: o ? o.n : 0,
    byCategory: byCategory.map((c) => ({ category: c._id, avgDays: Math.round(c.avgDays), completed: c.completed })),
    openCaseAge: [0, 30, 60, 90, 180].map((b) => ({ bucket: labels[b], count: ageMap.get(b) || 0 })),
  };
}

/** Active, assigned cases with no progress report within `days`. */
async function staleCases(filter, days = env.STALE_DAYS, limit = 50) {
  const cutoff = staleCutoff(days);
  const items = await Case.aggregate([
    { $match: filter },
    { $match: { $expr: isStaleExpr(cutoff) } },
    { $addFields: { lastUpdate: { $ifNull: ['$lastProgressAt', { $ifNull: ['$assignedAt', '$registrationDate'] }] } } },
    { $addFields: { daysSinceUpdate: { $floor: { $divide: [{ $subtract: ['$$NOW', '$lastUpdate'] }, DAY] } } } },
    { $sort: { daysSinceUpdate: -1 } },
    { $limit: limit },
    { $lookup: { from: 'users', localField: 'assignedIO', foreignField: '_id', as: 'io', pipeline: [{ $project: { name: 1, rank: 1 } }] } },
    { $lookup: { from: 'policestations', localField: 'policeStation', foreignField: '_id', as: 'ps', pipeline: [{ $project: { name: 1, code: 1 } }] } },
    {
      $project: {
        caseRef: 1, title: 1, status: 1, priority: 1, category: 1, lastUpdate: 1, daysSinceUpdate: 1,
        assignedIO: { $first: '$io' }, policeStation: { $first: '$ps' },
      },
    },
  ]);
  return { days, items };
}

/** Pending progress reports awaiting SHO review, oldest first. */
async function pendingReviewList(filter, limit = 50) {
  const ids = await Case.distinct('_id', filter);
  const items = await ProgressReport.find({ case: { $in: ids }, reviewStatus: 'PENDING' })
    .sort({ submittedAt: 1 })
    .limit(limit)
    .populate('submittedBy', 'name rank')
    .populate({ path: 'case', select: 'caseRef title priority status policeStation', populate: { path: 'policeStation', select: 'name code' } })
    .select('reportNumber actionTaken submittedAt case submittedBy')
    .lean();
  return items.map((r) => ({ ...r, daysPending: Math.floor((Date.now() - new Date(r.submittedAt)) / DAY) }));
}

module.exports = { overview, trend, byStation, bySubdivision, byOfficer, duration, staleCases, pendingReviewList };
