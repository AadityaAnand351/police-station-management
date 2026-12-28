const express = require('express');
const A = require('../services/analytics');
const { District, Subdivision, PoliceStation, User } = require('../models');
const { ROLES } = require('../models/constants');
const { requireRole } = require('../middleware/auth');
const { OFFICER_FIELDS } = require('../utils/officerIds');
const {
  caseScope,
  stationScope,
  subdivisionScope,
  assertStationAccess,
  assertSubdivisionAccess,
} = require('../middleware/scope');

const router = express.Router();

/** The part of the hierarchy visible to the caller. */
router.get('/hierarchy', async (req, res) => {
  const u = req.user;
  const district = await District.findById(u.district).lean();
  const subs = await Subdivision.find(
    [ROLES.DCP].includes(u.role) ? subdivisionScope(u) : { _id: u.subdivision }
  )
    .sort({ code: 1 })
    .lean();
  const stations = await PoliceStation.find(stationScope(u)).sort({ code: 1 }).lean();
  res.json({
    district,
    subdivisions: subs.map((s) => ({
      ...s,
      stations: stations.filter((p) => String(p.subdivision) === String(s._id)),
    })),
  });
});

router.get('/subdivisions/:id', requireRole(ROLES.ACP, ROLES.DCP), async (req, res) => {
  const sub = await assertSubdivisionAccess(req, req.params.id);
  const filter = { $and: [caseScope(req.user), { subdivision: sub._id }] };
  const [overview, stations, trend] = await Promise.all([
    A.overview(filter),
    A.byStation(filter, { $and: [stationScope(req.user), { subdivision: sub._id }] }),
    A.trend(filter, 6),
  ]);
  const acp = await User.findOne({ role: ROLES.ACP, subdivision: sub._id }).select(OFFICER_FIELDS).lean();
  res.json({ subdivision: sub, acp, overview, stations, trend });
});

router.get('/stations/:id', requireRole(ROLES.SHO, ROLES.ACP, ROLES.DCP), async (req, res) => {
  const station = await assertStationAccess(req, req.params.id);
  const filter = { $and: [caseScope(req.user), { policeStation: station._id }] };
  const [overview, officers, sho] = await Promise.all([
    A.overview(filter),
    A.byOfficer(filter, { policeStation: station._id }),
    User.findOne({ role: ROLES.SHO, policeStation: station._id }).select(`${OFFICER_FIELDS} email`).lean(),
  ]);
  res.json({ station, sho, overview, officers });
});

module.exports = router;
