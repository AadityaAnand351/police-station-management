import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FilePlus2, X } from 'lucide-react';
import { useApi } from '../../lib/useApi';
import { usePageMeta } from '../../components/layout/PageMeta';
import { useAuth } from '../../context/AuthContext';
import { Button, CaseRef, EmptyState, ErrorState, Field, FormStrip, Pagination, Panel, SearchInput, Spinner, StatusBadge, Table, Td, Th, Tr } from '../../components/ui';
import { STATUS_LABELS, STATUS_ORDER, CATEGORIES, fmtDate, fmtDateTime, fmtRelative, officerName, plainText } from '../../lib/format';

const FILTER_KEYS = ['search', 'status', 'category', 'io', 'station', 'subdivision', 'from', 'to', 'state', 'stale'];
const DEFAULT_SORT = 'registrationDate';
// Page titles for lists opened from the dashboard.
const VIEW_TITLES = { recent: 'Recently Updated Cases', attention: 'Cases Requiring Attention' };

export default function CaseList() {
  const { user } = useAuth();
  const isIO = user.role === 'IO';
  const supervisor = ['ACP', 'DCP'].includes(user.role);
  const showSHO = ['IO', 'ACP'].includes(user.role); // the DCP table shows the subdivision instead
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [searchText, setSearchText] = useState(params.get('search') || '');
  const title = VIEW_TITLES[params.get('view')] || (isIO ? 'My Assigned Cases' : 'Cases');
  usePageMeta(title, [{ label: title }], 'Internal case records only. These entries are not FIRs. Case numbers run separately for each police station and year.');

  const query = useMemo(() => {
    const q = { page: params.get('page') || 1, limit: 15, sort: params.get('sort') || DEFAULT_SORT, order: params.get('order') || 'desc' };
    FILTER_KEYS.forEach((k) => params.get(k) && (q[k] = params.get(k)));
    return q;
  }, [params]);

  const { data, loading, error, reload } = useApi('/cases', query);
  const hierarchy = useApi(supervisor ? '/org/hierarchy' : null);
  const officers = useApi(isIO ? null : '/work/officers', supervisor && params.get('station') ? { station: params.get('station') } : undefined);

  // Debounced search.
  const pushed = useRef(searchText);
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('search') || '') === searchText) return;
      pushed.current = searchText;
      setParam('search', searchText);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  // Keep the box in step when the search changes from elsewhere, such as the navigation menu.
  const searchParam = params.get('search') || '';
  useEffect(() => {
    if (searchParam !== pushed.current) setSearchText(searchParam);
    pushed.current = searchParam;
  }, [searchParam]);

  function setParam(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    if (key === 'station') next.delete('io');
    if (key === 'stale') next.delete('view');
    setParams(next, { replace: true });
  }
  const onSort = (key) => {
    const next = new URLSearchParams(params);
    const same = query.sort === key;
    next.set('sort', key);
    next.set('order', same && query.order === 'desc' ? 'asc' : 'desc');
    next.delete('page');
    if (next.get('view') === 'recent') next.delete('view');
    setParams(next, { replace: true });
  };
  const reset = () => {
    setSearchText('');
    setParams({}, { replace: true });
  };
  const sort = { key: query.sort, order: query.order };
  const stations = hierarchy.data?.subdivisions.flatMap((s) => s.stations) || [];
  const hasFilters = FILTER_KEYS.some((k) => params.get(k));
  const multiStatus = params.get('status')?.includes(',');
  const applied = [
    params.get('state') && { k: 'state', label: params.get('state') === 'active' ? 'Active cases' : 'Completed or closed' },
    params.get('stale') && { k: 'stale', label: 'No recent progress' },
    params.get('subdivision') && { k: 'subdivision', label: hierarchy.data?.subdivisions.find((s) => s._id === params.get('subdivision'))?.name || 'Subdivision' },
    multiStatus && { k: 'status', label: params.get('status').split(',').map((s) => STATUS_LABELS[s]).join(', ') },
  ].filter(Boolean);

  return (
    <Panel
      noPad
      title={user.role === 'DCP' ? user.district?.name : user.role === 'ACP' ? user.subdivision?.name : user.policeStation?.name}
      actions={user.role === 'SHO' && <Button variant="primary" size="sm" icon={FilePlus2} to="/cases/new">New case record</Button>}
    >
      <FormStrip className={`grid gap-x-4 gap-y-3 grid-cols-2 md:grid-cols-4 ${supervisor ? 'lg:grid-cols-5' : ''}`}>
        <Field label="Search" className="col-span-2">
          <SearchInput value={searchText} onChange={setSearchText} placeholder="Case No., title, description or location" />
        </Field>
        <Field label="Status">
          <select className="input" value={multiStatus ? '' : params.get('status') || ''} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">All</option>
            {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </Field>
        <Field label="Category">
          <select className="input" value={params.get('category') || ''} onChange={(e) => setParam('category', e.target.value)}>
            <option value="">All</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        {supervisor && (
          <Field label="Police station">
            <select className="input" value={params.get('station') || ''} onChange={(e) => setParam('station', e.target.value)}>
              <option value="">All</option>
              {stations.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </Field>
        )}
        {!isIO && (
          <Field label="Assigned IO" className={supervisor ? '' : 'max-md:col-span-2'}>
            <select className="input" value={params.get('io') || ''} onChange={(e) => setParam('io', e.target.value)}>
              <option value="">All</option>
              <option value="unassigned">Unassigned</option>
              {officers.data?.items.map((o) => <option key={o._id} value={o._id}>{officerName(o)}{supervisor && !params.get('station') ? ` (${o.policeStation?.name})` : ''}</option>)}
            </select>
          </Field>
        )}
        <Field label="Registered from">
          <input type="date" className="input" value={params.get('from') || ''} onChange={(e) => setParam('from', e.target.value)} />
        </Field>
        <Field label="Registered to">
          <input type="date" className="input" value={params.get('to') || ''} onChange={(e) => setParam('to', e.target.value)} />
        </Field>
        <div className="flex items-end col-span-2 md:col-span-1">
          <Button onClick={reset} disabled={!hasFilters}>Clear filters</Button>
        </div>
      </FormStrip>

      {applied.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-5 py-2.5 border-b border-line text-[13px]">
          <span className="text-ink-3">Showing only:</span>
          {applied.map((c) => (
            <span key={c.k} className="inline-flex items-center gap-1 h-[26px] pl-2.5 pr-1 rounded-xs border border-brand-200 bg-brand-50 font-bold text-brand-700">
              {c.label}
              <button onClick={() => setParam(c.k, '')} aria-label={`Remove filter: ${c.label}`} className="flex items-center justify-center size-5 rounded-xs transition-colors duration-100 hover:bg-brand-100"><X size={13} aria-hidden /></button>
            </span>
          ))}
        </div>
      )}

      {error ? (
        <div className="p-5"><ErrorState message={error} onRetry={reload} /></div>
      ) : loading && !data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState title={hasFilters ? 'No cases match the selected filters' : 'No cases'} />
      ) : (
        <div className={`transition-opacity duration-150 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <Table>
            <thead>
              <tr>
                <Th sortKey="caseRef" sort={sort} onSort={onSort}>Case No.</Th>
                <Th>Police station</Th>
                {user.role === 'DCP' && <Th>Subdivision</Th>}
                <Th>District</Th>
                <Th sortKey="title" sort={sort} onSort={onSort}>Title</Th>
                <Th sortKey="category" sort={sort} onSort={onSort}>Category</Th>
                <Th sortKey="registrationDate" sort={sort} onSort={onSort}>Registered</Th>
                <Th sortKey="status" sort={sort} onSort={onSort}>Status</Th>
                <Th>Assigned IO</Th>
                {showSHO && <Th>SHO</Th>}
                <Th sortKey="lastActivityAt" sort={sort} onSort={onSort}>Last updated</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <Tr key={c._id} onClick={() => navigate(`/cases/${c._id}`)}>
                  <Td><CaseRef id={c._id}>{c.caseRef}</CaseRef></Td>
                  <Td className="whitespace-nowrap">{c.policeStation?.name}</Td>
                  {user.role === 'DCP' && <Td className="whitespace-nowrap">{c.subdivision?.name}</Td>}
                  <Td className="whitespace-nowrap">{c.district?.name}</Td>
                  <Td className="min-w-[170px]">{plainText(c.title)}</Td>
                  <Td className="whitespace-nowrap">{c.category}</Td>
                  <Td className="whitespace-nowrap">{fmtDate(c.registrationDate)}</Td>
                  <Td><StatusBadge status={c.status} /></Td>
                  <Td className="whitespace-nowrap">{c.assignedIO ? officerName(c.assignedIO) : 'Unassigned'}</Td>
                  {showSHO && <Td className="min-w-[116px]">{officerName(c.assignedSHO)}</Td>}
                  <Td className="whitespace-nowrap" title={fmtDateTime(c.lastActivityAt)}>{fmtRelative(c.lastActivityAt)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} limit={data.limit} onPage={(p) => setParam('page', String(p))} />
        </div>
      )}
    </Panel>
  );
}
