import { NavLink } from 'react-router-dom';
import { Building2, ClipboardList, FileCheck, FilePlus2, FolderOpen, LayoutGrid, UserPlus, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, abbrRank } from '../../lib/format';
import { useNotifications } from './Notifications';

function navFor(user) {
  const dashboard = { to: '/', label: 'Dashboard', icon: LayoutGrid, end: true };
  const profile = { to: '/profile', label: 'Profile', icon: UserRound };
  switch (user.role) {
    case 'IO':
      return [dashboard, { to: '/cases', label: 'My Assigned Cases', icon: FolderOpen }, { to: '/instructions', label: 'Instructions', icon: ClipboardList, count: true }, profile];
    case 'SHO':
      return [
        dashboard,
        { to: '/cases', label: 'Cases', icon: FolderOpen, end: true },
        { to: '/cases/new', label: 'New Case Record', icon: FilePlus2 },
        { to: '/assignment', label: 'Case Assignment', icon: UserPlus },
        { to: '/reviews', label: 'Pending Reviews', icon: FileCheck, count: true },
        { to: `/stations/${user.policeStation?._id}`, label: 'Police Station Details', icon: Building2 },
        profile,
      ];
    case 'ACP':
      return [dashboard, { to: '/cases', label: 'Cases', icon: FolderOpen }, { to: `/subdivisions/${user.subdivision?._id}`, label: 'Police Stations', icon: Building2 }, profile];
    case 'DCP':
      return [dashboard, { to: '/cases', label: 'Cases', icon: FolderOpen }, { to: '/subdivisions', label: 'Subdivisions and Police Stations', icon: Building2 }, profile];
    default:
      return [];
  }
}

export function jurisdictionOf(user) {
  if (!user) return '';
  if (user.role === 'DCP') return user.district?.name;
  if (user.role === 'ACP') return user.subdivision?.name;
  return user.policeStation?.name;
}

/** The units above the user's own, for example "Subdivision North, Demo District". */
export function widerJurisdictionOf(user) {
  if (user.role === 'DCP') return '';
  if (user.role === 'ACP') return user.district?.name;
  return `${user.subdivision?.name}, ${user.district?.name}`;
}

/** Navigation that slides in below the header. */
export function Drawer({ open, drawerRef, onNavigate }) {
  const { user } = useAuth();
  const { count } = useNotifications();
  const wider = widerJurisdictionOf(user);
  return (
    <>
      <div data-open={open} className="drawer-shade fixed inset-x-0 top-(--header-h) bottom-0 z-30 bg-navy-950/45" aria-hidden />
      <aside
        id="main-navigation"
        ref={drawerRef}
        data-open={open}
        className="drawer flex flex-col fixed left-0 top-(--header-h) bottom-0 z-40 w-[296px] max-w-[85vw] bg-navy-950 text-white shadow-pop overflow-y-auto"
      >
        <div className="px-5 py-5 border-b border-white/12">
          <p className="text-[18px] leading-6 font-bold">{jurisdictionOf(user)}</p>
          {wider && <p className="mt-0.5 text-[13px] text-navy-200">{wider}</p>}
        </div>
        <nav aria-label="Main" className="flex-1 py-3">
          {navFor(user).map(({ to, label, icon: Icon, end, count: counted }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => onNavigate()}
              className={({ isActive }) =>
                `group flex items-center gap-3 min-h-[46px] pl-4 pr-5 py-2 border-l-4 text-[15px] transition-colors duration-100 focus-visible:outline-white focus-visible:-outline-offset-2 ${
                  isActive ? 'border-rule bg-navy-800 font-bold text-white' : 'border-transparent text-navy-200 hover:bg-white/7 hover:text-white'
                }`
              }
            >
              <Icon size={18} strokeWidth={1.75} className="shrink-0 opacity-75 group-hover:opacity-100 group-aria-[current=page]:opacity-100" aria-hidden />
              <span className="flex-1">{label}</span>
              {counted && count > 0 && <span className="min-w-5 px-1.5 rounded-xs bg-rule-200 text-navy-950 text-[12px] leading-5 font-bold text-center tabular-nums" aria-label={`${count} pending`}>{count}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="px-5 py-3.5 border-t border-white/12 text-[13px] text-navy-200">
          <p>Signed in as</p>
          <p className="mt-0.5 text-[14px] font-bold text-white">{abbrRank(user.rank)} {user.name}</p>
          <p>{ROLE_LABELS[user.role]}</p>
        </div>
      </aside>
    </>
  );
}
