import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import reportsApi from '../../api/reportsApi';
import DashboardLayout from '../../components/layout/DashboardLayout';
import LoadFailed from '../../components/ui/LoadFailed';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import PageHeader from '../../components/ui/PageHeader';
import { incomeTypeLabels } from '../../lib/incomeTypes';
import { formatCurrency, formatDate } from '../../lib/utils';

/** What was deleted, when and by whom. It helps to find why a balance changed. */
export default function DeletedEntriesPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['deleted-entries'], queryFn: reportsApi.getDeletedEntries, staleTime: 0 });

  return (
    <DashboardLayout title="Reports">
      <div className="space-y-6">
        <PageHeader
          title="Deleted entries"
          description="These do not count in the balance. If one was deleted by mistake, add it again with the same date."
          actions={<Link to="/reports/fund-ledger" className="btn btn-outline">Cash book</Link>}
        />
        {isLoading && <LoadingSpinner centered />}
        {isError && <LoadFailed what="the deleted entries" onRetry={() => void refetch()} />}
        {data && (
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead>
                <tr>
                  <th className="text-left">Date</th>
                  <th className="text-left">Details</th>
                  <th className="text-right">Amount</th>
                  <th className="text-left">Deleted</th>
                </tr>
              </thead>
              <tbody>
                {data.map((e, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap">{formatDate(e.date)}</td>
                    <td>
                      {[e.flatNo && `Flat ${e.flatNo}`, e.categoryName ?? incomeTypeLabels[e.category] ?? 'Maintenance'].filter(Boolean).join(', ')}
                      {e.notes && <span className="block text-sm text-slate-600 dark:text-slate-400">{e.notes}</span>}
                    </td>
                    <td className="whitespace-nowrap text-right tabular-nums">{e.direction === 'in' ? '+' : '−'}{formatCurrency(e.amount)}</td>
                    <td>
                      {formatDate(e.deletedAt)}
                      {e.deletedByName && <span className="block text-sm text-slate-600 dark:text-slate-400">by {e.deletedByName}</span>}
                    </td>
                  </tr>
                ))}
                {data.length === 0 && <tr><td colSpan={4} className="py-10 text-center">Nothing was deleted.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
