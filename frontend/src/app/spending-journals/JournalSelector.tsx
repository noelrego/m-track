import { useEffect, useState } from 'react';
import { journalRequest } from './journal.api';
import type { JournalOption } from './journal.types';

export function JournalSelector({ value, onChange, disabled = false }: {
  value: string; onChange: (id: string) => void; disabled?: boolean;
}) {
  const [options, setOptions] = useState<JournalOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    journalRequest<JournalOption[]>('/spending-journals/options', { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setOptions(data); })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);

  return (
    <div>
      <label className="block text-xs font-semibold text-zinc-800">
        Spending journal <span className="font-normal text-zinc-400">(optional)</span>
        <select
          className="mt-1.5 block h-10 w-full min-w-0 rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900 outline-none focus:border-[#f36f4e] disabled:opacity-60"
          disabled={disabled || loading || error}
          onChange={(event) => onChange(event.target.value)}
          value={value}
        >
          <option value="">No journal</option>
          {value && !options.some((option) => option.id === value) ? <option value={value}>Linked journal</option> : null}
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}{option.status === 'completed' ? ' (completed)' : ''}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <button className="mt-1 text-xs text-rose-600 underline" type="button" onClick={() => setRetry((version) => version + 1)}>
          Journals unavailable. Retry
        </button>
      ) : null}
    </div>
  );
}
