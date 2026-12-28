/**
 * Case reference numbering (NNNN/YYYY per police station and year), the migration from the old
 * format, and case creation / editing without a priority value.
 * Runs against its own throwaway in-memory MongoDB.
 */
const path = require('path');
process.env.NODE_ENV = 'test';
process.env.AUTH_RATE_LIMIT_MAX = '500';
process.env.UPLOAD_DIR = path.join('tests', '.uploads-ref');
process.env.JWT_SECRET = 'test-secret-' + Date.now();

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { seed, DEMO_PASSWORD } = require('../src/seed/seed');
const { migrateCaseRefs, needsMigration } = require('../src/migrations/caseRefFormat');
const M = require('../src/models');

const REF = /^\d{4}\/\d{4}$/;
let mongo, server, base, org;
const tokens = {};

async function api(method, url, token, body) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const newCase = (registrationDate, extra = {}) => ({
  title: 'Numbering test case',
  category: 'Theft',
  description: 'Created by the numbering tests',
  registrationDate,
  ...extra,
});
const create = async (token, registrationDate, extra) => {
  const r = await api('POST', '/api/cases', token, newCase(registrationDate, extra));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.case;
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDB(mongo.getUri('pcims_ref_test'));
  org = await seed({ log: false });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [k, email] of Object.entries({ alpha: 'sho.alpha@pcims.demo', bravo: 'sho.bravo@pcims.demo', acp: 'acp.north@pcims.demo', dcp: 'dcp@pcims.demo' })) {
    const r = await api('POST', '/api/auth/login', null, { email, password: DEMO_PASSWORD });
    assert.equal(r.status, 200);
    tokens[k] = r.body.token;
  }
});

after(async () => {
  server && server.close();
  await disconnectDB();
  await mongo.stop();
});

describe('Numbering', () => {
  test('seeded cases use the new format and are unique within station and year', async () => {
    const cases = await M.Case.find({}).lean();
    assert.ok(cases.length > 50);
    for (const c of cases) {
      assert.match(c.caseRef, REF);
      assert.equal(c.refYear, Number(c.caseRef.split('/')[1]));
    }
    assert.equal(new Set(cases.map((c) => `${c.policeStation}|${c.caseRef}`)).size, cases.length);
    assert.ok(new Set(cases.map((c) => c.caseRef)).size < cases.length, 'stations share numbers');
  });

  test('stations number independently and each year starts at 0001', async () => {
    assert.equal((await create(tokens.alpha, '2019-03-01T06:00:00.000Z')).caseRef, '0001/2019');
    assert.equal((await create(tokens.alpha, '2019-02-01T06:00:00.000Z')).caseRef, '0002/2019');
    assert.equal((await create(tokens.bravo, '2019-03-01T06:00:00.000Z')).caseRef, '0001/2019');
    assert.equal((await create(tokens.alpha, '2020-03-01T06:00:00.000Z')).caseRef, '0001/2020');
  });

  test('the registration date decides the year, in Indian time', async () => {
    // 31 Dec 2020 23:30 IST and 1 Jan 2021 00:30 IST
    assert.equal((await create(tokens.alpha, '2020-12-31T18:00:00.000Z')).caseRef, '0002/2020');
    assert.equal((await create(tokens.alpha, '2020-12-31T19:00:00.000Z')).caseRef, '0001/2021');
  });

  test('concurrent creation gives consecutive numbers without duplicates', async () => {
    const n = 25;
    const made = await Promise.all(Array.from({ length: n }, () => create(tokens.alpha, '2018-05-05T06:00:00.000Z')));
    const expected = Array.from({ length: n }, (_, i) => `${String(i + 1).padStart(4, '0')}/2018`);
    assert.deepEqual(made.map((c) => c.caseRef).sort(), expected);
  });

  test('the database rejects a duplicate within a station and accepts it in another', async () => {
    const c = await M.Case.findOne({ policeStation: org.stations.ALP._id, caseRef: '0002/2019' }).lean();
    const { _id, ...copy } = c;
    await assert.rejects(M.Case.create(copy), (e) => e.code === 11000);
    const ok = await M.Case.create({ ...copy, policeStation: org.stations.CHL._id });
    assert.equal(ok.caseRef, '0002/2019');
    await M.Case.deleteOne({ _id: ok._id });
  });

  test('a counter that is behind the records recovers instead of failing', async () => {
    await M.Counter.updateOne({ key: 'case:ALP:2018' }, { $set: { seq: 3 } });
    assert.equal((await create(tokens.alpha, '2018-06-06T06:00:00.000Z')).caseRef, '0026/2018');
  });

  test('lists sort by year then number, and carry station and district separately', async () => {
    const r = await api('GET', '/api/cases?sort=caseRef&order=asc&limit=100', tokens.dcp);
    const keys = r.body.items.map((c) => c.caseRef.split('/').reverse().join('/'));
    assert.deepEqual(keys, [...keys].sort());
    for (const c of r.body.items) {
      assert.ok(c.policeStation.name && c.district.name);
      assert.ok(!c.caseRef.includes(c.policeStation.code));
    }
  });

  test('searching for a number finds it at every station in scope', async () => {
    const r = await api('GET', `/api/cases?search=${encodeURIComponent('0001/2019')}`, tokens.acp);
    assert.deepEqual(r.body.items.map((c) => c.policeStation.code).sort(), ['ALP', 'BRV']);
  });
});

