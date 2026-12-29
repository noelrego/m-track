import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { AddExpenseModal } from '../home/AddExpenseModal';
import type { ExpenseItem } from '../expenses/expenses.types';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { Modal } from '../../shared/components/Modal';
import { formatInr } from '../../shared/utils/money';
import { journalRequest } from './journal.api';
import type { JournalExpensesResponse, SpendingJournal } from './journal.types';

export const journalIconButton =
  'grid size-10 shrink-0 place-items-center rounded-full bg-white text-zinc-500 transition hover:border-[#66bfb6] hover:text-[#287d75] disabled:opacity-40';

export function JournalEntries({
  journal,
  revision,
  onChanged,
}: {
  journal: SpendingJournal;
  revision: number;
  onChanged: () => void;
}) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [data, setData] = useState<JournalExpensesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [form, setForm] = useState<{ expense: ExpenseItem | null } | null>(null);
  const [deleting, setDeleting] = useState<ExpenseItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewTags, setViewTags] = useState<ExpenseItem['tags'] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    journalRequest<JournalExpensesResponse>(
      `/spending-journals/${journal.id}/expenses?page=${page}&limit=${limit}`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        if (page > result.totalPages) setPage(result.totalPages);
        else setData(result);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Unable to load entries.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [journal.id, page, limit, revision, retry]);

  async function deleteEntry() {
    if (!deleting || saving) return;
    setSaving(true);
    setError('');
    try {
      await journalRequest(`/spending-journals/${journal.id}/expenses/${deleting.id}`, {
        method: 'DELETE',
      });
      setDeleting(null);
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to delete expense.');
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border-t border-zinc-200" id={`journal-entries-${journal.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#f7faf9] px-4 py-3 sm:px-5">
        <h3 className="text-sm font-bold text-zinc-800">
          Entries <span className="ml-1 text-xs font-normal text-zinc-500">All dates</span>
        </h3>
        {journal.status === 'open' ? (
          <button
            type="button"
            onClick={() => setForm({ expense: null })}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#00776f] px-3 text-xs font-bold text-white hover:bg-[#005950]"
          >
            <Plus size={14} /> Add expense
          </button>
        ) : (
          <small>Reopen this journal to add expenses.</small>
        )}
      </div>
      {error ? (
        <div role="alert" className="p-4 text-sm text-rose-600">
          {error}{' '}
          <button className="underline" onClick={() => setRetry((value) => value + 1)}>
            Retry
          </button>
        </div>
      ) : null}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-500">
          <Loader2 size={16} className="animate-spin" /> Loading entries...
        </div>
      ) : !error && data?.expenses.length ? (
        <ul className="divide-y divide-zinc-100">
          {data.expenses.map((expense) => (
            <li
              key={expense.id}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 px-4 py-4 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:gap-4 sm:px-5"
            >
              <div className="min-w-0">
                <p className="break-words text-base font-bold tabular-nums text-zinc-950">
                  {formatInr(expense.amountPaise)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {new Date(`${expense.date}T00:00:00`).toLocaleDateString(undefined, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </div>
              <div className="col-start-1 row-start-2 min-w-0 sm:col-start-2 sm:row-start-1">
                <p className="break-words text-sm font-medium text-zinc-800">
                  {expense.note || expense.category.name}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#287d75]">
                    {expense.category.name}
                  </span>
                  {expense.tags.slice(0, 2).map((tag) => (
                    <span
                      key={tag.id}
                      className="inline-flex min-h-6 max-w-full items-center break-words rounded-full bg-zinc-100 px-2 py-1 text-[10px] leading-tight text-zinc-600"
                    >
                      {tag.name}
                    </span>
                  ))}
                  {expense.tags.length > 2 ? (
                    <button
                      className="text-xs font-semibold text-[#287d75] underline"
                      onClick={() => setViewTags(expense.tags)}
                    >
                      +{expense.tags.length - 2} tags
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="col-start-2 row-start-1 flex gap-1.5 sm:col-start-3">
                <button
                  aria-label="Edit expense"
                  title="Edit expense"
                  className={journalIconButton}
                  onClick={() => setForm({ expense })}
                >
                  <Pencil size={14} />
                </button>
                <button
                  aria-label="Delete expense"
                  title="Delete expense"
                  className={journalIconButton}
                  onClick={() => setDeleting(expense)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : !error ? (
        <p className="px-5 py-10 text-center text-sm text-zinc-500">
          No expenses in this journal yet.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 px-4 py-3 text-xs text-zinc-500 sm:px-5">
        <label className="inline-flex items-center gap-2">
          Rows
          <select
            className="rounded border border-zinc-200 bg-white p-1.5"
            value={limit}
            onChange={(event) => {
              setLimit(Number(event.target.value));
              setPage(1);
            }}
          >
            {[10, 20, 50].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2">
          <span>
            {page} / {data?.totalPages ?? 1}
          </span>
          <button
            aria-label="Previous entries"
            title="Previous entries"
            className={journalIconButton}
            disabled={loading || page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            <ChevronLeft size={15} />
          </button>
          <button
            aria-label="Next entries"
            title="Next entries"
            className={journalIconButton}
            disabled={loading || page >= (data?.totalPages ?? 1)}
            onClick={() => setPage((value) => value + 1)}
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
      {form ? (
        <AddExpenseModal
          journal={journal}
          expense={form.expense}
          isOpen
          onClose={() => setForm(null)}
          onCreated={() => {
            setPage(1);
            onChanged();
          }}
        />
      ) : null}
      <ConfirmDialog
        title="Delete journal expense?"
        description={
          deleting
            ? `Delete ${formatInr(deleting.amountPaise)}? This also removes it from your monthly expenses and reports.`
            : ''
        }
        isOpen={Boolean(deleting)}
        isLoading={saving}
        onClose={() => setDeleting(null)}
        onConfirm={deleteEntry}
      />
      <Modal title="Expense tags" isOpen={Boolean(viewTags)} onClose={() => setViewTags(null)}>
        <div className="flex flex-wrap gap-2">
          {viewTags?.map((tag) => (
            <span
              key={tag.id}
              className="max-w-full break-words rounded-full bg-zinc-100 px-3 py-1.5 text-xs text-zinc-700"
            >
              {tag.name}
            </span>
          ))}
        </div>
      </Modal>
    </div>
  );
}
