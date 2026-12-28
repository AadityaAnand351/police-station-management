/**
 * Synthetic Belt and PIS Numbers: seed data, back-fill of existing accounts, which responses carry
 * them, and that they play no part in sign-in or access control.
 * Runs against its own throwaway in-memory MongoDB.
 */
const path = require('path');
process.env.NODE_ENV = 'test';
process.env.AUTH_RATE_LIMIT_MAX = '500';
process.env.UPLOAD_DIR = path.join('tests', '.uploads-officers');
process.env.JWT_SECRET = 'test-secret-' + Date.now();

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const { seed, DEMO_PASSWORD } = require('../src/seed/seed');
const { fillOfficerIds, needsOfficerIds } = require('../src/migrations/officerIds');
const M = require('../src/models');

const PIS = { DCP: /^12\d{6}$/, ACP: /^13\d{6}$/, SHO: /^16\d{6}$/, IO: /^28\d{6}$/ };
const BELT = { Inspector: /^D-I\/\d{3}$/, 'Sub-Inspector': /^D\/\d{4}$/, 'Assistant Sub-Inspector': /^\d{4}\/(D|DAP)$/ };

let mongo, server, base;
const tokens = {};
const me = {};

async function api(method, url, token, body) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const get = async (url, who) => {
  const r = await api('GET', url, tokens[who]);
  assert.equal(r.status, 200, `${url} as ${who}: ${JSON.stringify(r.body)}`);
  return r.body;
};
const snapshot = async () => JSON.parse(JSON.stringify(await M.User.find({}).sort({ _id: 1 }).lean()));

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDB(mongo.getUri('pcims_officer_test'));
  await seed({ log: false });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [k, email] of Object.entries({ io: 'io.alpha@pcims.demo', sho: 'sho.alpha@pcims.demo', acp: 'acp.north@pcims.demo', dcp: 'dcp@pcims.demo' })) {
    const r = await api('POST', '/api/auth/login', null, { email, password: DEMO_PASSWORD });
    assert.equal(r.status, 200);
    tokens[k] = r.body.token;
    me[k] = r.body.user;
  }
});

after(async () => {
  server && server.close();
  await disconnectDB();
  await mongo.stop();
});

describe('Seeded identifiers', () => {
  test('every officer has a PIS Number for the role and a Belt Number for the rank', async () => {
    const users = await M.User.find({}).lean();
    assert.ok(users.length >= 28);
    for (const u of users) {
      assert.match(u.pisNumber, PIS[u.role], u.email);
      if (BELT[u.rank]) assert.match(u.beltNumber, BELT[u.rank], u.email);
      else assert.equal(u.beltNumber, undefined, `${u.rank} carries no Belt Number`);
      assert.ok(u.badgeNumber);
    }
    assert.ok(new Set(users.filter((u) => u.role === 'IO').map((u) => u.rank)).size > 1, 'IOs have different ranks');
  });

  test('all numbers are unique', async () => {
    const users = await M.User.find({}).lean();
    const all = users.flatMap((u) => [u.pisNumber, u.beltNumber]).filter(Boolean);
    assert.equal(new Set(all).size, all.length);
  });

  test('the database rejects a duplicate PIS Number and accepts accounts without one', async () => {
    const [a, b, c] = await M.User.find({ role: 'IO' }).limit(3).lean();
    await assert.rejects(M.User.updateOne({ _id: b._id }, { $set: { pisNumber: a.pisNumber } }), { code: 11000 });
    await M.User.updateMany({ _id: { $in: [b._id, c._id] } }, { $unset: { pisNumber: '' } });
    await M.User.updateOne({ _id: b._id }, { $set: { pisNumber: b.pisNumber } });
    await M.User.updateOne({ _id: c._id }, { $set: { pisNumber: c.pisNumber } });
  });
});

