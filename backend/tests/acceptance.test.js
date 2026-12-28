/**
 * End-to-end acceptance tests for the 15 required scenarios (plus security edge cases).
 * Runs the real Express app against a throwaway in-memory MongoDB seeded with demo data.
 *
 *   npm test
 */
const path = require('path');
process.env.NODE_ENV = 'test';
process.env.AUTH_RATE_LIMIT_MAX = '500';
process.env.UPLOAD_DIR = path.join('tests', '.uploads');
process.env.JWT_SECRET = 'test-secret-' + Date.now();

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { seed, DEMO_PASSWORD } = require('../src/seed/seed');
const M = require('../src/models');

let mongo, server, base, org;
const tokens = {};

async function api(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(base + url, { method, headers, body: payload });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

async function login(email) {
  const r = await api('POST', '/api/auth/login', { body: { email, password: DEMO_PASSWORD } });
  assert.equal(r.status, 200, `login failed for ${email}: ${JSON.stringify(r.body)}`);
  return r.body;
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDB(mongo.getUri('pcims_test'));
  org = await seed({ log: false });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [k, email] of Object.entries({
    io: 'io.alpha@pcims.demo',
    io2: 'io2.alpha@pcims.demo',
    sho: 'sho.alpha@pcims.demo',
    shoBravo: 'sho.bravo@pcims.demo',
    acp: 'acp.north@pcims.demo',
    dcp: 'dcp@pcims.demo',
  })) {
    const r = await login(email);
    tokens[k] = r.token;
    tokens[k + 'User'] = r.user;
  }
});

after(async () => {
  server && server.close();
  await disconnectDB();
  await mongo.stop();
});

const ALP = () => org.stations.ALP._id;
const BRV = () => org.stations.BRV._id;
const DLT = () => org.stations.DLT._id;

describe('Authentication', () => {
  test('rejects wrong password and has no public registration', async () => {
    const r = await api('POST', '/api/auth/login', { body: { email: 'io.alpha@pcims.demo', password: 'wrong' } });
    assert.equal(r.status, 401);
    const reg = await api('POST', '/api/auth/register', { body: { email: 'x@y.z', password: 'abc12345' } });
    assert.ok([401, 404].includes(reg.status), 'no registration endpoint exists');
  });

  test('passwords are stored as bcrypt hashes', async () => {
    const u = await M.User.findOne({ email: 'io.alpha@pcims.demo' }).select('+passwordHash');
    assert.match(u.passwordHash, /^\$2[aby]\$12\$/);
  });
});

