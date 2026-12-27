import { motion } from 'framer-motion';
import { LogOut, WalletCards } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import type { LoginUser } from '../../common';
import { getDisplayName, getInitials } from '../users/user-display';
import { NAVIGATION_ITEMS } from './navigation.config';

interface DesktopSidebarProps {
  isLoggingOut: boolean;
  onLogout: () => void;
  user: LoginUser | null;
}

export function DesktopSidebar({
  isLoggingOut,
  onLogout,
  user,
}: DesktopSidebarProps) {
  const displayName = getDisplayName(user);
  const items = NAVIGATION_ITEMS.filter((item) =>
    user ? item.roles.includes(user.role) : false,
  );

  return (
    <aside className="hidden min-h-0 w-[236px] shrink-0 flex-col bg-[#eee5dc] px-4 py-6 md:flex xl:w-[276px] xl:px-7">
      <div className="flex shrink-0 items-center gap-3">
        <div className="grid size-10 place-items-center rounded-md bg-[#f36f4e] text-white shadow-lg shadow-[#d98066]/30">
          <WalletCards size={21} />
        </div>
        <p className="text-xl font-bold text-zinc-950">SpendWise</p>
      </div>

      <div className="mt-6 flex shrink-0 items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#efa482] text-sm font-bold text-zinc-900">
          {getInitials(user)}
        </div>
        <p className="truncate text-base font-bold text-zinc-950" title={user?.emailId}>{displayName}</p>
      </div>

      <nav className="mt-5 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {items.filter(item => item.path !== '/house').map((item) => (
          <NavLink
            className="group relative flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-semibold text-zinc-700 transition hover:text-zinc-950"
            key={item.path}
            to={item.path}
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <motion.span
                    layoutId="desktop-active-nav"
                    className="absolute inset-0 rounded-md bg-white shadow-lg shadow-zinc-300/30"
                    transition={{ duration: 0.22, ease: 'easeOut' }}
                  />
                ) : null}
                <item.icon
                  className="relative"
                  size={18}
                  strokeWidth={isActive ? 2.6 : 2}
                />
                <span className="relative">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      {items.filter(item => item.path === '/house').map(item => (
        <div key={item.path} className="mt-3 border-t border-black/15 pt-3">
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-zinc-600">Projects</p>
          <NavLink to={item.path} className={({isActive}) => 'flex items-center gap-2 rounded-lg px-2 py-3 text-sm font-bold hover:bg-white/70 '+(isActive ? 'bg-white shadow-sm' : '')}>
            <item.icon size={20} className="text-[#d94826]"/>{item.label}
          </NavLink>
        </div>
      ))}

      <button
        className="mt-6 flex w-fit shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-zinc-500 transition hover:bg-white hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isLoggingOut}
        onClick={onLogout}
        type="button"
      >
        <span className="grid size-8 place-items-center rounded-full bg-zinc-950 text-white">
          <LogOut size={15} />
        </span>
        {isLoggingOut ? 'Logging out...' : 'Log out'}
      </button>
    </aside>
  );
}
