import { Link } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';

/**
 * Button, or a link styled as one when `to` is given.
 * `busy` shows progress and blocks a second press. Pass type="submit" inside a form.
 */
export function Button({ variant = 'secondary', size, icon: Icon, busy = false, disabled, to, type = 'button', className = '', children, ...rest }) {
  const cls = `btn btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} ${className}`;
  const mark = size === 'sm' ? 14 : 16;
  const content = (
    <>
      {busy ? <LoaderCircle size={mark} className="animate-spin" aria-hidden /> : Icon && <Icon size={mark} strokeWidth={2} aria-hidden />}
      {children}
    </>
  );
  if (to) return <Link to={to} className={cls} {...rest}>{content}</Link>;
  return <button type={type} className={cls} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>{content}</button>;
}

/** Text-only button for actions inside running content. */
export function LinkButton({ className = '', children, ...rest }) {
  return <button type="button" className={`link text-left ${className}`} {...rest}>{children}</button>;
}
