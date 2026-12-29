import { CountUp } from '../../shared/components/CountUp';
import { Art, SymbolIcon } from '../../shared/components/Visuals';
import { useQuickAdd } from '../layout/AppShell';
import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCcw,
} from 'lucide-react';
import { formatInr } from '../../shared/utils/money';
import { categoryColors } from '../reports/category-colors';
import { journalRequest } from './journal.api';
import { JournalEditor } from './JournalEditor';
import { JournalEntries, journalIconButton } from './JournalEntries';
import type {
  JournalListResponse,
  JournalOverview,
  JournalStatus,
  SpendingJournal,
} from './journal.types';

export default function SpendingJournalsPage() {
  const [data, setData] = useState<JournalListResponse | null>(null);
  const [overview, setOverview] = useState<JournalOverview | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<JournalStatus | ''>('open');
  const [expanded, setExpanded] = useState('');
  const [editor, setEditor] = useState<{ journal: SpendingJournal | null } | null>(null);
  const [localRevision, setRevision] = useState(0);
  const revision = useQuickAdd().revision + localRevision;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), limit: '10' });
    if (status) query.set('status', status);
    Promise.all([
      journalRequest<JournalListResponse>(`/spending-journals?${query}`, {
        signal: controller.signal,
      }),
      journalRequest<JournalOverview>('/spending-journals/overview', { signal: controller.signal }),
    ])
      .then(([list, summary]) => {
        if (controller.signal.aborted) return;
        if (page > list.totalPages) setPage(list.totalPages);
        else setData(list);
        setOverview(summary);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : 'Unable to load journals.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, status, revision]);

  function refresh() {
    setRevision((value) => value + 1);
  }

  const total = overview ? formatInr(overview.totalPaise) : '—';
  return (
    <section className="journals">
      <header className="page-head">
        <h1>Journals</h1>
        <button className="soft-btn" onClick={() => setEditor({ journal: null })}>
          <Plus size={18} />
          New journal
        </button>
      </header>
      <div className="hero mint">
        <b>All-time spend</b>
        <strong className={'figure ' + (total.length > 8 ? 'long' : '')}>
          {overview ? <CountUp value={overview.totalPaise} /> : '—'}
        </strong>
        {overview && (
          <small>
            {overview.totalJournals} {overview.totalJournals === 1 ? 'journal' : 'journals'} ·{' '}
            {overview.openJournals} open
          </small>
        )}
        <Art type="book" />
      </div>
      <div className="segmented my-5" role="group" aria-label="Journal status filter">
        {(['open', '', 'completed'] as const).map((key) => (
          <button
            key={key}
            aria-pressed={key === status}
            onClick={() => {
              if (key === status) return;
              setStatus(key);
              setPage(1);
              setExpanded('');
              setData(null);
            }}
          >
            {key === '' ? 'All' : key === 'open' ? 'Open' : 'Closed'}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {loading && !data && <Loader2 className="animate-spin mx-auto" />}
      {!error && !loading && !data?.journals.length && (
        <p className="empty">
          {status === 'open'
            ? 'No open journals.'
            : status
              ? 'No closed journals.'
              : 'Create a journal to group expenses for a trip or occasion.'}
        </p>
      )}
      {data?.journals.map((journal) => {
        const active = expanded === journal.id;
        return (
          <article key={journal.id} className="journal">
            <button
              className="line-row"
              aria-expanded={active}
              onClick={() => setExpanded(active ? '' : journal.id)}
            >
              <SymbolIcon kind="journals" text={journal.name} />
              <div className="line-copy">
                <b>{journal.name}</b>
                <small>
                  {journal.expenseCount} {journal.expenseCount === 1 ? 'entry' : 'entries'} ·{' '}
                  {journal.status === 'open' ? 'Open' : 'Closed'}
                </small>
              </div>
              <span className="value">{formatInr(journal.totalPaise)}</span>
              <ChevronDown size={17} className={active ? '' : '-rotate-90'} />
            </button>
            {journal.totalPaise > 0 && (
              <div className="share-bar">
                {journal.categories.map((c) => (
                  <span
                    key={c.categoryId}
                    style={{
                      flex: c.totalPaise,
                      backgroundColor: c.normalizedName ? categoryColors[c.normalizedName] : '#777',
                    }}
                  />
                ))}
              </div>
            )}
            {active && (
              <div className="journal-detail">
                <div className="section-head">
                  <h3 className="break-all">{journal.name}</h3>
                  <button className="pill" onClick={() => setEditor({ journal })}>
                    <Pencil size={16} />
                    Edit journal
                  </button>
                </div>
                <p className="break-words">{journal.description}</p>
                {journal.firstExpenseDate && (
                  <small>
                    {journal.firstExpenseDate} to {journal.lastExpenseDate}
                  </small>
                )}
                <div className="my-3 grid grid-cols-2 gap-2">
                  {journal.categories.map((c) => (
                    <small key={c.categoryId}>
                      {c.name} <b>{formatInr(c.totalPaise)}</b>
                    </small>
                  ))}
                </div>
                <JournalEntries journal={journal} revision={revision} onChanged={refresh} />
              </div>
            )}
          </article>
        );
      })}
      <button
        className="text-btn"
        aria-label="Refresh journals"
        onClick={refresh}
        disabled={loading}
      >
        <RefreshCcw size={16} />
        Refresh
      </button>
      {data && data.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-3 text-xs text-zinc-500">
          <span>{data.total} journals</span>
          <div className="flex items-center gap-2">
            <span>
              {page} / {data.totalPages}
            </span>
            <button
              title="Previous journals"
              aria-label="Previous journals"
              className={journalIconButton}
              disabled={loading || page <= 1}
              onClick={() => {
                setPage(page - 1);
                setExpanded('');
              }}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              title="Next journals"
              aria-label="Next journals"
              className={journalIconButton}
              disabled={loading || page >= data.totalPages}
              onClick={() => {
                setPage(page + 1);
                setExpanded('');
              }}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      ) : null}
      {editor ? (
        <JournalEditor
          key={editor.journal?.id ?? 'new'}
          journal={editor.journal}
          onClose={() => setEditor(null)}
          onSaved={(journal) => {
            if (!editor.journal) {
              setPage(1);
              setStatus(journal.status);
            }
            if (status && status !== journal.status) {
              setPage(1);
              setStatus(journal.status);
              setData(null);
            }
            setExpanded(journal.id);
            setEditor(null);
            refresh();
          }}
        />
      ) : null}
    </section>
  );
}
