import { useState } from 'react';
import { FolderOpen, IdCard } from 'lucide-react';
import { ROLE_LABELS, beltNumberOf, officerName, pisNumberOf } from '../../lib/format';
import { Button, DL, LinkButton, Modal } from '../ui';

/** Rank and name with the Belt Number below, for places where an officer has to be told apart from others. */
export function OfficerIdentity({ officer, className = '' }) {
  return (
    <span className={`block min-w-0 ${className}`}>
      <span className="block font-bold text-navy-900">{officerName(officer)}</span>
      <span className="block text-[13px] leading-[18px] text-ink-3">Belt No. <span className="tabular-nums">{beltNumberOf(officer)}</span></span>
    </span>
  );
}

/** The two personnel numbers side by side, set larger than ordinary values. */
export function OfficerNumbers({ officer, className = '' }) {
  return (
    <dl className={`grid grid-cols-2 gap-px rounded-xs border border-brand-200 bg-brand-200 overflow-hidden ${className}`}>
      {[['Belt Number', beltNumberOf(officer)], ['PIS Number', pisNumberOf(officer)]].map(([label, value]) => (
        <div key={label} className="px-4 py-2.5 bg-brand-50">
          <dt className="text-[13px] leading-[18px] text-ink-3">{label}</dt>
          <dd className={`mt-0.5 font-bold text-navy-900 tabular-nums ${/\d/.test(value) ? 'text-[17px] leading-6 tracking-[0.02em]' : 'leading-6'}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Everything that identifies one officer. `posting` is the unit, `extra` adds [label, value] rows. */
export function OfficerDetails({ officer, posting, extra = [] }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-[19px] leading-6 font-bold text-navy-900">{officer.name}</p>
        <p className="mt-0.5 text-ink-2">{officer.rank}{officer.role && officer.rank !== ROLE_LABELS[officer.role] && `, ${ROLE_LABELS[officer.role]}`}</p>
      </div>
      <OfficerNumbers officer={officer} />
      <DL items={[posting && ['Posting', posting], officer.phone && ['Phone', officer.phone], ...extra].filter(Boolean)} />
    </div>
  );
}

/**
 * Officer's name that opens the officer's details, so that lists stay short. `casesLink` adds a way to
 * the officer's cases for roles that can see them.
 */
export function OfficerName({ officer, posting, casesLink, className = '' }) {
  const [open, setOpen] = useState(false);
  if (!officer) return '-';
  return (
    <>
      <LinkButton className={`whitespace-nowrap ${className}`} aria-haspopup="dialog" title="Show officer details" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        {officerName(officer)}
      </LinkButton>
      {open && (
        // React passes clicks in the dialog on to the table row around the name, so stop them here.
        <span onClick={(e) => e.stopPropagation()}>
          <Modal
            open
            title="Officer details"
            width="max-w-md"
            onClose={() => setOpen(false)}
            footer={
              <>
                {casesLink && <Button icon={FolderOpen} to={casesLink}>View cases</Button>}
                <Button variant="primary" onClick={() => setOpen(false)}>Close</Button>
              </>
            }
          >
            <OfficerDetails officer={officer} posting={posting} />
          </Modal>
        </span>
      )}
    </>
  );
}

/** Summary of a chosen officer with the PIS Number on request, used while assigning a case. */
export function OfficerSummary({ officer, note }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xs border border-brand-200 bg-brand-50">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <div>
          <OfficerIdentity officer={officer} />
          {note && <p className="text-[13px] leading-[18px] text-ink-3">{note}</p>}
        </div>
        <Button size="sm" icon={IdCard} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? 'Hide details' : 'Details'}</Button>
      </div>
      {expanded && (
        <DL
          className="px-4 py-3 border-t border-brand-200 animate-fade"
          items={[['PIS Number', <b className="tabular-nums">{pisNumberOf(officer)}</b>], ['Rank', officer.rank], ['Official email', officer.email], ['Phone', officer.phone]]}
        />
      )}
    </div>
  );
}
