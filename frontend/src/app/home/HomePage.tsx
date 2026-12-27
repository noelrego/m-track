import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronRight,
  Landmark,
  Plus,
  RefreshCcw,
  Sparkles,
} from 'lucide-react';
import { Brand, Art, SymbolIcon } from '../../shared/components/Visuals';
import { categoryColors } from '../reports/category-colors';
import { getInitials } from '../users/user-display';
import { useQuickAdd } from '../layout/AppShell';
import { Link } from 'react-router-dom';
import { hasFeature } from '../../common/features';
import { useAuthStore } from '../store/auth.store';

import { apiFetch, getApiErrorMessage, readApiBody } from '../../shared/api/api-client';
import { formatInr } from '../../shared/utils/money';

import type {
  CurrentMonthCategoryCardsResponse,
  CurrentMonthTopExpensesResponse,
  CurrentMonthWeeklyReportResponse,
  EmiOverview,
  ReportInsightsResponse,
} from './home.types';
import { WeeklyExpenseChart } from './WeeklyExpenseChart';
import type { JournalOverview } from '../spending-journals/journal.types';

interface DashboardData {
  categoryCards: CurrentMonthCategoryCardsResponse | null;
  emiOverview: EmiOverview | null;
  journalOverview: JournalOverview | null;
  insights: ReportInsightsResponse | null;
  topExpenses: CurrentMonthTopExpensesResponse | null;
  weekly: CurrentMonthWeeklyReportResponse | null;
}

const emptyDashboardData: DashboardData = {
  categoryCards: null,
  emiOverview: null,
  journalOverview: null,
  insights: null,
  topExpenses: null,
  weekly: null,
};

async function fetchApi<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(path, { signal });
  const data = await readApiBody(response);

  if (!response.ok) {
    throw new Error(getApiErrorMessage(data, 'Unable to load dashboard data.'));
  }

  return data as T;
}

