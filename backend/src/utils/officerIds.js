/**
 * Synthetic Belt and PIS Numbers for the demonstration accounts.
 *
 * Every number is invented. The patterns below are conventions for the demo data only. They are not
 * rules for real personnel records, so the User model does not validate against them, and neither
 * number is ever used for sign-in or access control.
 *
 * A number is derived from the account's email address, so the seed script and the back-fill give the
 * same officer the same numbers.
 */
const { createHash } = require('crypto');
const { ROLES } = require('../models/constants');

/** Fields returned wherever the details of an officer can be opened. */
const OFFICER_FIELDS = 'name rank role badgeNumber beltNumber pisNumber phone';

const PIS_PREFIX = { [ROLES.DCP]: '12', [ROLES.ACP]: '13', [ROLES.SHO]: '16', [ROLES.IO]: '28' };

// The Belt Number follows the officer's rank, not the application role. Ranks not listed have none.
const BELT_FORMATS = {
  Inspector: [(n) => `D-I/${n(3)}`],
  'Sub-Inspector': [(n) => `D/${n(4)}`],
  'Assistant Sub-Inspector': [(n) => `${n(4)}/D`, (n) => `${n(4)}/DAP`],
};

const hash = (text) => createHash('sha256').update(text).digest().readUInt32BE(0);
/** `length` digits taken from the hash of `text`, never starting with 0. */
const digits = (text, length) => {
  const low = 10 ** (length - 1);
  return String(low + (hash(text) % (9 * low)));
};

function firstFree(make, taken) {
  for (let attempt = 0; ; attempt += 1) {
    const value = make(attempt);
    if (!taken.has(value)) {
      taken.add(value);
      return value;
    }
  }
}

/**
 * Returns { beltNumber, pisNumber } for an account. `taken` is a set shared by the whole run that
 * keeps the numbers unique. beltNumber is undefined for ranks that do not carry one.
 */
function officerIdsFor({ email, rank, role }, taken) {
  const formats = BELT_FORMATS[rank];
  const beltNumber = formats && firstFree((i) => formats[hash(`${email}|format`) % formats.length]((len) => digits(`${email}|belt|${i}`, len)), taken);
  // Third and fourth digits stay within 41 to 59, so the numbers are recognisably made up.
  const pisNumber = PIS_PREFIX[role] && firstFree((i) => `${PIS_PREFIX[role]}${41 + (hash(`${email}|series|${i}`) % 19)}${digits(`${email}|pis|${i}`, 4)}`, taken);
  return { beltNumber, pisNumber };
}

module.exports = { officerIdsFor, OFFICER_FIELDS };
