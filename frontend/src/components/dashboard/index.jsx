import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ActivityRegister } from '../cases/activity';
import { EmptyState, Panel, Skeleton, StatStrip } from '../ui';

/** Key figures of the user's unit in one strip. Information only. */
export function OperationalOverview({ items }) {
  return (
    <section aria-label="Operational overview" className="rounded-xs border border-line shadow-panel overflow-hidden">
      <StatStrip items={items} />
    </section>
  );
}

/*
 * The tone of a tile states the purpose of its section.
 *   records   - the main case register of the role
 *   action    - work to be done or followed up
 *   reference - lists to look things up in
 */
const TONE = {
  records: 'bg-navy-900 hover:bg-navy-950',
  action: 'bg-brand-600 hover:bg-brand-700',
  reference: 'bg-steel-600 hover:bg-steel-700',
};

/**
 * Main navigation tile. The whole tile is one link. `count` is { value, unit }, or undefined when the
 * section has no figure. With `pending`, a count above zero is highlighted as waiting work.
 */
export function DashboardActionTile({ kind, icon: Icon, label, text, to, action, count, pending, loading }) {
  const waiting = pending && count?.value > 0;
  return (
    <Link
      to={to}
      className={`group flex flex-col min-h-[136px] rounded-xs text-white shadow-tile overflow-hidden transition-[background-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:shadow-raised active:translate-y-0 active:shadow-tile ${TONE[kind]}`}
    >
      <span className="flex items-start gap-4 flex-1 p-4 sm:p-5">
        <span className="flex items-center justify-center shrink-0 size-12 rounded-xs border border-white/20 bg-white/10" aria-hidden>
          <Icon size={25} strokeWidth={1.6} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[19px] leading-6 font-bold">{label}</span>
          <span className="block mt-1 leading-5 text-white/85">{text}</span>
        </span>
        {loading && count ? (
          <Skeleton className="shrink-0 w-[74px] h-[58px] opacity-20" />
        ) : count && (
          <span className={`shrink-0 min-w-[74px] px-3 py-1.5 rounded-xs border text-center ${waiting ? 'bg-rule-200 border-rule-200 text-navy-950' : 'bg-white/10 border-white/20'}`}>
            <span className="block text-[25px] leading-7 font-bold tabular-nums">{count.value}</span>
            <span className={`block text-[12px] leading-4 ${waiting ? '' : 'text-white/85'}`}>{count.unit}</span>
          </span>
        )}
      </span>
      <span className="flex items-center justify-between h-10 px-4 sm:px-5 bg-black/15 text-[14px] font-bold">
        {action}
        <ArrowRight size={18} className="transition-transform duration-150 group-hover:translate-x-1" aria-hidden />
      </span>
    </Link>
  );
}

/** Latest recorded events on the cases the user may see. */
export function RecentActivityList({ items, showStation }) {
  return (
    <Panel title="Recent Activity" subtitle="Latest entries from the case records" noPad>
      {!items ? (
        <div className="px-5 py-4 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
      ) : !items.length ? (
        <EmptyState title="No recent activity" />
      ) : (
        <ActivityRegister items={items} showCase showStation={showStation} />
      )}
    </Panel>
  );
}