function HomePage() {
  const showAi = useAuthStore((state) => hasFeature(state.user, 'aiAssist'));
  const [dashboardData, setDashboardData] = useState<DashboardData>(emptyDashboardData);
  const { setOpen, revision } = useQuickAdd();
  const user = useAuthStore((s) => s.user);
  const [showAll, setShowAll] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    loadDashboard(controller.signal);

    return () => {
      controller.abort();
    };
  }, [revision]);

  async function loadDashboard(signal?: AbortSignal) {
    setIsLoading(true);
    setError('');

    try {
      const [
        insightsData,
        categoryCardsData,
        weeklyData,
        topExpensesData,
        emiOverviewData,
        journalOverviewData,
      ] = await Promise.all([
        fetchApi<ReportInsightsResponse>('/report/insights', signal),
        fetchApi<CurrentMonthCategoryCardsResponse>('/report/current-month/categories', signal),
        fetchApi<CurrentMonthWeeklyReportResponse>('/report/current-month/weekly', signal),
        fetchApi<CurrentMonthTopExpensesResponse>('/report/current-month/top-expenses', signal),
        fetchApi<EmiOverview>('/emis/overview', signal),
        fetchApi<JournalOverview>('/spending-journals/overview', signal),
      ]);

      if (!signal?.aborted) {
        setDashboardData({
          categoryCards: categoryCardsData,
          emiOverview: emiOverviewData,
          journalOverview: journalOverviewData,
          insights: insightsData,
          topExpenses: topExpensesData,
          weekly: weeklyData,
        });
      }
    } catch (requestError) {
      if (!signal?.aborted) {
        setError(
          requestError instanceof Error ? requestError.message : 'Unable to load dashboard data.',
        );
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }

  const {
    insights,
    categoryCards,
    topExpenses,
    weekly,
    emiOverview: emi,
    journalOverview: journals,
  } = dashboardData;
  const total = insights?.currentMonthAllExpense.totalPaise ?? 0;
  const prev = insights?.lastMonthAllExpense;
  const diff = total - (prev?.totalPaise ?? 0);
  const categories = [...(categoryCards?.categories ?? [])].sort(
    (a, b) => b.totalPaise - a.totalPaise,
  );
  const ai = showAi && (
    <Link aria-label="AI Assist" className="pill assist" to="/ai-assist">
      <Sparkles size={20} />
      <span className="desktop-only">AI Assist</span>
    </Link>
  );
  const amount = formatInr(total);
  return (
    <section className="home">
      <header className="page-head">
        <h1 className="desktop-only">Dashboard</h1>
        <div className="mobile-only">
          <Brand />
        </div>
        <div className="actions">
          <button
            className="round desktop-only"
            aria-label="Refresh dashboard"
            disabled={isLoading}
            onClick={() => loadDashboard()}
          >
            <RefreshCcw size={17} />
          </button>
          {ai}
          <Link className="avatar mobile-only" aria-label="Account and more" to="/more">
            {getInitials(user)}
          </Link>
          <button className="primary-btn desktop-only" onClick={() => setOpen(true)}>
            <Plus size={20} />
            Add expense
          </button>
        </div>
      </header>
      {error && (
        <p role="alert" className="danger">
          {error}{' '}
          <button className="text-btn" onClick={() => loadDashboard()}>
            Retry
          </button>
        </p>
      )}
      <div className="hero" aria-busy={isLoading}>
        <b>{insights?.currentMonthAllExpense.monthName.split(' ')[0] ?? 'Monthly'} spending</b>
        <strong className={'figure ' + (amount.length > 9 ? 'long' : '')}>
          {insights ? amount : '—'}
        </strong>
        {prev && (prev.totalPaise > 0 || total > 0) && (
          <small>
            {diff < 0 ? (
              <ArrowDown size={19} color="#00826b" />
            ) : diff > 0 ? (
              <ArrowUp size={19} color="#bb382b" />
            ) : null}
            {diff === 0
              ? 'Same as'
              : formatInr(Math.abs(diff)) + (diff < 0 ? ' less than' : ' more than')}{' '}
            {prev.monthName.split(' ')[0]}
          </small>
        )}
      </div>
      {!total && insights && (
        <div className="first-use">
          <Art type="receipt" />
          <h2>{prev?.totalPaise ? 'No expenses this month' : 'Your first expense'}</h2>
          <p>Add a purchase to start your monthly breakdown.</p>
          <button className="primary-btn" onClick={() => setOpen(true)}>
            <Plus />
            Add expense
          </button>
        </div>
      )}
      <div className="dashboard-grid">
        {total > 0 && (
          <>
            <section className="category-list">
              <div className="section-head">
                <h2>By category</h2>
                <button
                  className="text-btn mobile-only"
                  aria-expanded={showAll}
                  onClick={() => setShowAll(!showAll)}
                >
                  {showAll ? 'Show less' : 'See all'}
                </button>
                <Link className="text-btn desktop-only" to="/reports">
                  View report
                </Link>
              </div>
              <div className="share-bar">
                {categories.map((c) => (
                  <span
                    key={c.normalizedName}
                    style={{
                      flex: c.totalPaise,
                      backgroundColor: categoryColors[c.normalizedName],
                    }}
                  />
                ))}
              </div>
              {categories.map((c, i) => (
                <div
                  key={c.normalizedName}
                  className={'category-row ' + (i > 2 && !showAll ? 'desktop-only' : '')}
                  title={c.count + ' expenses'}
                >
                  <span style={{ backgroundColor: categoryColors[c.normalizedName] }} />
                  <b>{c.categoryName}</b>
                  {showAll && <small>{c.count} entries</small>}
                  <strong>{formatInr(c.totalPaise)}</strong>
                </div>
              ))}
              {showAll && (
                <Link to="/reports" className="text-btn">
                  View report <ChevronRight size={16} />
                </Link>
              )}
            </section>
            <section className="top-list">
              <div className="section-head">
                <h2>Top expenses</h2>
                <Link className="text-btn" to="/expenses" aria-label="View expenses">
                  <ArrowRight size={21} />
                </Link>
              </div>
              {topExpenses?.expenses.map((e) => (
                <Link to="/expenses" className="line-row" key={e.id}>
                  <SymbolIcon kind={e.category.normalizedName} text={e.note} />
                  <div className="line-copy">
                    <b>{e.note || e.category.name}</b>
                    <small>
                      {e.category.name} ·{' '}
                      {new Date(e.date + 'T00:00:00').toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </small>
                  </div>
                  <span className="value">{formatInr(e.amountPaise)}</span>
                </Link>
              ))}
              {!topExpenses?.expenses.length && (
                <small>No Needs, Wants or Extra expenses yet.</small>
              )}
            </section>
            <WeeklyExpenseChart data={weekly} />
          </>
        )}
        <section className="home-links">
          {emi && (
            <Link to="/emis" className="line-row">
              <span className="symbol" data-tone="emis">
                <Landmark />
              </span>
              <div className="line-copy">
                <b>
                  {emi.activePlanCount} active {emi.activePlanCount === 1 ? 'EMI' : 'EMIs'}
                </b>
                <small>Monthly commitment</small>
              </div>
              <span className="value">{formatInr(emi.monthlyCommitmentPaise)}</span>
              <ChevronRight size={17} />
            </Link>
          )}
          {journals && (
            <Link to="/spending-journals" className="line-row">
              <span className="symbol" data-tone="journals">
                <BookOpen />
              </span>
              <div className="line-copy">
                <b>
                  {journals.totalJournals} {journals.totalJournals === 1 ? 'journal' : 'journals'}
                </b>
                <small>All-time spend</small>
              </div>
              <span className="value">{formatInr(journals.totalPaise)}</span>
              <ChevronRight size={17} />
            </Link>
          )}
        </section>
      </div>
      <details className="snapshot">
        <summary>Monthly comparison</summary>
        {prev && (
          <p>
            {prev.monthName} spending <b>{formatInr(prev.totalPaise)}</b>
          </p>
        )}
        {insights && (
          <p>
            Needs + Wants{' '}
            <b>
              {formatInr(insights.currentMonthNeedsWants.totalPaise)} ·{' '}
              {total ? Math.round((insights.currentMonthNeedsWants.totalPaise / total) * 100) : 0}%
            </b>
          </p>
        )}
        {emi && (
          <>
            <p>
              EMI balance <b>{formatInr(emi.remainingPaise)}</b>
            </p>
            <p>
              Installments paid{' '}
              <b>
                {emi.paidInstallments} of {emi.paidInstallments + emi.remainingInstallments} ·{' '}
                {emi.progressPercent}%
              </b>
            </p>
          </>
        )}
        {journals && (
          <p>
            Journals{' '}
            <b>
              {journals.openJournals} open · {journals.completedJournals} closed
            </b>
          </p>
        )}
        {categories.map((c) => (
          <p key={c.normalizedName}>
            {c.categoryName}
            <b>
              {c.count} {c.count === 1 ? 'expense' : 'expenses'}
            </b>
          </p>
        ))}
      </details>
      <button className="text-btn mobile-only" onClick={() => loadDashboard()} disabled={isLoading}>
        <RefreshCcw size={16} /> Refresh dashboard
      </button>
    </section>
  );
}
export default HomePage;
