import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/layout/DashboardLayout';
import Button from '../components/ui/Button';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import MonthSwitcher from '../components/ui/MonthSwitcher';
import PageHeader from '../components/ui/PageHeader';
import Totals from '../components/ui/Totals';
import { useAuth } from '../contexts/AuthProvider';
import { useBillingStatus } from '../hooks/useBillingStatus';
import { useDashboard } from '../hooks/useDashboard';
import { useSetupProgress } from '../hooks/useSetupProgress';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { getCurrentYearMonth } from '../lib/periodFilters';
import { formatCurrency, formatDate, formatPeriodLabel } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';

function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  return { startDate: `${month}-01`, endDate: `${month}-${new Date(y, m, 0).getDate()}` };
}

/** The society's money at a glance: what is left, who has to pay, and the latest entries. */
export default function Dashboard() {
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const navigate = useNavigate();
  const { minMonth, maxMonth } = useSocietyPeriodBounds();
  const setup = useSetupProgress();
  const setupPending = !setup.isLoading && (!setup.isComplete || setup.isOpeningBalancePending);

  // A new society goes straight to setup.
  useEffect(() => {
    if (setupPending) navigate('/setup', { replace: true });
  }, [setupPending, navigate]);

  const [month, setMonth] = useState(getCurrentYearMonth);
  const { data, isLoading, isError, refetch } = useDashboard(monthRange(month));
  const { data: billing } = useBillingStatus(month);

  const snap = data?.snapshot;
  const toCollect = snap?.total_member_outstanding ?? 0;
  const owing = data?.top_defaulters ?? [];
  const recent = data?.recent_activity ?? [];

  return (
    <DashboardLayout title="Dashboard">
      <div className="space-y-6">
        <PageHeader
          title="Dashboard"
          beside={<MonthSwitcher month={month} min={minMonth} max={maxMonth} onChange={setMonth} />}
          actions={isAdmin && (
            <>
              <Link to="/expenses" className="btn btn-outline">Add expense</Link>
              <Link to="/maintenance" className="btn btn-primary">Add payment</Link>
            </>
          )}
        />

        {(isLoading || setup.isLoading || setupPending) && <LoadingSpinner centered />}

        {isError && !data && (
          <div role="alert" className="card flex items-center justify-between">
            <p>Could not load the dashboard.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </div>
        )}

        {snap && !setup.isLoading && !setupPending && (
          <>
            <div className="card" data-testid="dashboard-content">
              <Totals
                items={[
                  { label: 'Money left', value: formatCurrency(snap.present_balance ?? snap.bank_balance ?? 0) },
                  { label: 'Still to collect', value: formatCurrency(toCollect), tone: toCollect > 0 ? 'owed' : undefined },
                  { label: 'Received this month', value: formatCurrency((snap.net_cash_flow ?? 0) + (snap.total_expense ?? 0)) },
                  { label: 'Spent this month', value: formatCurrency(snap.total_expense ?? 0) },
                ]}
              />
            </div>

            {billing?.currentMonth === month && !billing.isGenerated && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
                <p className="text-[15px] text-amber-900 dark:text-amber-200">Bills for {formatPeriodLabel(month)} are not made yet.</p>
                <Link to="/maintenance" className="btn btn-outline btn-sm">Go to Maintenance</Link>
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <List title="Who has to pay" link="/reports/defaulters" empty="Nobody owes anything." testId="top-defaulters">
                {owing.slice(0, 5).map((d) => (
                  <Row key={d.flat_no} name={`Flat ${d.flat_no}`} note={d.oldest_due_period ? `Since ${formatPeriodLabel(d.oldest_due_period.slice(0, 7))}` : undefined}>
                    <span className="text-red-700 dark:text-red-400">{formatCurrency(d.outstanding)}</span>
                  </Row>
                ))}
              </List>
              <List title="Recent entries" link="/reports/fund-ledger" empty="Payments and expenses will show here." testId="recent-activity">
                {recent.slice(0, 5).map((r, i) => (
                  <Row key={i} name={r.type === 'payment' && /^\S+$/.test(r.description) ? `Flat ${r.description}` : r.description} note={formatDate(r.date)}>
                    {r.type === 'payment' ? <span className="text-emerald-800 dark:text-emerald-400">+{formatCurrency(Math.abs(r.amount))}</span> : <span>−{formatCurrency(Math.abs(r.amount))}</span>}
                  </Row>
                ))}
              </List>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

function List({ title, link, empty, testId, children }: { title: string; link: string; empty: string; testId: string; children: React.ReactNode[] }) {
  return (
    <section className="card p-0" data-testid={testId}>
      <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <h2 className="text-base font-semibold">{title}</h2>
        {children.length > 0 && <Link to={link} className="text-sm font-medium text-primary hover:underline">See all</Link>}
      </header>
      {children.length > 0 ? <ul className="divide-y divide-slate-200 dark:divide-slate-800">{children}</ul> : <p className="px-5 py-10 text-center text-[15px]">{empty}</p>}
    </section>
  );
}

function Row({ name, note, children }: { name: string; note?: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-3 text-[15px]">
      <div className="min-w-0">
        <p className="truncate text-[15px] font-medium text-slate-900 dark:text-white">{name}</p>
        {note && <p className="text-sm text-slate-600 dark:text-slate-400">{note}</p>}
      </div>
      <span className="font-semibold tabular-nums">{children}</span>
    </li>
  );
}
