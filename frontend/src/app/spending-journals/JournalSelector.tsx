import { useEffect, useState } from 'react';
import { BookOpen, Check } from 'lucide-react';
import { Modal } from '../../shared/components/Modal';
import { SymbolIcon } from '../../shared/components/Visuals';
import { journalRequest } from './journal.api';
import type { JournalOption } from './journal.types';

export function JournalSelector({
  value,
  onChange,
  onClose,
}: {
  value: string;
  onChange: (journal?: JournalOption) => void;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<JournalOption[]>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    journalRequest<JournalOption[]>('/spending-journals/options', { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setOptions(data.filter((item) => item.status === 'open'));
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason.message || 'Journals unavailable');
      });
    return () => controller.abort();
  }, [retry]);
  return (
    <Modal isOpen title="Open journals" onClose={onClose} className="picker">
      <button className="line-row" type="button" onClick={() => onChange()} aria-pressed={!value}>
        <span className="symbol">
          <BookOpen />
        </span>
        <b>No journal</b>
        {!value && <Check className="ml-auto text-red-500" />}
      </button>
      {error ? (
        <p role="alert">
          {error}{' '}
          <button onClick={() => setRetry((n) => n + 1)} className="text-btn">
            Retry
          </button>
        </p>
      ) : !options ? (
        <p className="muted">Loading journals…</p>
      ) : !options.length ? (
        <p className="muted">No open journals.</p>
      ) : (
        options.map((item) => (
          <button
            type="button"
            key={item.id}
            className="line-row"
            onClick={() => onChange(item)}
            aria-pressed={value === item.id}
          >
            <SymbolIcon text={item.name} kind="journals" />
            <div className="line-copy">
              <strong>{item.name}</strong>
              {item.expenseCount !== undefined && (
                <small>
                  {item.expenseCount} {item.expenseCount === 1 ? 'entry' : 'entries'}
                </small>
              )}
            </div>
            {item.id === value && <Check className="text-red-500" />}
          </button>
        ))
      )}
    </Modal>
  );
}
