import { LogOut } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import type { LoginUser } from '../../common';
import { getDisplayName, getInitials } from '../users/user-display';
import { navigationFor } from './navigation.config';
import { Brand } from '../../shared/components/Visuals';

export interface NavProps {
  isLoggingOut: boolean;
  onLogout: () => void;
  user: LoginUser | null;
}

export function DesktopSidebar({ user, isLoggingOut, onLogout }: NavProps) {
  const items = navigationFor(user);
  const group = (paths: string[], title?: string) => {
    const links = paths.flatMap((path) => items.filter((i) => i.path === path));
    return links.length ? (
      <div>
        {title && <p>{title}</p>}
        {links.map(({ path, icon: Icon, label }) => (
          <NavLink key={path} to={path}>
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </div>
    ) : null;
  };
  return (
    <aside className="sidebar glass">
      <Brand />
      <nav aria-label="Main navigation">
        {group([
          '/home',
          '/expenses',
          '/reports',
          '/emis',
          '/spending-journals',
          '/tags',
          '/ai-assist',
        ])}
        {group(['/house'], 'Projects')}
        {group(['/categories', '/users'], 'Administration')}
      </nav>
      <div className="account">
        <span className="avatar">{getInitials(user)}</span>
        <strong className="truncate" title={user?.emailId}>
          {getDisplayName(user)}
        </strong>
        <button
          className="round"
          disabled={isLoggingOut}
          onClick={onLogout}
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut size={18} />
        </button>
      </div>
    </aside>
  );
}
