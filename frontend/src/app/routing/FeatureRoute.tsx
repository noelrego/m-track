import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { hasFeature, type FeatureKey } from '../../common/features';
import { useAuthStore } from '../store/auth.store';

export function FeatureRoute({ feature, children }: { feature: FeatureKey; children: ReactNode }) {
  const enabled = useAuthStore((state) => hasFeature(state.user, feature));
  if (enabled) return children;
  return (
    <section className="mx-auto my-10 max-w-md rounded-xl border border-[#d9e8e6] bg-white p-6">
      <h2 className="text-xl font-bold">Feature unavailable</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-600" role="status">
        Your account doesn’t have access to this feature. Ask an admin to enable it. Your saved data is
        unchanged.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-5">
        <Link className="rounded-lg bg-zinc-900 px-4 py-3 text-sm font-semibold text-white" to="/home">
          Back to Home
        </Link>
        <button
          className="text-sm font-semibold text-[#005955]"
          type="button"
          onClick={() => window.location.reload()}
        >
          Check again
        </button>
      </div>
    </section>
  );
}
