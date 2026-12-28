import { useState } from 'react';
import { FileText } from 'lucide-react';
import { api, downloadFile, errorMessage } from '../../../api/client';
import { useApi } from '../../../lib/useApi';
import { useToast } from '../../../context/ToastContext';
import { Button, ChoiceGroup, EmptyState, ErrorState, Field, FileInput, FormActions, Inset, LinkButton, Modal, Panel, ReviewTag, Spinner, TextBlock } from '../../../components/ui';
import { fmtDateTime, officerName, toDateInput, toLocalInput } from '../../../lib/format';
import { FILE_TYPES, MAX_FILE_SIZE } from './files';

export function ProgressForm({ caseId, onDone, onCancel }) {
  const toast = useToast();
  const [f, setF] = useState({ actionDate: toLocalInput(), actionTaken: '', description: '', observations: '', nextSteps: '', documentDescription: '' });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (f.actionTaken.trim().length < 3) return setErr('Describe the action taken');
    if (f.description.trim().length < 10) return setErr('Progress description must be at least 10 characters');
    if (file && file.size > MAX_FILE_SIZE) return setErr('Attachment exceeds 10 MB');
    setBusy(true);
    setErr('');
    try {
      const form = new FormData();
      Object.entries(f).forEach(([k, v]) => form.append(k, k === 'actionDate' ? new Date(v).toISOString() : v));
      if (file) form.append('document', file);
      await api.post(`/cases/${caseId}/progress`, form);
      toast.success('Progress report submitted for SHO review');
      onDone?.();
    } catch (ex) {
      setErr(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid md:grid-cols-2 gap-4" noValidate>
      {err && <div className="md:col-span-2"><ErrorState message={err} /></div>}
      <Field label="Date and time of action" required>
        <input type="datetime-local" className="input" value={f.actionDate} max={toLocalInput()} onChange={set('actionDate')} />
      </Field>
      <Field label="Action taken" required>
        <input className="input" value={f.actionTaken} onChange={set('actionTaken')} maxLength={300} placeholder="e.g. Recorded statements of witnesses" />
      </Field>
      <Field label="Progress description" required className="md:col-span-2">
        <textarea className="input" rows={4} value={f.description} onChange={set('description')} maxLength={5000} />
      </Field>
      <Field label="Important observations">
        <textarea className="input" rows={3} value={f.observations} onChange={set('observations')} maxLength={3000} />
      </Field>
      <Field label="Next steps">
        <textarea className="input" rows={3} value={f.nextSteps} onChange={set('nextSteps')} maxLength={3000} />
      </Field>
      <Field label="Attachment (optional)" hint="PDF, JPG, PNG, TXT, DOC or DOCX, up to 10 MB">
        <FileInput file={file} onChange={setFile} accept={FILE_TYPES} />
      </Field>
      <Field label="Attachment description">
        <input className="input" value={f.documentDescription} onChange={set('documentDescription')} disabled={!file} maxLength={500} />
      </Field>
      <p className="md:col-span-2 text-[13px] text-ink-3">Submitted reports are preserved as part of the case record and cannot be edited afterwards. The case will move to Awaiting Review.</p>
      <FormActions className="md:col-span-2">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button type="submit" variant="primary" busy={busy}>Submit report</Button>
      </FormActions>
    </form>
  );
}

function ReviewModal({ report, caseId, onClose, onDone }) {
  const toast = useToast();
  const [decision, setDecision] = useState('REVIEWED');
  const [remarks, setRemarks] = useState('');
  const [instruction, setInstruction] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    if (remarks.trim().length < 3) return setErr('Enter review remarks');
    if (decision === 'ACTION_REQUESTED' && instruction.trim().length < 5) return setErr('Describe the additional action required');
    setBusy(true);
    setErr('');
    try {
      await api.post(`/cases/${caseId}/progress/${report._id}/review`, { decision, remarks, instruction: decision === 'ACTION_REQUESTED' ? instruction : undefined, dueDate: dueDate || undefined });
      toast.success(decision === 'REVIEWED' ? `Report No. ${report.reportNumber} marked as reviewed` : 'Additional action requested from IO');
      onDone();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Review progress report No. ${report.reportNumber}`}
      width="max-w-xl"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} busy={busy}>Record review</Button>
        </>
      }
    >
      <div className="space-y-4">
        {err && <ErrorState message={err} />}
        <Inset>
          <p className="font-bold">{report.actionTaken}</p>
          <p className="mt-0.5 text-[13px] text-ink-2 line-clamp-3">{report.description}</p>
        </Inset>
        <ChoiceGroup
          legend="Decision"
          name="decision"
          value={decision}
          onChange={setDecision}
          options={[
            ['REVIEWED', 'Mark as reviewed', 'Progress accepted'],
            ['ACTION_REQUESTED', 'Request additional action', 'IO must act and respond'],
          ]}
        />
        <Field label="Review remarks" required><textarea className="input" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={3000} /></Field>
        {decision === 'ACTION_REQUESTED' && (
          <div className="grid sm:grid-cols-[1fr_170px] gap-4">
            <Field label="Additional action required" required><textarea className="input" rows={3} value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={3000} /></Field>
            <Field label="Due date"><input type="date" className="input" min={toDateInput()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Attachments({ caseId, documents }) {
  const toast = useToast();
  if (!documents?.length) return <span className="text-ink-3">None</span>;
  return documents.map((d) => (
    <LinkButton key={d._id} className="block break-all" onClick={() => downloadFile(`/cases/${caseId}/documents/${d._id}/download`, d.originalName).catch(() => toast.error('Download failed'))}>
      {d.originalName}
    </LinkButton>
  ));
}

/** One submitted report: heading, body, then the SHO review or the button to record it. */
function Report({ r, caseId, canReview, onReview }) {
  const accepted = r.reviewStatus === 'REVIEWED';
  return (
    <li className="px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-[16px] leading-6">Report No. {r.reportNumber}: {r.actionTaken}</h3>
          <p className="text-[13px] text-ink-3">Submitted {fmtDateTime(r.submittedAt)} by {officerName(r.submittedBy)}</p>
          <p className="text-[13px] text-ink-3">Action date: {fmtDateTime(r.actionDate)}</p>
        </div>
        <ReviewTag status={r.reviewStatus} />
      </div>
      <TextBlock label="Progress description" className="mt-3">{r.description}</TextBlock>
      <div className="grid md:grid-cols-3 gap-x-8 gap-y-3 mt-3 pt-3 border-t border-line">
        <TextBlock label="Important observations">{r.observations || '-'}</TextBlock>
        <TextBlock label="Next steps">{r.nextSteps || '-'}</TextBlock>
        <TextBlock label="Attachments"><Attachments caseId={caseId} documents={r.documents} /></TextBlock>
      </div>
      {r.reviewStatus !== 'PENDING' ? (
        <div className="mt-4 rounded-xs border border-line bg-subtle px-4 py-3">
          <p className="text-[13px] text-ink-2"><b className={`text-[14px] ${accepted ? 'text-ok' : 'text-bad'}`}>SHO review</b> by {officerName(r.reviewedBy)}, {fmtDateTime(r.reviewedAt)}</p>
          <p className="mt-1 whitespace-pre-line text-ink">{r.reviewRemarks}</p>
        </div>
      ) : (
        canReview && <Button variant="primary" size="sm" className="mt-4" onClick={onReview}>Review report</Button>
      )}
    </li>
  );
}

export function ProgressTab({ detail, onChanged, onNew }) {
  const c = detail.case;
  const p = detail.permissions;
  const { data, loading, error, reload } = useApi(`/cases/${c._id}/progress`);
  const [reviewing, setReviewing] = useState(null);
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const items = data.items;
  return (
    <Panel
      title="Investigation progress reports"
      subtitle={`${items.length} report${items.length === 1 ? '' : 's'} in chronological order`}
      actions={p.canSubmitProgress && <Button variant="primary" size="sm" icon={FileText} onClick={onNew}>Submit progress report</Button>}
      noPad
    >
      {items.length === 0 ? (
        <EmptyState title="No progress reports yet" text={p.canSubmitProgress ? 'Submit the first report once investigation has begun.' : 'The assigned IO has not submitted any reports.'} />
      ) : (
        <ol className="divide-y divide-line-strong">
          {items.map((r) => <Report key={r._id} r={r} caseId={c._id} canReview={p.canReview} onReview={() => setReviewing(r)} />)}
        </ol>
      )}
      {reviewing && <ReviewModal report={reviewing} caseId={c._id} onClose={() => setReviewing(null)} onDone={() => { setReviewing(null); onChanged(); }} />}
    </Panel>
  );
}