describe('Priority removed from the interface', () => {
  test('a case can be created and edited without a priority', async () => {
    const c = await create(tokens.alpha, new Date().toISOString());
    assert.equal((await M.Case.findById(c._id)).priority, 'MEDIUM');
    const e = await api('PATCH', `/api/cases/${c._id}`, tokens.alpha, { title: 'Edited without priority' });
    assert.equal(e.status, 200);
    assert.equal(e.body.case.title, 'Edited without priority');
  });

  test('editing keeps the priority already stored on a record', async () => {
    const c = await M.Case.findOne({ policeStation: org.stations.ALP._id, priority: 'HIGH' });
    const e = await api('PATCH', `/api/cases/${c._id}`, tokens.alpha, { location: 'Changed location' });
    assert.equal(e.status, 200);
    assert.equal((await M.Case.findById(c._id)).priority, 'HIGH');
  });
});

describe('Dashboard counts match the lists they open', () => {
  test('SHO and supervisors', async () => {
    const total = async (q, t) => (await api('GET', `/api/cases?${q}`, t)).body.total;
    const sho = (await api('GET', '/api/dashboard', tokens.alpha)).body.totals;
    assert.equal(sho.total, await total('', tokens.alpha));
    assert.equal(sho.pendingAssignment, await total('state=active&io=unassigned', tokens.alpha));
    assert.equal(sho.pendingReviews, (await api('GET', '/api/analytics/pending-reviews', tokens.alpha)).body.items.length);
    for (const t of [tokens.acp, tokens.dcp]) {
      const d = (await api('GET', '/api/dashboard', t)).body;
      assert.equal(d.totals.total, await total('', t));
      assert.equal(d.totals.stale, await total('stale=true', t));
      assert.ok(d.totals.stale > 0 && d.staleDays > 0);
    }
  });

  test('IO', async () => {
    const { body } = await api('POST', '/api/auth/login', null, { email: 'io.alpha@pcims.demo', password: DEMO_PASSWORD });
    const d = (await api('GET', '/api/dashboard', body.token)).body.totals;
    assert.equal(d.total, (await api('GET', '/api/cases', body.token)).body.total);
    assert.equal(d.awaitingReview, (await api('GET', '/api/cases?status=AWAITING_REVIEW', body.token)).body.total);
    assert.equal(d.openInstructions, (await api('GET', '/api/work/instructions?status=open', body.token)).body.items.length);
  });
});

