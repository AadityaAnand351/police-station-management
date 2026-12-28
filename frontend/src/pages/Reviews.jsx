import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { usePageMeta } from '../components/layout/PageMeta';
import { Button, CaseRef, EmptyState, ErrorState, Panel, Spinner, StatusBadge, Table, Tabs, Td, Th, Tr } from '../components/ui';
import { fmtDateTime, fmtDate, officerName, plainText } from '../lib/format';

export default function Reviews() {
  usePageMeta(
    'Pending Reviews',
    [{ label: 'Pending Reviews' }],
    'Progress reports submitted by IOs and responses to your instructions that need supervisory action. Open a case to record the review.'
  );
  const [tab, setTab] = useState('reports');
  const reports = useApi('/analytics/pending-reviews');
  const responded = useApi('/work/instructions', { status: 'responded' });
  const open = useApi('/work/instructions', { status: 'open' });

  return (
    <Panel noPad>
      <div className="-mt-px border-b border-line">
        <Tabs
          label="Pending work"
          active={tab}
          onChange={setTab}
          tabs={[
            { key: 'reports', label: 'Reports awaiting review', count: reports.data?.items.length, alert: !!reports.data?.items.length },
            { key: 'responded', label: 'IO responses to acknowledge', count: responded.data?.items.length, alert: !!responded.data?.items.length },
            { key: 'open', label: 'Open instructions', count: open.data?.items.length },
          ]}
        />
      </div>
      {tab === 'reports' &&
        (reports.loading ? <Spinner /> : reports.error ? <div className="p-5"><ErrorState message={reports.error} /></div> : !reports.data.items.length ? <EmptyState title="No reports awaiting review" /> : (
          <Table>
            <thead><tr><Th>Case No.</Th><Th>Case title</Th><Th>Report</Th><Th>Submitted by</Th><Th>Submitted</Th><Th align="right">Days pending</Th><Th /></tr></thead>
            <tbody>
              {reports.data.items.map((r) => (
                <Tr key={r._id}>
                  <Td><CaseRef id={r.case._id} tab="progress">{r.case.caseRef}</CaseRef></Td>
                  <Td className="min-w-[200px]">{plainText(r.case.title)}</Td>
                  <Td className="min-w-[200px]">No. {r.reportNumber}: {r.actionTaken}</Td>
                  <Td className="whitespace-nowrap">{officerName(r.submittedBy)}</Td>
                  <Td className="whitespace-nowrap">{fmtDateTime(r.submittedAt)}</Td>
                  <Td className={`text-right tabular-nums ${r.daysPending > 3 ? 'text-bad font-bold' : ''}`}>{r.daysPending}</Td>
                  <Td className="py-1.5 text-right"><Button variant="primary" size="sm" to={`/cases/${r.case._id}?tab=progress`}>Review</Button></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        ))}
      {(tab === 'responded' || tab === 'open') && (() => {
        const src = tab === 'responded' ? responded : open;
        if (src.loading) return <Spinner />;
        if (src.error) return <div className="p-5"><ErrorState message={src.error} /></div>;
        if (!src.data.items.length) return <EmptyState title={tab === 'responded' ? 'No responses awaiting acknowledgement' : 'No open instructions'} />;
        return (
          <Table>
            <thead><tr><Th>Case No.</Th><Th>Instruction</Th><Th>Issued to</Th><Th>Issued</Th><Th>Due</Th>{tab === 'responded' && <Th>Latest response</Th>}<Th>Case status</Th></tr></thead>
            <tbody>
              {src.data.items.map((i) => (
                <Tr key={i._id}>
                  <Td><CaseRef id={i.case._id} tab="reviews">{i.case.caseRef}</CaseRef></Td>
                  <Td className="min-w-[240px]">{plainText(i.message.split('\n').at(-1))}</Td>
                  <Td className="whitespace-nowrap">{officerName(i.issuedTo)}</Td>
                  <Td className="whitespace-nowrap">{fmtDate(i.issuedAt)}</Td>
                  <Td className={`whitespace-nowrap ${i.dueDate && new Date(i.dueDate) < new Date() && tab === 'open' ? 'text-bad font-bold' : ''}`}>{i.dueDate ? fmtDate(i.dueDate) : '-'}</Td>
                  {tab === 'responded' && <Td className="min-w-[220px]">{plainText(i.responses.at(-1)?.message)}</Td>}
                  <Td><StatusBadge status={i.case.status} /></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        );
      })()}
    </Panel>
  );
}
