/**
 * Seeds the database with a fictional organisation, officers and synthetic case histories.
 * WARNING: clears all application collections first. Never run against real data.
 *
 *   npm run seed
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const M = require('../models');
const { ROLES, CASE_PRIORITIES } = require('../models/constants');
const { STATUS_LABELS } = require('../utils/labels');
const { officerIdsFor } = require('../utils/officerIds');
const { registrationYear, formatCaseRef, sequenceKey } = require('../utils/caseRef');
const D = require('./data');

const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'Demo@1234';
const DAY = 86400000;
const HOUR = 3600000;

/* ---------- deterministic pseudo-random generator so every seed run is identical ---------- */
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rand = mulberry32(20261221);
const between = (a, b) => a + rand() * (b - a);
const int = (a, b) => Math.floor(between(a, b + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
const id = () => new mongoose.Types.ObjectId();
// Align a timestamp to office hours (09:00–19:00) for realism.
const officeHours = (t) => {
  const d = new Date(t);
  d.setHours(int(9, 18), int(0, 59), 0, 0);
  return d.getTime();
};
// Office-hours time near `t`, kept within [lo, hi] so event order is preserved.
const clampOH = (t, lo, hi) => Math.min(Math.max(officeHours(t), lo), hi);

async function seed({ log = true } = {}) {
  if (env.NODE_ENV === 'production') throw new Error('Refusing to seed in production');
  rand = mulberry32(20261221);
  const say = (...a) => log && console.log('[seed]', ...a);
  const NOW = Date.now();

  for (const name of Object.keys(mongoose.connection.collections)) {
    await mongoose.connection.collections[name].deleteMany({});
  }
  // Ensure indexes exist (unique constraints etc.)
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

  fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
  for (const f of fs.readdirSync(env.UPLOAD_DIR)) {
    if (f.startsWith('seed-')) fs.unlinkSync(path.join(env.UPLOAD_DIR, f));
  }

  /* ---------------- Organisation ---------------- */
  const district = await M.District.create({ name: 'Demo District', code: 'DMD' });
  const subs = {
    NTH: await M.Subdivision.create({ name: 'Subdivision North', code: 'NTH', district: district._id }),
    STH: await M.Subdivision.create({ name: 'Subdivision South', code: 'STH', district: district._id }),
  };
  const stations = {};
  for (const s of D.STATIONS) {
    stations[s.code] = await M.PoliceStation.create({
      name: s.name,
      code: s.code,
      address: s.address,
      subdivision: subs[s.sub]._id,
      district: district._id,
    });
  }
  say(`Organisation: 1 district, 2 subdivisions, ${D.STATIONS.length} police stations`);

  /* ---------------- Officers ---------------- */
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  let badge = 4100;
  const takenIds = new Set();
  const users = [];
  const mkUser = (name, rank, role, email, org) => {
    const u = {
      _id: id(),
      name,
      rank,
      role,
      email,
      passwordHash,
      badgeNumber: `${role}-${++badge}`,
      ...officerIdsFor({ email, rank, role }, takenIds),
      phone: `+91-90000-${String(badge).padStart(5, '0')}`,
      district: district._id,
      ...org,
    };
    users.push(u);
    return u;
  };

  const dcp = mkUser(D.SUPERVISORS.dcp[0], D.SUPERVISORS.dcp[1], ROLES.DCP, 'dcp@pcims.demo', {});
  const acps = {
    NTH: mkUser(...D.SUPERVISORS.acp.NTH, ROLES.ACP, 'acp.north@pcims.demo', { subdivision: subs.NTH._id }),
    STH: mkUser(...D.SUPERVISORS.acp.STH, ROLES.ACP, 'acp.south@pcims.demo', { subdivision: subs.STH._id }),
  };
  const staff = {};
  for (const s of D.STATIONS) {
    const st = stations[s.code];
    const key = s.name.split(' ')[1].toLowerCase();
    const org = { subdivision: st.subdivision, policeStation: st._id };
    const o = D.OFFICERS[s.code];
    staff[s.code] = {
      sho: mkUser(o.sho[0], o.sho[1], ROLES.SHO, `sho.${key}@pcims.demo`, org),
      ios: o.ios.map(([n, r], i) => mkUser(n, r, ROLES.IO, i === 0 ? `io.${key}@pcims.demo` : `io${i + 1}.${key}@pcims.demo`, org)),
    };
  }
  await M.User.insertMany(users);
  say(`Officers: ${users.length} accounts (password for all: ${DEMO_PASSWORD})`);

  /* ---------------- Cases and their histories ---------------- */
  const out = { cases: [], assignments: [], reports: [], instructions: [], documents: [], audit: [] };
  const counters = {};
  const ev = (who, action, c, at, summary, extra = {}) =>
    out.audit.push({
      user: who._id,
      userName: who.name,
      role: who.role,
      action,
      case: c._id,
      policeStation: c.policeStation,
      entityType: extra.entityType || 'Case',
      entityId: extra.entityId || c._id,
      summary,
      details: extra.details,
      at: new Date(at),
    });

  const PLAN_WEIGHTS = [
    ['UNDER_INVESTIGATION', 3],
    ['AWAITING_REVIEW', 2],
    ['ACTION_REQUIRED', 1],
    ['ASSIGNED', 1],
    ['COMPLETED', 2],
    ['CLOSED', 1],
    ['PENDING_ASSIGNMENT', 1],
  ];
  const weighted = () => {
    const total = PLAN_WEIGHTS.reduce((a, [, w]) => a + w, 0);
    let r = rand() * total;
    for (const [s, w] of PLAN_WEIGHTS) if ((r -= w) < 0) return s;
    return 'UNDER_INVESTIGATION';
  };

  // Case plans: [status, ioIndex|null, opts]
  const plans = [];
  // PS Alpha: a curated set so the primary IO and SHO demos cover every workflow state.
  const alphaPlan = [
    ['UNDER_INVESTIGATION', 0, { category: 'Cyber Fraud' }],
    ['UNDER_INVESTIGATION', 0, { stale: true, category: 'Vehicle Theft' }],
    ['AWAITING_REVIEW', 0, { category: 'Burglary', withDoc: true }],
    ['AWAITING_REVIEW', 0, { category: 'Theft' }],
    ['ACTION_REQUIRED', 0, { category: 'Chain Snatching', openInstruction: true }],
    ['ASSIGNED', 0, { category: 'Missing Person', priority: 'CRITICAL' }],
    ['COMPLETED', 0, { category: 'Cheating' }],
    ['CLOSED', 0, { category: 'Theft' }],
    ['UNDER_INVESTIGATION', 1, { reassignFrom: 2, category: 'Robbery' }],
    ['AWAITING_REVIEW', 1, { category: 'Cyber Fraud' }],
    ['UNDER_INVESTIGATION', 2, { stale: true, category: 'Assault' }],
    ['COMPLETED', 3, { category: 'Vehicle Theft' }],
    ['ACTION_REQUIRED', 3, { category: 'Domestic Dispute' }],
    ['PENDING_ASSIGNMENT', null, { category: 'Theft', priority: 'MEDIUM' }],
    ['PENDING_ASSIGNMENT', null, { category: 'Burglary', priority: 'HIGH' }],
  ];
  alphaPlan.forEach((p) => plans.push(['ALP', ...p]));
  for (const s of D.STATIONS.filter((x) => x.code !== 'ALP')) {
    const n = int(9, 12);
    const ioCount = staff[s.code].ios.length;
    for (let i = 0; i < n; i++) {
      const status = i === 0 ? 'PENDING_ASSIGNMENT' : weighted();
      plans.push([
        s.code,
        status,
        status === 'PENDING_ASSIGNMENT' ? null : i % ioCount,
        { stale: status === 'UNDER_INVESTIGATION' && chance(0.3), reassignFrom: chance(0.12) ? (i + 1) % ioCount : undefined },
      ]);
    }
  }

  const categories = Object.keys(D.CATEGORY_TEMPLATES);
  for (const [code, status, ioIdx, opts] of plans) {
    const st = stations[code];
    const { sho, ios } = staff[code];
    const category = opts.category || pick(categories);
    const tpl = D.CATEGORY_TEMPLATES[category];
    const loc = pick(D.LOCATIONS);
    const priority = opts.priority || pick(tpl.priority);
    const closed = status === 'COMPLETED' || status === 'CLOSED';

    // Registration date depends on how far the case has progressed.
    let regAgo;
    if (status === 'PENDING_ASSIGNMENT') regAgo = between(0.3, 6);
    else if (status === 'ASSIGNED') regAgo = between(1.5, 7);
    else if (closed) regAgo = between(70, 330);
    else if (opts.stale) regAgo = between(55, 160);
    else regAgo = between(12, 150);
    const regAt = officeHours(NOW - regAgo * DAY);
    const year = registrationYear(regAt);
    const key = sequenceKey(code, year);
    counters[key] = (counters[key] || 0) + 1;

    const c = {
      _id: id(),
      caseRef: formatCaseRef(counters[key], year),
      refYear: year,
      title: `${pick(tpl.titles)}, ${loc.split(',')[0]}`,
      category,
      description: tpl.desc.replace('{loc}', loc),
      location: loc,
      complainantName: pick(D.COMPLAINANTS),
      registrationDate: new Date(regAt),
      status,
      priority,
      priorityRank: CASE_PRIORITIES.indexOf(priority) + 1,
      policeStation: st._id,
      subdivision: st.subdivision,
      district: district._id,
      assignedIO: null,
      assignedSHO: sho._id,
      createdBy: sho._id,
    };
    let last = regAt + HOUR;
    ev(sho, 'CASE_CREATED', c, last, `Internal case record ${c.caseRef} created`);

    if (status !== 'PENDING_ASSIGNMENT') {
      const finalIO = ios[ioIdx];
      const firstIO = opts.reassignFrom !== undefined && opts.reassignFrom !== ioIdx ? ios[opts.reassignFrom] : finalIO;
      const assignAt = clampOH(regAt + between(2, 30) * HOUR, regAt + HOUR, NOW - 2 * HOUR);
      const a1 = { _id: id(), case: c._id, policeStation: st._id, newIO: firstIO._id, assignedBy: sho._id, type: 'ASSIGN', remarks: pick(['Assigned for investigation.', 'Take up investigation immediately.', 'Assigned as per beat area.']), assignedAt: new Date(assignAt) };
      out.assignments.push(a1);
      ev(sho, 'CASE_ASSIGNED', c, assignAt, `Assigned to ${firstIO.rank} ${firstIO.name}`, { entityType: 'CaseAssignment', entityId: a1._id });
      ev(sho, 'STATUS_CHANGED', c, assignAt + 1000, `Status changed: ${STATUS_LABELS.PENDING_ASSIGNMENT} → ${STATUS_LABELS.ASSIGNED}`, { details: { from: 'PENDING_ASSIGNMENT', to: 'ASSIGNED', auto: true } });
      c.assignedIO = firstIO._id;
      c.assignedAt = new Date(assignAt);
      last = assignAt;
      let currentStatus = 'ASSIGNED';
      const setStatus = (who, to, at) => {
        if (to === currentStatus) return;
        ev(who, 'STATUS_CHANGED', c, at, `Status changed: ${STATUS_LABELS[currentStatus]} → ${STATUS_LABELS[to]}`, { details: { from: currentStatus, to, auto: who.role === ROLES.IO || undefined } });
        currentStatus = to;
      };

      if (status !== 'ASSIGNED') {
        // Determine the reporting window.
        let endAt;
        let completedAt;
        if (closed) {
          completedAt = officeHours(regAt + between(25, Math.min(140, regAgo - 5)) * DAY);
          endAt = completedAt - between(1, 3) * DAY;
        } else if (opts.stale) endAt = officeHours(NOW - between(22, 45) * DAY);
        else if (status === 'AWAITING_REVIEW') endAt = clampOH(NOW - between(0.6, 4) * DAY, assignAt + DAY, NOW - 3 * HOUR);
        else endAt = clampOH(NOW - between(3, 9) * DAY, assignAt + DAY, NOW - 2 * DAY);

        const k = closed ? int(3, 5) : int(1, 3);
        const span = Math.max(endAt - (assignAt + DAY), DAY);
        const pool = [...(D.ACTIONS[category] || []), ...D.ACTIONS.common];
        let reassigned = firstIO === finalIO;
        let currentIO = firstIO;

        for (let r = 1; r <= k; r++) {
          const submittedAt = r === k ? endAt : officeHours(assignAt + DAY + (span * r) / (k + 0.5) + between(-0.3, 0.3) * DAY);
          const [actionTaken, description, observations, nextSteps] = pool[(r - 1 + int(0, 2)) % pool.length];
          const rep = {
            _id: id(),
            case: c._id,
            policeStation: st._id,
            submittedBy: currentIO._id,
            reportNumber: r,
            actionDate: new Date(clampOH(submittedAt - between(0.3, 1.5) * DAY, assignAt + HOUR, submittedAt - HOUR)),
            actionTaken,
            description,
            observations,
            nextSteps,
            documents: [],
            submittedAt: new Date(submittedAt),
            reviewStatus: 'PENDING',
          };
          out.reports.push(rep);
          ev(currentIO, 'PROGRESS_REPORT_SUBMITTED', c, submittedAt, `Progress report #${r} submitted: ${actionTaken}`, { entityType: 'ProgressReport', entityId: rep._id });
          setStatus(currentIO, 'AWAITING_REVIEW', submittedAt + 1000);
          c.lastProgressAt = new Date(submittedAt);
          last = submittedAt;

          if ((opts.withDoc && r === k) || chance(0.3)) {
            const docId = id();
            const stored = `seed-${docId}.txt`;
            const original = `${actionTaken.replace(/[^\w ]/g, '').replace(/ +/g, '_')}_report${r}.txt`;
            const content = `SYNTHETIC DEMONSTRATION DOCUMENT - NOT A REAL RECORD\n\nCase: ${c.caseRef}, ${st.name}\nReport #${r}: ${actionTaken}\n\n${description}\n\nObservations: ${observations}\n`;
            fs.writeFileSync(path.join(env.UPLOAD_DIR, stored), content);
            out.documents.push({ _id: docId, case: c._id, policeStation: st._id, progressReport: rep._id, uploadedBy: currentIO._id, originalName: original, storedName: stored, mimeType: 'text/plain', size: Buffer.byteLength(content), description: `Attachment to progress report #${r}`, uploadedAt: new Date(submittedAt + 60000) });
            rep.documents.push(docId);
            ev(currentIO, 'DOCUMENT_UPLOADED', c, submittedAt + 60000, `Document uploaded: ${original}`, { entityType: 'Document', entityId: docId });
          }

          const isLast = r === k;
          if (isLast && status === 'AWAITING_REVIEW') break; // remains pending

          // SHO review
          const reviewAt = clampOH(submittedAt + between(0.5, 2.5) * DAY, submittedAt + HOUR, NOW - 6 * HOUR);
          const requestAction = (isLast && status === 'ACTION_REQUIRED') || (!isLast && chance(0.25));
          rep.reviewStatus = requestAction ? 'ACTION_REQUESTED' : 'REVIEWED';
          rep.reviewedBy = sho._id;
          rep.reviewedAt = new Date(reviewAt);
          rep.reviewRemarks = requestAction ? 'Report reviewed. Investigation needs to be strengthened.' : pick(D.REVIEW_REMARKS);
          const ins = {
            _id: id(),
            case: c._id,
            policeStation: st._id,
            progressReport: rep._id,
            type: requestAction ? 'ACTION_REQUEST' : 'REVIEW',
            message: requestAction ? `${rep.reviewRemarks}\n\nAction required: ${pick(D.ACTION_REQUESTS)}` : rep.reviewRemarks,
            issuedBy: sho._id,
            issuedTo: currentIO._id,
            status: 'CLOSED',
            responses: [],
            issuedAt: new Date(reviewAt),
            dueDate: requestAction ? new Date(reviewAt + 3 * DAY) : undefined,
          };
          out.instructions.push(ins);
          ev(sho, requestAction ? 'ACTION_REQUESTED' : 'REPORT_REVIEWED', c, reviewAt, requestAction ? `Report #${r} reviewed, additional action requested` : `Report #${r} reviewed and accepted`, { entityType: 'ProgressReport', entityId: rep._id });
          last = reviewAt;
          if (requestAction) {
            setStatus(sho, 'ACTION_REQUIRED', reviewAt + 1000);
            if (isLast) {
              ins.status = 'OPEN';
            } else {
              const respAt = clampOH(reviewAt + between(0.5, 2) * DAY, reviewAt + HOUR, NOW - 4 * HOUR);
              ins.responses.push({ _id: id(), by: currentIO._id, message: pick(D.RESPONSES), at: new Date(respAt) });
              ins.status = 'CLOSED';
              ins.closedAt = new Date(respAt + DAY);
              ev(currentIO, 'INSTRUCTION_RESPONDED', c, respAt, 'IO responded to instruction', { entityType: 'SupervisoryInstruction', entityId: ins._id });
              ev(sho, 'INSTRUCTION_CLOSED', c, respAt + DAY / 2, 'Instruction marked as complied with and closed', { entityType: 'SupervisoryInstruction', entityId: ins._id });
            }
          } else {
            setStatus(sho, 'UNDER_INVESTIGATION', reviewAt + 1000);
          }

          // Optional reassignment after the first report.
          if (!reassigned && r === 1) {
            const at = clampOH(reviewAt + between(0.5, 2) * DAY, reviewAt + HOUR, NOW - 4 * HOUR);
            const a2 = { _id: id(), case: c._id, policeStation: st._id, previousIO: firstIO._id, newIO: finalIO._id, assignedBy: sho._id, type: 'REASSIGN', remarks: pick(['Reassigned as previous IO deputed on other duty.', 'Reassigned for specialised handling.', 'Workload balancing within the station.']), assignedAt: new Date(at) };
            out.assignments.push(a2);
            ev(sho, 'CASE_REASSIGNED', c, at, `Reassigned from ${firstIO.rank} ${firstIO.name} to ${finalIO.rank} ${finalIO.name}`, { entityType: 'CaseAssignment', entityId: a2._id });
            currentIO = finalIO;
            c.assignedIO = finalIO._id;
            c.assignedAt = new Date(at);
            reassigned = true;
            last = at;
          }

          // Occasional standalone instruction or comment between reports.
          if (!isLast && chance(0.35)) {
            const at = clampOH(reviewAt + between(0.2, 1) * DAY, reviewAt + HOUR, NOW - 4 * HOUR);
            const isComment = chance(0.4);
            const i2 = { _id: id(), case: c._id, policeStation: st._id, type: isComment ? 'COMMENT' : 'INSTRUCTION', message: isComment ? pick(D.COMMENTS) : pick(D.INSTRUCTIONS), issuedBy: sho._id, issuedTo: currentIO._id, status: 'CLOSED', responses: [], issuedAt: new Date(at) };
            if (!isComment) {
              const respAt = clampOH(at + between(0.5, 2) * DAY, at + HOUR, NOW - 3 * HOUR);
              i2.responses.push({ _id: id(), by: currentIO._id, message: pick(D.RESPONSES), at: new Date(respAt) });
              i2.closedAt = new Date(respAt + DAY / 2);
              ev(sho, 'INSTRUCTION_ISSUED', c, at, `Instruction issued: ${i2.message}`, { entityType: 'SupervisoryInstruction', entityId: i2._id });
              ev(currentIO, 'INSTRUCTION_RESPONDED', c, respAt, 'IO responded to instruction', { entityType: 'SupervisoryInstruction', entityId: i2._id });
              ev(sho, 'INSTRUCTION_CLOSED', c, respAt + DAY / 2, 'Instruction marked as complied with and closed', { entityType: 'SupervisoryInstruction', entityId: i2._id });
            } else {
              ev(sho, 'COMMENT_ADDED', c, at, `Comment added: ${i2.message}`, { entityType: 'SupervisoryInstruction', entityId: i2._id });
            }
            out.instructions.push(i2);
          }
        }

        // Open instructions on active cases (pending items for the IO).
        if (!closed && (opts.openInstruction || (status === 'UNDER_INVESTIGATION' && chance(0.35)))) {
          const at = clampOH(last + between(0.3, 2) * DAY, last + HOUR, NOW - 3 * HOUR);
          const i3 = { _id: id(), case: c._id, policeStation: st._id, type: 'INSTRUCTION', message: pick(D.INSTRUCTIONS), issuedBy: sho._id, issuedTo: currentIO._id, status: 'OPEN', responses: [], issuedAt: new Date(at), dueDate: new Date(at + int(3, 7) * DAY) };
          out.instructions.push(i3);
          ev(sho, 'INSTRUCTION_ISSUED', c, at, `Instruction issued: ${i3.message}`, { entityType: 'SupervisoryInstruction', entityId: i3._id });
          last = Math.max(last, at);
        }

        if (closed) {
          setStatus(sho, 'COMPLETED', completedAt);
          if (status === 'CLOSED') setStatus(sho, 'CLOSED', completedAt + between(1, 5) * DAY);
          c.completedAt = new Date(completedAt);
          last = Math.max(last, completedAt);
        }
      }
      c.status = status;
    }
    c.lastActivityAt = new Date(Math.min(last, NOW));
    out.cases.push(c);
  }

  await M.Case.insertMany(out.cases);
  await M.CaseAssignment.insertMany(out.assignments);
  await M.ProgressReport.insertMany(out.reports);
  await M.SupervisoryInstruction.insertMany(out.instructions);
  await M.Document.insertMany(out.documents);
  await M.AuditLog.insertMany(out.audit);
  for (const [key, seq] of Object.entries(counters)) await M.Counter.create({ key, seq });

  say(
    `Cases: ${out.cases.length}, assignments: ${out.assignments.length}, progress reports: ${out.reports.length}, ` +
      `supervisory entries: ${out.instructions.length}, documents: ${out.documents.length}, timeline events: ${out.audit.length}`
  );
  return { district, subs, stations, staff, acps, dcp, password: DEMO_PASSWORD };
}

module.exports = { seed, DEMO_PASSWORD };

if (require.main === module) {
  const { connectDB, disconnectDB } = require('../config/db');
  connectDB()
    .then(() => seed({ log: true }))
    .then(async () => {
      console.log('[seed] Done. Primary demo logins:');
      console.log('  IO  : io.alpha@pcims.demo');
      console.log('  SHO : sho.alpha@pcims.demo');
      console.log('  ACP : acp.north@pcims.demo');
      console.log('  DCP : dcp@pcims.demo');
      console.log(`  Password: ${DEMO_PASSWORD}`);
      await disconnectDB();
    })
    .catch(async (err) => {
      console.error('[seed] Failed:', err);
      await disconnectDB();
      process.exit(1);
    });
}
