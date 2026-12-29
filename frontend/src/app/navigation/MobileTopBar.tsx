import { Ellipsis, Plus, House, Warehouse } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { navigationFor } from './navigation.config';
import type { NavProps } from './DesktopSidebar';

export function MobileTopBar({ user, onAdd }: NavProps & { onAdd: () => void }) {
  const items = navigationFor(user);
  const { pathname } = useLocation();
  const paths = [
    '/home',
    '/expenses',
    items.some((i) => i.path === '/house') ? '/house' : '/reports',
  ];
  const tab = (path: string) => {
    const item = items.find((i) => i.path === path);
    const Icon = path === '/home' ? House : path === '/house' ? Warehouse : item?.icon;
    return (
      item &&
      Icon && (
        <NavLink to={path}>
          <Icon size={23} aria-hidden="true" />
          {path === '/house' ? 'House' : path === '/expenses' ? 'Ledger' : item.label}
        </NavLink>
      )
    );
  };
  return (
    <nav aria-label="Quick navigation" className="dock">
      {tab(paths[0])}
      {tab(paths[1])}
      <button aria-label="Add expense" className="dock-add" onClick={onAdd}>
        <Plus size={33} strokeWidth={2.35} />
      </button>
      {tab(paths[2])}
      <NavLink to="/more" className={paths.includes(pathname) ? '' : 'active'}>
        <Ellipsis size={25} />
        More
      </NavLink>
    </nav>
  );
}
