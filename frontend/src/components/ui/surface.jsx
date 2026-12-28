import { Link } from 'react-router-dom';
import { Eye, Info } from 'lucide-react';
import { Skeleton } from './feedback';

/** Title bar of a panel. The underline belongs to the title, so sections are easy to pick out on a long page. */
export function SectionHeader({ title, subtitle, actions }) {
  return (
    <header className="flex flex-wrap items-stretch justify-between gap-x-4 px-5 border-b border-line">
      <h2 className="flex items-center min-h-[48px] -mb-px border-b-2 border-brand-600 text-[16px] leading-5">{title}</h2>
      {(subtitle || actions) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
          {subtitle && <span className="text-[13px] text-ink-3">{subtitle}</span>}
          {actions}
        </div>
      )}
    </header>
  );
}

/** White section with an optional title bar. `noPad` is for content that draws its own edges, such as a table. */
export function Panel({ title, subtitle, actions, children, className = '', noPad = false }) {
  return (
    <section className={`min-w-0 bg-white border border-line rounded-xs shadow-panel ${className}`}>
      {(title || actions) && (
        <SectionHeader title={title} subtitle={subtitle} actions={actions} />
      )}
      <div className={noPad ? 'overflow-hidden rounded-b-xs' : 'p-5'}>{children}</div>
    </section>
  );
}

/** Tinted block inside a panel, for a summary or a selected record. */
export function Inset({ className = '', children }) {
  return <div className={`rounded-xs border border-line bg-subtle px-4 py-3 ${className}`}>{children}</div>;
}

/** One line of guidance above the content of a page. */
export function Note({ icon: Icon = Info, children }) {
  return (
    <p className="flex items-start gap-2.5 rounded-xs border border-brand-200 bg-brand-50 px-4 py-2.5 text-[13px] text-ink-2">
      <Icon size={16} className="mt-px shrink-0 text-brand-600" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

export function ReadOnlyNotice() {
  return <Note icon={Eye}>Read-only supervisory access. Case assignment and investigation actions are performed at police station level.</Note>;
}

const COLUMNS = { 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' };

/**
 * One figure. `note` explains it, `pending` marks waiting work (amber when the figure is not zero) and
 * `to` opens the matching list from anywhere in the cell.
 */
export function OperationalMetric({ label, value, note, to, pending, className = '' }) {
  const tone = pending && value > 0 ? 'text-warn' : 'text-navy-900';
  return (
    <div className={`relative flex flex-col px-5 py-3.5 bg-white ${to ? 'transition-colors duration-100 hover:bg-brand-50' : ''} ${className}`}>
      <dt className="text-[13px] leading-[18px] font-bold text-ink-2">{label}</dt>
      <dd className={`mt-1 text-[28px] leading-8 font-bold tabular-nums ${tone}`}>
        {value === undefined ? (
          <Skeleton className="h-7 w-12 my-0.5" />
        ) : to ? (
          <Link to={to} className="underline decoration-brand-200 decoration-1 underline-offset-4 hover:decoration-current after:absolute after:inset-0" aria-label={`${label}: ${value}`}>{value}</Link>
        ) : (
          value
        )}
      </dd>
      {note !== undefined && <dd className="mt-0.5 text-[13px] leading-[18px] text-ink-3">{note || '\u00a0'}</dd>}
    </div>
  );
}

/** Row of figures: items = OperationalMetric props. The 1px gaps over the line colour draw the separators. */
export function StatStrip({ items, className = '' }) {
  const last = `${items.length % 2 ? 'max-sm:last:col-span-2' : ''} ${items.length === 5 ? 'sm:max-lg:last:col-span-2' : ''}`;
  return (
    <dl className={`grid grid-cols-2 sm:grid-cols-3 gap-px bg-line ${COLUMNS[items.length] || ''} ${className}`}>
      {items.map((i) => <OperationalMetric key={i.label} {...i} className={last} />)}
    </dl>
  );
}

/** Labelled values: items = [[label, value]]. */
export function DL({ items, cols = 2, className = '' }) {
  const grid = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3' }[cols];
  return (
    <dl className={`grid gap-x-8 gap-y-4 ${grid} ${className}`}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[13px] leading-[18px] text-ink-3">{k}</dt>
          <dd className="mt-0.5 text-[14px] text-ink break-words">{v === '' || v == null ? '-' : v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Small heading over a block of text inside a panel. */
export function TextBlock({ label, className = '', children }) {
  return (
    <div className={className}>
      <p className="text-[13px] leading-[18px] text-ink-3">{label}</p>
      <div className="mt-0.5 whitespace-pre-line leading-[1.55] text-ink">{children}</div>
    </div>
  );
}