describe('IO access', () => {
  test('1. IO sees only their assigned cases', async () => {
    const r = await api('GET', '/api/cases?limit=100', { token: tokens.io });
    assert.equal(r.status, 200);
    const mine = await M.Case.countDocuments({ assignedIO: tokens.ioUser._id });
    assert.ok(mine > 0);
    assert.equal(r.body.total, mine);
    for (const c of r.body.items) assert.equal(String(c.assignedIO._id), String(tokens.ioUser._id));

    const d = await api('GET', '/api/dashboard', { token: tokens.io });
    assert.equal(d.body.totals.total, mine);
  });

  test('2. IO cannot access another IO\'s case via URL or API parameters', async () => {
    const other = await M.Case.findOne({ policeStation: ALP(), assignedIO: { $nin: [null, tokens.ioUser._id] } });
    const otherStation = await M.Case.findOne({ policeStation: BRV() });
    for (const c of [other, otherStation]) {
      for (const sub of ['', '/progress', '/instructions', '/documents', '/timeline', '/assignments']) {
        const r = await api('GET', `/api/cases/${c._id}${sub}`, { token: tokens.io });
        assert.equal(r.status, 404, `GET ${sub} should be denied`);
      }
      const p = await api('POST', `/api/cases/${c._id}/progress`, {
        token: tokens.io,
        body: { actionDate: new Date().toISOString(), actionTaken: 'Tampering', description: 'Should never be stored here' },
      });
      assert.equal(p.status, 404);
    }
    // Filter parameters can only narrow, never widen.
    const byOther = await api('GET', `/api/cases?io=${other.assignedIO}`, { token: tokens.io });
    assert.equal(byOther.body.total, 0);
    const unassigned = await api('GET', '/api/cases?io=unassigned', { token: tokens.io });
    assert.equal(unassigned.body.total, 0);
    const station = await api('GET', `/api/cases?station=${BRV()}`, { token: tokens.io });
    assert.equal(station.status, 403);
    const inj = await api('GET', '/api/cases?assignedIO[$ne]=x&status[$ne]=x', { token: tokens.io });
    assert.ok(inj.status === 400 || inj.body.total === (await M.Case.countDocuments({ assignedIO: tokens.ioUser._id })));
    // IO can't open station/supervisory views either.
    assert.equal((await api('GET', `/api/org/stations/${ALP()}`, { token: tokens.io })).status, 403);
  });

  test('IO may only set permitted statuses', async () => {
    const c = await M.Case.findOne({ assignedIO: tokens.ioUser._id, status: 'ASSIGNED' });
    const view = await api('GET', `/api/cases/${c._id}`, { token: tokens.io });
    assert.equal(view.body.permissions.canSubmitProgress, true);
    assert.equal(view.body.permissions.canAssign, false);
    const bad = await api('PATCH', `/api/cases/${c._id}/status`, { token: tokens.io, body: { status: 'COMPLETED' } });
    assert.equal(bad.status, 403);
    const ok = await api('PATCH', `/api/cases/${c._id}/status`, { token: tokens.io, body: { status: 'UNDER_INVESTIGATION' } });
    assert.equal(ok.status, 200);
  });
});

describe('SHO supervision', () => {
  test('3. SHO sees all cases of their police station and nothing else', async () => {
    const r = await api('GET', '/api/cases?limit=100', { token: tokens.sho });
    const expected = await M.Case.countDocuments({ policeStation: ALP() });
    assert.equal(r.body.total, expected);
    for (const c of r.body.items) assert.equal(String(c.policeStation._id), String(ALP()));
    const bravoCase = await M.Case.findOne({ policeStation: BRV() });
    assert.equal((await api('GET', `/api/cases/${bravoCase._id}`, { token: tokens.sho })).status, 404);
    assert.equal((await api('GET', `/api/org/stations/${BRV()}`, { token: tokens.sho })).status, 403);
    assert.equal((await api('GET', `/api/cases?station=${BRV()}`, { token: tokens.sho })).status, 403);
  });

  test('4. SHO can assign and reassign a case to IOs of their station, with history', async () => {
    const c = await M.Case.findOne({ policeStation: ALP(), status: 'PENDING_ASSIGNMENT' });
    const [ioA, ioB] = org.staff.ALP.ios;
    const a = await api('POST', `/api/cases/${c._id}/assign`, { token: tokens.sho, body: { ioId: String(ioB._id), remarks: 'Initial assignment' } });
    assert.equal(a.status, 201, JSON.stringify(a.body));
    assert.equal(a.body.case.status, 'ASSIGNED');
    const b = await api('POST', `/api/cases/${c._id}/assign`, { token: tokens.sho, body: { ioId: String(ioA._id), remarks: 'Reassigned for workload' } });
    assert.equal(b.status, 201);
    const h = await api('GET', `/api/cases/${c._id}/assignments`, { token: tokens.sho });
    assert.equal(h.body.items.length, 2);
    assert.equal(h.body.items[1].type, 'REASSIGN');
    assert.equal(String(h.body.items[1].previousIO._id), String(ioB._id));
    assert.equal(String(h.body.items[1].newIO._id), String(ioA._id));
    assert.equal(h.body.items[1].assignedBy.name, org.staff.ALP.sho.name);
    assert.equal(h.body.items[1].remarks, 'Reassigned for workload');
    // The new IO now sees it; the previous IO no longer does.
    assert.equal((await api('GET', `/api/cases/${c._id}`, { token: tokens.io })).status, 200);
    assert.equal((await api('GET', `/api/cases/${c._id}`, { token: tokens.io2 })).status, 404);
  });

  test('5. SHO cannot assign a case to another station\'s IO', async () => {
    const c = await M.Case.findOne({ policeStation: ALP(), status: 'PENDING_ASSIGNMENT' });
    const bravoIO = org.staff.BRV.ios[0];
    const r = await api('POST', `/api/cases/${c._id}/assign`, { token: tokens.sho, body: { ioId: String(bravoIO._id), remarks: 'Cross-station attempt' } });
    assert.equal(r.status, 403);
    const after = await M.Case.findById(c._id);
    assert.equal(after.assignedIO, null);
    // The SHO is given write permissions on own-station cases; ACP is not.
    const shoView = await api('GET', `/api/cases/${c._id}`, { token: tokens.sho });
    assert.equal(shoView.body.permissions.readOnly, false);
    assert.equal(shoView.body.permissions.canAssign, true);
    // Nor assign another station's case at all.
    const bravoCase = await M.Case.findOne({ policeStation: BRV() });
    const r2 = await api('POST', `/api/cases/${bravoCase._id}/assign`, { token: tokens.sho, body: { ioId: String(org.staff.ALP.ios[0]._id), remarks: 'x' } });
    assert.equal(r2.status, 404);
  });
});

