import { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowDownLeft, ArrowUpRight, Download, Landmark } from 'lucide-react';
import CategoryDonut from '../../components/charts/CategoryDonut';
import IncomeExpenseChart from '../../components/charts/IncomeExpenseChart';
import DashboardLayout from '../../components/layout/DashboardLayout';
import Button from '../../components/ui/Button';
import PageHeader from '../../components/ui/PageHeader';
import Section from '../../components/ui/Section';
import Totals from '../../components/ui/Totals';
import { exportCsv } from '../../lib/exportCsv';
import { cn } from '../../lib/utils';
import reportsApi, { IncomeVsExpenseData } from '../../api/reportsApi';
import {
  ReportState, initialState, ReportLoading, ReportError, ReportDates,
  presetDate, today, formatCurrency, fmtPeriod,
} from './_shared';
import { useSocietyPeriodBounds } from '../../hooks/useSocietyPeriodBounds';

export default function IncomeVsExpensePage() {
  const [startDate, setStartDate] = useState(presetDate('last3Months').start);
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
      fetchData(startDate, endDate);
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

  const categories = state.data?.categories ?? [];

  const download = () => exportCsv(
    monthsAsc.map((m) => ({ Month: fmtPeriod(m.month), Income: m.income, Expenses: m.expense, Savings: m.net })),
    ['Month', 'Income', 'Expenses', 'Savings'],
    `income-and-expenses-${startDate}-to-${endDate}.csv`,
  );

  return (
    <DashboardLayout title="Reports">
      <div className="space-y-6">
        <PageHeader
          title="Income and expenses"
          description="What came in and what was spent each month"
          actions={<Button variant="outline" onClick={download} disabled={monthsAsc.length === 0}><Download className="h-4 w-4" />Download</Button>}
        />

        <ReportDates start={startDate} end={endDate} min={minDate} max={maxDate} onChange={changeDates} />

        {state.loading && <ReportLoading label="Income vs Expense" />}
        {state.error && <ReportError message={state.error} onRetry={() => fetchData(startDate, endDate)} />}
        {state.data && (
          <div className="space-y-6">
            <Totals items={[
              { label: 'Total income', icon: ArrowDownLeft, note: 'Maintenance and other income', value: formatCurrency(state.data.total_income) },
              { label: 'Total expenses', icon: ArrowUpRight, note: 'Everything spent', value: formatCurrency(state.data.total_expense) },
              { label: state.data.net_balance >= 0 ? 'Savings' : 'Shortfall', icon: Landmark, note: state.data.net_balance >= 0 ? 'Income minus expenses' : 'Expenses were more than income', value: formatCurrency(Math.abs(state.data.net_balance)) },
            ]} />

            <div className="grid gap-6 xl:grid-cols-5">
              <Section title="Month by month" className="xl:col-span-3">
                <IncomeExpenseChart months={monthsAsc.map((m) => ({ label: fmtPeriod(m.month), income: m.income, expenses: m.expense }))} height={360} />
              </Section>
              <Section title="Expenses by category" className="xl:col-span-2">
                <CategoryDonut items={categories.map((c) => ({ name: c.category, amount: c.total_amount }))} empty="No expenses in these dates." />
              </Section>
            </div>

            <div className="card overflow-x-auto p-0">
              <table className="table">
                <thead><tr><th className="text-left">Month</th><th className="text-right">Income</th><th className="text-right">Expenses</th><th className="text-right">Savings</th></tr></thead>
                <tbody>
                  {monthsDesc.map((m) => (
                    <tr key={m.month}>
                      <td className="font-semibold">{fmtPeriod(m.month)}</td>
                      <td className="text-right tabular-nums">{formatCurrency(m.income)}</td>
                      <td className="text-right tabular-nums">{formatCurrency(m.expense)}</td>
                      <td className={cn('text-right font-semibold tabular-nums', m.net < 0 && 'text-red-700 dark:text-red-400')}>{formatCurrency(m.net)}</td>
                    </tr>
                  ))}
                  {monthsDesc.length === 0 && <tr><td colSpan={4} className="py-10 text-center">Nothing in these dates.</td></tr>}
                </tbody>
                {monthsDesc.length > 1 && (
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50 font-semibold dark:border-slate-800 dark:bg-slate-800/60">
                      <td className="px-4 py-3">Total</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(state.data.total_income)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(state.data.total_expense)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(state.data.net_balance)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
