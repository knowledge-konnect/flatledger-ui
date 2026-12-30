import { Building2, Clock, IndianRupee, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { MonthFlat } from '../api/maintenanceApi';
import DashboardLayout from '../components/layout/DashboardLayout';
import PaymentPanel, { type SavedPayment } from '../components/maintenance/PaymentPanel';
import ReceiptPanel, { shareReceipt } from '../components/maintenance/ReceiptPanel';
import Button from '../components/ui/Button';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import MonthSwitcher from '../components/ui/MonthSwitcher';
import PageHeader from '../components/ui/PageHeader';
import { useToast } from '../components/ui/Toast';
import Totals from '../components/ui/Totals';
import { useAuth } from '../contexts/AuthProvider';
import { useDeleteMaintenancePayment, useMaintenanceMonth } from '../hooks/useBilling';
import { useBillingStatus, useGenerateBilling } from '../hooks/useBillingStatus';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { getCurrentYearMonth } from '../lib/periodFilters';
import { cn, formatCurrency, formatDate, formatPeriodLabel } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';

type Tab = 'all' | 'toPay' | 'paid';

/** One line per flat: who has paid this month and who has not. */
export default function Maintenance() {
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const { showToast } = useToast();
  const { minDate, minMonth, maxMonth } = useSocietyPeriodBounds();

  const [period, setPeriod] = useState(getCurrentYearMonth);
  const [tab, setTab] = useState<Tab>('all');
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('flat') ?? '');
  const [payFor, setPayFor] = useState<string | null>(null); // flat id, '' = choose in the panel
  const [receiptOf, setReceiptOf] = useState<MonthFlat | null>(null);
  const [saved, setSaved] = useState<SavedPayment | null>(null);

  const { data: month, isLoading, isError, refetch } = useMaintenanceMonth(period);
  const { data: billing } = useBillingStatus(period);
  const makeBills = useGenerateBilling();
  const deletePayment = useDeleteMaintenancePayment();

  const flats = useMemo(() => {
    const list = [...(month?.flats ?? [])];
    // Unpaid first, then in flat order.
    return list.sort((a, b) => Number(a.status === 'paid') - Number(b.status === 'paid') || a.flatNo.localeCompare(b.flatNo, undefined, { numeric: true }));
  }, [month]);

  const paidCount = flats.filter((f) => f.status === 'paid').length;
  const pendingDues = flats.reduce((sum, f) => sum + Math.max(0, f.toPay), 0);
  const query = search.trim().toLowerCase();
  const shown = flats.filter((f) =>
    (tab === 'all' || (tab === 'paid') === (f.status === 'paid'))
    && (!query || `${f.flatNo} ${f.ownerName ?? ''} ${f.tenantName ?? ''} ${f.contactMobile ?? ''}`.toLowerCase().includes(query)));

  const undo = async (receiptId: string) => {
    await deletePayment.mutateAsync(receiptId);
    setSaved(null);
    setReceiptOf(null);
    showToast('Payment undone', 'success');
  };

  const tryAction = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'That did not work. Try again.', 'error');
    }
  };

  const makeMonthBills = () => tryAction(async () => {
    const result = await makeBills.mutateAsync({ period });
    if (result?.warnings?.length) showToast(result.warnings[0], 'warning');
    else showToast(`Bills made for ${formatPeriodLabel(period)}`, 'success');
  });

  return (
    <DashboardLayout title="Maintenance">
      <div className="space-y-6 pb-20">
        <PageHeader
          title="Maintenance"
          description="Monthly bills and payments of every flat"
          beside={<MonthSwitcher month={period} min={minMonth} max={maxMonth} onChange={(m) => { setPeriod(m); setSaved(null); }} />}
          actions={isAdmin && <Button onClick={() => setPayFor('')} disabled={flats.length === 0}>Add payment</Button>}
        />

        {isLoading && <LoadingSpinner centered />}
        {isError && (
          <div role="alert" className="card flex items-center justify-between">
            <p>Could not load this month.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </div>
        )}

        {month && flats.length === 0 && (
          <div className="card text-center">
            <p className="font-medium text-slate-900 dark:text-white">No flats yet</p>
            <p className="mt-1 text-[15px]">Add your flats first. Then everyone's payments show here.</p>
            {isAdmin && <Link to="/flats" className="btn btn-primary mt-4">Go to Flats</Link>}
          </div>
        )}

        {month && flats.length > 0 && (
          <>
            <Totals
              items={[
                { label: 'Pending dues', value: formatCurrency(pendingDues), icon: Clock, note: 'Old dues included', tone: pendingDues > 0 ? 'due' : undefined },
                { label: 'Collected', value: formatCurrency(month.received), icon: IndianRupee, note: `of ${formatCurrency(month.billed)} billed for ${formatPeriodLabel(period)}`, progress: month.billed > 0 ? (month.received / month.billed) * 100 : 0 },
                { label: 'Flats paid', value: `${paidCount} of ${flats.length}`, icon: Building2, note: paidCount === flats.length ? 'Everyone has paid' : `${flats.length - paidCount} still pending` },
              ]}
            />

            {billing?.currentMonth === period && !billing.isGenerated && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
                <p className="text-[15px] text-amber-900 dark:text-amber-200">Bills for {formatPeriodLabel(period)} are not made yet.</p>
                {isAdmin && <Button variant="outline" size="sm" isLoading={makeBills.isPending} onClick={makeMonthBills}>Make bills</Button>}
              </div>
            )}

            <div className="card overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div className="flex gap-1" role="group" aria-label="Show">
                  {([['all', `All ${flats.length}`], ['toPay', `Pending ${flats.length - paidCount}`], ['paid', `Paid ${paidCount}`]] as [Tab, string][]).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={tab === key}
                      onClick={() => setTab(key)}
                      className={cn('rounded-lg px-3 py-1.5 text-[15px] font-medium', tab === key ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input className="input h-10 pl-9" type="search" aria-label="Search flat or name" placeholder="Search flat or name" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-28 text-left">Flat</th>
                      <th className="text-left">Name</th>
                      <th className="text-left">Status</th>
                      <th className="w-36 text-right">Pending dues</th>
                      <th className="w-44"><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((f) => (
                      <tr key={f.flatPublicId} className={saved?.flatNo === f.flatNo ? 'row-new' : undefined}>
                        <td><Link to={`/flats/${f.flatPublicId}/ledger`} className="font-semibold text-slate-900 hover:underline dark:text-white" title="All bills and payments">{f.flatNo}</Link></td>
                        <td>{f.tenantName ? `${f.tenantName} (tenant)` : f.ownerName || '—'}</td>
                        <td><Status flat={f} /></td>
                        <td className={cn('text-right font-semibold tabular-nums', f.toPay > 0 && 'text-red-700 dark:text-red-400')}>{f.toPay > 0 ? formatCurrency(f.toPay) : '—'}</td>
                        <td className="text-right">
                          <span className="inline-flex justify-end gap-1">
                            {f.lastReceiptId && <Button variant="ghost" size="sm" onClick={() => setReceiptOf(f)}>Receipt</Button>}
                            {f.toPay > 0 && isAdmin && <Button variant="outline" size="sm" onClick={() => setPayFor(f.flatPublicId)}>Add payment</Button>}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {shown.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-slate-600">{query ? 'No flat matches your search.' : tab === 'toPay' ? 'Everyone has paid.' : 'Nobody has paid yet.'}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {payFor !== null && (
        <PaymentPanel
          flats={[...flats].sort((a, b) => a.flatNo.localeCompare(b.flatNo, undefined, { numeric: true }))}
          flatPublicId={payFor}
          period={period}
          minDate={minDate}
          onClose={() => setPayFor(null)}
          onSaved={(payment) => { setPayFor(null); setSaved(payment); }}
        />
      )}
      {receiptOf?.lastReceiptId && (
        <ReceiptPanel receiptId={receiptOf.lastReceiptId} flatPublicId={receiptOf.flatPublicId} onUndo={isAdmin ? undo : undefined} onClose={() => setReceiptOf(null)} />
      )}

      {saved && (
        <div role="status" className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-emerald-950 py-2.5 pl-5 pr-2.5 text-[15px] text-white shadow-xl lg:left-[calc(50%+8rem)]">
          <span className="mr-3 font-medium">{formatCurrency(saved.amount)} saved for Flat {saved.flatNo}</span>
          {saved.receiptId && (
            <>
              <button type="button" className="rounded-lg bg-white px-3 py-1.5 font-medium text-emerald-950" onClick={() => tryAction(() => shareReceipt(saved.receiptId!))}>Share receipt</button>
              <button type="button" className="rounded-lg px-3 py-1.5 font-medium hover:bg-white/10" disabled={deletePayment.isPending} onClick={() => tryAction(() => undo(saved.receiptId!))}>Undo</button>
            </>
          )}
          <button type="button" className="rounded-lg px-3 py-1.5 text-emerald-200 hover:bg-white/10" onClick={() => setSaved(null)}>Close</button>
        </div>
      )}
    </DashboardLayout>
  );
}

function Status({ flat }: { flat: MonthFlat }) {
  if (flat.status === 'paid') {
    return <span className="text-emerald-800 dark:text-emerald-400">{flat.toPay < 0 ? `Paid, ${formatCurrency(-flat.toPay)} advance` : flat.lastPaidOn ? `Paid on ${formatDate(flat.lastPaidOn)}` : 'Nothing to pay'}</span>;
  }
  const old = flat.oldDues > 0 ? `, ${formatCurrency(flat.oldDues)} is old dues` : '';
  return flat.status === 'partPaid'
    ? <span className="text-amber-800 dark:text-amber-300">Partly paid, {formatCurrency(flat.paid)} received{old}</span>
    : <span>Unpaid{old}</span>;
}
