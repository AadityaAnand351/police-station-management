import { useApi } from '../../lib/useApi';
import { usePageMeta } from '../../components/layout/PageMeta';
import { useAuth } from '../../context/AuthContext';
import { Panel, Spinner, ErrorState, ReadOnlyNotice } from '../../components/ui';
import { StationStatsTable, SubdivisionTable } from '../../components/cases/tables';

export default function Subdivisions() {
  const { user } = useAuth();
  usePageMeta('Subdivisions and Police Stations', [{ label: 'Subdivisions and Police Stations' }]);
  const subs = useApi('/analytics/subdivisions');
  const stations = useApi('/analytics/stations');
  if (subs.loading || stations.loading) return <Spinner />;
  if (subs.error || stations.error) return <ErrorState message={subs.error || stations.error} />;

  return (
    <div className="space-y-5">
      <ReadOnlyNotice />
      <Panel title={`Subdivisions of ${user.district?.name}`} noPad>
        <SubdivisionTable rows={subs.data.items} />
      </Panel>
      <Panel title="Police stations" noPad>
        <StationStatsTable rows={stations.data.items} showSubdivision />
      </Panel>
    </div>
  );
}