describe('Dashboard recent activity and recent updates', () => {
  const HIDDEN = ['LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'PASSWORD_CHANGED', 'ACCESS_DENIED'];
  const login = async (email) => (await api('POST', '/api/auth/login', null, { email, password: DEMO_PASSWORD })).body.token;
  const user = (email) => M.User.findOne({ email }).lean();
  const dash = async (t) => (await api('GET', '/api/dashboard', t)).body;

  /** The dashboard must equal the newest audit entries, and the count, of exactly the cases in `scope`. */
  async function check(token, scope) {
    const d = await dash(token);
    const ids = await M.Case.distinct('_id', scope);
    const expected = (await M.AuditLog.find({ case: { $in: ids }, at: { $lte: new Date(d.asOf) } }).sort({ at: -1, _id: -1 }).lean())
      .filter((e) => !HIDDEN.includes(e.action) && !e.details?.auto)
      .slice(0, 6);
    assert.ok(expected.length > 0);
    assert.deepEqual(d.recentActivity.map((e) => e._id), expected.map((e) => String(e._id)));
    for (const e of d.recentActivity) {
      assert.ok(ids.some((id) => String(id) === e.case._id));
      assert.match(e.case.caseRef, REF);
      assert.ok(e.userName && e.role && e.summary && e.case.policeStation.name);
      assert.equal(e.ip, undefined);
    }
    const since = new Date(new Date(d.asOf) - d.recentDays * 86400000);
    assert.equal(d.updatedRecently, await M.Case.countDocuments({ ...scope, lastActivityAt: { $gte: since } }));
    return d;
  }

  test('each role gets the real events and count of its own cases only', async () => {
    const io = await user('io.alpha@pcims.demo');
    const sho = await user('sho.alpha@pcims.demo');
    const acp = await user('acp.north@pcims.demo');
    const dcp = await user('dcp@pcims.demo');
    await check(await login('io.alpha@pcims.demo'), { assignedIO: io._id });
    await check(tokens.alpha, { policeStation: sho.policeStation });
    await check(tokens.acp, { subdivision: acp.subdivision });
    await check(tokens.dcp, { district: dcp.district });
  });

  test('a new event appears at once for those in scope and for nobody else', async () => {
    const c = await create(tokens.alpha, new Date().toISOString());
    const top = async (t) => (await dash(t)).recentActivity[0];
    for (const t of [tokens.alpha, tokens.acp, tokens.dcp]) {
      const e = await top(t);
      assert.equal(e.case._id, c._id);
      assert.equal(e.action, 'CASE_CREATED');
    }
    for (const t of [tokens.bravo, await login('acp.south@pcims.demo'), await login('io.alpha@pcims.demo')]) {
      assert.ok((await dash(t)).recentActivity.every((e) => e.case._id !== c._id));
    }
  });

  test('an officer without cases gets an empty list', async () => {
    const io = await M.User.collection.findOne({ email: 'io.alpha@pcims.demo' }); // includes the password hash
    await M.User.collection.insertOne({ ...io, _id: undefined, email: 'io.nocases@pcims.demo', badgeNumber: 'IO-NONE', pisNumber: undefined, beltNumber: undefined });
    const d = await dash(await login('io.nocases@pcims.demo'));
    assert.deepEqual(d.recentActivity, []);
    assert.equal(d.updatedRecently, 0);
    await M.User.deleteOne({ email: 'io.nocases@pcims.demo' });
  });
});

describe('Migration from INT/ALP/2026/0001', () => {
  const snapshot = async () => {
    const cases = await M.Case.find({}).sort({ _id: 1 }).lean();
    const logs = await M.AuditLog.find({ summary: /\d{4}\/\d{4}/ }).sort({ _id: 1 }).select('summary').lean();
    return JSON.parse(JSON.stringify({ cases, logs }));
  };
  let expected;

  before(async () => {
    expected = await snapshot();
    // Put the database back into the old state: old references, old global unique index.
    const code = new Map(Object.values(org.stations).map((s) => [String(s._id), s.code]));
    await M.Case.collection.dropIndex('policeStation_1_caseRef_1');
    for (const c of await M.Case.find({}).lean()) {
      const [seq, year] = c.caseRef.split('/');
      const old = `INT/${code.get(String(c.policeStation))}/${year}/${seq}`;
      await M.Case.collection.updateOne({ _id: c._id }, { $set: { caseRef: old }, $unset: { refYear: '' } });
      await M.AuditLog.collection.updateMany({ case: c._id, summary: `Internal case record ${c.caseRef} created` }, { $set: { summary: `Internal case record ${old} created` } });
    }
    await M.Case.collection.createIndex({ caseRef: 1 }, { unique: true });
    await M.Counter.deleteOne({ key: 'case:BRV:2026' });
  });

  test('a dry run reports the work and changes nothing', async () => {
    assert.equal(await needsMigration(), true);
    const old = await snapshot();
    const r = await migrateCaseRefs({ dryRun: true });
    assert.equal(r.toConvert, r.cases);
    assert.equal(r.oldIndex, true);
    assert.ok(r.timelineEntries > 0);
    assert.deepEqual(await snapshot(), old);
    assert.equal(await needsMigration(), true);
  });

  test('a clash stops the migration before anything is written', async () => {
    const c = await M.Case.findOne({ caseRef: 'INT/ALP/2019/0001' }).lean();
    const { insertedId } = await M.Case.collection.insertOne({ ...c, _id: undefined, caseRef: '0001/2019' });
    const old = await snapshot();
    await assert.rejects(migrateCaseRefs(), /Nothing was changed/);
    assert.deepEqual(await snapshot(), old);
    await M.Case.collection.deleteOne({ _id: insertedId });
  });

  test('converts references and timelines, keeps every other value, swaps the index', async () => {
    await migrateCaseRefs();
    assert.equal(await needsMigration(), false);
    assert.deepEqual(await snapshot(), expected);
    const idx = await M.Case.collection.indexes();
    assert.ok(!idx.some((i) => i.name === 'caseRef_1'));
    assert.ok(idx.some((i) => i.name === 'policeStation_1_caseRef_1' && i.unique));
  });

  test('running it again changes nothing, and numbering continues', async () => {
    const r = await migrateCaseRefs();
    assert.equal(r.toConvert, 0);
    assert.deepEqual(await snapshot(), expected);
    const highest = (await M.Case.find({ policeStation: org.stations.BRV._id, refYear: 2026 }).lean())
      .reduce((m, c) => Math.max(m, Number(c.caseRef.slice(0, 4))), 0);
    const next = await create(tokens.bravo, '2026-06-01T06:00:00.000Z');
    assert.equal(next.caseRef, `${String(highest + 1).padStart(4, '0')}/2026`);
  });
});
