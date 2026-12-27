import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ACCESS_DENIED, apiFetch } from '../../shared/api/api-client';
import type { CurrentUserResponse } from '../../common';
import { featureForApi } from '../../common/features';
import { useAuthStore } from '../store/auth.store';
import { AuthRouteLoader } from './AuthRouteLoader';

export function ProtectedRoute({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const token = useAuthStore((state) => state.token);
  const [verified, setVerified] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!token) return;
    let controller: AbortController | undefined;
    const refresh = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const current = () => !signal.aborted && useAuthStore.getState().token === token;
      try {
        const response = await apiFetch('/me', { signal, cache: 'no-store' });
        if (!current()) return;
        if (response.status === 401) {
          useAuthStore.getState().clearUser();
          return;
        }
        if (!response.ok) throw new Error();
        const data: CurrentUserResponse = await response.json();
        if (current()) {
          useAuthStore.getState().setUser(data.user);
          setVerified(token);
          setFailed(false);
        }
      } catch {
        // A transient outage must not sign the user out or restore a revoked grant.
        if (current()) setFailed(true);
      }
    };
    const onDenied = (event: Event) => {
      const { status, path } = (event as CustomEvent<{ status: number; path: string }>).detail;
      const { user, setUser, clearUser } = useAuthStore.getState();
      if (status === 401) return clearUser();
      const feature = featureForApi(path);
      if (user && feature) {
        setUser({ ...user, featureAccess: { ...user.featureAccess, [feature]: false } });
      }
      void refresh();
    };
    void refresh();
    window.addEventListener(ACCESS_DENIED, onDenied);
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 60000);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener(ACCESS_DENIED, onDenied);
      window.removeEventListener('focus', refresh);
    };
  }, [token, location.pathname]);

  if (!token) return <Navigate to="/login" replace state={{ from: location }} />;
  if (verified !== token) {
    if (failed)
      return (
        <main className="grid min-h-dvh place-items-center bg-stone-50 text-zinc-800">
          <button onClick={() => window.location.reload()}>
            Unable to verify your session. Try again
          </button>
        </main>
      );
    return <AuthRouteLoader />;
  }
  return children ?? <Outlet />;
}
