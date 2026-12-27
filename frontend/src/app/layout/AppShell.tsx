import { AnimatePresence, motion } from 'framer-motion';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';
import { DesktopSidebar } from '../navigation/DesktopSidebar';
import { MobileTopBar } from '../navigation/MobileTopBar';

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const clearUser = useAuthStore((state) => state.clearUser);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  function handleLogout() {
    if (isLoggingOut) {
      return;
    }

    setIsLoggingOut(true);
    clearUser();
    navigate('/login', {
      replace: true,
      state: { fromLogout: true },
    });
  }

  return (
    <main className="h-dvh overflow-hidden bg-[#e7a083] pb-[calc(4rem+env(safe-area-inset-bottom))] text-zinc-950 md:p-3 lg:p-5">
      <div className="mx-auto flex h-full w-full max-w-[1480px] overflow-hidden md:rounded-[24px] bg-[#fbfaf7] shadow-2xl shadow-[#a96049]/25">
        <DesktopSidebar
          isLoggingOut={isLoggingOut}
          user={user}
          onLogout={handleLogout}
        />

        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#fbfaf7]">
          <MobileTopBar
            isLoggingOut={isLoggingOut}
            user={user}
            onLogout={handleLogout}
          />

          <div key={location.pathname === '/house' ? 'house' : 'daily'} className={'min-h-0 flex-1 overflow-y-auto ' + (location.pathname === '/house' ? 'house-scroll' : 'px-5 py-7 sm:px-8 lg:px-16 lg:py-14 xl:px-20')}>
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="min-h-full"
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </section>
      </div>

      <button
        className="sr-only"
        disabled={isLoggingOut}
        onClick={handleLogout}
        type="button"
        aria-label="Sign out"
      >
        <LogOut size={16} />
      </button>
    </main>
  );
}

export default AppShell;
