import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { Button } from './button';

export function Table({ children }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-[14px] border-collapse [&>tbody>tr:last-child>td]:border-b-0">{children}</table>
    </div>
  );
}

/** Table row. With `onClick` the whole row is a target; keep a real link inside it for the keyboard. */
export function Tr({ onClick, selected = false, className = '', children, ...rest }) {
  return (
    <tr
      onClick={onClick}
      className={`transition-colors duration-75 ${selected ? 'bg-brand-75' : 'even:bg-subtle/70 hover:bg-brand-50'} ${onClick ? 'cursor-pointer' : ''} ${className}`}
      {...rest}
    >
      {children}
    </tr>
  );
}

export function Th({ children, className = '', sortKey, sort, onSort, align = 'left' }) {
  const active = sort && sortKey && sort.key === sortKey;
  const cls = `h-10 px-3 first:pl-5 last:pr-5 text-[13px] font-bold text-navy-900 bg-brand-75 border-b border-brand-200 whitespace-nowrap ${align === 'right' ? 'text-right' : 'text-left'} ${className}`;
  if (!sortKey) return <th scope="col" className={cls}>{children}</th>;
  const Icon = !active ? ChevronsUpDown : sort.order === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" className={cls} aria-sort={active ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button className="group inline-flex items-center gap-1 h-7 -mx-1.5 px-1.5 rounded-xs font-bold transition-colors duration-100 hover:bg-brand-100" onClick={() => onSort(sortKey)} title="Sort by this column">
        {children}
        <Icon size={13} className={active ? '' : 'text-steel-600/70 group-hover:text-navy-900'} aria-hidden />
      </button>
    </th>
  );
}

export function Td({ children, className = '', ...rest }) {
  return (
    <td className={`px-3 py-2.5 [&>.btn-sm]:-my-1 first:pl-5 last:pr-5 border-b border-line align-top ${className}`} {...rest}>
      {children}
    </td>
  );
}

export function Pagination({ page, pages, total, limit, onPage }) {
  if (!total) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-t border-line bg-subtle text-[13px] text-ink-2">
      <span>Showing {from} to {to} of {total} records</span>
      <div className="flex items-center gap-3">
        <Button size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={14} className="-ml-1" aria-hidden />Previous</Button>
        <span className="tabular-nums">Page {page} of {pages}</span>
        <Button size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next<ChevronRight size={14} className="-mr-1" aria-hidden /></Button>
      </div>
    </div>
  );
}
