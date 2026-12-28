import { CircleAlert, LoaderCircle } from 'lucide-react';
import { Button } from './button';

/** Appears only if loading takes longer than a moment, so quick loads do not flicker. */
export function Spinner({ label = 'Loading...', className = '' }) {
  return (
    <p role="status" className={`flex items-center justify-center gap-2.5 py-12 text-[14px] text-ink-3 animate-late ${className}`}>
      <LoaderCircle size={18} className="animate-spin text-brand-500" aria-hidden />
      {label}
    </p>
  );
}

/** Placeholder block with the size of the content that is loading. */
export function Skeleton({ className = '' }) {
  return <span className={`block rounded-xs bg-steel-100 animate-pulse ${className}`} aria-hidden />;
}

export function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="flex items-center gap-2.5 rounded-xs border border-bad-line bg-bad-bg px-4 py-2.5 text-[14px] text-bad">
      <CircleAlert size={16} className="shrink-0" aria-hidden />
      <span className="flex-1">{message}</span>
      {onRetry && <Button size="sm" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

export function EmptyState({ title = 'No records found', text, action }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="font-bold text-ink-2">{title}</p>
      {text && <p className="mt-1 max-w-md mx-auto text-[13px] text-ink-3">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
