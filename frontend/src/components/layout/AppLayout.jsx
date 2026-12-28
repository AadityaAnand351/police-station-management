import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import ErrorBoundary from '../ErrorBoundary';
import { useDismiss } from '../ui';
import { Drawer } from './Drawer';
import { DemoNotice, Header } from './Header';
import { NotificationsProvider } from './Notifications';
import { PageHeading } from './PageHeading';
import { PageMetaProvider } from './PageMeta';

export default function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const drawerRef = useRef(null);
  const menuRef = useRef(null);
  const contentRef = useRef(null);
  const closeDrawer = useCallback((returnFocus) => {
    setDrawerOpen(false);
    if (returnFocus === true) menuRef.current?.focus();
  }, []);
  useDismiss(drawerOpen, [drawerRef, menuRef], closeDrawer);
  useEffect(() => setDrawerOpen(false), [location.key]);
  useEffect(() => {
    if (drawerOpen) drawerRef.current?.querySelector('a')?.focus({ preventScroll: true });
  }, [drawerOpen]);

  // A new page starts at the top and fades in briefly. Filters and tabs keep the position.
  useEffect(() => {
    window.scrollTo(0, 0);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      contentRef.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    }
  }, [location.pathname]);

  return (
    <PageMetaProvider>
      <NotificationsProvider>
        <Header menuRef={menuRef} drawerOpen={drawerOpen} onToggleDrawer={() => setDrawerOpen((o) => !o)} />
        <Drawer open={drawerOpen} drawerRef={drawerRef} onNavigate={closeDrawer} />
        <DemoNotice />
        <div ref={contentRef}>
          <PageHeading />
          <main className="mx-auto max-w-[1400px] px-4 lg:px-6 pt-5 pb-10">
            <ErrorBoundary resetKey={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
      </NotificationsProvider>
    </PageMetaProvider>
  );
}
