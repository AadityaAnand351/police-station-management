import { useParams } from 'react-router-dom';
import { useApi } from '../../lib/useApi';
import { usePageMeta } from '../../components/layout/PageMeta';
import { useAuth } from '../../context/AuthContext';
import { Panel, Spinner, ErrorState, StatStrip, DL, ReadOnlyNotice } from '../../components/ui';
import { OfficerName } from '../../components/officers';
import { StationStatsTable } from '../../components/cases/tables';

export default function SubdivisionDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(`/org/subdivisions/${id}`);
  const name = data?.subdivision.name || 'Subdivision';
  usePageMeta(
    user.role === 'ACP' ? `Police Stations: ${name}` : name,
    user.role === 'DCP' ? [{ label: 'Subdivisions and Police Stations', to: '/subdivisions' }, { label: name }] : [{ label: 'Police Stations' }]
  );
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const t = data.overview.totals;
  const q = `/cases?subdivision=${id}`;

  return (
    <div className="space-y-5">
      <ReadOnlyNotice />
      <Panel title="Subdivision details">
        <DL cols={3} items={[['Subdivision', name], ['District', data.subdivision.district?.name], ['Assistant Commissioner of Police', <OfficerName officer={data.acp} posting={name} />]]} />
      </Panel>
      <Panel title="Case position" noPad>
        <StatStrip
          items={[
            { label: 'Total cases', value: t.total, to: q },
            { label: 'Active', value: t.active, to: `${q}&state=active` },
            { label: 'Completed', value: t.completed, to: `${q}&state=completed` },
            { label: 'Awaiting review', value: t.awaitingReview, to: `${q}&status=AWAITING_REVIEW`, pending: true },
            { label: 'No recent progress', value: t.stale, to: `${q}&stale=true`, pending: true },
          ]}
        />
      </Panel>
      <Panel title="Police stations" noPad>
        <StationStatsTable rows={data.stations} />
      </Panel>
    </div>
  );
}