describe('Responses', () => {
  test('sign-in and profile return the officer their own numbers and no secrets', async () => {
    for (const k of Object.keys(tokens)) {
      const { user } = await get('/api/auth/me', k);
      assert.match(user.pisNumber, PIS[user.role]);
      assert.equal(me[k].pisNumber, user.pisNumber);
      assert.equal(user.passwordHash, undefined);
      assert.equal(user.tokenVersion, undefined);
    }
  });

  test('assignment, station and case views carry both numbers', async () => {
    const full = (o) => assert.ok(o.name && o.rank && o.beltNumber && o.pisNumber, JSON.stringify(o));
    (await get('/api/work/officers', 'sho')).items.forEach(full);
    (await get('/api/work/assignments', 'sho')).items.forEach((a) => [a.newIO, a.assignedBy].forEach(full));
    const c = (await get('/api/cases?limit=1&status=AWAITING_REVIEW', 'io')).items[0];
    const detail = (await get(`/api/cases/${c._id}`, 'io')).case;
    [detail.assignedIO, detail.assignedSHO].forEach(full);
    (await get(`/api/cases/${c._id}/assignments`, 'io')).items.forEach((a) => full(a.newIO));
    const station = await get(`/api/org/stations/${me.sho.policeStation._id}`, 'acp');
    full(station.sho);
    station.officers.forEach(full);
    const sub = await get(`/api/org/subdivisions/${me.acp.subdivision._id}`, 'dcp');
    assert.match(sub.acp.pisNumber, PIS.ACP);
  });

  test('lists and the dashboard do not carry PIS Numbers', async () => {
    for (const url of ['/api/cases', '/api/dashboard', '/api/work/notifications']) {
      assert.ok(!JSON.stringify(await get(url, 'sho')).includes('pisNumber'), url);
    }
  });

  test('officers outside the jurisdiction stay out of reach', async () => {
    const other = await M.PoliceStation.findOne({ subdivision: { $ne: me.acp.subdivision._id } }).lean();
    assert.equal((await api('GET', `/api/org/stations/${other._id}`, tokens.acp)).status, 403);
    assert.equal((await api('GET', '/api/work/officers', tokens.io)).status, 403);
    const own = (await get('/api/work/officers', 'sho')).items;
    assert.ok(own.every((o) => o.policeStation._id === me.sho.policeStation._id));
  });

  test('neither number works for signing in', async () => {
    for (const id of [me.io.pisNumber, me.io.beltNumber]) {
      assert.notEqual((await api('POST', '/api/auth/login', null, { email: id, password: DEMO_PASSWORD })).status, 200);
    }
  });
});

describe('Back-fill of existing accounts', () => {
  let seeded;

  before(async () => {
    seeded = await snapshot();
    await M.User.collection.dropIndex('pisNumber_1');
    await M.User.updateMany({}, { $unset: { beltNumber: '', pisNumber: '' } }, { timestamps: false });
    await M.User.collection.updateOne({ email: 'dcp@pcims.demo' }, { $set: { email: 'someone@example.org' } });
  });

  test('a dry run changes nothing', async () => {
    assert.equal(await needsOfficerIds(), true);
    const old = await snapshot();
    const r = await fillOfficerIds({ dryRun: true });
    assert.ok(r.toFill > 0);
    assert.deepEqual(await snapshot(), old);
  });

  test('restores the numbers of the seed and leaves other accounts and fields alone', async () => {
    await fillOfficerIds();
    const now = await snapshot();
    for (const [i, u] of now.entries()) {
      if (u.email === 'someone@example.org') assert.equal(u.pisNumber, undefined);
      else assert.deepEqual(u, seeded[i]);
    }
    assert.ok((await M.User.collection.indexes()).some((i) => i.name === 'pisNumber_1' && i.unique));
  });

  test('a second run changes nothing, and a number entered by hand is kept', async () => {
    assert.equal(await needsOfficerIds(), false);
    await M.User.updateOne({ email: 'io.bravo@pcims.demo' }, { $set: { beltNumber: 'D/0001' }, $unset: { pisNumber: '' } });
    assert.equal((await fillOfficerIds()).toFill, 1);
    const u = await M.User.findOne({ email: 'io.bravo@pcims.demo' }).lean();
    assert.equal(u.beltNumber, 'D/0001');
    assert.match(u.pisNumber, PIS.IO);
    assert.equal((await fillOfficerIds()).toFill, 0);
  });
});