describe('ACP read-only subdivision access', () => {
  test('6. ACP sees exactly the stations of their subdivision', async () => {
    const h = await api('GET', '/api/org/hierarchy', { token: tokens.acp });
    assert.equal(h.body.subdivisions.length, 1);
    const codes = h.body.subdivisions[0].stations.map((s) => s.code).sort();
    assert.deepEqual(codes, ['ALP', 'BRV', 'CHL']);
    const st = await api('GET', '/api/analytics/stations', { token: tokens.acp });
    assert.deepEqual(st.body.items.map((s) => s.code).sort(), ['ALP', 'BRV', 'CHL']);
    const dash = await api('GET', '/api/dashboard', { token: tokens.acp });
    assert.equal(dash.body.totals.total, await M.Case.countDocuments({ subdivision: org.subs.NTH._id }));
  });

  test('7. ACP can drill down into each station and its cases', async () => {
    for (const code of ['ALP', 'BRV', 'CHL']) {
      const sid = org.stations[code]._id;
      const s = await api('GET', `/api/org/stations/${sid}`, { token: tokens.acp });
      assert.equal(s.status, 200);
      const list = await api('GET', `/api/cases?station=${sid}&limit=100`, { token: tokens.acp });
      assert.equal(list.body.total, await M.Case.countDocuments({ policeStation: sid }));
      const one = await api('GET', `/api/cases/${list.body.items[0]._id}`, { token: tokens.acp });
      assert.equal(one.status, 200);
      assert.equal(one.body.permissions.readOnly, true);
    }
    assert.equal((await api('GET', `/api/org/stations/${DLT()}`, { token: tokens.acp })).status, 403);
    assert.equal((await api('GET', `/api/org/subdivisions/${org.subs.STH._id}`, { token: tokens.acp })).status, 403);
    const southCase = await M.Case.findOne({ policeStation: DLT() });
    assert.equal((await api('GET', `/api/cases/${southCase._id}`, { token: tokens.acp })).status, 404);
  });

  test('8. ACP cannot modify cases (enforced by backend)', async () => {
    const c = await M.Case.findOne({ policeStation: ALP(), status: { $nin: ['COMPLETED', 'CLOSED'] }, assignedIO: { $ne: null } });
    const io = org.staff.ALP.ios[1];
    const attempts = [
      ['POST', `/api/cases/${c._id}/assign`, { ioId: String(io._id), remarks: 'ACP attempt' }],
      ['PATCH', `/api/cases/${c._id}/status`, { status: 'CLOSED' }],
      ['PATCH', `/api/cases/${c._id}`, { title: 'Changed by ACP' }],
      ['POST', `/api/cases/${c._id}/instructions`, { type: 'INSTRUCTION', message: 'ACP instruction' }],
      ['POST', '/api/cases', { title: 'ACP created case', category: 'Theft', description: 'Should be rejected', priority: 'LOW', registrationDate: new Date().toISOString() }],
    ];
    for (const [m, url, body] of attempts) {
      const r = await api(m, url, { token: tokens.acp, body });
      assert.equal(r.status, 403, `${m} ${url}`);
    }
    const after = await M.Case.findById(c._id);
    assert.equal(after.status, c.status);
    assert.equal(after.title, c.title);
  });
});

