import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, KeyRound, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, abbrRank, beltNumberOf, pisNumberOf } from '../../lib/format';
import { Dropdown } from '../ui';
import { NotificationControl } from './Notifications';

const headerButton = 'flex items-center h-10 px-3 rounded-xs text-white transition-colors duration-100 hover:bg-navy-800 focus-visible:outline-white focus-visible:-outline-offset-2';

/** Text branding shared by the application header and the sign-in page. */
export function Branding({ detail, compact = false }) {
  return (
    <span className="flex items-center min-w-0 text-white">
      <span className="text-[23px] leading-none font-bold tracking-[0.06em]">PCIMS</span>
      <span className={`${compact ? 'hidden lg:block' : 'block'} ml-4 pl-4 border-l border-white/25 min-w-0`}>
        <span className="block text-[15px] leading-5 font-bold">Police Case &amp; Investigation Management System</span>
        {detail && <span className="block text-[13px] leading-[18px] text-navy-200">{detail}</span>}
      </span>
    </span>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const item = 'flex items-center gap-3 w-full h-10 px-4 text-left text-ink transition-colors duration-100 hover:bg-brand-50 focus-visible:-outline-offset-2';
  return (
    <Dropdown
      role="menu"
      label="User menu"
      className="relative"
      panelClass="right-0 w-72"
      button={(props, open) => (
        <button {...props} className={`${headerButton} gap-3 h-12 text-left ${open ? 'bg-navy-800' : ''}`}>
          <span className="leading-tight">
            <span className="block text-[13px] sm:text-[14px] font-bold">{abbrRank(user.rank)} {user.name}</span>
            <span className="hidden sm:block mt-px text-[12px] text-navy-200">{ROLE_LABELS[user.role]}</span>
          </span>
          <ChevronDown size={15} className={`shrink-0 text-navy-200 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-4 py-3 border-b border-line bg-subtle">
            <p className="text-[16px] leading-5 font-bold text-navy-900">{user.name}</p>
            {/* For ACP and DCP the rank and the designation are the same words. */}
            <p className="mt-0.5 text-[13px] leading-[18px] text-ink-2">{user.rank === ROLE_LABELS[user.role] ? user.rank : `${user.rank}, ${ROLE_LABELS[user.role]}`}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 mt-2.5 text-[13px] leading-5">
              {[['Belt Number', beltNumberOf(user)], ['PIS Number', pisNumberOf(user)]].map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-ink-3">{label}</dt>
                  <dd className="font-bold text-ink tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="py-1">
            <Link role="menuitem" to="/profile" onClick={() => close()} className={item}><UserRound size={16} className="text-steel-600" aria-hidden />My profile</Link>
            <Link role="menuitem" to="/profile#password" onClick={() => close()} className={item}><KeyRound size={16} className="text-steel-600" aria-hidden />Change password</Link>
          </div>
          <div className="py-1 border-t border-line">
            <button
              type="button"
              role="menuitem"
              className={item}
              onClick={async () => {
                await logout();
                navigate('/login', { replace: true });
              }}
            >
              <LogOut size={16} className="text-steel-600" aria-hidden />Logout
            </button>
          </div>
        </>
      )}
    </Dropdown>
  );
}

export function Header({ menuRef, drawerOpen, onToggleDrawer }) {
  const { user } = useAuth();
  return (
    <header className="sticky top-0 z-50 h-(--header-h) bg-navy-900 border-b-[3px] border-rule">
      <div className="flex items-center gap-1 h-full px-1.5 sm:px-4">
        <button
          ref={menuRef}
          type="button"
          className={`${headerButton} justify-center w-11 px-0!`}
          onClick={onToggleDrawer}
          aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={drawerOpen}
          aria-controls="main-navigation"
        >
          {drawerOpen ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
        </button>
        <span className="flex flex-1 min-w-0">
          <Link to="/" className="px-2 py-1 rounded-xs focus-visible:outline-white" aria-label="PCIMS dashboard"><Branding detail={user.district?.name} compact /></Link>
        </span>
        {['IO', 'SHO'].includes(user.role) && <NotificationControl buttonClass={headerButton} />}
        <UserMenu />
      </div>
    </header>
  );
}

/** Statement shown wherever the application is used: this is a prototype, not an FIR system. */
export function DemoNotice() {
  return (
    <p className="px-4 py-1.5 bg-warn-bg border-b border-warn-line text-[13px] leading-[18px] text-warn text-center">
      <b>Demonstration environment.</b> All officers, cases and records are synthetic. Case numbers are not official FIR registrations.
    </p>
  );
}
