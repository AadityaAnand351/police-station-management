import { useEffect, useRef } from 'react';

/** Exclusive filter shown as joined buttons: options = [[key, label]]. */
export function FilterButtons({ options, value, onChange, label = 'Filter' }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-xs border border-line-strong bg-white text-[13px] divide-x divide-line-strong overflow-hidden">
      {options.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`h-[28px] px-3 transition-colors duration-100 focus-visible:-outline-offset-2 ${value === k ? 'bg-brand-600 text-white font-bold' : 'text-ink-2 hover:bg-brand-50 hover:text-ink'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Tab bar at the foot of a panel header. tabs = [{ key, label, count?, alert? }]. Arrow keys move between tabs. */
export function Tabs({ tabs, active, onChange, label = 'Sections' }) {
  const bar = useRef(null);
  // On a narrow screen the bar scrolls; keep the open tab visible without moving the page.
  useEffect(() => {
    const tab = bar.current?.querySelector('[aria-selected=true]');
    if (tab) bar.current.scrollTo({ left: tab.offsetLeft - (bar.current.clientWidth - tab.offsetWidth) / 2 });
  }, [active]);
  const onKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (tabs.findIndex((t) => t.key === active) + step + tabs.length) % tabs.length;
    onChange(tabs[i].key);
    bar.current?.querySelectorAll('[role=tab]')[i]?.focus();
  };
  return (
    <div ref={bar} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative flex overflow-x-auto [scrollbar-width:thin] border-t border-line bg-subtle">
      {tabs.map((t) => {
        const on = active === t.key;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)}
            className={`flex items-center gap-2 h-11 px-4 first:pl-5 text-[14px] whitespace-nowrap border-r border-line transition-colors duration-100 focus-visible:-outline-offset-2 ${
              on ? 'bg-white font-bold text-navy-900 shadow-[inset_0_3px_0_var(--color-brand-600)]' : 'text-ink-2 hover:bg-brand-50 hover:text-navy-900'
            }`}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={`min-w-5 px-1.5 rounded-xs text-[12px] leading-[18px] font-bold text-center tabular-nums ${t.alert ? 'bg-warn-bg text-warn shadow-[inset_0_0_0_1px_var(--color-warn-line)]' : 'bg-steel-100 text-ink-2'}`}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
