import { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronLeft, ChevronRight, Loader2, Pencil, Plus, RefreshCcw } from 'lucide-react';
import { formatInr } from '../../shared/utils/money';
import { categoryColors } from '../reports/category-colors';
import { journalRequest } from './journal.api';
import { JournalEditor } from './JournalEditor';
import { JournalEntries, journalIconButton } from './JournalEntries';
import type { JournalListResponse, JournalOverview, JournalStatus, SpendingJournal } from './journal.types';

export default function SpendingJournalsPage() {
  const [data, setData] = useState<JournalListResponse | null>(null);
  const [overview, setOverview] = useState<JournalOverview | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<JournalStatus | ''>('');
  const [expanded, setExpanded] = useState('');
  const [editor, setEditor] = useState<{ journal: SpendingJournal | null } | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), limit: '10' });
    if (status) query.set('status', status);
    Promise.all([
      journalRequest<JournalListResponse>(`/spending-journals?${query}`, { signal: controller.signal }),
      journalRequest<JournalOverview>('/spending-journals/overview', { signal: controller.signal }),
    ]).then(([list, summary]) => {
      if (controller.signal.aborted) return;
      if (page > list.totalPages) setPage(list.totalPages);
      else setData(list);
      setOverview(summary);
    }).catch((cause) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load journals.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, status, revision]);

  function refresh() { setRevision((value) => value + 1); }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase text-[#f36f4e]">SpendWise</p>
          <h2 className="mt-3 text-3xl font-bold text-zinc-950 sm:text-4xl">Spending journals</h2>
        </div>
        <div className="flex shrink-0 gap-2">
          <button className={journalIconButton} aria-label="Refresh journals" title="Refresh journals" onClick={refresh} disabled={loading}><RefreshCcw size={15} className={loading ? 'animate-spin' : ''} /></button>
          <button className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#f36f4e] px-3 text-xs font-bold text-white hover:bg-[#dc5f42]" onClick={() => setEditor({ journal: null })}><Plus size={15} /> New journal</button>
        </div>
      </header>

      <div className="grid grid-cols-[0.6fr_0.6fr_1.8fr] gap-3 border-y border-[#d6e9e4] py-4 sm:grid-cols-3 sm:gap-5">
        <div><p className="text-xs text-zinc-500">Journals</p><p className="mt-1 text-2xl font-bold tabular-nums">{overview?.totalJournals ?? '-'}</p></div>
        <div><p className="text-xs text-zinc-500">Open</p><p className="mt-1 text-2xl font-bold tabular-nums text-[#287d75]">{overview?.openJournals ?? '-'}</p></div>
        <div className="min-w-0"><p className="text-xs text-zinc-500">All-time spend</p><p className="mt-1 break-words text-base font-bold tabular-nums sm:text-2xl">{overview ? formatInr(overview.totalPaise) : '-'}</p></div>
      </div>

      <div role="group" aria-label="Journal status filter" className="grid w-full max-w-full grid-cols-3 gap-1 rounded-md border border-zinc-200 bg-white p-1 sm:w-fit">
        {(['', 'open', 'completed'] as const).map((value) => <button key={value} aria-pressed={status === value}
          onClick={() => { setStatus(value); setPage(1); setExpanded(''); setData(null); }}
          className={`min-w-0 rounded px-2 py-2 text-xs! font-semibold! sm:px-3 ${status === value ? 'bg-[#287d75] text-white' : 'text-zinc-500 hover:bg-zinc-50'}`}>
          {value === '' ? 'All journals' : value === 'open' ? 'Open' : 'Completed'}
        </button>)}
      </div>

      {error ? <p role="alert" className="rounded-md bg-rose-50 p-4 text-sm text-rose-600">{error}</p> : null}
      {loading && !data ? <div className="flex justify-center gap-2 py-16 text-sm text-zinc-500"><Loader2 className="animate-spin" size={16} /> Loading journals...</div> : null}
      {!loading && !error && !data?.journals.length ? (
        <div className="py-12 text-center">
          <BookOpen size={32} className="mx-auto text-[#66bfb6]" />
          <h3 className="mt-4 text-lg font-bold">{status ? `No ${status} journals` : 'Your first spending journal'}</h3>
          <p className="mt-2 text-sm text-zinc-500">{status ? 'No journals with this status yet.' : 'A trip, a celebration, a visit home.'}</p>
          <button className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#287d75] px-4 py-2 text-sm font-bold text-white" onClick={() => setEditor({ journal: null })}><Plus size={16} /> New journal</button>
        </div>
      ) : null}

      <div className="space-y-4" aria-busy={loading}>
        {data?.journals.map((journal) => {
          const isExpanded = journal.id === expanded;
          return (
            <article key={journal.id} className="overflow-hidden rounded-lg border border-[#d9e5e1] bg-white">
              <div className="p-4 sm:p-5">
                <div className="flex items-start gap-2 sm:gap-3">
                  <button className="flex min-w-0 flex-1 items-start gap-3 text-left" aria-expanded={isExpanded} aria-controls={`journal-entries-${journal.id}`} onClick={() => setExpanded(isExpanded ? '' : journal.id)}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#edf9f7] text-[#287d75]"><BookOpen size={19} /></span>
                    <span className="min-w-0">
                      <span className="block break-words text-base font-bold text-zinc-950 sm:text-lg">{journal.name}</span>
                      <span className="mt-1 block text-xs text-zinc-500">{journal.expenseCount} {journal.expenseCount === 1 ? 'entry' : 'entries'} <span className="px-1">/</span> {journal.status === 'open' ? 'Open' : 'Completed'}</span>
                    </span>
                  </button>
                  <button title={`Edit ${journal.name}`} aria-label={`Edit ${journal.name}`} className={journalIconButton} onClick={() => setEditor({ journal })}><Pencil size={14} /></button>
                  <button title={isExpanded ? 'Collapse journal' : 'Expand journal'} aria-label={isExpanded ? 'Collapse journal' : 'Expand journal'} aria-expanded={isExpanded} aria-controls={`journal-entries-${journal.id}`} className={journalIconButton} onClick={() => setExpanded(isExpanded ? '' : journal.id)}><ChevronDown size={16} className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`} /></button>
                </div>
                {journal.description ? <p className="mt-3 break-words text-sm text-zinc-500">{journal.description}</p> : null}
                <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
                  <div><p className="text-[10px] font-semibold uppercase text-zinc-400">Total spent</p><p className="mt-1 break-words text-2xl font-bold tabular-nums text-zinc-950">{formatInr(journal.totalPaise)}</p></div>
                  {journal.firstExpenseDate ? <p className="text-[11px] text-zinc-400">{journal.firstExpenseDate} to {journal.lastExpenseDate}</p> : null}
                </div>
                {journal.categories.length ? (
                  <>
                    <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-zinc-100" aria-hidden="true">
                      {journal.categories.map((category) => <span key={category.categoryId} style={{ width: `${journal.totalPaise ? category.totalPaise / journal.totalPaise * 100 : 0}%`, background: category.normalizedName ? categoryColors[category.normalizedName] : '#71717a' }} />)}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-3">
                      {journal.categories.map((category) => <div key={category.categoryId} className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-zinc-500"><span className="size-2 shrink-0 rounded-full" style={{ background: category.normalizedName ? categoryColors[category.normalizedName] : '#71717a' }} />{category.name}</span>
                        <span className="break-words font-semibold tabular-nums text-zinc-800">{formatInr(category.totalPaise)}</span>
                      </div>)}
                    </div>
                  </>
                ) : null}
              </div>
              {isExpanded ? <JournalEntries journal={journal} revision={revision} onChanged={refresh} /> : null}
            </article>
          );
        })}
      </div>

      {data?.total ? <div className="flex items-center justify-between gap-3 text-xs text-zinc-500">
        <span>{data.total} journals</span>
        <div className="flex items-center gap-2">
          <span>{page} / {data.totalPages}</span>
          <button title="Previous journals" aria-label="Previous journals" className={journalIconButton} disabled={loading || page <= 1} onClick={() => { setPage(page - 1); setExpanded(''); }}><ChevronLeft size={15} /></button>
          <button title="Next journals" aria-label="Next journals" className={journalIconButton} disabled={loading || page >= data.totalPages} onClick={() => { setPage(page + 1); setExpanded(''); }}><ChevronRight size={15} /></button>
        </div>
      </div> : null}
      {editor ? <JournalEditor key={editor.journal?.id ?? 'new'} journal={editor.journal} onClose={() => setEditor(null)} onSaved={(journal) => {
        if (!editor.journal) { setPage(1); setStatus(''); }
        setExpanded(journal.id); setEditor(null); refresh();
      }} /> : null}
    </section>
  );
}
