import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Eye, FileText, PencilLine, UserPlus } from 'lucide-react';
import { api, errorMessage } from '../../api/client';
import { useApi } from '../../lib/useApi';
import { usePageMeta } from '../../components/layout/PageMeta';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, ErrorState, Field, Modal, Note, Spinner, StatusBadge, Tabs } from '../../components/ui';
import { STATUS_LABELS, CATEGORIES, fmtDate, plainText } from '../../lib/format';
import { OverviewTab, OfficersTab, ProgressTab, ReviewsTab, DocumentsTab, TimelineTab, ProgressForm, AssignForm } from './CaseTabs';
import { useNotifications } from '../../components/layout/Notifications';

const TABS = ['overview', 'officers', 'progress', 'reviews', 'documents', 'timeline'];

function StatusModal({ open, onClose, detail, onDone }) {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const options = detail.permissions.allowedStatuses.filter((s) => s !== detail.case.status);
  const submit = async () => {
    if (!status) return setErr('Select the new status');
    setBusy(true);
    setErr('');
    try {
      await api.patch(`/cases/${detail.case._id}/status`, { status, remarks });
      toast.success(`Status updated to "${STATUS_LABELS[status]}"`);
      setStatus('');
      setRemarks('');
      onDone();
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Update case status"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} busy={busy}>Update status</Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-ink-2">Current status: <StatusBadge status={detail.case.status} /></p>
        {err && <ErrorState message={err} />}
        <Field label="New status" required>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Select status</option>
            {options.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </Field>
        <Field label="Remarks" hint="Recorded in the case timeline">
          <textarea className="input" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} />
        </Field>
        {detail.permissions.canEdit ? null : <p className="text-[13px] text-ink-3">As IO you may mark the case as under investigation or submit it for SHO review. Completion and closure are decided by the SHO.</p>}
      </div>
    </Modal>
  );
}

function EditModal({ open, onClose, c, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ title: c.title, category: c.category, location: c.location || '', description: c.description });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.patch(`/cases/${c._id}`, f);
      toast.success('Case details updated');
      onDone();
      onClose();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Edit case particulars" width="max-w-2xl" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} busy={busy}>Save changes</Button></>}>
      <div className="grid md:grid-cols-2 gap-4">
        {err && <div className="md:col-span-2"><ErrorState message={err} /></div>}
        <Field label="Title" required className="md:col-span-2"><input className="input" value={f.title} onChange={set('title')} /></Field>
        <Field label="Category" required><select className="input" value={f.category} onChange={set('category')}>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Location"><input className="input" value={f.location} onChange={set('location')} /></Field>
        <Field label="Description" required className="md:col-span-2"><textarea className="input" rows={5} value={f.description} onChange={set('description')} /></Field>
      </div>
    </Modal>
  );
}

export default function CaseDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'overview';
  const { data, loading, error, reload } = useApi(`/cases/${id}`);
  const [version, setVersion] = useState(0);
  const [modal, setModal] = useState(null);
  const notifications = useNotifications();

  const c = data?.case;
  usePageMeta(c ? `Case No. ${c.caseRef}` : 'Case details', [{ label: user.role === 'IO' ? 'My Assigned Cases' : 'Cases', to: '/cases' }, { label: c ? c.caseRef : 'Case' }]);

  const refresh = () => {
    reload();
    setVersion((v) => v + 1);
    notifications.refresh();
  };
  const setTab = (t) => {
    const next = new URLSearchParams(params);
    next.set('tab', t);
    setParams(next, { replace: true });
  };

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const p = data.permissions;
  const counts = data.counts;
  const supervisor = ['ACP', 'DCP'].includes(user.role);

  return (
    <div className="space-y-5">
      {p.readOnly && (
        <Note icon={Eye}>Read-only supervisory view. Changes to this case can only be made by the SHO of the police station and the assigned IO.</Note>
      )}

      <section className="rounded-xs border border-line bg-white shadow-panel overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 px-5 pt-4 pb-5">
          <div className="min-w-0">
            <h2 className="text-[20px] leading-7">{plainText(c.title)}</h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-ink-3">
              <StatusBadge status={c.status} /> Internal case record, not an FIR
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {p.canEdit && <Button icon={PencilLine} onClick={() => setModal('edit')}>Edit</Button>}
            {p.canAssign && <Button icon={UserPlus} onClick={() => setModal('assign')}>{c.assignedIO ? 'Reassign' : 'Assign IO'}</Button>}
            {p.allowedStatuses.length > 0 && <Button onClick={() => setModal('status')}>Update status</Button>}
            {p.canSubmitProgress && <Button variant="primary" icon={FileText} onClick={() => setModal('progress')}>Submit progress report</Button>}
          </div>
        </div>
        {/* What identifies the case: numbers run separately for each police station. */}
        <dl className="grid grid-cols-3 divide-x divide-brand-200 border-t border-brand-200 bg-brand-75">
          {[
            ['Case No.', c.caseRef],
            ['Police station', supervisor ? <Link className="link" to={`/stations/${c.policeStation._id}`}>{c.policeStation.name}</Link> : c.policeStation.name],
            ['District', c.district.name],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 px-3 first:pl-5 sm:px-5 py-3">
              <dt className="text-[13px] leading-[18px] text-ink-3">{label}</dt>
              <dd className="mt-0.5 text-[15px] sm:text-[16px] leading-6 font-bold text-navy-900 tabular-nums break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <Tabs
          active={tab}
          onChange={setTab}
          tabs={[
            { key: 'overview', label: 'Overview' },
            { key: 'officers', label: 'Assigned Officers', count: counts.assignments },
            { key: 'progress', label: 'Investigation Progress', count: counts.reports, alert: counts.pendingReports > 0 },
            { key: 'reviews', label: 'Supervisory Reviews', count: counts.openInstructions || undefined, alert: counts.openInstructions > 0 },
            { key: 'documents', label: 'Documents', count: counts.documents },
            { key: 'timeline', label: 'Case Timeline' },
          ]}
        />
      </section>

      <div key={version}>
        {tab === 'overview' && <OverviewTab detail={data} onTab={setTab} />}
        {tab === 'officers' && <OfficersTab detail={data} onAssign={() => setModal('assign')} />}
        {tab === 'progress' && <ProgressTab detail={data} onChanged={refresh} onNew={() => setModal('progress')} />}
        {tab === 'reviews' && <ReviewsTab detail={data} onChanged={refresh} />}
        {tab === 'documents' && <DocumentsTab detail={data} onChanged={refresh} />}
        {tab === 'timeline' && <TimelineTab detail={data} />}
      </div>

      {modal === 'status' && <StatusModal open onClose={() => setModal(null)} detail={data} onDone={refresh} />}
      {modal === 'edit' && <EditModal open onClose={() => setModal(null)} c={c} onDone={refresh} />}
      {modal === 'progress' && (
        <Modal open onClose={() => setModal(null)} title={`Submit progress report: Case No. ${c.caseRef}`} width="max-w-2xl">
          <ProgressForm caseId={c._id} onCancel={() => setModal(null)} onDone={() => { setModal(null); refresh(); setTab('progress'); }} />
        </Modal>
      )}
      {modal === 'assign' && (
        <Modal open onClose={() => setModal(null)} title={c.assignedIO ? `Reassign Case No. ${c.caseRef}` : `Assign Case No. ${c.caseRef}`}>
          <AssignForm caseDoc={c} onCancel={() => setModal(null)} onDone={() => { setModal(null); refresh(); }} />
        </Modal>
      )}
    </div>
  );
}
