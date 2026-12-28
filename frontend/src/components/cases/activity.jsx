import {
  ArrowLeftRight, CircleAlert, ClipboardCheck, ClipboardList, FileCheck, FilePlus2, FileText,
  ListChecks, MessageSquare, Paperclip, PencilLine, Reply, UserCheck,
} from 'lucide-react';
import { EVENT_LABELS, ROLE_LABELS, fmtDate, fmtTime, plainText } from '../../lib/format';
import { CaseRef, Table, Td, Th, Tr } from '../ui';

const ICONS = {
  CASE_CREATED: FilePlus2,
  CASE_UPDATED: PencilLine,
  CASE_ASSIGNED: UserCheck,
  CASE_REASSIGNED: ArrowLeftRight,
  STATUS_CHANGED: ListChecks,
  PROGRESS_REPORT_SUBMITTED: FileText,
  REPORT_REVIEWED: FileCheck,
  ACTION_REQUESTED: CircleAlert,
  COMMENT_ADDED: MessageSquare,
  INSTRUCTION_ISSUED: ClipboardList,
  INSTRUCTION_RESPONDED: Reply,
  INSTRUCTION_CLOSED: ClipboardCheck,
  DOCUMENT_UPLOADED: Paperclip,
};
// Colour only where the event asks for something or completes it.
const TONES = {
  ACTION_REQUESTED: 'bg-bad-bg text-bad',
  REPORT_REVIEWED: 'bg-ok-bg text-ok',
  INSTRUCTION_CLOSED: 'bg-ok-bg text-ok',
};

function EventIcon({ action }) {
  const Icon = ICONS[action] || FileText;
  return (
    <span className={`flex items-center justify-center shrink-0 size-7 rounded-xs ${TONES[action] || 'bg-brand-75 text-brand-700'}`} aria-hidden>
      <Icon size={15} strokeWidth={2} />
    </span>
  );
}

// The event is already named, so the details do not repeat it.
const details = (e) =>
  plainText(e.summary)
    .replace(/^Status changed: /, 'From ')
    .replace(/^(Instruction issued|Comment added|Document uploaded|IO responded to instruction): /, '')
    .replace(/^Case details updated \((.*)\)$/, 'Changed: $1');

/**
 * Register of recorded case events, used on the dashboard and as the case timeline.
 * `showCase` and `showStation` add the columns needed when the events belong to several cases.
 */
export function ActivityRegister({ items, showCase = false, showStation = false }) {
  return (
    <>
      <div className="hidden md:block">
        <Table>
          <thead>
            <tr>
              <Th>Date and time</Th>
              {showCase && <Th>Case No.</Th>}
              {showStation && <Th>Police station</Th>}
              <Th>Activity</Th>
              <Th>Details</Th>
              <Th>Officer</Th>
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <Tr key={e._id}>
                <Td className="whitespace-nowrap tabular-nums">
                  {fmtDate(e.at)}
                  <span className="block text-[13px] text-ink-3">{fmtTime(e.at)}</span>
                </Td>
                {showCase && <Td><CaseRef id={e.case._id}>{e.case.caseRef}</CaseRef></Td>}
                {showStation && <Td className="whitespace-nowrap">{e.case.policeStation?.name}</Td>}
                <Td className="whitespace-nowrap">
                  <span className="flex items-center gap-2.5 h-7 -mt-[3px] font-bold text-ink"><EventIcon action={e.action} />{EVENT_LABELS[e.action] || e.action}</span>
                </Td>
                <Td className="w-full min-w-[260px] text-ink-2">
                  {details(e)}
                  {e.details?.remarks && <span className="block text-[13px] text-ink-3">Remarks: {plainText(e.details.remarks)}</span>}
                </Td>
                <Td className="whitespace-nowrap">
                  {e.userName || '-'}
                  {e.role && <span className="block text-[13px] text-ink-3">{ROLE_LABELS[e.role]}</span>}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </div>
      <ul className="md:hidden divide-y divide-line">
        {items.map((e) => (
          <li key={e._id} className="flex gap-3 px-5 py-3">
            <EventIcon action={e.action} />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-ink">{EVENT_LABELS[e.action] || e.action}</p>
              <p className="text-ink-2 break-words">{details(e)}</p>
              {e.details?.remarks && <p className="text-[13px] text-ink-3">Remarks: {plainText(e.details.remarks)}</p>}
              <p className="mt-1 text-[13px] text-ink-3">
                {showCase && <>Case No. <CaseRef id={e.case._id}>{e.case.caseRef}</CaseRef>{showStation && `, ${e.case.policeStation?.name}`}<br /></>}
                {e.userName}{e.role && ` (${e.role})`}, {fmtDate(e.at)}, {fmtTime(e.at)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
