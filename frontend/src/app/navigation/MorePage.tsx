import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { navigationFor } from './navigation.config';
import { useAuthStore } from '../store/auth.store';
import { getDisplayName, getInitials } from '../users/user-display';

export function MoreLink() {
  return (
    <Link to="/more" className="back-link">
      <ChevronLeft size={20} />
      More
    </Link>
  );
}

export default function MorePage() {
  const { user, clearUser } = useAuthStore();
  const navigate = useNavigate();
  const items = navigationFor(user);
  function group(title: string, paths: string[]) {
    const links = paths.flatMap((path) => items.filter((item) => item.path === path));
    return links.length ? (
      <section className="more-group">
        <h2>{title}</h2>
        {links.map(({ path, icon: Icon, label }) => (
          <Link className="line-row" to={path} key={path}>
            <span className="symbol" data-tone={path.slice(1)}>
              <Icon />
            </span>
            <b>{label}</b>
            <ChevronRight className="ml-auto" size={18} />
          </Link>
        ))}
      </section>
    ) : null;
  }
  return (
    <div className="more-page">
      <h1>More</h1>
      <div className="line-row">
        <span className="avatar">{getInitials(user)}</span>
        <div className="truncate">
          <strong>{getDisplayName(user)}</strong>
          <small>
            {user?.role === 'admin' ? 'Admin' : 'User'} · {user?.emailId || user?.username}
          </small>
        </div>
      </div>
      {group('Personal', ['/emis', '/spending-journals', '/reports', '/tags', '/ai-assist'])}
      {group('Administration', ['/categories', '/users'])}
      <button
        className="line-row"
        onClick={() => {
          clearUser();
          navigate('/login', { replace: true, state: { fromLogout: true } });
        }}
      >
        <span className="symbol">
          <LogOut />
        </span>
        Sign out
      </button>
    </div>
  );
}
