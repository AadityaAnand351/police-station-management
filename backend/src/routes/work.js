/** Cross-case work queues: officers list, instructions, assignment history, notifications. */
const express = require('express');
const { Case, User, SupervisoryInstruction, CaseAssignment, ProgressReport } = require('../models');
const { ROLES, ACTIVE_STATUSES } = require('../models/constants');
const { requireRole } = require('../middleware/auth');
const { caseScope, assertStationAccess } = require('../middleware/scope');
const { qs, qid, badRequest } = require('../utils/http');
const { OFFICER_FIELDS } = require('../utils/officerIds');

const router = express.Router();

/** Officers visible to the caller. SHO: IOs of own station (with current workload). */
router.get('/officers', requireRole(ROLES.SHO, ROLES.ACP, ROLES.DCP), async (req, res) => {
  const filter = { role: ROLES.IO, isActive: true };
  if (req.user.role === ROLES.SHO) filter.policeStation = req.user.policeStation;
  else {
    const station = qid(req, 'station');
    if (station) {
      await assertStationAccess(req, station);
      filter.policeStation = station;
    } else if (req.user.role === ROLES.ACP) filter.subdivision = req.user.subdivision;
    else filter.district = req.user.district;
  }
  const officers = await User.find(filter)
    .select(`${OFFICER_FIELDS} email policeStation`)
    .populate('policeStation', 'name code')
    .sort({ name: 1 })
    .lean();
  const load = await Case.aggregate([
    { $match: { assignedIO: { $in: officers.map((o) => o._id) }, status: { $in: ACTIVE_STATUSES } } },
    { $group: { _id: '$assignedIO', n: { $sum: 1 } } },
  ]);
  const m = new Map(load.map((l) => [String(l._id), l.n]));
  res.json({ items: officers.map((o) => ({ ...o, activeCases: m.get(String(o._id)) || 0 })) });
});

/** Instructions: IO sees those issued to them on their cases; SHO sees their station's. */
router.get('/instructions', requireRole(ROLES.IO, ROLES.SHO), async (req, res) => {
  const status = qs(req, 'status') || 'open';
  if (!['open', 'responded', 'closed', 'all'].includes(status)) throw badRequest('Invalid status');
  const caseIds = await Case.distinct('_id', caseScope(req.user));
  const filter = { case: { $in: caseIds }, type: { $in: ['INSTRUCTION', 'ACTION_REQUEST'] } };
  if (req.user.role === ROLES.IO) filter.issuedTo = req.user._id;
  if (status !== 'all') filter.status = status.toUpperCase();
  const items = await SupervisoryInstruction.find(filter)
    .sort({ issuedAt: -1 })
    .limit(100)
    .populate('issuedBy issuedTo responses.by', 'name rank')
    .populate('case', 'caseRef title status')
    .lean();
  res.json({ items });
});

/** Station-wide assignment history (SHO). */
router.get('/assignments', requireRole(ROLES.SHO), async (req, res) => {
  const items = await CaseAssignment.find({ policeStation: req.user.policeStation })
    .sort({ assignedAt: -1 })
    .limit(25)
    .populate('previousIO newIO assignedBy', OFFICER_FIELDS)
    .populate('case', 'caseRef title')
    .lean();
  res.json({ items });
});

/** Notification indicator data. */
router.get('/notifications', async (req, res) => {
  const u = req.user;
  const caseIds = await Case.distinct('_id', caseScope(u));
  const items = [];
  if (u.role === ROLES.IO) {
    const ins = await SupervisoryInstruction.find({
      case: { $in: caseIds },
      issuedTo: u._id,
      type: { $in: ['INSTRUCTION', 'ACTION_REQUEST'] },
      status: 'OPEN',
    })
      .sort({ issuedAt: -1 })
      .limit(10)
      .populate('case', 'caseRef')
      .lean();
    ins.forEach((i) =>
      items.push({
        id: String(i._id),
        kind: i.type === 'ACTION_REQUEST' ? 'Additional action requested' : 'New instruction',
        text: i.message.split('\n')[0].slice(0, 110),
        caseRef: i.case.caseRef,
        caseId: i.case._id,
        tab: 'reviews',
        at: i.issuedAt,
      })
    );
  } else if (u.role === ROLES.SHO) {
    const [reports, responded] = await Promise.all([
      ProgressReport.find({ case: { $in: caseIds }, reviewStatus: 'PENDING' })
        .sort({ submittedAt: -1 })
        .limit(10)
        .populate('case', 'caseRef')
        .populate('submittedBy', 'name')
        .lean(),
      SupervisoryInstruction.find({ case: { $in: caseIds }, status: 'RESPONDED' })
        .sort({ updatedAt: -1 })
        .limit(5)
        .populate('case', 'caseRef')
        .lean(),
    ]);
    reports.forEach((r) =>
      items.push({
        id: String(r._id),
        kind: 'Report awaiting review',
        text: `#${r.reportNumber} ${r.actionTaken}, ${r.submittedBy.name}`,
        caseRef: r.case.caseRef,
        caseId: r.case._id,
        tab: 'progress',
        at: r.submittedAt,
      })
    );
    responded.forEach((i) =>
      items.push({
        id: String(i._id),
        kind: 'IO responded to instruction',
        text: (i.responses.at(-1)?.message || '').slice(0, 110),
        caseRef: i.case.caseRef,
        caseId: i.case._id,
        tab: 'reviews',
        at: i.updatedAt,
      })
    );
  }
  items.sort((a, b) => new Date(b.at) - new Date(a.at));
  res.json({ count: items.length, items });
});

module.exports = router;
