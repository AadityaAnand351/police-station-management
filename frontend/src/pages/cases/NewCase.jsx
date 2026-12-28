import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage } from '../../api/client';
import { useApi } from '../../lib/useApi';
import { usePageMeta } from '../../components/layout/PageMeta';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button, ErrorState, Field, FormActions, Note, Panel } from '../../components/ui';
import { CATEGORIES, officerName, toDateInput } from '../../lib/format';

export default function NewCase() {
  const { user } = useAuth();
  usePageMeta('New case record', [{ label: 'Cases', to: '/cases' }, { label: 'New case record' }]);
  const navigate = useNavigate();
  const toast = useToast();
  const officers = useApi('/work/officers');
  const [f, setF] = useState({ title: '', category: '', description: '', location: '', complainantName: '', registrationDate: toDateInput(), assignedIO: '', remarks: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const validate = () => {
    const e = {};
    if (f.title.trim().length < 5) e.title = 'Title must be at least 5 characters';
    if (!f.category) e.category = 'Select a category';
    if (f.description.trim().length < 10) e.description = 'Description must be at least 10 characters';
    if (!f.registrationDate) e.registrationDate = 'Required';
    else if (f.registrationDate > toDateInput()) e.registrationDate = 'Cannot be in the future';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!validate()) return;
    setBusy(true);
    try {
      const body = { ...f, registrationDate: new Date(f.registrationDate + 'T' + new Date().toTimeString().slice(0, 8)).toISOString() };
      if (!body.assignedIO) delete body.assignedIO;
      const r = await api.post('/cases', body);
      toast.success(`Case No. ${r.data.case.caseRef} created at ${r.data.case.policeStation.name}`);
      navigate(`/cases/${r.data.case._id}`, { replace: true });
    } catch (ex) {
      setErr(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Note>
        This creates an <b>internal case-tracking record</b> for {user.policeStation?.name} to supervise the investigation. It is not an FIR and does not constitute official FIR registration. A case number such as 0001/{f.registrationDate.slice(0, 4) || new Date().getFullYear()} is generated automatically. The year is taken from the registration date, and numbers run separately for each police station.
      </Note>
      {err && <ErrorState message={err} />}

      <Panel title="Case particulars">
        <div className="grid md:grid-cols-2 gap-x-5 gap-y-4">
          <Field label="Case title" required error={errors.title} className="md:col-span-2">
            <input className="input" value={f.title} onChange={set('title')} maxLength={200} placeholder="e.g. Theft of motorcycle from residential parking" />
          </Field>
          <Field label="Category" required error={errors.category}>
            <select className="input" value={f.category} onChange={set('category')}>
              <option value="">Select category</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Registration date" required error={errors.registrationDate}>
            <input type="date" className="input" value={f.registrationDate} max={toDateInput()} onChange={set('registrationDate')} />
          </Field>
          <Field label="Location of occurrence">
            <input className="input" value={f.location} onChange={set('location')} maxLength={300} />
          </Field>
          <Field label="Complainant name" hint="Use synthetic names only in this demonstration">
            <input className="input" value={f.complainantName} onChange={set('complainantName')} maxLength={120} />
          </Field>
          <Field label="Description" required error={errors.description} className="md:col-span-2">
            <textarea className="input" rows={5} value={f.description} onChange={set('description')} maxLength={5000} />
          </Field>
        </div>
      </Panel>

      <Panel title="Initial assignment (optional)" subtitle="Can also be done later from Case Assignment">
        <div className="grid md:grid-cols-2 gap-x-5 gap-y-4">
          <Field label="Investigating Officer" hint="Only IOs of your police station are listed">
            <select className="input" value={f.assignedIO} onChange={set('assignedIO')}>
              <option value="">Leave unassigned</option>
              {officers.data?.items.map((o) => <option key={o._id} value={o._id}>{officerName(o)} ({o.activeCases} active)</option>)}
            </select>
          </Field>
          <Field label="Assignment remarks">
            <input className="input" value={f.remarks} onChange={set('remarks')} disabled={!f.assignedIO} maxLength={1000} />
          </Field>
        </div>
      </Panel>

      <FormActions>
        <Button onClick={() => navigate(-1)}>Cancel</Button>
        <Button type="submit" variant="primary" busy={busy}>Create case record</Button>
      </FormActions>
    </form>
  );
}
