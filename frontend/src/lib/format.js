export const STATUS_LABELS = {
  PENDING_ASSIGNMENT: 'Pending Assignment',
  ASSIGNED: 'Assigned',
  UNDER_INVESTIGATION: 'Under Investigation',
  AWAITING_REVIEW: 'Awaiting Review',
  ACTION_REQUIRED: 'Action Required',
  COMPLETED: 'Investigation Completed',
  CLOSED: 'Closed',
};
/** Recorded case events, as shown on the case timeline and the dashboard. */
export const EVENT_LABELS = {
  CASE_CREATED: 'Case record created',
  CASE_UPDATED: 'Case details updated',
  CASE_ASSIGNED: 'Case assigned',
  CASE_REASSIGNED: 'Case reassigned',
  STATUS_CHANGED: 'Status changed',
  PROGRESS_REPORT_SUBMITTED: 'Progress report submitted',
  REPORT_REVIEWED: 'Report reviewed',
  ACTION_REQUESTED: 'Additional action requested',
  COMMENT_ADDED: 'Comment added',
  INSTRUCTION_ISSUED: 'Instruction issued',
  INSTRUCTION_RESPONDED: 'Instruction response',
  INSTRUCTION_CLOSED: 'Instruction closed',
  DOCUMENT_UPLOADED: 'Document uploaded',
};
export const STATUS_ORDER = Object.keys(STATUS_LABELS);
export const CLOSED_STATUSES = ['COMPLETED', 'CLOSED'];

export const CATEGORIES = [
  'Theft', 'Burglary', 'Robbery', 'Vehicle Theft', 'Chain Snatching',
  'Cyber Fraud', 'Cheating', 'Assault', 'Missing Person', 'Domestic Dispute',
];

export const ROLE_LABELS = {
  IO: 'Investigating Officer',
  SHO: 'Station House Officer',
  ACP: 'Assistant Commissioner of Police',
  DCP: 'Deputy Commissioner of Police',
};

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

export const fmtDate = (d) => (d ? dateFmt.format(new Date(d)) : '-');
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
export const fmtTime = (d) => (d ? timeFmt.format(new Date(d)) : '-');
export const fmtDateTime = (d) => (d ? dateTimeFmt.format(new Date(d)) : '-');

export function fmtRelative(d) {
  if (!d) return '-';
  const diff = Date.now() - new Date(d).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const days = Math.round(h / 24);
  if (days < 31) return `${days} day${days === 1 ? '' : 's'} ago`;
  return fmtDate(d);
}

/** Shows stored text with ordinary punctuation instead of em and en dashes. The record itself is unchanged. */
export const plainText = (s) => (s || '').replace(/(\d)\s*[\u2013\u2014]\s*(?=\d)/g, '$1-').replace(/\s*[\u2013\u2014]\s*/g, ', ').replace(/ \u2192 /g, ' to ');

export const officerName = (u) => (u ? `${u.rank ? abbrRank(u.rank) + ' ' : ''}${u.name}` : '-');

/* Supervisory ranks carry no Belt Number. Other officers without one simply have none on record. */
const NO_BELT_ROLES = ['ACP', 'DCP'];
const NOT_RECORDED = 'Not recorded';
export const beltNumberOf = (u) => u?.beltNumber || (NO_BELT_ROLES.includes(u?.role) ? 'Not applicable' : NOT_RECORDED);
export const pisNumberOf = (u) => u?.pisNumber || NOT_RECORDED;

export function abbrRank(rank = '') {
  const map = {
    'Sub-Inspector': 'SI',
    'Assistant Sub-Inspector': 'ASI',
    Inspector: 'Insp.',
    'Assistant Commissioner of Police': 'ACP',
    'Deputy Commissioner of Police': 'DCP',
  };
  return map[rank] || rank;
}

export const fmtBytes = (n) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInput(d = new Date()) {
  const dt = new Date(d);
  dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
  return dt.toISOString().slice(0, 16);
}

export const toDateInput = (d = new Date()) => toLocalInput(d).slice(0, 10);
