import { useState, useEffect, useCallback, useRef } from 'react';
import ReactApexChart from 'react-apexcharts';
import DashboardLayout from '../../components/layout/DashboardLayout';
import PageHeader from '../../components/ui/PageHeader';
import Totals from '../../components/ui/Totals';
import { axisLabelStyle, baseChartOptions, baseGrid, currencyK, currencyTooltip } from '../../lib/chartOptions';
import reportsApi, { IncomeVsExpenseData, ExpenseCategory } from '../../api/reportsApi';
import {
  ReportState, initialState, ReportLoading, ReportError, ReportDates,
  startOfMonth, today, formatCurrency, fmtPeriod,
} from './_shared';
import { useSocietyPeriodBounds } from '../../hooks/useSocietyPeriodBounds';

export default function IncomeVsExpensePage() {
  const [startDate, setStartDate] = useState(startOfMonth());
  const [endDate, setEndDate] = useState(today());
  const [state, setState] = useState<ReportState<IncomeVsExpenseData>>(initialState());
  const { minDate, maxDate, clampDate } = useSocietyPeriodBounds();

  useEffect(() => {
    const nextStart = clampDate(startDate);
    const nextEnd = clampDate(endDate);
    if (nextStart !== startDate) setStartDate(nextStart);
    if (nextEnd !== endDate) setEndDate(nextEnd);
  }, [startDate, endDate, clampDate]);

  const fetchData = useCallback((sd: string, ed: string) => {
    setState({ loading: true, error: null, data: null });
    reportsApi.getIncomeVsExpense(sd, ed)
      .then(d => setState({ loading: false, error: null, data: d }))
      .catch(e => setState({ loading: false, error: e?.response?.data?.message || e?.message || 'Failed to load', data: null }));
  }, []);

  const didFetch = useRef(false);
  useEffect(() => {
    if (!didFetch.current) {
      didFetch.current = true;
      fetchData(startOfMonth(), today());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeDates = (from: string, to: string) => {
    setStartDate(from);
    setEndDate(to);
    fetchData(from, to);
  };

  const monthsAsc = [...(state.data?.months ?? [])].sort((a, b) => a.month.localeCompare(b.month));
  const monthsDesc = [...monthsAsc].reverse();

  const catSorted = [...(state.data?.categories ?? [])].sort(
    (a: ExpenseCategory, b: ExpenseCategory) => b.total_amount - a.total_amount
  );
  const catTotal = state.data?.total_expense
    || catSorted.reduce((s: number, c: ExpenseCategory) => s + c.total_amount, 0);

  return (
    <DashboardLayout title="Reports">
      <div className="space-y-6">
        <PageHeader
          title="Money in and out"
          description="What came in and what was spent each month"
        />

        <ReportDates start={startDate} end={endDate} min={minDate} max={maxDate} onChange={changeDates} />

        {state.loading && <ReportLoading label="Income vs Expense" />}
        {state.error && <ReportError message={state.error} onRetry={() => fetchData(startDate, endDate)} />}
        {state.data && (
          <div className="space-y-6">
            <Totals items={[
              { label: state.data.net_balance >= 0 ? 'Saved' : 'Spent more than came in', value: formatCurrency(Math.abs(state.data.net_balance)) },
              { label: 'Came in', value: formatCurrency(state.data.total_income) },
              { label: 'Spent', value: formatCurrency(state.data.total_expense) },
            ]} />

            {monthsAsc.length > 1 && (
              <div className="card">
                <ReactApexChart
                  type="bar"
                  height={240}
                  series={[
                    { name: 'Came in', data: monthsAsc.map((m) => m.income) },
                    { name: 'Spent', data: monthsAsc.map((m) => m.expense) },
                  ]}
                  options={{
                    ...baseChartOptions,
                    colors: ['#047857', '#94A3B8'],
                    plotOptions: { bar: { borderRadius: 3, columnWidth: '50%' } },
                    xaxis: { categories: monthsAsc.map((m) => fmtPeriod(m.month)), labels: { style: axisLabelStyle } },
                    yaxis: { labels: { formatter: (v: number) => currencyK(v), style: axisLabelStyle } },
                    tooltip: { y: { formatter: (v: number) => currencyTooltip(v) }, theme: 'light' },
                    legend: { position: 'top', horizontalAlign: 'left', fontSize: '14px' },
                    grid: baseGrid,
                  }}
                />
              </div>
            )}

            <div className="grid items-start gap-6 lg:grid-cols-2">
              <div className="card overflow-x-auto p-0">
                <table className="table">
                  <thead><tr><th className="text-left">Month</th><th className="text-right">Came in</th><th className="text-right">Spent</th><th className="text-right">Difference</th></tr></thead>
                  <tbody>
                    {monthsDesc.map((m) => (
                      <tr key={m.month}>
                        <td className="font-semibold">{fmtPeriod(m.month)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(m.income)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(m.expense)}</td>
                        <td className="text-right font-semibold tabular-nums">{formatCurrency(m.net)}</td>
                      </tr>
                    ))}
                    {monthsDesc.length === 0 && <tr><td colSpan={4} className="py-10 text-center">Nothing in these dates.</td></tr>}
                  </tbody>
                </table>
              </div>
              {catSorted.length > 0 && (
                <div className="card overflow-x-auto p-0">
                  <table className="table">
                    <thead><tr><th className="text-left">Spent on</th><th className="text-right">Amount</th><th className="text-right">Share</th></tr></thead>
                    <tbody>
                      {catSorted.map((c) => (
                        <tr key={c.category_code}>
                          <td className="font-semibold">{c.category}</td>
                          <td className="text-right tabular-nums">{formatCurrency(c.total_amount)}</td>
                          <td className="text-right tabular-nums">{catTotal > 0 ? Math.round((c.total_amount / catTotal) * 100) : 0}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
