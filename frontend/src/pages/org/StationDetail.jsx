import { Link, useParams } from 'react-router-dom';
import { useApi } from '../../lib/useApi';
import { usePageMeta } from '../../components/layout/PageMeta';
import { useAuth } from '../../context/AuthContext';
import { Panel, Spinner, ErrorState, StatStrip, DL, ReadOnlyNotice } from '../../components/ui';
import { OfficerName } from '../../components/officers';
import { OfficerTable, CaseMiniTable } from '../../components/cases/tables';

export default function StationDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(`/org/stations/${id}`);
  const cases = useApi('/cases', { station: id, limit: 10, sort: 'lastActivityAt', order: 'desc' });
  const st = data?.station;
  const crumbs = [];
  if (user.role === 'DCP') crumbs.push({ label: 'Subdivisions and Police Stations', to: '/subdivisions' });
  if (st && user.role !== 'SHO') crumbs.push({ label: st.subdivision.name, to: `/subdivisions/${st.subdivision._id}` });
  crumbs.push({ label: st?.name || 'Police station' });
  usePageMeta(st?.name || 'Police station', crumbs);

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const t = data.overview.totals;
  const q = `/cases?station=${id}`;

  return (
    <div className="space-y-5">
      {user.role !== 'SHO' && <ReadOnlyNotice />}
      <Panel title="Station details">
        <DL
          cols={3}
          items={[
            ['Police station', st.name],
            ['Subdivision', st.subdivision.name],
            ['District', user.district?.name],
            ['Station House Officer', <OfficerName officer={data.sho} posting={st.name} />],
            ['SHO contact', data.sho?.phone],
            ['Address', st.address],
          ]}
        />
      </Panel>
      <Panel title="Case position" noPad>
        <StatStrip
          items={[
            { label: 'Total cases', value: t.total, to: q },
            { label: 'Active', value: t.active, to: `${q}&state=active` },
            { label: 'Completed', value: t.completed, to: `${q}&state=completed` },
            { label: 'Pending assignment', value: t.pendingAssignment, to: `${q}&status=PENDING_ASSIGNMENT`, pending: true },
            { label: 'Awaiting review', value: t.awaitingReview, to: `${q}&status=AWAITING_REVIEW`, pending: true },
            { label: 'No recent progress', value: t.stale, to: `${q}&stale=true`, pending: true },
          ]}
        />
      </Panel>
      <Panel title="Recently updated cases" noPad actions={<Link className="link text-[13px]" to={q}>View all {t.total} cases</Link>}>
        {cases.loading && !cases.data ? <Spinner /> : <CaseMiniTable cases={cases.data?.items} />}
      </Panel>
      <Panel title="Investigating Officers" noPad>
        <OfficerTable rows={data.officers} posting={st.name} />
      </Panel>
    </div>
  );
}