describe('DCP read-only district access', () => {
  test('9. DCP sees both subdivisions and all six stations', async () => {
    const h = await api('GET', '/api/org/hierarchy', { token: tokens.dcp });
    assert.equal(h.body.subdivisions.length, 2);
    assert.equal(h.body.subdivisions.flatMap((s) => s.stations).length, 6);
    const d = await api('GET', '/api/dashboard', { token: tokens.dcp });
    assert.equal(d.body.subdivisions.length, 2);
    assert.equal(d.body.stations.length, 6);
    assert.equal(d.body.totals.total, await M.Case.countDocuments({ district: org.district._id }));
  });

  test('10. DCP can drill down District → Subdivision → Station → Case', async () => {
    const sub = await api('GET', `/api/org/subdivisions/${org.subs.STH._id}`, { token: tokens.dcp });
    assert.equal(sub.status, 200);
    assert.deepEqual(sub.body.stations.map((s) => s.code).sort(), ['DLT', 'ECH', 'FXT']);
    const st = await api('GET', `/api/org/stations/${DLT()}`, { token: tokens.dcp });
    assert.equal(st.status, 200);
    const list = await api('GET', `/api/cases?station=${DLT()}`, { token: tokens.dcp });
    assert.ok(list.body.total > 0);
    const c = await api('GET', `/api/cases/${list.body.items[0]._id}`, { token: tokens.dcp });
    assert.equal(c.status, 200);
    const tl = await api('GET', `/api/cases/${list.body.items[0]._id}/timeline`, { token: tokens.dcp });
    assert.ok(tl.body.items.length > 0);
  });

  test('11. DCP cannot access another district; cannot write', async () => {
    const other = await M.District.create({ name: 'Other District', code: 'OTH' });
    const osub = await M.Subdivision.create({ name: 'Other Sub', code: 'OSB', district: other._id });
    const ost = await M.PoliceStation.create({ name: 'PS Other', code: 'OTP', subdivision: osub._id, district: other._id });
    const oc = await M.Case.create({
      caseRef: '0001/2026', title: 'Other district case', category: 'Theft', description: 'Out of scope record',
      registrationDate: new Date(), policeStation: ost._id, subdivision: osub._id, district: other._id, createdBy: tokens.dcpUser._id,
    });
    assert.equal((await api('GET', `/api/cases/${oc._id}`, { token: tokens.dcp })).status, 404);
    assert.equal((await api('GET', `/api/org/stations/${ost._id}`, { token: tokens.dcp })).status, 403);
    assert.equal((await api('GET', `/api/org/subdivisions/${osub._id}`, { token: tokens.dcp })).status, 403);
    assert.equal((await api('GET', `/api/cases?station=${ost._id}`, { token: tokens.dcp })).status, 403);
    assert.equal((await api('GET', `/api/analytics/overview?subdivision=${osub._id}`, { token: tokens.dcp })).status, 403);
    const list = await api('GET', '/api/cases?limit=100&search=Other%20district', { token: tokens.dcp });
    assert.equal(list.body.total, 0);
    const w = await api('PATCH', `/api/cases/${oc._id}/status`, { token: tokens.dcp, body: { status: 'CLOSED' } });
    assert.equal(w.status, 403);
    const denied = await M.AuditLog.countDocuments({ action: 'ACCESS_DENIED', user: tokens.dcpUser._id });
    assert.ok(denied > 0, 'denied access attempts are audited');
    await M.Case.deleteOne({ _id: oc._id });
    await M.PoliceStation.deleteOne({ _id: ost._id });
    await M.Subdivision.deleteOne({ _id: osub._id });
    await M.District.deleteOne({ _id: other._id });
  });
});

