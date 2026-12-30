import { Clock, IndianRupee } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import type { FlatLedgerBillDto } from '../api/flatsApi';
import { maintenanceApi } from '../api/maintenanceApi';
import CorrectBillModal from '../components/CorrectBillModal';
import DashboardLayout from '../components/layout/DashboardLayout';
import ReceiptPanel from '../components/maintenance/ReceiptPanel';
import Button from '../components/ui/Button';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import PageHeader from '../components/ui/PageHeader';
import { useToast } from '../components/ui/Toast';
import Totals from '../components/ui/Totals';
import { useAuth } from '../contexts/AuthProvider';
import { useDeleteMaintenancePayment } from '../hooks/useBilling';
import { useFlatLedger } from '../hooks/useFlats';
import { formatCurrency, formatDate, formatPeriodLabel } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';

/** One flat's bills and payments. */
export default function MaintenanceLedger() {
  const { publicId = '' } = useParams<{ publicId: string }>();
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const { showToast } = useToast();
  const [correcting, setCorrecting] = useState<FlatLedgerBillDto | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const deletePayment = useDeleteMaintenancePayment();

  const { data: ledger, isLoading, isError, refetch } = useFlatLedger(publicId);
  const { data: rows = [] } = useQuery({
    queryKey: ['maintenance-payments', 'flat', publicId],
    queryFn: () => maintenanceApi.getByFlat(publicId),
    staleTime: 0,
  });

  // One payment can clear several bills; the server sends a row for each. Show it once.
  const receipts = new Map<string, { date: string; mode: string; amount: number }>();
  for (const row of rows) {
    if (row.isReversed || row.reversedAt || (row.category && row.category !== 'maintenance')) continue;
    const id = row.receiptId ?? row.publicId;
    const amount = (receipts.get(id)?.amount ?? 0) + row.amount;
    receipts.set(id, { date: row.paymentDate, mode: row.paymentModeName, amount });
  }
  const payments = [...receipts.entries()].sort(([, a], [, b]) => b.date.localeCompare(a.date));
  const bills = [...(ledger?.bills ?? [])].sort((a, b) => b.period.localeCompare(a.period));

  const undo = async (id: string) => {
    await deletePayment.mutateAsync(id);
    setReceiptId(null);
    showToast('Payment undone', 'success');
  };

  return (
    <DashboardLayout title="Flat">
      <div className="space-y-6">
        <div>
          <Link to="/flats" className="text-sm font-medium text-primary hover:underline">Flats</Link>
          <PageHeader
            className="mb-0 mt-1"
            title={ledger?.flatNo ? `Flat ${ledger.flatNo}` : 'Flat'}
            description={ledger?.ownerName}
            actions={isAdmin && ledger?.flatNo && <Link to={`/maintenance?flat=${encodeURIComponent(ledger.flatNo)}`} className="btn btn-primary">Add payment</Link>}
          />
        </div>

        {isLoading && <LoadingSpinner centered />}
        {isError && (
          <div role="alert" className="card flex items-center justify-between">
            <p>Could not load this flat.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </div>
        )}

        {ledger && (
          <>
            <Totals items={[
              { label: 'Pending dues', icon: Clock, value: formatCurrency(ledger.totalOutstanding), tone: ledger.totalOutstanding > 0 ? 'due' : undefined },
              ...(ledger.totalAdvance > 0 ? [{ label: 'Advance', icon: IndianRupee, note: 'Used for the next bills', value: formatCurrency(ledger.totalAdvance) }] : []),
            ]} />

            <div className="grid items-start gap-6 xl:grid-cols-2">
              <section className="card overflow-x-auto p-0">
                <h2 className="px-5 py-4 text-base font-semibold">Bills</h2>
                <table className="table border-t border-slate-200 dark:border-slate-800">
                  <thead><tr><th className="text-left">Month</th><th className="text-right">Bill</th><th className="text-right">Paid</th><th className="text-right">Pending</th>{isAdmin && <th><span className="sr-only">Action</span></th>}</tr></thead>
                  <tbody>
                    {ledger.openingBalances.filter((o) => o.remainingAmount > 0).map((o) => (
                      <tr key={o.adjustmentPublicId}>
                        <td colSpan={3}>Old dues from before FlatLedger</td>
                        <td className="text-right font-semibold tabular-nums text-red-700 dark:text-red-400">{formatCurrency(o.remainingAmount)}</td>
                        {isAdmin && <td />}
                      </tr>
                    ))}
                    {bills.map((bill) => (
                      <tr key={bill.billPublicId ?? bill.period}>
                        <td className="whitespace-nowrap font-semibold">{formatPeriodLabel(bill.period)}</td>
                        <td className="text-right tabular-nums">{bill.amount === 0 ? 'Cancelled' : formatCurrency(bill.amount)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(bill.paidAmount)}</td>
                        <td className={`text-right font-semibold tabular-nums ${bill.balanceAmount > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{bill.balanceAmount > 0 ? formatCurrency(bill.balanceAmount) : '—'}</td>
                        {isAdmin && <td className="text-right">{bill.billPublicId && <Button variant="ghost" size="sm" onClick={() => setCorrecting(bill)}>Correct</Button>}</td>}
                      </tr>
                    ))}
                    {bills.length === 0 && <tr><td colSpan={5} className="py-10 text-center">No bills yet.</td></tr>}
                  </tbody>
                </table>
              </section>

              <section className="card overflow-x-auto p-0">
                <h2 className="px-5 py-4 text-base font-semibold">Payments</h2>
                <table className="table border-t border-slate-200 dark:border-slate-800">
                  <thead><tr><th className="text-left">Date</th><th className="text-left">Paid by</th><th className="text-right">Amount</th><th><span className="sr-only">Action</span></th></tr></thead>
                  <tbody>
                    {payments.map(([id, p]) => (
                      <tr key={id}>
                        <td className="whitespace-nowrap">{formatDate(p.date)}</td>
                        <td>{p.mode}</td>
                        <td className="text-right font-semibold tabular-nums">{formatCurrency(p.amount)}</td>
                        <td className="text-right"><Button variant="ghost" size="sm" onClick={() => setReceiptId(id)}>Receipt</Button></td>
                      </tr>
                    ))}
                    {payments.length === 0 && <tr><td colSpan={4} className="py-10 text-center">No payments yet.</td></tr>}
                  </tbody>
                </table>
              </section>
            </div>
          </>
        )}
      </div>
      {correcting && <CorrectBillModal bill={correcting} onClose={() => setCorrecting(null)} />}
      {receiptId && <ReceiptPanel receiptId={receiptId} onUndo={isAdmin ? undo : undefined} onClose={() => setReceiptId(null)} />}
    </DashboardLayout>
  );
}
