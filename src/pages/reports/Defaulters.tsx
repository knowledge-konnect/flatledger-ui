import { useQuery } from '@tanstack/react-query';
import { Building2, Clock, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import reportsApi from '../../api/reportsApi';
import DashboardLayout from '../../components/layout/DashboardLayout';
import Button from '../../components/ui/Button';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import PageHeader from '../../components/ui/PageHeader';
import Totals from '../../components/ui/Totals';
import { exportCsv } from '../../lib/exportCsv';
import { formatCurrency } from '../../lib/utils';
import { fmtPeriod, ReportError } from './_shared';

/** Flats that owe money, the largest first. */
export default function DefaultersPage() {
  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'who-has-to-pay'], // refreshed together with the dashboard after a payment
    queryFn: () => reportsApi.getDefaulters(0),
    staleTime: 0,
  });
  const [search, setSearch] = useState('');

  const query = search.trim().toLowerCase();
  const total = data.reduce((sum, d) => sum + d.total_outstanding, 0);
  const shown = data
    .filter((d) => !query || `${d.flat_no ?? ''} ${d.owner_name ?? ''} ${d.contact_mobile ?? ''}`.toLowerCase().includes(query))
    .sort((a, b) => b.total_outstanding - a.total_outstanding);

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
          actions={<Button variant="outline" onClick={download} disabled={shown.length === 0}>Download</Button>}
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
              { label: 'Flats with dues', value: String(data.length), icon: Building2 },
            ]} />
            <div className="card overflow-hidden p-0">
              <div className="flex justify-end border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div className="relative w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input className="input h-10 pl-9" type="search" aria-label="Search flats" placeholder="Search flat, name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="text-left">Flat</th>
                      <th className="text-left">Name</th>
                      <th className="text-left">Phone</th>
                      <th className="text-left">Unpaid since</th>
                      <th className="text-right">Pending dues</th>
                      <th><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((d) => (
                      <tr key={d.flat_no}>
                        <td className="font-semibold">{d.flat_no}</td>
                        <td>{d.owner_name || '—'}</td>
                        <td>{d.contact_mobile || '—'}</td>
                        <td>{d.oldest_due_period ? fmtPeriod(d.oldest_due_period) : 'Old dues'}</td>
                        <td className="text-right font-semibold tabular-nums text-red-700 dark:text-red-400">{formatCurrency(d.total_outstanding)}</td>
                        <td className="text-right"><Link to={`/maintenance?flat=${encodeURIComponent(d.flat_no ?? '')}`} className="btn btn-ghost btn-sm text-primary">Add payment</Link></td>
                      </tr>
                    ))}
                    {shown.length === 0 && <tr><td colSpan={6} className="py-10 text-center">No flat matches your search.</td></tr>}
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