describe('Investigation workflow', () => {
  let caseId;

  test('12. Progress reports are preserved in chronological order', async () => {
    const c = await M.Case.findOne({ assignedIO: tokens.ioUser._id, status: 'UNDER_INVESTIGATION' });
    caseId = String(c._id);
    const before = (await api('GET', `/api/cases/${caseId}/progress`, { token: tokens.io })).body.items;
    const snapshot = JSON.stringify(before);

    for (const n of [1, 2]) {
      const form = new FormData();
      form.append('actionDate', new Date(Date.now() - (3 - n) * 3600000).toISOString());
      form.append('actionTaken', `Test action ${n}`);
      form.append('description', `Detailed progress description number ${n}`);
      form.append('observations', 'Observation text');
      form.append('nextSteps', 'Next steps text');
      if (n === 2) form.append('document', new Blob(['synthetic test file'], { type: 'text/plain' }), 'note.txt');
      const r = await api('POST', `/api/cases/${caseId}/progress`, { token: tokens.io, form });
      assert.equal(r.status, 201, JSON.stringify(r.body));
    }
    const after = (await api('GET', `/api/cases/${caseId}/progress`, { token: tokens.io })).body.items;
    assert.equal(after.length, before.length + 2);
    assert.equal(JSON.stringify(after.slice(0, before.length).map((r) => ({ ...r, reviewStatus: undefined }))), JSON.stringify(JSON.parse(snapshot).map((r) => ({ ...r, reviewStatus: undefined }))));
    for (let i = 1; i < after.length; i++) {
      assert.ok(new Date(after[i].submittedAt) >= new Date(after[i - 1].submittedAt));
      assert.equal(after[i].reportNumber, after[i - 1].reportNumber + 1);
    }
    assert.equal(after.at(-1).documents.length, 1);
    const cs = await M.Case.findById(caseId);
    assert.equal(cs.status, 'AWAITING_REVIEW');
  });

  test('upload restrictions reject disallowed file types', async () => {
    const form = new FormData();
    form.append('document', new Blob(['MZ'], { type: 'application/x-msdownload' }), 'tool.exe');
    const r = await api('POST', `/api/cases/${caseId}/documents`, { token: tokens.io, form });
    assert.equal(r.status, 400);
  });

  test('13. Supervisory instructions and reviews are visible to the assigned IO', async () => {
    const ins = await api('POST', `/api/cases/${caseId}/instructions`, {
      token: tokens.sho,
      body: { type: 'INSTRUCTION', message: 'Collect the remaining CCTV footage', dueDate: new Date(Date.now() + 3 * 86400000).toISOString() },
    });
    assert.equal(ins.status, 201);
    const reports = (await api('GET', `/api/cases/${caseId}/progress`, { token: tokens.sho })).body.items;
    const pending = reports.filter((r) => r.reviewStatus === 'PENDING');
    const rv = await api('POST', `/api/cases/${caseId}/progress/${pending[0]._id}/review`, {
      token: tokens.sho,
      body: { decision: 'ACTION_REQUESTED', remarks: 'Needs more work', instruction: 'Record the statement of the shop owner' },
    });
    assert.equal(rv.status, 200, JSON.stringify(rv.body));

    const work = await api('GET', '/api/work/instructions', { token: tokens.io });
    const msgs = work.body.items.map((i) => i.message);
    assert.ok(msgs.includes('Collect the remaining CCTV footage'));
    assert.ok(msgs.some((m) => m.includes('Record the statement of the shop owner')));
    const onCase = await api('GET', `/api/cases/${caseId}/instructions`, { token: tokens.io });
    assert.ok(onCase.body.items.some((i) => i.type === 'ACTION_REQUEST'));

    const resp = await api('POST', `/api/cases/${caseId}/instructions/${ins.body.instruction._id}/respond`, { token: tokens.io, body: { message: 'Footage collected today' } });
    assert.equal(resp.status, 200);
    assert.equal(resp.body.instruction.status, 'RESPONDED');
    // Another IO cannot respond.
    const r2 = await api('POST', `/api/cases/${caseId}/instructions/${ins.body.instruction._id}/respond`, { token: tokens.io2, body: { message: 'x x x' } });
    assert.equal(r2.status, 404);

    const tl = (await api('GET', `/api/cases/${caseId}/timeline`, { token: tokens.sho })).body.items.map((e) => e.action);
    for (const a of ['PROGRESS_REPORT_SUBMITTED', 'INSTRUCTION_ISSUED', 'ACTION_REQUESTED', 'INSTRUCTION_RESPONDED', 'DOCUMENT_UPLOADED', 'STATUS_CHANGED']) {
      assert.ok(tl.includes(a), `timeline has ${a}`);
    }
  });

  test('14. Analytics reflect database records', async () => {
    const before = (await api('GET', '/api/analytics/overview', { token: tokens.sho })).body.totals;
    const dcpBefore = (await api('GET', '/api/dashboard', { token: tokens.dcp })).body.totals;
    const r = await api('POST', '/api/cases', {
      token: tokens.sho,
      body: { title: 'Analytics test case record', category: 'Theft', description: 'Created by the acceptance test', priority: 'HIGH', registrationDate: new Date().toISOString() },
    });
    assert.equal(r.status, 201);
    assert.match(r.body.case.caseRef, /^\d{4}\/\d{4}$/);
    const afterT = (await api('GET', '/api/analytics/overview', { token: tokens.sho })).body.totals;
    assert.equal(afterT.total, before.total + 1);
    assert.equal(afterT.pendingAssignment, before.pendingAssignment + 1);
    const dcpAfter = (await api('GET', '/api/dashboard', { token: tokens.dcp })).body.totals;
    assert.equal(dcpAfter.total, dcpBefore.total + 1);
    const dbCount = await M.Case.countDocuments({ policeStation: ALP() });
    assert.equal(afterT.total, dbCount);
    for (const ep of ['trend', 'officers', 'duration', 'stale', 'pending-reviews', 'stations']) {
      const x = await api('GET', `/api/analytics/${ep}`, { token: tokens.sho });
      assert.equal(x.status, 200, ep);
    }
  });
});

