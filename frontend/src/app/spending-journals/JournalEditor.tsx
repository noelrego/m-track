import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2, Save } from 'lucide-react';
import { Modal } from '../../shared/components/Modal';
import { journalRequest } from './journal.api';
import type { JournalStatus, SpendingJournal } from './journal.types';

export function JournalEditor({
  journal,
  onClose,
  onSaved,
}: {
  journal: SpendingJournal | null;
  onClose: () => void;
  onSaved: (journal: SpendingJournal) => void;
}) {
  const [name, setName] = useState(journal?.name ?? '');
  const [description, setDescription] = useState(journal?.description ?? '');
  const [status, setStatus] = useState<JournalStatus>(journal?.status ?? 'open');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const saved = await journalRequest<SpendingJournal>(
        journal ? `/spending-journals/${journal.id}` : '/spending-journals',
        {
          method: journal ? 'PATCH' : 'POST',
          body: JSON.stringify({ name: name.trim(), description: description.trim(), status }),
        },
      );
      onSaved(saved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save journal.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={saving ? () => undefined : onClose}
      title={journal ? 'Edit journal' : 'New spending journal'}
    >
      <form onSubmit={save} className="space-y-4">
        <label className="block text-xs font-semibold text-zinc-800">
          Name
          <input
            autoFocus
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Dubai trip"
            className="mt-1.5 h-11 w-full rounded-md border border-zinc-200 bg-white px-3 text-base font-normal outline-none focus:border-[#66bfb6]"
          />
        </label>
        <label className="block text-xs font-semibold text-zinc-800">
          Description <span className="font-normal text-zinc-400">(optional)</span>
          <textarea
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="mt-1.5 min-h-20 w-full rounded-md border border-zinc-200 bg-white p-3 text-base font-normal outline-none focus:border-[#66bfb6]"
          />
        </label>
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold text-zinc-800">Status</legend>
          <div className="segmented">
            {(['open', 'completed'] as const).map((value) => (
              <label key={value}>
                <input
                  className="sr-only"
                  type="radio"
                  name="journal-status"
                  checked={status === value}
                  onChange={() => setStatus(value)}
                />
                {value === 'open' ? 'Open' : 'Closed'}
              </label>
            ))}
          </div>
        </fieldset>
        {error ? (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-md border border-zinc-200 px-4 py-2 text-sm"
          >
            Cancel
          </button>
          <button
            disabled={saving || !name.trim()}
            className="inline-flex items-center gap-2 rounded-md bg-[#00776f] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {journal ? 'Save changes' : 'Create journal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
