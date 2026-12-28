import { useState } from 'react';
import { api, errorMessage } from '../../../api/client';
import { useApi } from '../../../lib/useApi';
import { useToast } from '../../../context/ToastContext';
import { Button, EmptyState, ErrorState, Field, FormActions, FormStrip, InstructionTag, Panel, Spinner, Tag } from '../../../components/ui';
import { fmtDate, fmtDateTime, officerName, plainText, toDateInput } from '../../../lib/format';

const TYPE_META = {
  COMMENT: { label: 'Comment', tone: 'neutral' },
  INSTRUCTION: { label: 'Instruction', tone: 'info' },
  REVIEW: { label: 'Report reviewed', tone: 'ok' },
  ACTION_REQUEST: { label: 'Additional action requested', tone: 'bad' },
};

function IssueForm({ caseId, onDone }) {
  const toast = useToast();
  const [type, setType] = useState('INSTRUCTION');
  const [message, setMessage] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (message.trim().length < 3) return setErr('Enter a message');
    setBusy(true);
    setErr('');
    try {
      await api.post(`/cases/${caseId}/instructions`, { type, message, dueDate: type === 'INSTRUCTION' && dueDate ? dueDate : undefined });
      toast.success(type === 'INSTRUCTION' ? 'Instruction issued to IO' : 'Comment added');
      setMessage('');
      setDueDate('');
      onDone();
    } catch (ex) {
      setErr(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormStrip as="form" onSubmit={submit} className="space-y-4">
      {err && <ErrorState message={err} />}
      <div className="grid grid-cols-2 sm:grid-cols-[180px_180px] gap-4">
        <Field label="Type">
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="INSTRUCTION">Instruction</option>
            <option value="COMMENT">Comment</option>
          </select>
        </Field>
        {type === 'INSTRUCTION' && (
          <Field label="Due date">
            <input type="date" className="input" min={toDateInput()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        )}
      </div>
      <Field label={type === 'INSTRUCTION' ? 'Instruction to the assigned IO' : 'Comment'} required>
        <textarea className="input" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3000} />
      </Field>
      <FormActions>
        <Button type="submit" variant="primary" busy={busy}>{type === 'INSTRUCTION' ? 'Issue instruction' : 'Add comment'}</Button>
      </FormActions>
    </FormStrip>
  );
}

function RespondBox({ caseId, ins, onDone }) {
  const toast = useToast();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    if (msg.trim().length < 3) return setErr('Enter your response');
    setBusy(true);
    setErr('');
    try {
      await api.post(`/cases/${caseId}/instructions/${ins._id}/respond`, { message: msg });
      toast.success('Response sent to SHO');
      setMsg('');
      onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-3 space-y-2.5">
      {err && <ErrorState message={err} />}
      <textarea className="input" rows={2} aria-label="Response to this instruction" placeholder="Respond to this instruction (compliance, status, clarification)..." value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={3000} />
      <FormActions>
        <Button variant="primary" size="sm" onClick={submit} busy={busy}>Send response</Button>
      </FormActions>
    </div>
  );
}

/** One supervisory entry: heading, text, then responses and the action still open on it. */
function Entry({ i, caseId, permissions: p, onChanged, onClose }) {
  const m = TYPE_META[i.type];
  const actionable = ['INSTRUCTION', 'ACTION_REQUEST'].includes(i.type);
  const overdue = actionable && i.status === 'OPEN' && i.dueDate && new Date(i.dueDate) < new Date();
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
        <Tag tone={m.tone}>{m.label}</Tag>
        {i.progressReport && <span className="text-ink-2">on report No. {i.progressReport.reportNumber}</span>}
        {actionable && <InstructionTag status={i.status} />}
        {i.dueDate && actionable && <span className={overdue ? 'text-bad font-bold' : 'text-ink-2'}>Due {fmtDate(i.dueDate)}{overdue ? ' (overdue)' : ''}</span>}
        <span className="basis-full sm:basis-auto sm:ml-auto text-ink-3">{officerName(i.issuedBy)}, {fmtDateTime(i.issuedAt)}</span>
      </div>
      <p className="mt-2 whitespace-pre-line leading-[1.55]">{plainText(i.message)}</p>
      {i.responses?.map((r) => (
        <div key={r._id} className="mt-3 sm:ml-6 rounded-xs border border-line bg-subtle px-4 py-2.5">
          <p className="text-[13px] text-ink-3">Response by {officerName(r.by)}, {fmtDateTime(r.at)}</p>
          <p className="mt-0.5 whitespace-pre-line">{r.message}</p>
        </div>
      ))}
      {actionable && i.status !== 'CLOSED' && (p.canRespond || p.canReview) && (
        <div className="sm:ml-6">
          {p.canRespond && <RespondBox caseId={caseId} ins={i} onDone={onChanged} />}
          {p.canReview && <Button size="sm" className="mt-3" onClick={() => onClose(i)}>Mark complied and close</Button>}
        </div>
      )}
    </li>
  );
}

export function ReviewsTab({ detail, onChanged }) {
  const c = detail.case;
  const p = detail.permissions;
  const toast = useToast();
  const { data, loading, error, reload } = useApi(`/cases/${c._id}/instructions`);
  const close = async (ins) => {
    try {
      await api.post(`/cases/${c._id}/instructions/${ins._id}/close`);
      toast.success('Instruction closed');
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Panel title="Supervisory review history" subtitle="Comments, instructions and report reviews in chronological order" noPad>
      {p.canInstruct && <IssueForm caseId={c._id} onDone={onChanged} />}
      {loading ? <Spinner /> : error ? <div className="p-5"><ErrorState message={error} onRetry={reload} /></div> : !data.items.length ? (
        <EmptyState title="No supervisory entries yet" text="SHO comments, instructions and report reviews will appear here." />
      ) : (
        <ol className="divide-y divide-line-strong">
          {data.items.map((i) => <Entry key={i._id} i={i} caseId={c._id} permissions={p} onChanged={onChanged} onClose={close} />)}
        </ol>
      )}
    </Panel>
  );
}
