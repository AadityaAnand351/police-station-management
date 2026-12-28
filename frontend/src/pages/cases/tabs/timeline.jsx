import { useState } from 'react';
import { useApi } from '../../../lib/useApi';
import { ActivityRegister } from '../../../components/cases/activity';
import { EmptyState, ErrorState, Panel, Spinner } from '../../../components/ui';

const FILTERS = [
  ['', 'All events'],
  ['ASSIGN', 'Assignment and reassignment'],
  ['PROGRESS_REPORT_SUBMITTED', 'Progress reports'],
  ['REPORT_REVIEWED', 'Reviews'],
  ['ACTION_REQUESTED', 'Action requests'],
  ['INSTRUCTION_ISSUED', 'Instructions'],
  ['STATUS_CHANGED', 'Status changes'],
  ['DOCUMENT_UPLOADED', 'Documents'],
];

export function TimelineTab({ detail }) {
  const { data, loading, error, reload } = useApi(`/cases/${detail.case._id}/timeline`);
  const [filter, setFilter] = useState('');
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const items = data.items.filter((e) => !filter || e.action === filter || (filter === 'ASSIGN' && e.action.startsWith('CASE_') && e.action.includes('ASSIGN')));
  return (
    <Panel
      title="Case timeline"
      noPad
      subtitle={`${data.items.length} recorded events`}
      actions={
        <select className="input h-[30px] w-[230px] text-[13px]" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter events">
          {FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      }
    >
      {items.length ? <ActivityRegister items={items} /> : <EmptyState title="No events" />}
      <p className="px-5 py-3 border-t border-line bg-subtle text-[13px] text-ink-3">Timeline entries are generated from the system audit log and cannot be edited.</p>
    </Panel>
  );
}
