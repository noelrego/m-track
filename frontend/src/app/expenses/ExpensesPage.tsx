import { CountUp } from '../../shared/components/CountUp';
import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Loader2,
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { Modal } from '../../shared/components/Modal';
import { SymbolIcon } from '../../shared/components/Visuals';
import { formatInr } from '../../shared/utils/money';
import { AddExpenseModal } from '../home/AddExpenseModal';
import { useQuickAdd } from '../layout/AppShell';
import type { ExpenseItem, ListExpensesResponse } from './expenses.types';
import { EmiDeleteModal } from '../emis/EmiDeleteModal';
import { EmiInstallmentModal } from '../emis/EmiInstallmentModal';
import type { EmiEditScope, EmiInstallment, EmiPlanDetail } from '../emis/emi.types';

const monthOptions = [
  { label: 'January', value: '01' },
  { label: 'February', value: '02' },
  { label: 'March', value: '03' },
  { label: 'April', value: '04' },
  { label: 'May', value: '05' },
  { label: 'June', value: '06' },
  { label: 'July', value: '07' },
  { label: 'August', value: '08' },
  { label: 'September', value: '09' },
  { label: 'October', value: '10' },
  { label: 'November', value: '11' },
  { label: 'December', value: '12' },
];
const pageSizeOptions = [10, 20, 50];

async function fetchApi<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(path, { signal });
  const data = await readApiBody(response);

  if (!response.ok) {
    throw new Error(getApiErrorMessage(data, 'Unable to load expenses.'));
  }

  return data as T;
}

function getCurrentMonthKey() {
  const now = new Date();

  return toMonthKey(now.getFullYear(), now.getMonth() + 1);
}

function toMonthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function getDefaultDateForMonth(monthKey: string) {
  const currentMonthKey = getCurrentMonthKey();

  if (monthKey === currentMonthKey) {
    const now = new Date();

    return `${currentMonthKey}-${String(now.getDate()).padStart(2, '0')}`;
  }

  return `${monthKey}-01`;
}

