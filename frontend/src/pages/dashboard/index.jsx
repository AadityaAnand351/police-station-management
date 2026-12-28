import { Building2, CircleAlert, ClipboardList, FileCheck, FolderOpen, History, UserPlus } from 'lucide-react';
import { useApi } from '../../lib/useApi';
import { useAuth } from '../../context/AuthContext';
import { usePageMeta } from '../../components/layout/PageMeta';
import { jurisdictionOf, widerJurisdictionOf } from '../../components/layout/Drawer';
import { DashboardActionTile, OperationalOverview, RecentActivityList } from '../../components/dashboard';
import { ErrorState } from '../../components/ui';
import { fmtDateTime } from '../../lib/format';

const RECENT = '/cases?view=recent&sort=lastActivityAt&order=desc';
const counted = (value, unit) => ({ value, unit: value === 1 ? unit : `${unit}s` });

/**
 * The four sections for each role. Every section opens an existing list. A count is the figure
 * returned by /dashboard for the same set of records that the list shows.
 */
function sectionsFor(user, data) {
  const t = data?.totals || {};
  const unit = jurisdictionOf(user);
  const recent = (text) => ({ kind: 'reference', icon: History, label: 'Recently Updated Cases', text, to: RECENT, action: 'Open latest updates' });
  switch (user.role) {
    case 'IO':
      return [
        { kind: 'records', icon: FolderOpen, label: 'My Assigned Cases', text: 'All cases assigned to you.', to: '/cases', action: 'Open case list', count: counted(t.total, 'case') },
        { kind: 'action', icon: ClipboardList, label: 'Show Pending Instructions', text: 'Open instructions from the SHO that need your response.', to: '/instructions', action: 'Open instructions', count: { value: t.openInstructions, unit: 'pending' }, pending: true },
        recent('Your cases, latest activity first.'),
        { kind: 'action', icon: FileCheck, label: 'Cases Awaiting Review', text: 'Cases with a progress report submitted for SHO review.', to: '/cases?status=AWAITING_REVIEW', action: 'Open case list', count: counted(t.awaitingReview, 'case') },
      ];
    case 'SHO':
      return [
        { kind: 'records', icon: FolderOpen, label: 'View Station Cases', text: `All case records of ${unit}.`, to: '/cases', action: 'Open case list', count: counted(t.total, 'case') },
        { kind: 'action', icon: FileCheck, label: 'Pending Reviews', text: 'Progress reports submitted by IOs for your review.', to: '/reviews', action: 'Open reviews', count: counted(t.pendingReviews, 'report'), pending: true },
        { kind: 'action', icon: UserPlus, label: 'Cases Pending Assignment', text: 'Cases that do not have an Investigating Officer.', to: '/assignment', action: 'Open case assignment', count: counted(t.pendingAssignment, 'case'), pending: true },
        recent('Station cases, latest activity first.'),
      ];
    default: {
      const stations = { kind: 'reference', icon: Building2, action: 'Open police stations', count: counted(t.stations, 'station') };
      return [
        { kind: 'records', icon: FolderOpen, label: 'View Cases', text: `All cases in ${unit}.`, to: '/cases', action: 'Open case list', count: counted(t.total, 'case') },
        user.role === 'DCP'
          ? { ...stations, label: 'Subdivisions and Police Stations', text: 'Case position of each subdivision and police station.', to: '/subdivisions' }
          : { ...stations, label: 'Police Stations', text: 'Case position of each police station in the subdivision.', to: `/subdivisions/${user.subdivision?._id}` },
        recent('Cases in your jurisdiction, latest activity first.'),
        { kind: 'action', icon: CircleAlert, label: 'Cases Requiring Attention', text: data ? `Active cases with no progress report in the last ${data.staleDays} days.` : 'Active cases with no recent progress report.', to: '/cases?view=attention&stale=true', action: 'Open case list', count: counted(t.stale, 'case'), pending: true },
      ];
    }
  }
}

/** Key figures for the role, all from /dashboard. `pending` marks work that is waiting. */
function figuresFor(user, data) {
  const t = data?.totals || {};
  const note = (text) => (data ? text : '');
  const active = { label: 'Active cases', value: t.active, note: note(`${data?.statusDistribution.find((d) => d.status === 'UNDER_INVESTIGATION')?.count} under investigation`) };
  const recent = { label: 'Recently updated', value: data?.updatedRecently, note: note(`In the last ${data?.recentDays} days`) };
  if (user.role === 'IO') {
    return [
      { label: 'Total assigned cases', value: t.total, note: note(`${t.completed} completed`) },
      active,
      { label: 'Action required', value: t.actionRequired, note: 'Cases returned by the SHO', pending: true },
      { label: 'Pending instructions', value: t.openInstructions, note: 'Awaiting your response', pending: true },
      recent,
    ];
  }
  return [
    { label: 'Total cases', value: t.total, note: note(`${t.completed} completed`) },
    active,
    { label: 'Pending assignment', value: t.pendingAssignment, note: 'No IO assigned', pending: true },
    { label: 'Pending reviews', value: t.pendingReviews, note: 'Progress reports with SHO', pending: true },
    recent,
  ];
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, reload } = useApi('/dashboard');
  usePageMeta('Dashboard', [], [jurisdictionOf(user), widerJurisdictionOf(user)].filter(Boolean).join(', '), data ? `Position as on ${fmtDateTime(data.asOf)}` : '');
  const failed = error && !data;
  return (
    <div className="space-y-5">
      {error && <ErrorState message={`Figures and recent activity are not available. ${error}`} onRetry={reload} />}
      {!failed && <OperationalOverview items={figuresFor(user, data)} />}
      <nav aria-label="Dashboard sections" className="grid md:grid-cols-2 gap-4 lg:gap-5">
        {sectionsFor(user, data).map((s) => <DashboardActionTile key={s.label} {...s} count={failed ? undefined : s.count} loading={!data} />)}
      </nav>
      {!failed && <RecentActivityList items={data?.recentActivity} showStation={['ACP', 'DCP'].includes(user.role)} />}
    </div>
  );
}
