import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api/client';
import { Branding, DemoNotice } from '../components/layout/Header';
import { Button, ErrorState, Field, Note } from '../components/ui';

const DEMO_ACCOUNTS = [
  ['Investigating Officer', 'io.alpha@pcims.demo', 'PS Alpha'],
  ['Station House Officer', 'sho.alpha@pcims.demo', 'PS Alpha'],
  ['Asst. Commissioner (ACP)', 'acp.north@pcims.demo', 'Subdivision North'],
  ['Deputy Commissioner (DCP)', 'dcp@pcims.demo', 'Demo District'],
];
const DEMO_PASSWORD = 'Demo@1234';

/** Password field whose text can be shown while typing. */
function PasswordInput(props) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <span className="relative block">
      <input className="input h-[42px] pr-12" type={shown ? 'text' : 'password'} aria-label="Password" {...props} />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        title={shown ? 'Hide password' : 'Show password'}
        className="absolute right-1 top-1 flex items-center justify-center size-[34px] rounded-xs text-ink-3 transition-colors duration-100 hover:bg-brand-50 hover:text-navy-900"
      >
        <Icon size={18} aria-hidden />
      </button>
    </span>
  );
}

export default function Login() {
  const { user, login, sessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={location.state?.from || '/'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) return setError('Enter your official email and password.');
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Unable to sign in.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-(--header-h) bg-navy-900 border-b-[3px] border-rule">
        <div className="flex items-center h-full max-w-[1000px] mx-auto px-4">
          <Branding />
        </div>
      </header>
      <DemoNotice />

      <main className="flex-1 flex items-start justify-center px-4 py-6 sm:py-12">
        <div className="w-full max-w-[968px] grid md:grid-cols-[1fr_390px] rounded-xs border border-line-strong bg-white shadow-raised overflow-hidden animate-fade">
          <section className="flex flex-col">
            <div className="px-5 sm:px-8 py-5 md:min-h-[106px] bg-navy-800">
              <h1 className="text-[22px] leading-7 text-white">Sign in</h1>
              <p className="mt-1 max-w-md text-[13px] leading-[19px] text-navy-200">Use the official account issued to you. Access is limited to your designation and jurisdiction.</p>
            </div>

            <div className="flex flex-col flex-1 px-5 sm:px-8 py-6 sm:py-7">
              {sessionNotice && !error && <div className="mb-5"><Note>{sessionNotice}</Note></div>}
              {error && <div className="mb-5"><ErrorState message={error} /></div>}

              <form onSubmit={submit} className="space-y-5" noValidate>
                <Field label="Official email">
                  <input className="input h-[42px]" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@pcims.demo" autoFocus />
                </Field>
                <Field label="Password">
                  <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <Button type="submit" variant="primary" className="w-full h-[42px]" busy={busy}>Sign in</Button>
              </form>

              <p className="mt-auto pt-7 text-[13px] leading-[19px] text-ink-3">
                Accounts are created by the system administrator; there is no self-registration. Repeated failed attempts are rate-limited and all sign-ins are recorded in the audit log.
              </p>
            </div>
          </section>

          <aside className="border-t md:border-t-0 md:border-l border-line-strong bg-subtle">
            <div className="px-5 sm:px-6 py-5 md:min-h-[106px] bg-brand-75 border-b border-brand-200">
              <h2 className="text-[16px] leading-7">Demonstration accounts</h2>
              <p className="mt-1 text-[13px] leading-[19px] text-ink-2">Synthetic accounts for the prototype. Select one to fill in the sign-in form.</p>
            </div>
            <div className="px-5 sm:px-6 py-5">
              <ul className="rounded-xs border border-line-strong bg-white divide-y divide-line overflow-hidden">
                {DEMO_ACCOUNTS.map(([role, mail, scope]) => {
                  const selected = email === mail;
                  return (
                    <li key={mail}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => { setEmail(mail); setPassword(DEMO_PASSWORD); setError(''); }}
                        className={`flex items-center gap-3 w-full px-4 py-2.5 text-left border-l-4 transition-colors duration-100 focus-visible:-outline-offset-2 ${selected ? 'border-l-brand-600 bg-brand-75' : 'border-l-transparent hover:bg-brand-50'}`}
                      >
                        <span className="flex-1 min-w-0">
                          <span className="block font-bold text-navy-900">{role}</span>
                          <span className="block text-[13px] leading-[19px] text-brand-700">{mail}</span>
                          <span className="block text-[13px] leading-[19px] text-ink-3">{scope}</span>
                        </span>
                        <Check size={18} className={`shrink-0 text-brand-600 transition-opacity duration-100 ${selected ? '' : 'opacity-0'}`} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 text-[13px] text-ink-2">Password for all demo accounts: <b className="text-ink">{DEMO_PASSWORD}</b></p>
            </div>
          </aside>
        </div>
      </main>

      <footer className="px-6 py-4 border-t border-line bg-white text-center text-[13px] leading-[19px] text-ink-3">
        <p className="max-w-4xl mx-auto">Prototype for demonstration only. All names, police stations and case records are fictional. Records in this system are internal case-tracking entries and do not constitute FIR registration.</p>
      </footer>
    </div>
  );
}
