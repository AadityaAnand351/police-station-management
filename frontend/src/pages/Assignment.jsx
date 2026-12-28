import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../lib/useApi';
import { usePageMeta } from '../components/layout/PageMeta';
import { useAuth } from '../context/AuthContext';
import { AssignmentTag, CaseRef, EmptyState, ErrorState, FilterButtons, FormStrip, Inset, Panel, SearchInput, Spinner, StatusBadge, Table, Td, Th, Tr } from '../components/ui';
import { OfficerName } from '../components/officers';
import { AssignForm } from './cases/CaseTabs';
import { beltNumberOf, fmtDate, fmtDateTime, officerName, plainText } from '../lib/format';

export default function Assignment() {
  const { user } = useAuth();
  usePageMeta(
    'Case Assignment',
    [{ label: 'Case Assignment' }],
    `Assign or reassign active cases of ${user.policeStation?.name}. Only Investigating Officers posted at this station can be selected. Every change is recorded in the assignment history.`
  );
  const [params, setParams] = useSearchParams();
  const [scope, setScope] = useState('unassigned');
  const [search, setSearch] = useState('');
  const [version, setVersion] = useState(0);
  const selectedId = params.get('case');

  const casesQuery = useMemo(
    () => ({ limit: 100, sort: 'registrationDate', order: 'asc', state: 'active', ...(scope === 'unassigned' ? { io: 'unassigned' } : {}), ...(search ? { search } : {}), v: version }),
    [scope, search, version]
  );
  const cases = useApi('/cases', casesQuery);
  const officers = useApi('/work/officers', { v: version });
  const history = useApi('/work/assignments', { v: version });
  const selected = useApi(selectedId ? `/cases/${selectedId}` : null, { v: version });

  const pick = (id) => setParams(id ? { case: id } : {}, { replace: true });

  return (
    <div className="space-y-5">
      <div className="grid xl:grid-cols-[1.25fr_1fr] gap-5 items-start">
        <Panel
          title="1. Select a case"
          noPad
          actions={
            <FilterButtons label="Cases to list" options={[['unassigned', 'Unassigned'], ['all', 'All active']]} value={scope} onChange={setScope} />
          }
        >
          <FormStrip>
            <SearchInput value={search} onChange={setSearch} placeholder="Search by case number or title" aria-label="Search cases" />
          </FormStrip>
          {cases.loading && !cases.data ? <Spinner /> : cases.error ? <div className="p-5"><ErrorState message={cases.error} /></div> : !cases.data.items.length ? (
            <EmptyState title={scope === 'unassigned' ? 'No unassigned cases' : 'No active cases'} text={scope === 'unassigned' ? 'All active cases have an IO. Select All active to reassign.' : undefined} />
          ) : (
            <div className="max-h-[460px] overflow-y-auto">
              <Table>
                <thead><tr><Th /><Th>Case No.</Th><Th>Title</Th><Th>Current IO</Th><Th>Registered</Th></tr></thead>
                <tbody>
                  {cases.data.items.map((c) => (
                    <Tr key={c._id} onClick={() => pick(c._id)} selected={selectedId === c._id}>
                      <Td className="w-8"><input type="radio" readOnly checked={selectedId === c._id} className="mt-[3px] accent-brand-600" aria-label={`Select ${c.caseRef}`} /></Td>
                      <Td className="whitespace-nowrap font-bold tabular-nums">{c.caseRef}</Td>
                      <Td className="min-w-[200px]">{plainText(c.title)}</Td>
                      <Td className="whitespace-nowrap">{c.assignedIO ? officerName(c.assignedIO) : <span className="text-bad">Unassigned</span>}</Td>
                      <Td className="whitespace-nowrap">{fmtDate(c.registrationDate)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </Panel>

        <Panel title="2. Select officer and confirm">
          {!selectedId ? (
            <EmptyState title="No case selected" text="Select a case from the list to assign it to an IO." />
          ) : selected.error ? (
            <ErrorState message={selected.error} />
          ) : !selected.data || selected.data.case._id !== selectedId ? (
            <Spinner />
          ) : (
            <div className="space-y-4">
              <Inset>
                <div className="flex items-center gap-3">
                  <CaseRef id={selected.data.case._id}>{selected.data.case.caseRef}</CaseRef>
                  <StatusBadge status={selected.data.case.status} />
                </div>
                <p className="mt-1.5 font-bold text-ink">{plainText(selected.data.case.title)}</p>
                <p className="text-[13px] text-ink-3">{selected.data.case.category}, registered {fmtDate(selected.data.case.registrationDate)}</p>
              </Inset>
              <AssignForm
                key={selectedId + version}
                caseDoc={selected.data.case}
                onDone={() => {
                  setVersion((v) => v + 1);
                  pick(null);
                }}
              />
            </div>
          )}
        </Panel>
      </div>

      <div className="grid xl:grid-cols-[1fr_1.25fr] gap-5 items-start">
        <Panel title="Current workload of station IOs" noPad>
          {officers.loading && !officers.data ? <Spinner /> : (
            <Table>
              <thead><tr><Th>Officer</Th><Th>Belt Number</Th><Th align="right">Active cases</Th></tr></thead>
              <tbody>
                {officers.data?.items.map((o) => (
                  <Tr key={o._id}>
                    <Td><OfficerName officer={o} posting={o.policeStation?.name} casesLink={`/cases?io=${o._id}`} /></Td>
                    <Td className="whitespace-nowrap tabular-nums">{beltNumberOf(o)}</Td>
                    <Td className="text-right tabular-nums"><Link className="link" to={`/cases?io=${o._id}&state=active`}>{o.activeCases}</Link></Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
        <Panel title="Recent assignment history" noPad>
          {history.loading && !history.data ? <Spinner /> : !history.data?.items.length ? <EmptyState title="No assignments yet" /> : (
            <div className="max-h-[340px] overflow-y-auto">
              <Table>
                <thead><tr><Th>Case No.</Th><Th>Type</Th><Th>Previous IO</Th><Th>New IO</Th><Th>Date</Th></tr></thead>
                <tbody>
                  {history.data.items.map((a) => (
                    <Tr key={a._id} title={a.remarks}>
                      <Td><CaseRef id={a.case._id} tab="officers">{a.case.caseRef}</CaseRef></Td>
                      <Td><AssignmentTag type={a.type} /></Td>
                      <Td className="whitespace-nowrap">{a.previousIO ? <OfficerName officer={a.previousIO} /> : '-'}</Td>
                      <Td className="whitespace-nowrap"><OfficerName officer={a.newIO} /></Td>
                      <Td className="whitespace-nowrap">{fmtDateTime(a.assignedAt)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
