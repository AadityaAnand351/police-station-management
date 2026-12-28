import { DL, LinkButton, Panel, StatusBadge, TextBlock } from '../../../components/ui';
import { OfficerName } from '../../../components/officers';
import { fmtDate, fmtDateTime } from '../../../lib/format';

export function OverviewTab({ detail, onTab }) {
  const c = detail.case;
  const k = detail.counts;
  const summary = [
    ['Progress reports submitted', k.reports, 'progress'],
    ['Reports awaiting SHO review', k.pendingReports, 'progress', k.pendingReports > 0],
    ['Open instructions', k.openInstructions, 'reviews', k.openInstructions > 0],
    ['Documents on file', k.documents, 'documents'],
    ['Assignment records', k.assignments, 'officers'],
  ];
  return (
    <div className="grid xl:grid-cols-[1.6fr_1fr] gap-5 items-start">
      <Panel title="Case particulars">
        <DL
          cols={3}
          items={[
            ['Case No.', c.caseRef],
            ['Category', c.category],
            ['Registration date', fmtDate(c.registrationDate)],
            ['Current status', <StatusBadge status={c.status} />],
            ['Last updated', fmtDateTime(c.lastActivityAt)],
            ['Location of occurrence', c.location],
            ['Complainant', c.complainantName],
            ['Completed on', c.completedAt ? fmtDate(c.completedAt) : '-'],
            ['Police station', c.policeStation?.name],
            ['Subdivision', c.subdivision?.name],
            ['District', c.district?.name],
          ]}
        />
        <TextBlock label="Description" className="mt-5 pt-4 border-t border-line">{c.description}</TextBlock>
      </Panel>
      <div className="space-y-5 min-w-0">
        <Panel title="Investigation summary" noPad>
          <ul className="divide-y divide-line">
            {summary.map(([label, n, tab, waiting]) => (
              <li key={label} className="flex items-center justify-between gap-4 px-5 py-2.5">
                <LinkButton onClick={() => onTab(tab)}>{label}</LinkButton>
                <span className={`text-[16px] leading-6 font-bold tabular-nums ${waiting ? 'text-warn' : 'text-navy-900'}`}>{n}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Officers">
          <DL
            items={[
              ['Investigating Officer', c.assignedIO ? <OfficerName officer={c.assignedIO} posting={c.policeStation?.name} /> : <span className="text-bad">Not assigned</span>],
              ['Assigned on', c.assignedAt ? fmtDate(c.assignedAt) : '-'],
              ['Supervising SHO', <OfficerName officer={c.assignedSHO} posting={c.policeStation?.name} />],
              ['Record created by', <OfficerName officer={c.createdBy} posting={c.policeStation?.name} />],
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}
