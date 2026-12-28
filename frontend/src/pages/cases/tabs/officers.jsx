import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api, errorMessage } from '../../../api/client';
import { useApi } from '../../../lib/useApi';
import { useToast } from '../../../context/ToastContext';
import { AssignmentTag, Button, DL, EmptyState, ErrorState, Field, FormActions, Inset, Panel, Spinner, Table, Td, Th, Tr } from '../../../components/ui';
import { OfficerDetails, OfficerIdentity, OfficerName, OfficerSummary } from '../../../components/officers';
import { beltNumberOf, fmtDateTime, officerName, plainText } from '../../../lib/format';

/** Assign or reassign a case: choose the officer, then confirm. */
export function AssignForm({ caseDoc, onDone, onCancel }) {
  const toast = useToast();
  const officers = useApi('/work/officers');
  const [ioId, setIoId] = useState('');
  const [remarks, setRemarks] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const currentId = caseDoc.assignedIO?._id || caseDoc.assignedIO;
  const list = (officers.data?.items || []).filter((o) => o._id !== currentId);
  const selected = list.find((o) => o._id === ioId);
  const noun = currentId ? 'reassignment' : 'assignment';

  const next = () => {
    if (!ioId) return setErr('Select an Investigating Officer');
    if (remarks.trim().length < 3) return setErr('Enter assignment remarks');
    setErr('');
    setConfirming(true);
  };
  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.post(`/cases/${caseDoc._id}/assign`, { ioId, remarks });
      toast.success(`Case No. ${caseDoc.caseRef} ${currentId ? 'reassigned' : 'assigned'} to ${officerName(selected)}`);
      onDone?.();
    } catch (e) {
      setErr(errorMessage(e));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  if (officers.loading) return <Spinner label="Loading officers..." />;
  return (
    <div className="space-y-4">
      {err && <ErrorState message={err} />}
      {!confirming ? (
        <>
          {currentId && (
            <p className="text-ink-2">
              Currently assigned to <b className="text-ink">{officerName(caseDoc.assignedIO)}</b>. Open instructions will transfer to the new IO; the previous IO will lose access to this case.
            </p>
          )}
          <Field label="Investigating Officer" required hint="Only IOs posted at this police station can be selected">
            <select className="input" value={ioId} onChange={(e) => setIoId(e.target.value)}>
              <option value="">Select officer</option>
              {list.map((o) => <option key={o._id} value={o._id}>{officerName(o)}, Belt No. {beltNumberOf(o)}, {o.activeCases} active case{o.activeCases === 1 ? '' : 's'}</option>)}
            </select>
          </Field>
          {selected && <OfficerSummary key={selected._id} officer={selected} note={`${selected.activeCases} active case${selected.activeCases === 1 ? '' : 's'}`} />}
          <Field label="Assignment remarks" required>
            <textarea className="input" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} placeholder={currentId ? 'Reason for reassignment' : 'e.g. Take up investigation immediately'} />
          </Field>
          <FormActions>
            {onCancel && <Button onClick={onCancel}>Cancel</Button>}
            <Button variant="primary" onClick={next}>Continue</Button>
          </FormActions>
        </>
      ) : (
        <>
          <Inset className="space-y-3">
            <div>
              <p className="font-bold text-navy-900">Confirm {noun}</p>
              <p className="text-ink-2">Case No. {caseDoc.caseRef}: {plainText(caseDoc.title)}</p>
            </div>
            <DL
              className="pt-3 border-t border-line"
              items={[
                ['From', currentId ? <OfficerIdentity officer={caseDoc.assignedIO} /> : 'Unassigned'],
                ['To', <OfficerIdentity officer={selected} />],
              ]}
            />
            <DL cols={1} items={[['Remarks', remarks]]} />
          </Inset>
          <FormActions>
            <Button onClick={() => setConfirming(false)} disabled={busy}>Back</Button>
            <Button variant="primary" onClick={submit} busy={busy}>Confirm {noun}</Button>
          </FormActions>
        </>
      )}
    </div>
  );
}

function OfficerPanel({ title, u, posting, extra }) {
  return (
    <Panel title={title}>
      {u ? <OfficerDetails officer={u} posting={posting} extra={extra} /> : <p className="font-bold text-bad">Not assigned</p>}
    </Panel>
  );
}

export function OfficersTab({ detail, onAssign }) {
  const c = detail.case;
  const { data, loading, error, reload } = useApi(`/cases/${c._id}/assignments`);
  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-2 gap-5">
        <OfficerPanel title="Investigating Officer" u={c.assignedIO} posting={c.policeStation?.name} extra={[['Assigned on', fmtDateTime(c.assignedAt)]]} />
        <OfficerPanel title="Supervising SHO" u={c.assignedSHO} posting={c.policeStation?.name} />
      </div>
      <Panel
        title="Assignment history"
        noPad
        actions={detail.permissions.canAssign && <Button size="sm" icon={UserPlus} onClick={onAssign}>{c.assignedIO ? 'Reassign' : 'Assign IO'}</Button>}
      >
        {loading ? <Spinner /> : error ? <div className="p-5"><ErrorState message={error} onRetry={reload} /></div> : !data.items.length ? (
          <EmptyState title="Not yet assigned" text="Assignment and reassignment records will be listed here." />
        ) : (
          <Table>
            <thead>
              <tr><Th>No.</Th><Th>Type</Th><Th>Previous IO</Th><Th>New IO</Th><Th>Assigned by</Th><Th>Date and time</Th><Th>Remarks</Th></tr>
            </thead>
            <tbody>
              {data.items.map((a, i) => (
                <Tr key={a._id}>
                  <Td className="text-ink-3 tabular-nums">{i + 1}</Td>
                  <Td><AssignmentTag type={a.type} /></Td>
                  <Td className="whitespace-nowrap">{a.previousIO ? <OfficerName officer={a.previousIO} /> : <span className="text-ink-3">-</span>}</Td>
                  <Td><OfficerName officer={a.newIO} className="font-bold" /></Td>
                  <Td><OfficerName officer={a.assignedBy} /></Td>
                  <Td className="whitespace-nowrap tabular-nums">{fmtDateTime(a.assignedAt)}</Td>
                  <Td className="min-w-[200px] text-ink-2">{a.remarks}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
