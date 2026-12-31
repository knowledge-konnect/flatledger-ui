import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Building2, Clock, Download, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import reportsApi, { type DefaulterEntry } from '../../api/reportsApi';
import DashboardLayout from '../../components/layout/DashboardLayout';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { PlanLink } from '../../components/ui/PlanButton';
import FilterTabs from '../../components/ui/FilterTabs';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import PageHeader from '../../components/ui/PageHeader';
import PersonCell from '../../components/ui/PersonCell';
import SearchBox from '../../components/ui/SearchBox';
import Totals from '../../components/ui/Totals';
import { useAuth } from '../../contexts/AuthProvider';
import { exportCsv } from '../../lib/exportCsv';
import { formatCurrency } from '../../lib/utils';
import { collectUserRoles, isAdminRole } from '../../types/roles';
import { fmtPeriod, ReportError } from './_shared';

type Age = 'all' | 'one' | 'two' | 'three';
const AGES: { key: Age; label: string; has: (d: DefaulterEntry) => boolean }[] = [
  { key: 'all', label: 'All', has: () => true },
  { key: 'one', label: '1 month or less', has: (d) => d.pending_months <= 1 },
  { key: 'two', label: '2 months', has: (d) => d.pending_months === 2 },
  { key: 'three', label: '3 months or more', has: (d) => d.pending_months >= 3 },
];

/** Flats that owe money, the largest first. */
export default function DefaultersPage() {
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'who-has-to-pay'], // refreshed together with the dashboard after a payment
    queryFn: () => reportsApi.getDefaulters(0),
    staleTime: 0,
  });
  const [search, setSearch] = useState('');
  const [months, setMonths] = useState<Age>('all');

  const query = search.trim().toLowerCase();
  const total = data.reduce((sum, d) => sum + d.total_outstanding, 0);
  const shown = data
    .filter(AGES.find((a) => a.key === months)!.has)
    .filter((d) => !query || `${d.flat_no ?? ''} ${d.owner_name ?? ''} ${d.contact_mobile ?? ''}`.toLowerCase().includes(query))
    .sort((a, b) => b.total_outstanding - a.total_outstanding);

  const highest = data.reduce((a, b) => (b.total_outstanding > a.total_outstanding ? b : a), data[0]);
  const longDue = data.filter((d) => d.pending_months >= 3).length;

  const download = () => exportCsv(
    shown.map((d) => ({ Flat: d.flat_no, Owner: d.owner_name, Phone: d.contact_mobile, 'Pending dues': d.total_outstanding, 'Unpaid months': d.pending_months })),
    ['Flat', 'Owner', 'Phone', 'Pending dues', 'Unpaid months'],
    'pending-dues.csv',
  );

  return (
    <DashboardLayout title="Reports">
      <div className="space-y-6">
        <PageHeader
          title="Pending dues"
          description="Flats that have not paid, highest first"
          actions={<Button variant="outline" onClick={download} disabled={shown.length === 0}><Download className="h-4 w-4" />Download</Button>}
        />

        {isLoading && <LoadingSpinner centered />}
        {isError && <ReportError message="Could not load this report." onRetry={() => refetch()} />}

        {!isLoading && !isError && (data.length === 0 ? (
          <div className="card py-12 text-center">
            <p className="font-medium text-slate-900 dark:text-white">No pending dues</p>
            <p className="mt-1 text-[15px]">All flats have paid.</p>
          </div>
        ) : (
          <>
            <Totals items={[
              { label: 'Total pending dues', value: formatCurrency(total), icon: Clock, tone: 'due', note: 'Old dues included' },
              { label: 'Flats with dues', value: String(data.length), icon: Building2, note: 'Flats that have not paid fully' },
              { label: 'Highest dues', value: formatCurrency(highest.total_outstanding), icon: TrendingUp, note: `Flat ${highest.flat_no}` },
              { label: 'Unpaid 3+ months', value: String(longDue), icon: AlertTriangle, note: longDue === 0 ? 'Good, no long dues' : longDue === 1 ? 'Flat needs attention' : 'Flats need attention', tone: longDue > 0 ? 'due' : undefined },
            ]} />
            <div className="card overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <FilterTabs
                  label="Show"
                  value={months}
                  onChange={setMonths}
                  tabs={AGES.map((a) => ({ key: a.key, label: a.label, count: data.filter(a.has).length }))}
                />
                <SearchBox placeholder="Search flat, name or phone" value={search} onChange={setSearch} />
              </div>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="text-left">Flat</th>
                      <th className="text-left">Name</th>
                      <th className="hidden sm:table-cell text-left">Unpaid since</th>
                      <th className="hidden sm:table-cell text-left">Unpaid bills</th>
                      <th className="text-right">Pending dues</th>
                      <th><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((d) => (
                      <tr key={d.flat_no}>
                        <td className="font-semibold">{d.flat_no}</td>
                        <td><PersonCell name={d.owner_name === 'Unknown' ? '' : d.owner_name} note={d.contact_mobile} /></td>
                        <td className="hidden sm:table-cell">{d.oldest_due_period ? fmtPeriod(d.oldest_due_period) : 'Old dues'}</td>
                        <td className="hidden sm:table-cell">{d.pending_months > 0 ? <Badge variant={d.pending_months >= 3 ? 'error' : 'warning'}>{d.pending_months} {d.pending_months === 1 ? 'month' : 'months'}</Badge> : '—'}</td>
                        <td className="text-right font-semibold tabular-nums text-red-700 dark:text-red-400">{formatCurrency(d.total_outstanding)}</td>
                        <td className="text-right">{isAdmin && <PlanLink to={`/maintenance?add=1&flat=${encodeURIComponent(d.flat_no ?? '')}`} className="btn btn-outline btn-sm">Add payment</PlanLink>}</td>
                      </tr>
                    ))}
                    {shown.length === 0 && <tr><td colSpan={6} className="py-10 text-center">No flats here.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ))}
      </div>
    </DashboardLayout>
  );
}
