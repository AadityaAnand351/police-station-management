/**
 * Converts case references from the old format (INT/ALP/2026/0001) to the current one (0001/2026).
 *
 *   npm run migrate:case-refs -- --dry-run    report what would change, write nothing
 *   npm run migrate:case-refs                 convert
 *
 * Safe to run repeatedly, and safe to re-run if it was interrupted. No record is deleted and
 * numbers are kept: INT/ALP/2026/0007 becomes 0007/2026 at the same police station.
 *
 * Steps: check for clashes; replace the old global unique index on caseRef with a unique index on
 * police station + caseRef; convert cases; convert references quoted in audit log summaries (they
 * are shown on case timelines); make sure each station/year counter is not behind its cases.
 */
const { Case, AuditLog, Counter, PoliceStation } = require('../models');
const { formatCaseRef, parseCaseRef, sequenceKey } = require('../utils/caseRef');

const OLD_REF = /^INT\/[A-Z0-9]+\/(\d{4})\/(\d+)$/;
const OLD_REF_IN_TEXT = /INT\/[A-Z0-9]+\/(\d{4})\/(\d+)/g;
const OLD_INDEX = 'caseRef_1';
const NEW_INDEX = { policeStation: 1, caseRef: 1 };
const BATCH = 500;

const convertText = (s) => s.replace(OLD_REF_IN_TEXT, (_, year, seq) => formatCaseRef(Number(seq), year));

async function hasOldIndex() {
  const indexes = await Case.collection.indexes().catch((e) => {
    if (e.codeName === 'NamespaceNotFound') return [];
    throw e;
  });
  return indexes.some((i) => i.name === OLD_INDEX && i.unique);
}

/** True when the database still holds old references or the old global unique index. */
async function needsMigration() {
  return (await hasOldIndex()) || !!(await Case.exists({ caseRef: OLD_REF }));
}

async function writeInBatches(collection, ops) {
  let modified = 0;
  for (let i = 0; i < ops.length; i += BATCH) {
    modified += (await collection.bulkWrite(ops.slice(i, i + BATCH), { ordered: false })).modifiedCount;
  }
  return modified;
}

async function migrateCaseRefs({ dryRun = false, log = () => {} } = {}) {
  const cases = await Case.find({}).select('caseRef refYear policeStation').lean();

  // Work out every new reference first and stop before writing if two cases would share one.
  const seen = new Map();
  const clashes = [];
  const highest = new Map(); // station id + year -> highest number in use
  const caseOps = [];
  let toConvert = 0;
  for (const c of cases) {
    const caseRef = convertText(c.caseRef);
    const parsed = parseCaseRef(caseRef);
    const key = `${c.policeStation}|${caseRef}`;
    if (seen.has(key)) clashes.push(`${seen.get(key)} and ${c.caseRef}`);
    seen.set(key, c.caseRef);
    if (!parsed) continue;
    const counter = `${c.policeStation}|${parsed.year}`;
    highest.set(counter, Math.max(highest.get(counter) || 0, parsed.seq));
    if (caseRef !== c.caseRef) toConvert += 1;
    if (caseRef !== c.caseRef || c.refYear !== parsed.year) {
      // Matching on the old value means a case changed in the meantime is left alone.
      caseOps.push({ updateOne: { filter: { _id: c._id, caseRef: c.caseRef }, update: { $set: { caseRef, refYear: parsed.year } } } });
    }
  }
  if (clashes.length) {
    throw new Error(`Nothing was changed. These references would clash within one police station: ${clashes.join('; ')}`);
  }

  const logs = await AuditLog.find({ summary: /INT\/[A-Z0-9]+\/\d{4}\/\d+/ }).select('summary').lean();
  const logOps = logs.map((l) => ({
    updateOne: { filter: { _id: l._id, summary: l.summary }, update: { $set: { summary: convertText(l.summary) } } },
  }));
  const oldIndex = await hasOldIndex();

  const result = { dryRun, cases: cases.length, toConvert, timelineEntries: logOps.length, oldIndex };
  log(`Cases: ${cases.length}, to convert: ${toConvert}. Timeline entries to convert: ${logOps.length}. Old global index present: ${oldIndex ? 'yes' : 'no'}.`);
  if (dryRun) {
    log('Dry run: nothing was changed.');
    return result;
  }

  // The new index goes in before the old one is dropped, so uniqueness is enforced throughout.
  await Case.collection.createIndex(NEW_INDEX, { unique: true });
  if (oldIndex) await Case.collection.dropIndex(OLD_INDEX);

  // Written through the driver so updatedAt and lastActivityAt keep their values.
  await writeInBatches(Case.collection, caseOps);
  await writeInBatches(AuditLog.collection, logOps);

  const stations = new Map((await PoliceStation.find({}).select('code').lean()).map((s) => [String(s._id), s.code]));
  for (const [key, seq] of highest) {
    const [stationId, year] = key.split('|');
    if (!stations.has(stationId)) continue;
    await Counter.updateOne({ key: sequenceKey(stations.get(stationId), year) }, { $max: { seq } }, { upsert: true });
  }
  log('Done. Case references now use the NNNN/YYYY format.');
  return result;
}

module.exports = { migrateCaseRefs, needsMigration };

if (require.main === module) require('./cli')(migrateCaseRefs);
