import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../api/client';
import { fmtRelative, plainText } from '../../lib/format';
import { Dropdown, EmptyState } from '../ui';

/* Shared by the header control and the drawer count. */
const NotificationsContext = createContext({ count: 0, items: [], refresh: () => {} });
export const useNotifications = () => useContext(NotificationsContext);

export function NotificationsProvider({ children }) {
  const { user } = useAuth();
  const [state, setState] = useState({ count: 0, items: [] });
  const refresh = useCallback(() => {
    if (!user || !['IO', 'SHO'].includes(user.role)) return;
    api.get('/work/notifications').then((r) => setState(r.data)).catch(() => {});
  }, [user]);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, [refresh]);
  return <NotificationsContext.Provider value={{ ...state, refresh }}>{children}</NotificationsContext.Provider>;
}

export function NotificationControl({ buttonClass }) {
  const { count, items, refresh } = useNotifications();
  return (
    <Dropdown
      className="sm:relative"
      label="Notifications"
      onOpen={refresh}
      panelClass="right-3 sm:right-0 w-[400px] max-w-[calc(100vw-24px)]"
      button={(props, open) => (
        <button {...props} className={`${buttonClass} gap-2 text-[13px] ${open ? 'bg-navy-800' : ''}`} aria-label={`Notifications (${count})`}>
          <Bell size={18} aria-hidden />
          <span className="hidden lg:inline">Notifications</span>
          {count > 0 && <span className="min-w-5 px-1.5 rounded-xs bg-rule-200 text-navy-950 text-[12px] leading-5 font-bold text-center tabular-nums">{count}</span>}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="flex items-center justify-between h-11 px-4 border-b border-line bg-subtle">
            <span className="font-bold text-navy-900">Notifications</span>
            {count > 0 && <span className="text-[13px] text-ink-3">{count} pending</span>}
          </div>
          {items.length === 0 ? (
            <EmptyState title="Nothing requires your attention" />
          ) : (
            <ul className="max-h-[380px] overflow-y-auto divide-y divide-line">
              {items.map((n) => (
                <li key={n.id}>
                  <Link to={`/cases/${n.caseId}?tab=${n.tab}`} onClick={() => close()} className="block px-4 py-3 transition-colors duration-100 hover:bg-brand-50 focus-visible:-outline-offset-2">
                    <span className="flex justify-between gap-3">
                      <span className="font-bold text-navy-900">{n.kind}</span>
                      <span className="text-[13px] text-ink-3 whitespace-nowrap">{fmtRelative(n.at)}</span>
                    </span>
                    <span className="block mt-0.5 text-[13px] text-ink-2 truncate">{plainText(n.text)}</span>
                    <span className="block mt-0.5 text-[13px] text-ink-3">Case No. {n.caseRef}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Dropdown>
  );
}
