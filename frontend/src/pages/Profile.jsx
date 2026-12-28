import { useState } from 'react';
import { api, errorMessage } from '../api/client';
import { usePageMeta } from '../components/layout/PageMeta';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Panel, DL, Field, FormActions, ErrorState, Tag } from '../components/ui';
import { OfficerNumbers } from '../components/officers';
import { ROLE_LABELS, fmtDateTime } from '../lib/format';

const ACCESS = {
  IO: ['View and update only the cases assigned to you', 'Submit investigation progress reports and documents', 'View and respond to SHO instructions'],
  SHO: ['All case records of your police station', 'Create internal case records; assign and reassign to station IOs', 'Review progress reports; issue comments and instructions'],
  ACP: ['Read-only view of all police stations in your subdivision', 'Station-wise case figures and case records', 'No modification, assignment or review rights'],
  DCP: ['Read-only view of all subdivisions and stations in your district', 'District, subdivision and station case figures and case records', 'No modification, assignment or review rights'],
};

export default function Profile() {
  const { user, replaceToken } = useAuth();
  const toast = useToast();
  usePageMeta('Profile', [{ label: 'Profile' }]);
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (f.newPassword.length < 8 || !/\d/.test(f.newPassword) || !/[A-Za-z]/.test(f.newPassword)) return setErr('New password must be at least 8 characters and include a letter and a number.');
    if (f.newPassword !== f.confirm) return setErr('New password and confirmation do not match.');
    setBusy(true);
    try {
      const r = await api.post('/auth/change-password', { currentPassword: f.currentPassword, newPassword: f.newPassword });
      replaceToken(r.data.token, r.data.user);
      setF({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed. Other sessions have been signed out.');
    } catch (ex) {
      setErr(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid xl:grid-cols-[1.4fr_1fr] gap-5 items-start">
      <div className="space-y-5">
        <Panel title="Officer details">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
            <div>
              <p className="text-[22px] leading-7 font-bold text-navy-900">{user.name}</p>
              <p className="mt-0.5 text-[15px] text-ink-2"><span className="text-ink-3">Rank:</span> {user.rank}</p>
              <div className="mt-2.5"><Tag tone={user.isActive ? 'ok' : 'bad'}>{user.isActive ? 'Account status: Active' : 'Account status: Disabled'}</Tag></div>
            </div>
            <OfficerNumbers officer={user} className="w-full sm:w-auto sm:min-w-[340px]" />
          </div>
          <DL
            className="mt-5 pt-5 border-t border-line"
            items={[
              ['Application designation', `${ROLE_LABELS[user.role]} (${user.role})`],
              ['Official email', user.email],
              ['Phone', user.phone],
              ['Last sign-in', fmtDateTime(user.lastLoginAt)],
            ]}
          />
        </Panel>
        <Panel title="Organisational posting">
          <DL
            cols={3}
            items={[
              ['District', user.district?.name],
              ['Subdivision', user.subdivision?.name || (user.role === 'DCP' ? 'All subdivisions' : '-')],
              ['Police station / unit', user.policeStation?.name || (['ACP', 'DCP'].includes(user.role) ? 'All stations in jurisdiction' : '-')],
            ]}
          />
          <div className="mt-5 pt-4 border-t border-line">
            <h3 className="mb-2">Access rights</h3>
            <ul className="space-y-1.5 text-ink-2">
              {ACCESS[user.role].map((a) => (
                <li key={a} className="flex items-start gap-2.5">
                  <span className="mt-[8px] shrink-0 size-[5px] bg-brand-500" aria-hidden />
                  {a}
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>
      <Panel title="Change password">
        <form id="password" onSubmit={submit} className="space-y-4" noValidate>
          {err && <ErrorState message={err} />}
          <Field label="Current password" required><input type="password" autoComplete="current-password" className="input" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></Field>
          <Field label="New password" required hint="At least 8 characters, including a letter and a number"><input type="password" autoComplete="new-password" className="input" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></Field>
          <Field label="Confirm new password" required><input type="password" autoComplete="new-password" className="input" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
          <FormActions className="pt-1"><Button type="submit" variant="primary" busy={busy}>Update password</Button></FormActions>
        </form>
      </Panel>
    </div>
  );
}
