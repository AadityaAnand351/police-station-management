const express = require('express');
const A = require('../services/analytics');
const { ROLES, CASE_CATEGORIES } = require('../models/constants');
const { scopedCaseFilter, stationScope, subdivisionScope } = require('../middleware/scope');
const { requireRole } = require('../middleware/auth');
const { badRequest, qs, qid } = require('../utils/http');

const router = express.Router();

/** Scoped case filter plus optional ?category=&from=&to= narrowing. */
async function analyticsFilter(req) {
  const filter = await scopedCaseFilter(req);
  const extra = [];
  const category = qs(req, 'category');
  if (category) {
    if (!CASE_CATEGORIES.includes(category)) throw badRequest('Invalid category');
    extra.push({ category });
  }
  const from = qs(req, 'from');
  const to = qs(req, 'to');
  if (from || to) {
    const range = {};
    if (from) range.$gte = new Date(from);
    if (to) {
      const d = new Date(to);
      d.setHours(23, 59, 59, 999);
      range.$lte = d;
    }
    if (Object.values(range).some((d) => isNaN(d))) throw badRequest('Invalid date range');
    extra.push({ registrationDate: range });
  }
  return extra.length ? { $and: [filter, ...extra] } : filter;
}

/** Stations visible to the caller, narrowed by ?subdivision= / ?station= (already validated). */
function stationFilterFor(req) {
  const f = { ...stationScope(req.user) };
  const sub = qid(req, 'subdivision');
  const st = qid(req, 'station');
  const and = [f];
  if (sub) and.push({ subdivision: sub });
  if (st) and.push({ _id: st });
  return { $and: and };
}

function officerFilterFor(req) {
  if (req.user.role === ROLES.IO) return { _id: req.user._id };
  const st = qid(req, 'station');
  const sub = qid(req, 'subdivision');
  const and = [];
  if (req.user.role === ROLES.SHO) and.push({ policeStation: req.user.policeStation });
  if (req.user.role === ROLES.ACP) and.push({ subdivision: req.user.subdivision });
  if (req.user.role === ROLES.DCP) and.push({ district: req.user.district });
  if (st) and.push({ policeStation: st });
  if (sub) and.push({ subdivision: sub });
  return { $and: and };
}

router.get('/overview', async (req, res) => {
  res.json(await A.overview(await analyticsFilter(req)));
});

router.get('/trend', async (req, res) => {
  const months = Math.min(Math.max(parseInt(qs(req, 'months') || '12', 10) || 12, 3), 24);
  res.json({ items: await A.trend(await analyticsFilter(req), months) });
});

router.get('/stations', requireRole(ROLES.SHO, ROLES.ACP, ROLES.DCP), async (req, res) => {
  const filter = await analyticsFilter(req);
  res.json({ items: await A.byStation(filter, stationFilterFor(req)) });
});

router.get('/subdivisions', requireRole(ROLES.ACP, ROLES.DCP), async (req, res) => {
  const filter = await analyticsFilter(req);
  const sub = qid(req, 'subdivision');
  const subFilter = { $and: [subdivisionScope(req.user), ...(sub ? [{ _id: sub }] : [])] };
  res.json({ items: await A.bySubdivision(filter, subFilter) });
});

router.get('/officers', async (req, res) => {
  const filter = await analyticsFilter(req);
  res.json({ items: await A.byOfficer(filter, officerFilterFor(req)) });
});

router.get('/duration', async (req, res) => {
  res.json(await A.duration(await analyticsFilter(req)));
});

router.get('/stale', async (req, res) => {
  const days = Math.min(Math.max(parseInt(qs(req, 'days') || '0', 10) || 0, 0), 365) || undefined;
  res.json(await A.staleCases(await analyticsFilter(req), days));
});

router.get('/pending-reviews', async (req, res) => {
  res.json({ items: await A.pendingReviewList(await analyticsFilter(req)) });
});

module.exports = router;
module.exports.analyticsFilter = analyticsFilter;
