/**
 * Case reference format: NNNN/YYYY (for example 0001/2026).
 *
 * NNNN is a running number that is specific to one police station and one registration year.
 * The reference does not name the station, so it is only unique together with the station.
 * These are synthetic prototype identifiers, not official FIR registrations.
 */
const TIME_ZONE = 'Asia/Kolkata';
const yearFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric' });

/** Calendar year of a registration date in Indian time, whatever time zone the server runs in. */
const registrationYear = (date) => Number(yearFormat.format(new Date(date)));

const formatCaseRef = (seq, year) => `${String(seq).padStart(4, '0')}/${year}`;

/** Returns { seq, year } for a reference in the current format, otherwise null. */
function parseCaseRef(ref) {
  const m = /^(\d{4,})\/(\d{4})$/.exec(ref || '');
  return m ? { seq: Number(m[1]), year: Number(m[2]) } : null;
}

/** Key of the counter that numbers the cases of one station in one year. */
const sequenceKey = (stationCode, year) => `case:${stationCode}:${year}`;

module.exports = { registrationYear, formatCaseRef, parseCaseRef, sequenceKey };