function getMonthLabel(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1, 1);

  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function getDateLabel(dateValue: string) {
  const date = new Date(`${dateValue}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return dateValue;
  }

  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function day(date: string) {
  const today = new Date(),
    yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const value = new Date(date + 'T00:00:00').toDateString();
  return value === today.toDateString()
    ? 'Today'
    : value === yesterday.toDateString()
      ? 'Yesterday'
      : getDateLabel(date);
}
function ExpensesPage() {
  const [selectedMonthKey, setSelectedMonthKey] = useState(getCurrentMonthKey);
  const [noteSearchInput, setNoteSearchInput] = useState('');
  const [noteSearchQuery, setNoteSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [expensesData, setExpensesData] = useState<ListExpensesResponse | null>(null);

  const { open, setOpen } = useQuickAdd();
  const [filters, setFilters] = useState(false);
  const [selected, setSelected] = useState<ExpenseItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [revision, setRevision] = useState(0);
  const [monthlyTotal, setMonthlyTotal] = useState<number>();
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);
  const [editingEmiPlan, setEditingEmiPlan] = useState<EmiPlanDetail | null>(null);
  const [editingEmiInstallment, setEditingEmiInstallment] = useState<EmiInstallment | null>(null);
  const [loadingEmiExpenseId, setLoadingEmiExpenseId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ExpenseItem | null>(null);
  const [deleteScope, setDeleteScope] = useState<EmiEditScope>('single');

  const [pageError, setPageError] = useState('');
  const [emiModalError, setEmiModalError] = useState('');
  const selectedYear = Number(selectedMonthKey.slice(0, 4));
  const selectedMonth = selectedMonthKey.slice(5, 7);
  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const years = Array.from({ length: 10 }, (_, index) => currentYear - index);

    return Array.from(new Set([selectedYear, ...years])).sort((first, second) => second - first);
  }, [currentYear, selectedYear]);
  const expenses = expensesData?.expenses ?? [];
  const totalPages = expensesData?.totalPages ?? 1;
  const total = expensesData?.total ?? 0;
  const visibleStart = total ? (page - 1) * limit + 1 : 0;
  const visibleEnd = total ? Math.min(page * limit, total) : 0;
  const isNoteSearchActive = Boolean(noteSearchQuery);

  useEffect(() => {
    const normalizedSearch = noteSearchInput.trim();

    if (normalizedSearch === noteSearchQuery) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setNoteSearchQuery(normalizedSearch);
      setPage(1);
    }, 300);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [noteSearchInput, noteSearchQuery]);

  useEffect(() => {
    const controller = new AbortController();

    void loadExpenses(controller.signal);

    return () => {
      controller.abort();
    };
  }, [selectedMonthKey, noteSearchQuery, page, limit, revision]);

  async function loadExpenses(signal: AbortSignal) {
    setIsLoading(true);
    setMonthlyTotal(undefined);
    setPageError('');

    try {
      const query = new URLSearchParams({
        limit: String(limit),
        page: String(page),
      });

      if (noteSearchQuery) {
        query.set('note', noteSearchQuery);
      } else {
        query.set('month', selectedMonthKey);
      }
      const [data, summary] = await Promise.all([
        fetchApi<ListExpensesResponse>(`/expenses?${query.toString()}`, signal),
        noteSearchQuery
          ? null
          : fetchApi<{ totalPaise: number }>(
              '/expenses/monthly-summary?month=' + selectedMonthKey,
              signal,
            ).catch(() => null),
      ]);

      if (!signal?.aborted) {
        if (page > data.totalPages) {
          setPage(data.totalPages);
          return;
        }

        setExpensesData(data);
        setMonthlyTotal(summary?.totalPaise);
      }
    } catch (requestError) {
      if (!signal?.aborted) {
        setPageError(
          requestError instanceof Error ? requestError.message : 'Unable to load expenses.',
        );
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }

  function updateMonth(year: number, month: string) {
    setSelectedMonthKey(toMonthKey(year, Number(month)));
    setPage(1);
  }

  function updateLimit(nextLimit: number) {
    setLimit(nextLimit);
    setPage(1);
  }

  function applyNoteSearch() {
    setNoteSearchQuery(noteSearchInput.trim());
    setPage(1);
  }

  function clearNoteSearch() {
    setNoteSearchInput('');
    setNoteSearchQuery('');
    setPage(1);
  }

  function refreshExpenses() {
    const normalizedSearch = noteSearchInput.trim();

    if (normalizedSearch !== noteSearchQuery) {
      applyNoteSearch();
      return;
    }

    setRevision((n) => n + 1);
  }

  async function openEditModal(expense: ExpenseItem) {
    if (expense.emiPlanId) {
      setLoadingEmiExpenseId(expense.id);
      setPageError('');

      try {
        const plan = await fetchApi<EmiPlanDetail>(`/emis/${expense.emiPlanId}`);
        const installment = plan.installments.find((item) => item.id === expense.id);

        if (!installment) {
          throw new Error('This EMI installment is no longer available.');
        }

        setEditingEmiPlan(plan);
        setEditingEmiInstallment(installment);
      } catch (requestError) {
        setPageError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to load this EMI installment.',
        );
      } finally {
        setLoadingEmiExpenseId('');
      }

      return;
    }

    setEditingExpense(expense);
  }
  function closeEmiEditModal() {
    setEditingEmiInstallment(null);
    setEditingEmiPlan(null);
  }

  function openDeleteModal(expense: ExpenseItem) {
    setDeleteScope('single');
    setEmiModalError('');
    setDeleteTarget(expense);
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }

    setIsDeleting(true);
    setPageError('');
    setEmiModalError('');

    try {
      const isEmiInstallment = Boolean(deleteTarget.emiPlanId);
      const query = new URLSearchParams({ scope: deleteScope });
      const path = isEmiInstallment
        ? `/emis/${deleteTarget.emiPlanId}/installments/${deleteTarget.id}?${query.toString()}`
        : `/expenses/${deleteTarget.id}`;
      const response = await apiFetch(path, { method: 'DELETE' });
      const data = await readApiBody(response);

      if (!response.ok) {
        const message = getApiErrorMessage(
          data,
          isEmiInstallment ? 'Unable to delete this EMI installment.' : 'Unable to delete expense.',
        );

        if (isEmiInstallment) {
          setEmiModalError(message);
        } else {
          setPageError(message);
        }
        return;
      }

      setDeleteTarget(null);

      if (expenses.length === 1 && page > 1) {
        setPage((currentPage) => currentPage - 1);
      } else {
        setRevision((n) => n + 1);
      }
    } catch {
      const message = 'Unable to reach the API. Please try again.';

      if (deleteTarget.emiPlanId) {
        setEmiModalError(message);
      } else {
        setPageError(message);
      }
    } finally {
      setIsDeleting(false);
    }
  }

  const ledgerSummary = (
    <div className="ledger-summary">
      <div className="search-box">
        <Search size={19} />
        <input
          aria-label="Search expense notes"
          placeholder="Search notes"
          type="text"
          inputMode="search"
          maxLength={100}
          value={noteSearchInput}
          onChange={(e) => setNoteSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applyNoteSearch();
          }}
        />
        {noteSearchInput && (
          <button aria-label="Clear note search" onClick={clearNoteSearch}>
            <X size={18} />
          </button>
        )}
      </div>
      <div className="section-head">
        <button className="actions text-lg font-bold" onClick={() => setFilters(true)}>
          {isNoteSearchActive ? 'All months' : getMonthLabel(selectedMonthKey)}
          <ChevronDown size={18} />
        </button>
        <b className="text-lg">
          {isNoteSearchActive || monthlyTotal === undefined ? (
            total + (total === 1 ? ' expense' : ' expenses')
          ) : (
            <CountUp value={monthlyTotal} />
          )}
        </b>
      </div>
    </div>
  );

  return (
    <section className="ledger">
      <header className="page-head">
        <h1>Expenses</h1>
        <div className="actions">
          <button className="round" onClick={() => setFilters(true)} aria-label="Expense filters">
            <SlidersHorizontal size={21} />
          </button>
          <button className="primary-btn desktop-only" onClick={() => setOpen(true)}>
            <Plus size={18} />
            Add expense
          </button>
        </div>
      </header>
      {ledgerSummary}
      {pageError && (
        <p role="alert" className="danger">
          {pageError}
        </p>
      )}
      {isLoading ? (
        <Loader2 className="mx-auto animate-spin" />
      ) : expenses.length ? (
        expenses.map((item, index) => (
          <div key={item.id}>
            {expenses[index - 1]?.date !== item.date && (
              <h3 className="mt-5 mb-1">{day(item.date)}</h3>
            )}
            <button className="line-row" onClick={() => setSelected(item)}>
              <SymbolIcon kind={item.category.normalizedName} text={item.note} />
              <span className="line-copy">
                <b>{item.note || item.category.name}</b>
                <small className="truncate">
                  {[
                    item.category.name,
                    item.emiPlanId
                      ? 'EMI ' + item.emiInstallmentNumber + ' / ' + item.emiInstallmentCount
                      : '',
                    item.journalName,
                    ...item.tags.map((t) => t.name),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              <span className="value">{formatInr(item.amountPaise)}</span>
            </button>
          </div>
        ))
      ) : (
        <p className="empty">
          {isNoteSearchActive
            ? 'No matching expenses. Try another note.'
            : 'No expenses for ' + getMonthLabel(selectedMonthKey)}
        </p>
      )}
      <div className="section-head mt-6">
        <small>
          {visibleStart}–{visibleEnd} of {total}
        </small>
        <div className="actions">
          <button
            className="round"
            disabled={isLoading || page <= 1}
            aria-label="Previous expenses"
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          <small>
            {page} / {totalPages}
          </small>
          <button
            className="round"
            disabled={isLoading || page >= totalPages}
            aria-label="Next expenses"
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <Modal
        title="Expense filters"
        isOpen={filters}
        onClose={() => setFilters(false)}
        footer={
          <>
            <button
              className="pill"
              onClick={() => {
                refreshExpenses();
                setFilters(false);
              }}
            >
              <RefreshCcw size={17} /> Refresh
            </button>
            <button className="primary-btn" onClick={() => setFilters(false)}>
              Done
            </button>
          </>
        }
      >
        {isNoteSearchActive && (
          <p>
            Searching notes across all months.{' '}
            <button className="text-btn" onClick={clearNoteSearch}>
              Clear search
            </button>
          </p>
        )}
        <div className="actions">
          <label>
            Month
            <select
              disabled={isNoteSearchActive}
              className="block border p-2"
              value={selectedMonth}
              onChange={(e) => updateMonth(selectedYear, e.target.value)}
            >
              {monthOptions.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Year
            <select
              disabled={isNoteSearchActive}
              className="block border p-2"
              value={selectedYear}
              onChange={(e) => updateMonth(Number(e.target.value), selectedMonth)}
            >
              {yearOptions.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <label>
            Rows
            <select
              className="block border p-2"
              value={limit}
              onChange={(e) => updateLimit(Number(e.target.value))}
            >
              {pageSizeOptions.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
      </Modal>
      <Modal title="Expense details" isOpen={!!selected} onClose={() => setSelected(null)}>
        {selected && (
          <>
            <p className="text-3xl font-bold">{formatInr(selected.amountPaise)}</p>
            <p className="muted">
              {selected.category.name} · {getDateLabel(selected.date)}
            </p>
            {selected.emiPlanId && (
              <p>
                EMI {selected.emiInstallmentNumber} / {selected.emiInstallmentCount}
              </p>
            )}
            <p className="my-3 whitespace-pre-wrap break-words">{selected.note}</p>
            {selected.journalId && (
              <Link className="text-btn" to="/spending-journals">
                {selected.journalName ?? 'Spending journal'}
              </Link>
            )}
            <div className="actions">
              {selected.tags.map((t) => (
                <span className="rounded-full bg-purple-100 px-3 py-1 text-sm" key={t.id}>
                  {t.name}
                </span>
              ))}
            </div>
            <div className="actions mt-6 justify-between">
              <button
                className="pill danger"
                onClick={() => {
                  openDeleteModal(selected);
                  setSelected(null);
                }}
              >
                <Trash2 size={17} />
                Delete expense
              </button>
              <button
                className="primary-btn"
                disabled={!!loadingEmiExpenseId}
                onClick={async () => {
                  await openEditModal(selected);
                  setSelected(null);
                }}
              >
                <Pencil size={17} />
                Edit expense
              </button>
            </div>
          </>
        )}
      </Modal>
      <AddExpenseModal
        expense={editingExpense}
        initialDate={getDefaultDateForMonth(selectedMonthKey)}
        isOpen={open || !!editingExpense}
        onClose={() => {
          setEditingExpense(null);
          setOpen(false);
        }}
        onCreated={(saved) => {
          const next = (!noteSearchQuery && saved?.monthKey) || selectedMonthKey;
          setSelectedMonthKey(next);
          setPage(1);
          setRevision((n) => n + 1);
        }}
      />
      <EmiInstallmentModal
        installment={editingEmiInstallment}
        isOpen={Boolean(editingEmiInstallment)}
        onClose={closeEmiEditModal}
        onSaved={() => {
          closeEmiEditModal();
          setRevision((n) => n + 1);
        }}
        plan={editingEmiPlan}
      />

      <ConfirmDialog
        confirmLabel="Delete expense"
        description={
          deleteTarget
            ? `Delete ${formatInr(deleteTarget.amountPaise)} from ${getDateLabel(
                deleteTarget.date,
              )}?`
            : ''
        }
        isLoading={isDeleting}
        isOpen={Boolean(deleteTarget && !deleteTarget.emiPlanId)}
        onClose={() => {
          if (!isDeleting) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={handleDelete}
        title="Delete expense?"
      />

      <EmiDeleteModal
        error={emiModalError}
        installment={deleteTarget?.emiPlanId ? deleteTarget : null}
        isDeleting={isDeleting}
        onClose={() => {
          if (!isDeleting) {
            setDeleteTarget(null);
            setEmiModalError('');
          }
        }}
        onConfirm={handleDelete}
        onScopeChange={setDeleteScope}
        scope={deleteScope}
      />
    </section>
  );
}

export default ExpensesPage;
