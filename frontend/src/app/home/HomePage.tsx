import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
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
import { CountUp } from '../../shared/components/CountUp';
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
  const digits = formatInr(total).length;
  const period = insights?.currentMonthAllExpense.monthName.split(' ')[0] ?? 'Monthly';
  const spendingOverview = (
    <div className="ocean">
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
      <div className="home-total" aria-busy={isLoading}>
        <h2>{period} spending</h2>
        <strong
          className="figure"
          style={{ '--digits': Math.max(digits, 7) } as React.CSSProperties}
        >
          {insights ? <CountUp value={total} /> : '—'}
        </strong>
        {prev && (prev.totalPaise > 0 || total > 0) && (
          <div className="comparison">
            {diff < 0 ? <ArrowDown size={19} /> : diff > 0 ? <ArrowUp size={19} /> : null}
            <span>
              {diff === 0 ? (
                'Same as'
              ) : (
                <>
                  <CountUp value={Math.abs(diff)} />
                  {diff < 0 ? ' less than' : ' more than'}
                </>
              )}{' '}
              {prev.monthName.split(' ')[0]}
            </span>
          </div>
        )}
      </div>
      {weekly && total > 0 && <WeeklyExpenseChart key={weekly.monthKey} data={weekly} />}
    </div>
  );

  const spendingDetails = (
    <div className="shore">
      <svg
        className="shore-edge"
        viewBox="0 0 390 50"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M-1 46 C51 -14 106 63 233 24 S369 9 391 18 L391 52 H-1 Z"
          fill="var(--sea-glass)"
        />
        <path
          d="M-1 46 C51 -14 106 63 233 24 S369 9 391 18"
          fill="none"
          stroke="white"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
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
      <div className={total ? 'dashboard-grid' : 'empty-links'}>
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
                  {showAll ? 'Show less' : 'See all'} <ArrowUpRight size={18} />
                </button>
                <Link className="text-btn desktop-only" to="/reports">
                  View report
                </Link>
              </div>
              <div className={'share-bar ' + (showAll ? '' : 'desktop-only')} aria-hidden="true">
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
                  <SymbolIcon kind={c.normalizedName} />
                  <b>{c.categoryName}</b>
                  {showAll && (
                    <small>
                      {c.count} {c.count === 1 ? 'entry' : 'entries'}
                    </small>
                  )}
                  <strong>
                    <CountUp value={c.totalPaise} />
                  </strong>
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
          </>
        )}
        <section className="home-links">
          {journals && (
            <Link to="/spending-journals" className="line-row journal-shortcut">
              <BookOpen size={23} />{' '}
              <b>
                <CountUp value={journals.openJournals} currency={false} /> open{' '}
                {journals.openJournals === 1 ? 'journal' : 'journals'}
              </b>
              <ArrowRight className="ml-auto" size={22} />
            </Link>
          )}
          {emi && (
            <Link to="/emis" className="line-row">
              <Landmark size={23} />
              <div className="line-copy">
                <b>
                  <CountUp currency={false} value={emi.activePlanCount} /> active{' '}
                  {emi.activePlanCount === 1 ? 'EMI' : 'EMIs'}
                </b>
                <small>Monthly commitment</small>
              </div>
              <span className="value">
                <CountUp value={emi.monthlyCommitmentPaise} />
              </span>
              <ChevronRight size={17} />
            </Link>
          )}
        </section>
      </div>
      <details className="snapshot">
        <summary>Monthly comparison</summary>
        {prev && (
          <p>
            {prev.monthName} spending{' '}
            <b>
              <CountUp value={prev.totalPaise} />
            </b>
          </p>
        )}
        {insights && (
          <p>
            Needs + Wants{' '}
            <b>
              <CountUp value={insights.currentMonthNeedsWants.totalPaise} /> ·{' '}
              {total ? Math.round((insights.currentMonthNeedsWants.totalPaise / total) * 100) : 0}%
            </b>
          </p>
        )}
        {emi && (
          <>
            <p>
              EMI balance{' '}
              <b>
                <CountUp value={emi.remainingPaise} />
              </b>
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
              {journals.totalJournals} total · {journals.openJournals} open ·{' '}
              {journals.completedJournals} closed
            </b>
          </p>
        )}
        {journals && (
          <p>
            All-time journal spend{' '}
            <b>
              <CountUp value={journals.totalPaise} />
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
    </div>
  );

  return (
    <section className="home">
      {spendingOverview}
      {spendingDetails}
    </section>
  );
}
export default HomePage;
