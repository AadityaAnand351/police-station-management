import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { usePageMeta } from '../components/layout/PageMeta';
import { Button, CaseRef, EmptyState, ErrorState, FilterButtons, InstructionTag, Panel, Spinner, StatusBadge, Table, Tag, Td, Th, Tr } from '../components/ui';
import { fmtDate, officerName, plainText } from '../lib/format';

const FILTERS = [['open', 'Open'], ['responded', 'Responded'], ['closed', 'Closed'], ['all', 'All']];

export default function Instructions() {
  usePageMeta(
    'Instructions',
    [{ label: 'Instructions' }],
    'Instructions and requests for additional action issued by the SHO on cases assigned to you. Open a case to view the full review history and respond.'
  );
  const [status, setStatus] = useState('open');
  const { data, loading, error, reload } = useApi('/work/instructions', { status });

  return (
    <Panel
      title="Supervisory instructions"
      noPad
      actions={
        <FilterButtons label="Instruction state" options={FILTERS} value={status} onChange={setStatus} />
      }
    >
      {loading ? <Spinner /> : error ? <div className="p-5"><ErrorState message={error} onRetry={reload} /></div> : !data.items.length ? (
        <EmptyState title={status === 'open' ? 'No open instructions' : 'No instructions'} text="Instructions issued by your SHO will appear here." />
      ) : (
        <Table>
          <thead><tr><Th>Type</Th><Th>Case No.</Th><Th>Instruction</Th><Th>Issued by</Th><Th>Issued</Th><Th>Due</Th><Th>State</Th><Th>Case status</Th><Th /></tr></thead>
          <tbody>
            {data.items.map((i) => {
              const overdue = i.status === 'OPEN' && i.dueDate && new Date(i.dueDate) < new Date();
              return (
                <Tr key={i._id}>
                  <Td>{i.type === 'ACTION_REQUEST' ? <Tag tone="bad">Additional action</Tag> : <Tag tone="info">Instruction</Tag>}</Td>
                  <Td><CaseRef id={i.case._id} tab="reviews">{i.case.caseRef}</CaseRef></Td>
                  <Td className="min-w-[260px]">{plainText(i.message.split('\n').at(-1))}</Td>
                  <Td className="whitespace-nowrap">{officerName(i.issuedBy)}</Td>
                  <Td className="whitespace-nowrap">{fmtDate(i.issuedAt)}</Td>
                  <Td className={`whitespace-nowrap ${overdue ? 'text-bad font-bold' : ''}`}>{i.dueDate ? fmtDate(i.dueDate) : '-'}{overdue ? ' (overdue)' : ''}</Td>
                  <Td><InstructionTag status={i.status} /></Td>
                  <Td><StatusBadge status={i.case.status} /></Td>
                  <Td className="py-1.5 text-right">{i.status === 'OPEN' && <Button variant="primary" size="sm" to={`/cases/${i.case._id}?tab=reviews`}>Respond</Button>}</Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Panel>
  );
}
