import { formatInr } from '../../shared/utils/money';
import { categoryColors } from '../reports/category-colors';
import type { CurrentMonthWeeklyReportResponse } from './home.types';

export function WeeklyExpenseChart({ data }: { data: CurrentMonthWeeklyReportResponse | null }) {
  const weeks = (data?.weeks ?? []).map((w) => ({
    ...w,
    total: w.needsTotalPaise + w.wantsTotalPaise + w.extraTotalPaise,
  }));
  const max = Math.max(...weeks.map((w) => w.total), 1);
  return (
    <section className="weekly">
      <div className="section-head">
        <h2>Weekly spending</h2>
        <div className="legend">
          {(['needs', 'wants', 'extra'] as const).map((k) => (
            <small key={k}>
              <i style={{ background: categoryColors[k] }} />
              {k}
            </small>
          ))}
        </div>
      </div>
      {weeks.map((w) => (
        <details key={w.weekNumber}>
          <summary>
            <span>{w.label}</span>
            <span className="share-bar" style={{ width: (w.total / max) * 100 + '%' }}>
              {[w.needsTotalPaise, w.wantsTotalPaise, w.extraTotalPaise].map((n, i) => (
                <span
                  key={i}
                  style={{
                    flex: n,
                    backgroundColor: [
                      categoryColors.needs,
                      categoryColors.wants,
                      categoryColors.extra,
                    ][i],
                  }}
                />
              ))}
            </span>
            <b>{formatInr(w.total)}</b>
          </summary>
          <small>
            Needs {formatInr(w.needsTotalPaise)} · Wants {formatInr(w.wantsTotalPaise)} · Extra{' '}
            {formatInr(w.extraTotalPaise)}
          </small>
        </details>
      ))}
    </section>
  );
}
