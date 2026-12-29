import { useId } from 'react';
import { UserRole } from '../../common';
import type { FeatureDefinition, FeatureSettings } from '../../common/features';

interface Props {
  catalog: FeatureDefinition[];
  role: UserRole;
  overrides?: FeatureSettings;
  changes: FeatureSettings;
  locked: boolean;
  onChange: (settings: FeatureSettings) => void;
}

export function FeatureAccess({ catalog, role, overrides, changes, locked, onChange }: Props) {
  const id = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-zinc-900">Feature access</legend>
      <p className="mt-1 text-xs leading-5 text-zinc-600">
        {locked
          ? 'Ask another admin to change your feature access.'
          : 'Turn features on individually. Turning one off keeps all saved data.'}
      </p>
      <div className="mt-2 divide-y divide-[#d9e8e6] rounded-xl border border-[#d9e8e6] bg-white">
        {catalog.map(({ key, label, description, adminDefault }) => {
          const inherited = overrides?.[key] ?? (role === UserRole.Admin && adminDefault);
          const checked = changes[key] ?? inherited;
          const name = id + '-' + key;
          return (
            <button
              key={key}
              type="button"
              role="switch"
              aria-checked={checked}
              aria-labelledby={name}
              aria-describedby={name + '-help'}
              disabled={locked}
              className="flex w-full items-center gap-4 rounded-lg p-3 text-left transition hover:bg-orange-50/60 focus-visible:outline-2 focus-visible:outline-[#bb492b] disabled:cursor-not-allowed disabled:opacity-70"
              onClick={() => {
                const next = { ...changes };
                if (checked !== inherited) delete next[key];
                else next[key] = !checked;
                onChange(next);
              }}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-950" id={name}>
                  {label}
                </span>
                <span className="mt-0.5 block text-xs leading-5 text-zinc-600" id={name + '-help'}>
                  {description}
                </span>
              </span>
              <span aria-hidden="true" className="flex shrink-0 items-center gap-2">
                <span className="text-xs font-semibold text-zinc-600">{checked ? 'On' : 'Off'}</span>
                <span
                  className={
                    'flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ' +
                    (checked ? 'bg-[#c54b29]' : 'bg-zinc-500')
                  }
                >
                  <span
                    className={
                      'size-5 rounded-full bg-white shadow-sm transition-transform ' +
                      (checked ? 'translate-x-5' : '')
                    }
                  />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
