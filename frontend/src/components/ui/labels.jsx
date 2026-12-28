import { Link } from 'react-router-dom';
import { STATUS_LABELS } from '../../lib/format';

const TONE = {
  neutral: 'bg-steel-50 text-ink-2 border-steel-200',
  info: 'bg-brand-50 text-brand-700 border-brand-200',
  ok: 'bg-ok-bg text-ok border-ok-line',
  warn: 'bg-warn-bg text-warn border-warn-line',
  bad: 'bg-bad-bg text-bad border-bad-line',
};

export function Tag({ tone = 'neutral', children }) {
  return <span className={`inline-flex items-center gap-1.5 h-[22px] px-2 rounded-xs border text-[12px] leading-none font-bold whitespace-nowrap align-middle ${TONE[tone]}`}>{children}</span>;
}

const STATUS_TONE = {
  PENDING_ASSIGNMENT: 'neutral',
  ASSIGNED: 'info',
  UNDER_INVESTIGATION: 'info',
  AWAITING_REVIEW: 'warn',
  ACTION_REQUIRED: 'bad',
  COMPLETED: 'ok',
  CLOSED: 'ok',
};

export function StatusBadge({ status }) {
  return (
    <Tag tone={STATUS_TONE[status]}>
      <span className="size-[6px] rounded-full bg-current" aria-hidden />
      {STATUS_LABELS[status] || status}
    </Tag>
  );
}

export function ReviewTag({ status }) {
  if (status === 'REVIEWED') return <Tag tone="ok">Reviewed</Tag>;
  if (status === 'ACTION_REQUESTED') return <Tag tone="bad">Action requested</Tag>;
  return <Tag tone="warn">Pending review</Tag>;
}

const INSTRUCTION = { OPEN: ['warn', 'Open'], RESPONDED: ['info', 'Responded'], CLOSED: ['neutral', 'Closed'] };

export function InstructionTag({ status }) {
  const [tone, label] = INSTRUCTION[status] || ['neutral', status];
  return <Tag tone={tone}>{label}</Tag>;
}

export function AssignmentTag({ type }) {
  return type === 'ASSIGN' ? <Tag tone="info">Assigned</Tag> : <Tag tone="warn">Reassigned</Tag>;
}

/** Case number, linked to the case. `tab` opens a section of the case. */
export function CaseRef({ id, tab, children }) {
  return (
    <Link to={`/cases/${id}${tab ? `?tab=${tab}` : ''}`} className="link font-bold tabular-nums whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
      {children}
    </Link>
  );
}
