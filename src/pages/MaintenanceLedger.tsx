import { Clock, IndianRupee, ReceiptText, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import type { FlatLedgerBillDto } from '../api/flatsApi';
import { maintenanceApi } from '../api/maintenanceApi';
import CorrectBillModal from '../components/CorrectBillModal';
import DashboardLayout from '../components/layout/DashboardLayout';
import { PlanButton, PlanLink } from '../components/ui/PlanButton';
import ReceiptPanel from '../components/maintenance/ReceiptPanel';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import PageHeader from '../components/ui/PageHeader';
import Section from '../components/ui/Section';
import { useToast } from '../components/ui/Toast';
import Totals from '../components/ui/Totals';
import { useAuth } from '../contexts/AuthProvider';
import { useDeleteMaintenancePayment } from '../hooks/useBilling';
import { useFlatLedger, useFlats } from '../hooks/useFlats';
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

  const { data: flats = [] } = useFlats();
  const flat = flats.find((f) => f.publicId === publicId);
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
            actions={isAdmin && ledger?.flatNo && <PlanLink to={`/maintenance?add=1&flat=${encodeURIComponent(ledger.flatNo)}`} className="btn btn-primary">Add payment</PlanLink>}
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
              { label: 'Pending dues', icon: Clock, value: formatCurrency(ledger.totalOutstanding), note: ledger.totalOutstanding > 0 ? 'Old dues included' : 'Everything is paid', tone: ledger.totalOutstanding > 0 ? 'due' : undefined },
              { label: 'Advance', icon: Wallet, note: 'Used for the next bills', value: formatCurrency(ledger.totalAdvance) },
              { label: 'Total billed', icon: ReceiptText, note: `${bills.length} ${bills.length === 1 ? 'bill' : 'bills'} so far`, value: formatCurrency(bills.reduce((s, b) => s + b.amount, 0)) },
              { label: 'Total paid', icon: IndianRupee, note: `${payments.length} ${payments.length === 1 ? 'payment' : 'payments'} so far`, value: formatCurrency(payments.reduce((s, [, p]) => s + p.amount, 0)) },
            ]} />

            {flat && (
              <Section title="Flat details" link={isAdmin ? { to: '/flats', label: 'Edit in Flats' } : undefined}>
                <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Detail label="Owner" value={flat.ownerName} note={flat.contactMobile} />
                  <Detail label="Tenant" value={flat.tenantName} note={flat.tenantMobile} />
                  <Detail label="Occupied by" value={flat.statusName} />
                  <Detail label="Monthly maintenance" value={formatCurrency(flat.maintenanceAmount)} />
                </dl>
              </Section>
            )}

            <div className="grid items-start gap-6 xl:grid-cols-2">
              <section className="card overflow-x-auto p-0">
                <h2 className="px-5 py-4 text-base font-semibold">Bills</h2>
                <table className="table border-t border-slate-200 dark:border-slate-800">
                  <thead><tr><th className="text-left">Month</th><th className="text-right">Bill</th><th className="text-right">Paid</th><th className="text-right">Pending</th><th className="text-left">Status</th>{isAdmin && <th><span className="sr-only">Action</span></th>}</tr></thead>
                  <tbody>
                    {ledger.openingBalances.filter((o) => o.remainingAmount > 0).map((o) => (
                      <tr key={o.adjustmentPublicId}>
                        <td colSpan={3}>Old dues from before FlatLedger</td>
                        <td className="text-right font-semibold tabular-nums text-red-700 dark:text-red-400">{formatCurrency(o.remainingAmount)}</td>
                        <td><Badge variant="error">Unpaid</Badge></td>
                        {isAdmin && <td />}
                      </tr>
                    ))}
                    {bills.map((bill) => (
                      <tr key={bill.billPublicId ?? bill.period}>
                        <td className="whitespace-nowrap font-semibold">{formatPeriodLabel(bill.period)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(bill.amount)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(bill.paidAmount)}</td>
                        <td className={`text-right font-semibold tabular-nums ${bill.balanceAmount > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{bill.balanceAmount > 0 ? formatCurrency(bill.balanceAmount) : '—'}</td>
                        <td><BillStatus bill={bill} /></td>
                        {isAdmin && <td className="text-right">{bill.billPublicId && <PlanButton variant="ghost" size="sm" onClick={() => setCorrecting(bill)}>Correct</PlanButton>}</td>}
                      </tr>
                    ))}
                    {bills.length === 0 && <tr><td colSpan={6} className="py-10 text-center">No bills yet.</td></tr>}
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

function BillStatus({ bill }: { bill: FlatLedgerBillDto }) {
  if (bill.amount === 0) return <Badge variant="neutral">Cancelled</Badge>;
  if (bill.balanceAmount <= 0) return <Badge variant="success">Paid</Badge>;
  return bill.paidAmount > 0 ? <Badge variant="warning">Partly paid</Badge> : <Badge variant="error">Unpaid</Badge>;
}

function Detail({ label, value, note }: { label: string; value?: string | null; note?: string | null }) {
  return (
    <div>
      <dt className="text-sm text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-medium text-slate-900 dark:text-white">{value || '—'}</dd>
      {note && <dd className="text-sm text-slate-600 dark:text-slate-400">{note}</dd>}
    </div>
  );
}
