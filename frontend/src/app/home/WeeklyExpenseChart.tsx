import { useId, useState } from 'react';
import { formatInr } from '../../shared/utils/money';
import type { CurrentMonthWeeklyReportResponse } from './home.types';

// Midpoint controls keep each segment between the two real weekly totals.
export function spendingCurve(values: number[]) {
  const max = Math.max(1, ...values);
  const points = values.map((value, i) => ({
    x: ((i + 0.5) / values.length) * 100,
    y: 78 - (value / max) * 61,
  }));
  const path = points
    .map(({ x, y }, i) => {
      if (!i) return `M0 ${y} H${x}`;
      const previous = points[i - 1];
      const middle = (previous.x + x) / 2;
      return `C${middle} ${previous.y}, ${middle} ${y}, ${x} ${y}`;
    })
    .join(' ');
  return { points, path: path ? path + ' H100' : '' };
}

export function WeeklyExpenseChart({ data }: { data: CurrentMonthWeeklyReportResponse }) {
  const gradient = useId();
  const [selection, setSelection] = useState<number>();
  const { weeks } = data;
  const totals = weeks.map((w) => w.needsTotalPaise + w.wantsTotalPaise + w.extraTotalPaise);
  const today = new Date().toISOString().slice(0, 10);
  const current = weeks.findIndex((w) => w.startDate <= today && today <= w.endDate);
  const index = selection ?? (current >= 0 ? current : weeks.length - 1);
  const active = weeks[index];
  const { path, points } = spendingCurve(totals);
  if (!active) return null;
  return (
    <section className="tide" aria-label="Weekly spending">
      <div className="tide-caption">
        <h2>Needs, Wants &amp; Extra</h2>
        <span aria-live="polite">
          <span className="sr-only">{active.label} </span>
          {formatInr(totals[index])}
        </span>
      </div>
      <div className="tide-plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0.1" y2="1">
              <stop stopColor="#aafff0" stopOpacity=".62" />
              <stop offset=".38" stopColor="#31e7ec" stopOpacity=".42" />
              <stop offset="1" stopColor="#00e2b9" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[16, 0].map((dy) => (
            <g key={dy} transform={`translate(0 ${dy})`} opacity={dy ? 0.48 : 1}>
              <path d={path + ' V110 H0Z'} fill={`url(#${gradient})`} />
              <path
                d={path}
                className="tide-line"
                fill="none"
                stroke="white"
                strokeWidth={dy ? 0.7 : 2}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
        </svg>
        {weeks.map((week, i) => (
          <button
            key={week.weekNumber}
            aria-label={`${week.label}, ${formatInr(totals[i])}`}
            aria-pressed={i === index}
            aria-expanded={selection === i}
            onClick={() => setSelection(selection === i ? undefined : i)}
          >
            <i style={{ top: points[i].y + '%' }} />
            <span>W{week.weekNumber}</span>
          </button>
        ))}
      </div>
      {selection !== undefined && (
        <div className="week-detail" aria-live="polite">
          <span>
            Needs<b>{formatInr(active.needsTotalPaise)}</b>
          </span>
          <span>
            Wants<b>{formatInr(active.wantsTotalPaise)}</b>
          </span>
          <span>
            Extra<b>{formatInr(active.extraTotalPaise)}</b>
          </span>
        </div>
      )}
    </section>
  );
}
