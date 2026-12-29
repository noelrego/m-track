import { CountUp } from '../../shared/components/CountUp';
import { ResponsivePie } from '@nivo/pie';
import { Loader2 } from 'lucide-react';
import { formatInr } from '../../shared/utils/money';
import { categoryColors } from './category-colors';
import type { MonthlyCategoryExpenseTrendResponse } from './reports.types';

interface CategorySpendingDonutProps {
  data: MonthlyCategoryExpenseTrendResponse | null;
  isLoading: boolean;
  rangeLabel: string;
}

export function CategorySpendingDonut({ data, isLoading, rangeLabel }: CategorySpendingDonutProps) {
  const chartData =
    data?.categories
      .map((category) => {
        const totalPaise = category.months.reduce((total, month) => total + month.totalPaise, 0);

        return {
          color: categoryColors[category.normalizedName],
          id: category.normalizedName,
          label: category.categoryName,
          totalPaise,
          value: totalPaise,
        };
      })
      .filter((category) => category.totalPaise > 0)
      .sort((first, second) => second.totalPaise - first.totalPaise) ?? [];
  const totalPaise = chartData.reduce((total, category) => total + category.totalPaise, 0);

  return (
    <section className="mix" aria-label={'Spending mix · ' + rangeLabel}>
      {isLoading && !data ? (
        <Loader2 className="animate-spin mx-auto" />
      ) : chartData.length ? (
        <>
          <div className="mix-ring">
            <ResponsivePie
              activeOuterRadiusOffset={6}
              animate
              arcLinkLabelsSkipAngle={10}
              colors={{ datum: 'data.color' }}
              cornerRadius={4}
              data={chartData}
              enableArcLabels={false}
              enableArcLinkLabels={false}
              innerRadius={0.69}
              margin={{ bottom: 10, left: 10, right: 10, top: 10 }}
              motionConfig="gentle"
              padAngle={0.8}
              role="application"
              tooltip={({ datum }) => {
                const percentage = totalPaise
                  ? Math.round((datum.data.totalPaise / totalPaise) * 100)
                  : 0;

                return (
                  <div className="rounded-md bg-white px-3 py-2 text-xs shadow-xl shadow-zinc-950/10">
                    <div className="flex items-center gap-2">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: datum.data.color }}
                      />
                      <p className="font-bold text-zinc-950">{datum.label}</p>
                    </div>
                    <p className="mt-1 text-zinc-500">
                      {formatInr(datum.data.totalPaise)} · {percentage}%
                    </p>
                  </div>
                );
              }}
            />

            <div className="ring-total">
              <small>Total spent</small>
              <strong>
                <CountUp value={totalPaise} />
              </strong>
            </div>
          </div>
          <div>
            {chartData.map((c) => (
              <div className="category-row" key={c.id}>
                <span style={{ backgroundColor: c.color }} />
                <b>{c.label}</b>
                <small>{Math.round((c.totalPaise / totalPaise) * 100)}%</small>
                <strong>{formatInr(c.totalPaise)}</strong>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="empty">No spending for {rangeLabel}.</p>
      )}
    </section>
  );
}