describe('Session handling', () => {
  test('15. Logout revokes the token; protected APIs need authentication', async () => {
    const s = await login('io.alpha@pcims.demo');
    assert.equal((await api('GET', '/api/auth/me', { token: s.token })).status, 200);
    assert.equal((await api('POST', '/api/auth/logout', { token: s.token })).status, 200);
    const after = await api('GET', '/api/auth/me', { token: s.token });
    assert.equal(after.status, 401);
    assert.equal((await api('GET', '/api/cases')).status, 401);
    assert.equal((await api('GET', '/api/dashboard', { token: 'garbage' })).status, 401);
    const u = await M.User.findOne({ email: 'io.alpha@pcims.demo' }).select('+tokenVersion');
    const expired = jwt.sign({ sub: String(u._id), role: u.role, tv: u.tokenVersion }, process.env.JWT_SECRET, { expiresIn: -10 });
    const e = await api('GET', '/api/dashboard', { token: expired });
    assert.equal(e.status, 401);
    assert.equal(e.body.error.code, 'TOKEN_EXPIRED');
  });
});

describe('Login rate limiting', () => {
  test('repeated failed sign-ins are rate limited', async () => {
    // Uses a fresh app instance with a low limit so other tests are unaffected.
    const env = require('../src/config/env');
    const saved = env.AUTH_RATE_LIMIT_MAX;
    env.AUTH_RATE_LIMIT_MAX = 3;
    delete require.cache[require.resolve('../src/routes/auth')];
    delete require.cache[require.resolve('../src/app')];
    const srv = require('../src/app').createApp().listen(0);
    const url = `http://127.0.0.1:${srv.address().port}/api/auth/login`;
    const statuses = [];
    for (let i = 0; i < 5; i++) {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nobody@pcims.demo', password: 'wrong-password' }) });
      statuses.push(r.status);
    }
    srv.close();
    env.AUTH_RATE_LIMIT_MAX = saved;
    assert.deepEqual(statuses.slice(0, 3), [401, 401, 401]);
    assert.equal(statuses.at(-1), 429);
  });
});
