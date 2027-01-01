import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Clock, Landmark, Plus, Share2 } from 'lucide-react';
import type { MaintenanceMonth } from '../api/maintenanceApi';
import CategoryDonut from '../components/charts/CategoryDonut';
import IncomeExpenseChart from '../components/charts/IncomeExpenseChart';
import NextSteps from '../components/dashboard/NextSteps';
import DashboardLayout from '../components/layout/DashboardLayout';
import LoadFailed from '../components/ui/LoadFailed';
import Button from '../components/ui/Button';
import { PlanLink } from '../components/ui/PlanButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import MonthSwitcher from '../components/ui/MonthSwitcher';
import PageHeader from '../components/ui/PageHeader';
import Section from '../components/ui/Section';
import Totals from '../components/ui/Totals';
import { useAuth } from '../contexts/AuthProvider';
import { useMaintenanceMonth } from '../hooks/useBilling';
import { useBillingStatus } from '../hooks/useBillingStatus';
import { useDashboard } from '../hooks/useDashboard';
import { useCurrentSubscription } from '../hooks/useCurrentSubscription';
import { useSetupProgress } from '../hooks/useSetupProgress';
import { useOwnSociety } from '../hooks/useSocieties';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { getCurrentYearMonth } from '../lib/periodFilters';
import { formatCurrency, formatDate, formatPeriodLabel, lastDayOf } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';

