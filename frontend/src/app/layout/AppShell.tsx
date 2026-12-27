import { useState } from 'react';
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';
import { DesktopSidebar } from '../navigation/DesktopSidebar';
import { MobileTopBar } from '../navigation/MobileTopBar';
import { AddExpenseModal } from '../home/AddExpenseModal';

type QuickAdd = { open: boolean; setOpen: (open: boolean) => void; revision: number };
export function useQuickAdd() {
  return useOutletContext<QuickAdd>() ?? { open: false, setOpen: () => {}, revision: 0 };
}

export default function AppShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const clearUser = useAuthStore((s) => s.clearUser);
  const [open, setOpen] = useState(false);
  const [revision, refresh] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  function onLogout() {
    setIsLoggingOut(true);
    clearUser();
    navigate('/login', { replace: true, state: { fromLogout: true } });
  }
  const nav = { user, onLogout, isLoggingOut };
  return (
    <main className="workspace">
      <DesktopSidebar {...nav} />
      <section
        key={pathname}
        className={'workspace-scroll' + (pathname === '/house' ? ' house-scroll' : '')}
      >
        <div className="page">
          <Outlet context={{ open, setOpen, revision } satisfies QuickAdd} />
        </div>
      </section>
      <MobileTopBar {...nav} onAdd={() => setOpen(true)} />
      {open && pathname !== '/expenses' && (
        <AddExpenseModal
          isOpen
          onClose={() => setOpen(false)}
          onCreated={() => refresh((n) => n + 1)}
        />
      )}
    </main>
  );
}
