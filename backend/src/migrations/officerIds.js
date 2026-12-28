/**
 * Gives existing demonstration accounts a synthetic Belt Number and PIS Number.
 *
 *   npm run migrate:officer-ids -- --dry-run    report what would change, write nothing
 *   npm run migrate:officer-ids                 fill in the missing numbers
 *
 * Only accounts with a @pcims.demo address are touched, and only fields that are empty. Safe to run
 * repeatedly. New databases get the numbers from the seed script.
 */
const { User } = require('../models');
const { officerIdsFor } = require('../utils/officerIds');

const DEMO_ACCOUNTS = { email: /@pcims\.demo$/ };

/** True when a demonstration account has no PIS Number yet. */
async function needsOfficerIds() {
  return !!(await User.exists({ ...DEMO_ACCOUNTS, pisNumber: null }));
}

async function fillOfficerIds({ dryRun = false, log = () => {} } = {}) {
  const all = await User.find({}).select('beltNumber pisNumber').lean();
  const taken = new Set(all.flatMap((u) => [u.beltNumber, u.pisNumber]).filter(Boolean));
  const accounts = await User.find(DEMO_ACCOUNTS).select('email rank role beltNumber pisNumber').sort({ email: 1 }).lean();

  const ops = [];
  for (const u of accounts) {
    const missing = Object.entries(officerIdsFor(u, taken)).filter(([field, value]) => value && !u[field]);
    // Matching on the empty field means a number entered in the meantime is kept.
    for (const [field, value] of missing) ops.push({ updateOne: { filter: { _id: u._id, [field]: null }, update: { $set: { [field]: value } } } });
  }
  const result = { dryRun, accounts: accounts.length, toFill: ops.length };
  log(`Demonstration accounts: ${accounts.length}. Belt and PIS Numbers to fill in: ${ops.length}.`);
  if (dryRun) {
    log('Dry run: nothing was changed.');
    return result;
  }
  // The unique index goes in first, so a duplicate can never be stored.
  await User.collection.createIndex(...User.PIS_INDEX);
  if (ops.length) await User.collection.bulkWrite(ops, { ordered: false });
  log('Done.');
  return result;
}

module.exports = { fillOfficerIds, needsOfficerIds };

if (require.main === module) require('./cli')(fillOfficerIds);