/** The society's accounts at a glance. Every card opens the page with the details. */
export default function Dashboard() {
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const navigate = useNavigate();
  const { minDate, minMonth, maxMonth } = useSocietyPeriodBounds();
  const setup = useSetupProgress();
  const { planEnded } = useCurrentSubscription();
  const setupPending = !setup.isLoading && !planEnded && (!setup.isComplete || setup.isOpeningBalancePending);

  // A new society goes straight to setup.
  useEffect(() => {
    if (setupPending) navigate('/setup', { replace: true });
  }, [setupPending, navigate]);

  const [month, setMonth] = useState(getCurrentYearMonth);
  const { data, isLoading, isError, refetch } = useDashboard({ startDate: `${month}-01`, endDate: lastDayOf(month) });
  const { data: billing } = useBillingStatus(month);

  const { data: maintenance } = useMaintenanceMonth(month);
  const { data: society } = useOwnSociety();

  const snap = data?.snapshot;
  const recent = data?.recent_activity ?? [];
  const months = (data?.trends ?? []).map((t) => ({ label: t.label, income: t.income + (t.other_income ?? 0), expenses: t.expense }));
  const thisMonth = months[months.length - 1];
  const lastMonth = months[months.length - 2];
  // What was due in the chosen month. The dashboard's own totals are always as of today.
  const isNow = month === getCurrentYearMonth();
  const flats = maintenance?.flats ?? [];
  const unpaid = flats.filter((f) => f.toPay > 0).sort((a, b) => b.toPay - a.toPay);
  const pendingFlats = unpaid.length;
  const pendingDues = unpaid.reduce((sum, f) => sum + f.toPay, 0);
  const unpaidSince = (flatNo: string) => isNow ? data?.top_defaulters?.find((d) => d.flat_no === flatNo)?.oldest_due_period : undefined;
  const balance = snap?.present_balance ?? snap?.bank_balance ?? 0;

  // Totals only: no flat is named in the society's group.
  const shareSummary = () => {
    const text = [
      `${society?.name ?? 'Society'}: ${formatPeriodLabel(month)}`,
      `Income: ${formatCurrency(thisMonth?.income ?? 0)}`,
      `Expenses: ${formatCurrency(snap?.total_expense ?? 0)}`,
      `Society balance: ${formatCurrency(balance)}`,
      pendingFlats > 0 ? `Pending dues: ${formatCurrency(pendingDues)} from ${pendingFlats} of ${flats.length} flats` : 'No pending dues. Thank you.',
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  return (
    <DashboardLayout title="Dashboard">
      <div className="space-y-6">
        <PageHeader
          title={`Welcome, ${user?.name?.split(' ')[0] ?? ''}`}
          description="Your society's accounts at a glance"
          beside={<MonthSwitcher month={month} min={minMonth} max={maxMonth} onChange={setMonth} />}
          actions={isAdmin && (
            <>
              <Button variant="outline" onClick={shareSummary} disabled={!snap || !maintenance || !society}><Share2 className="h-4 w-4" />Share summary</Button>
              <PlanLink to="/expenses?add=1" className="btn btn-outline"><Plus className="h-4 w-4" />Add expense</PlanLink>
              <PlanLink to="/maintenance?add=1" className="btn btn-primary"><Plus className="h-4 w-4" />Add payment</PlanLink>
            </>
          )}
        />

        {!setup.isError && !isError && (isLoading || setup.isLoading || setupPending) && <LoadingSpinner centered />}

        {((isError && !data) || setup.isError) && <LoadFailed what="the dashboard" onRetry={() => { refetch(); setup.retry(); }} />}

        {snap && !setup.isLoading && !setupPending && (
          <>
            {isAdmin && <NextSteps hasPayment={months.some((m) => m.income > 0)} hasExpense={months.some((m) => m.expenses > 0)} />}
            <Totals
              items={[
                { label: 'Society balance', value: formatCurrency(balance), icon: Landmark, note: `At the end of ${formatPeriodLabel(month)}`, to: '/reports/fund-ledger' },
                { label: 'Pending dues', value: maintenance ? formatCurrency(pendingDues) : '…', icon: Clock, note: !maintenance ? undefined : pendingFlats > 0 ? `From ${pendingFlats} ${pendingFlats === 1 ? 'flat' : 'flats'}` : 'All flats have paid', tone: pendingDues > 0 ? 'due' : undefined, to: '/reports/defaulters' },
                { label: 'Income this month', value: formatCurrency(thisMonth?.income ?? 0), icon: ArrowDownLeft, note: comparedTo(isNow, thisMonth?.income, lastMonth?.income, lastMonth?.label), to: '/reports/income-vs-expense' },
                { label: 'Expenses this month', value: formatCurrency(snap.total_expense ?? 0), icon: ArrowUpRight, note: comparedTo(isNow, snap.total_expense, lastMonth?.expenses, lastMonth?.label), to: '/expenses' },
              ]}
            />

            {society?.deletionDate && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 dark:border-red-900 dark:bg-red-950/30">
                <p className="text-[15px] text-red-800 dark:text-red-300">{society.name} will be deleted on {formatDate(society.deletionDate)}.</p>
                {isAdmin && <Link to="/settings?section=society" className="btn btn-outline btn-sm">See or stop</Link>}
              </div>
            )}

            {billing?.currentMonth === month && !billing.isGenerated && (month !== minMonth || minDate?.endsWith('-01')) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
                <p className="text-[15px] text-amber-900 dark:text-amber-200">Bills for {formatPeriodLabel(month)} are not made yet.</p>
                <Link to="/maintenance" className="btn btn-outline btn-sm">Go to Maintenance</Link>
              </div>
            )}

            <div className="grid gap-6 xl:grid-cols-3">
              <Section title="Income and expenses" note="Last 6 months" className="xl:col-span-2" link={{ to: '/reports/income-vs-expense', label: 'View report' }}>
                <IncomeExpenseChart months={months} />
              </Section>
              <Section title="Maintenance collection" note={`${formatPeriodLabel(month)} bills`} link={{ to: '/maintenance', label: 'View flats' }}>
                {maintenance && <Collection month={maintenance} />}
              </Section>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Section title="Expenses by category" note={formatPeriodLabel(month)} link={{ to: '/expenses', label: 'View all' }}>
                <CategoryDonut max={5} items={(data?.expense_breakdown ?? []).map((e) => ({ name: e.category, amount: e.amount }))} />
              </Section>
              <Section title="Highest pending dues" note="Old dues included" link={{ to: '/reports/defaulters', label: 'View all' }}>
                <Rows empty="No pending dues. All flats have paid.">
                  {unpaid.slice(0, 5).map((f) => (
                    <Row key={f.flatNo} name={`Flat ${f.flatNo}`} note={unpaidSince(f.flatNo) ? `Unpaid since ${formatPeriodLabel(unpaidSince(f.flatNo)!.slice(0, 7))}` : undefined}>
                      <span className="text-red-700 dark:text-red-400">{formatCurrency(f.toPay)}</span>
                    </Row>
                  ))}
                </Rows>
              </Section>
              <Section title="Recent activity" note="Payments and expenses" link={{ to: '/reports/fund-ledger', label: 'View all' }}>
                <Rows empty="Payments and expenses will show here.">
                  {recent.slice(0, 5).map((r, i) => (
                    <Row key={i} name={r.type === 'payment' && /^\S+$/.test(r.description) ? `Flat ${r.description}` : r.description || (r.type === 'payment' ? 'Payment' : 'Expense')} note={formatDate(r.date)}>
                      {r.type === 'payment' ? <span className="text-emerald-800 dark:text-emerald-400">+{formatCurrency(Math.abs(r.amount))}</span> : <span>−{formatCurrency(Math.abs(r.amount))}</span>}
                    </Row>
                  ))}
                </Rows>
              </Section>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

/** "12% more than Nov 2026". This month is not over yet, so it shows last month's amount instead. */
function comparedTo(isNow: boolean, now = 0, before = 0, label = '') {
  if (!before) return label ? `Nothing in ${label}` : undefined;
  if (isNow) return `${formatCurrency(before)} in ${label}`;
  const change = Math.round(((now - before) / before) * 100);
  return change === 0 ? `Same as ${label}` : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than ${label}`;
}

function Collection({ month }: { month: MaintenanceMonth }) {
  const count = (status: string) => month.flats.filter((f) => f.status === status).length;
  const percent = month.billed > 0 ? Math.min(100, Math.round((month.received / month.billed) * 100)) : 0;
  const rows = [
    { label: 'Paid', value: count('paid'), color: 'bg-emerald-600' },
    { label: 'Partly paid', value: count('partPaid'), color: 'bg-amber-500' },
    { label: 'Unpaid', value: count('due'), color: 'bg-red-600' },
  ];

  return (
    <div className="flex flex-1 flex-col justify-between gap-5">
      <div>
        <p className="text-4xl font-semibold tabular-nums text-slate-900 dark:text-white">{percent}%</p>
        <p className="mt-1 text-[15px]">{formatCurrency(month.received)} of {formatCurrency(month.billed)} collected</p>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-label="Collected" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
      </div>
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2.5 py-2.5 text-[15px]">
            <span className={`h-2.5 w-2.5 rounded-full ${r.color}`} />
            {r.label}
            <span className="ml-auto font-semibold tabular-nums text-slate-900 dark:text-white">{r.value} {r.value === 1 ? 'flat' : 'flats'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Rows({ empty, children }: { empty: string; children: React.ReactNode[] }) {
  if (children.length === 0) return <p className="flex flex-1 items-center justify-center py-14 text-center text-[15px]">{empty}</p>;
  return <ul className="divide-y divide-slate-200 dark:divide-slate-800">{children}</ul>;
}

function Row({ name, note, children }: { name: string; note?: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 py-2.5 text-[15px]">
      <div className="min-w-0">
        <p className="truncate text-[15px] font-medium text-slate-900 dark:text-white">{name}</p>
        {note && <p className="text-sm text-slate-600 dark:text-slate-400">{note}</p>}
      </div>
      <span className="font-semibold tabular-nums">{children}</span>
    </li>
  );
}
