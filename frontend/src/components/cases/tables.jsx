import { Link, useNavigate } from 'react-router-dom';
import { CaseRef, Table, Tr, Th, Td, StatusBadge, EmptyState } from '../ui';
import { OfficerName } from '../officers';
import { beltNumberOf, fmtDate, fmtRelative, officerName, plainText } from '../../lib/format';

/** Compact case table without paging, for a page about one police station. */
export function CaseMiniTable({ cases, empty = 'No cases' }) {
  const navigate = useNavigate();
  if (!cases?.length) return <EmptyState title={empty} />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Case No.</Th>
          <Th>Title</Th>
          <Th>Registered</Th>
          <Th>Status</Th>
          <Th>Assigned IO</Th>
          <Th>Last updated</Th>
        </tr>
      </thead>
      <tbody>
        {cases.map((c) => (
          <Tr key={c._id} onClick={() => navigate(`/cases/${c._id}`)}>
            <Td><CaseRef id={c._id}>{c.caseRef}</CaseRef></Td>
            <Td className="min-w-[220px]">{plainText(c.title)}</Td>
            <Td className="whitespace-nowrap">{fmtDate(c.registrationDate)}</Td>
            <Td><StatusBadge status={c.status} /></Td>
            <Td className="whitespace-nowrap">{c.assignedIO ? officerName(c.assignedIO) : 'Unassigned'}</Td>
            <Td className="whitespace-nowrap" title={fmtDate(c.lastActivityAt)}>{fmtRelative(c.lastActivityAt)}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

const num = 'text-right tabular-nums';

/** Station-wise figures with links to the station and its cases. */
export function StationStatsTable({ rows, showSubdivision = false }) {
  if (!rows?.length) return <EmptyState title="No police stations" />;
  const total = (k) => rows.reduce((a, r) => a + r[k], 0);
  return (
    <Table>
      <thead>
        <tr>
          <Th>Police station</Th>
          {showSubdivision && <Th>Subdivision</Th>}
          <Th>SHO</Th>
          <Th align="right">IOs</Th>
          <Th align="right">Total cases</Th>
          <Th align="right">Active</Th>
          <Th align="right">Completed</Th>
          <Th align="right">Unassigned</Th>
          <Th align="right">Pending reviews</Th>
          <Th align="right">No recent progress</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <Tr key={r.stationId}>
            <Td className="whitespace-nowrap"><Link to={`/stations/${r.stationId}`} className="link font-bold">{r.name}</Link></Td>
            {showSubdivision && <Td className="whitespace-nowrap">{r.subdivision?.name}</Td>}
            <Td className="whitespace-nowrap">{r.sho || '-'}</Td>
            <Td className={num}>{r.ios}</Td>
            <Td className={num}><Link className="link" to={`/cases?station=${r.stationId}`}>{r.total}</Link></Td>
            <Td className={num}><Link className="link" to={`/cases?station=${r.stationId}&state=active`}>{r.active}</Link></Td>
            <Td className={num}><Link className="link" to={`/cases?station=${r.stationId}&state=completed`}>{r.completed}</Link></Td>
            <Td className={num}>{r.pendingAssignment}</Td>
            <Td className={num}>{r.pendingReviews}</Td>
            <Td className={num}>{r.stale ? <Link className="link" to={`/cases?station=${r.stationId}&stale=true`}>{r.stale}</Link> : 0}</Td>
          </Tr>
        ))}
        <tr className="bg-steel-100 font-bold text-navy-900 [&>td]:border-t [&>td]:border-steel-200">
          <Td>Total</Td>
          {showSubdivision && <Td />}
          <Td />
          {['ios', 'total', 'active', 'completed', 'pendingAssignment', 'pendingReviews', 'stale'].map((k) => <Td key={k} className={num}>{total(k)}</Td>)}
        </tr>
      </tbody>
    </Table>
  );
}

/** Subdivision-wise figures with links to the subdivision and its cases. */
export function SubdivisionTable({ rows }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Subdivision</Th>
          <Th align="right">Police stations</Th>
          <Th align="right">Total cases</Th>
          <Th align="right">Active</Th>
          <Th align="right">Completed</Th>
          <Th align="right">Unassigned</Th>
          <Th align="right">Pending reviews</Th>
          <Th align="right">No recent progress</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <Tr key={s.subdivisionId}>
            <Td className="whitespace-nowrap"><Link className="link font-bold" to={`/subdivisions/${s.subdivisionId}`}>{s.name}</Link></Td>
            <Td className={num}>{s.stations}</Td>
            <Td className={num}><Link className="link" to={`/cases?subdivision=${s.subdivisionId}`}>{s.total}</Link></Td>
            <Td className={num}>{s.active}</Td>
            <Td className={num}>{s.completed}</Td>
            <Td className={num}>{s.pendingAssignment}</Td>
            <Td className={num}>{s.pendingReviews}</Td>
            <Td className={num}>{s.stale}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}

/** Officer-wise workload table. The officer's name opens the PIS Number and contact details. */
export function OfficerTable({ rows, posting }) {
  if (!rows?.length) return <EmptyState title="No officers" />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Investigating Officer</Th>
          <Th>Belt Number</Th>
          <Th align="right">Assigned</Th>
          <Th align="right">Active</Th>
          <Th align="right">Completed</Th>
          <Th align="right">Awaiting review</Th>
          <Th align="right">No recent progress</Th>
          <Th align="right">Average age (days)</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((o) => (
          <Tr key={o.officerId}>
            <Td><OfficerName officer={o} posting={posting} casesLink={`/cases?io=${o.officerId}`} className="font-bold" /></Td>
            <Td className="whitespace-nowrap">{beltNumberOf(o)}</Td>
            <Td className={num}><Link className="link" to={`/cases?io=${o.officerId}`}>{o.total}</Link></Td>
            <Td className={num}>{o.active}</Td>
            <Td className={num}>{o.completed}</Td>
            <Td className={num}>{o.awaitingReview}</Td>
            <Td className={num}>{o.stale}</Td>
            <Td className={num}>{o.avgOpenDays}</Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}
