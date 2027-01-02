import { Building2, CheckCheck, Clock, Download, IndianRupee, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { MaintenancePaymentDto, MonthFlat } from '../api/maintenanceApi';
import DashboardLayout from '../components/layout/DashboardLayout';
import { PlanButton, PlanLink } from '../components/ui/PlanButton';
import PaymentPanel, { type SavedPayment } from '../components/maintenance/PaymentPanel';
import ManyPaymentsPanel, { type SavedMany } from '../components/maintenance/ManyPaymentsPanel';
import ReceiptPanel, { shareReceipt } from '../components/maintenance/ReceiptPanel';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import FilterTabs from '../components/ui/FilterTabs';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import MonthSwitcher from '../components/ui/MonthSwitcher';
import PageHeader from '../components/ui/PageHeader';
import PersonCell from '../components/ui/PersonCell';
import SearchBox from '../components/ui/SearchBox';
import { useToast } from '../components/ui/Toast';
import Totals from '../components/ui/Totals';
import { useAuth } from '../contexts/AuthProvider';
import { useDeleteMaintenancePayment, useMaintenanceMonth, useMaintenancePayments, useUndoManyPayments } from '../hooks/useBilling';
import { useBillingStatus, useGenerateBilling } from '../hooks/useBillingStatus';
import { useOpenFromLink } from '../hooks/useOpenFromLink';
import { useOwnSociety } from '../hooks/useSocieties';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { exportCsv } from '../lib/exportCsv';
import { getCurrentYearMonth } from '../lib/periodFilters';
import { cn, formatCurrency, formatDate, formatPeriodLabel, shiftMonth } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';

type Tab = 'all' | MonthFlat['status'] | 'received';

const STATUS = {
  paid: { label: 'Paid', variant: 'success' },
  partPaid: { label: 'Partly paid', variant: 'warning' },
  due: { label: 'Unpaid', variant: 'error' },
} as const;

/** One line per flat: who has paid this month and who has not. */
export default function Maintenance() {
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const { showToast } = useToast();
  const { minDate, minMonth, maxMonth } = useSocietyPeriodBounds();
  const setupPending = Boolean(useOwnSociety().data?.canChangeStartDate);

  const [tab, setTab] = useState<Tab>('all');
  const [params] = useSearchParams();
  const [period, setPeriod] = useState(params.get('month') ?? getCurrentYearMonth()); // the month the link came from
  const [search, setSearch] = useState(params.get('flat') ?? '');
  const [payFor, setPayFor] = useState<string | null>(null); // flat id, '' = choose in the panel
  const [payMany, setPayMany] = useState(false);
  const [receiptOf, setReceiptOf] = useState<{ receiptId: string; flatPublicId?: string } | null>(null);
  const [saved, setSaved] = useState<SavedPayment | null>(null);
  const [savedMany, setSavedMany] = useState<SavedMany | null>(null);

  const { data: month, isLoading, isError, refetch } = useMaintenanceMonth(period);
  const { data: billing } = useBillingStatus(period);
  const makeBills = useGenerateBilling();
  const deletePayment = useDeleteMaintenancePayment();
  const undoPayments = useUndoManyPayments();

  const flats = useMemo(() => {
    const list = [...(month?.flats ?? [])];
    // Unpaid first, then in flat order.
    return list.sort((a, b) => Number(a.status === 'paid') - Number(b.status === 'paid') || a.flatNo.localeCompare(b.flatNo, undefined, { numeric: true }));
  }, [month]);

  useOpenFromLink(isAdmin && flats.length > 0, () => setPayFor(flats.find((f) => f.flatNo === params.get('flat'))?.flatPublicId ?? ''));

  const paidCount = flats.filter((f) => f.status === 'paid').length;
  const pendingDues = flats.reduce((sum, f) => sum + Math.max(0, f.toPay), 0);
  const query = search.trim().toLowerCase();
  const shown = flats.filter((f) =>
    (tab === 'all' || tab === f.status)
    && (!query || `${f.flatNo} ${f.ownerName ?? ''} ${f.tenantName ?? ''} ${f.contactMobile ?? ''}`.toLowerCase().includes(query)));

  // One payment can clear several bills; the server sends a row for each. Show it once.
  const { data: paymentRows = [] } = useMaintenancePayments(period, 1, 1000);
  const payments = useMemo(() => {
    const byReceipt = new Map<string, MaintenancePaymentDto>();
    for (const row of paymentRows) {
      if (row.category && row.category !== 'maintenance') continue;
      const id = row.receiptId ?? row.publicId;
      const first = byReceipt.get(id);
      byReceipt.set(id, first ? { ...first, amount: first.amount + row.amount } : row);
    }
    return [...byReceipt.values()].sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [paymentRows]);
  const shownPayments = payments.filter((p) => !query || `${p.flatNumber} ${p.paymentModeName} ${p.referenceNumber ?? ''}`.toLowerCase().includes(query));

  const download = () => exportCsv(
    flats.map((f) => ({ Flat: f.flatNo, Name: f.tenantName || f.ownerName, Phone: f.tenantName ? f.tenantMobile : f.contactMobile, Bill: f.billed, Paid: f.paid, 'Pending dues': Math.max(0, f.toPay), Status: STATUS[f.status].label })),
    ['Flat', 'Name', 'Phone', 'Bill', 'Paid', 'Pending dues', 'Status'],
    `maintenance-${period}.csv`,
  );

  const closeSaved = () => { setSaved(null); setSavedMany(null); };

  const undoMany = async (receiptIds: string[]) => {
    await undoPayments.mutateAsync(receiptIds);
    closeSaved();
    showToast(receiptIds.length === 1 ? 'Payment undone' : 'Payments undone', 'success');
  };

  const undo = async (receiptId: string) => {
    await deletePayment.mutateAsync(receiptId);
    closeSaved();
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

  // Started after the 1st: that month has no bills.
  const startsMidMonth = period === minMonth && !minDate?.endsWith('-01');

  return (
    <DashboardLayout title="Maintenance">
      <div className="space-y-6 pb-20">
        <PageHeader
          title="Maintenance"
          description="Monthly bills and payments of every flat"
          beside={<MonthSwitcher month={period} min={minMonth} max={maxMonth} onChange={(m) => { setPeriod(m); closeSaved(); }} />}
          actions={(
            <>
              <Button variant="outline" onClick={download} disabled={flats.length === 0}><Download className="h-4 w-4" />Download</Button>
              {isAdmin && <PlanButton variant="outline" onClick={() => setPayMany(true)} disabled={pendingDues === 0}><CheckCheck className="h-4 w-4" />Add many payments</PlanButton>}
              {isAdmin && <PlanButton onClick={() => setPayFor('')} disabled={flats.length === 0}><Plus className="h-4 w-4" />Add payment</PlanButton>}
            </>
          )}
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
                { label: 'Flats paid', value: `${paidCount} of ${flats.length}`, icon: Building2, note: month.billed === 0 && pendingDues === 0 ? 'No dues in this month' : paidCount === flats.length ? 'Everyone has paid' : `${flats.length - paidCount} still pending` },
              ]}
            />

            {billing?.currentMonth === period && !billing.isGenerated && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
                <p className="text-[15px] text-amber-900 dark:text-amber-200">
                  {setupPending ? 'Finish the opening balance first. The bills are made after that.'
                    : startsMidMonth ? `Your accounts start from ${formatDate(minDate!)}, so the first bills are for ${formatPeriodLabel(shiftMonth(period, 1))}.`
                      : `Bills for ${formatPeriodLabel(period)} are not made yet.`}
                </p>
                {isAdmin && setupPending && <PlanLink to="/setup" className="btn btn-outline btn-sm">Continue setup</PlanLink>}
                {isAdmin && !setupPending && !startsMidMonth && <PlanButton variant="outline" size="sm" isLoading={makeBills.isPending} onClick={makeMonthBills}>Make bills</PlanButton>}
              </div>
            )}

            <div className="card overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <FilterTabs
                  label="Show"
                  value={tab}
                  onChange={setTab}
                  tabs={[
                    { key: 'all', label: 'All flats', count: flats.length },
                    { key: 'due', label: 'Unpaid', count: flats.filter((f) => f.status === 'due').length },
                    { key: 'partPaid', label: 'Partly paid', count: flats.filter((f) => f.status === 'partPaid').length },
                    { key: 'paid', label: 'Paid', count: paidCount },
                    { key: 'received', label: 'Payments received', count: payments.length },
                  ]}
                />
                <SearchBox placeholder="Search flat or name" value={search} onChange={setSearch} />
              </div>

              <div className="overflow-x-auto">
                {tab === 'received' ? (
                  <table className="table">
                    <thead>
                      <tr>
                        <th className="text-left">Date</th>
                        <th className="text-left">Flat</th>
                        <th className="hidden sm:table-cell text-left">Paid by</th>
                        <th className="hidden sm:table-cell text-left">Reference</th>
                        <th className="hidden sm:table-cell text-left">Added by</th>
                        <th className="text-right">Amount</th>
                        <th><span className="sr-only">Action</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {shownPayments.map((p) => (
                        <tr key={p.receiptId ?? p.publicId}>
                          <td className="whitespace-nowrap">{formatDate(p.paymentDate)}</td>
                          <td className="font-semibold">{p.flatNumber}</td>
                          <td className="hidden sm:table-cell">{p.paymentModeName || '—'}</td>
                          <td className="hidden sm:table-cell">{p.referenceNumber || '—'}</td>
                          <td className="hidden sm:table-cell">{p.recordedByName || '—'}</td>
                          <td className="text-right font-semibold tabular-nums">{formatCurrency(p.amount)}</td>
                          <td className="text-right">{p.receiptId && <Button variant="ghost" size="sm" onClick={() => setReceiptOf({ receiptId: p.receiptId!, flatPublicId: p.flatPublicId })}>Receipt</Button>}</td>
                        </tr>
                      ))}
                      {shownPayments.length === 0 && <tr><td colSpan={7} className="py-10 text-center">{query ? 'No payment matches your search.' : `No payments received in ${formatPeriodLabel(period)}.`}</td></tr>}
                    </tbody>
                  </table>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th className="text-left">Flat</th>
                        <th className="text-left">Name</th>
                        <th className="hidden sm:table-cell text-left">Status</th>
                        <th className="hidden sm:table-cell text-right">Bill</th>
                        <th className="hidden sm:table-cell text-right">Paid</th>
                        <th className="text-right">Pending dues</th>
                        <th><span className="sr-only">Action</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((f) => (
                        <tr key={f.flatPublicId} className={saved?.flatNo === f.flatNo ? 'row-new' : undefined}>
                          <td><Link to={`/flats/${f.flatPublicId}/ledger`} className="font-semibold text-primary hover:underline" title="All bills and payments">{f.flatNo}</Link></td>
                          <td>
                            <PersonCell name={f.tenantName || f.ownerName} note={f.tenantName ? 'Tenant' : 'Owner'} />
                            <span className="mt-1 block sm:hidden"><Badge variant={STATUS[f.status].variant}>{STATUS[f.status].label}</Badge></span>
                          </td>
                          <td className="hidden sm:table-cell">
                            <Badge variant={STATUS[f.status].variant}>{STATUS[f.status].label}</Badge>
                            {f.lastPaidOn && f.status !== 'due' && <span className="mt-1 block text-sm text-slate-600 dark:text-slate-400">Last paid {formatDate(f.lastPaidOn)}</span>}
                          </td>
                          <td className="hidden sm:table-cell text-right tabular-nums">{formatCurrency(f.billed)}</td>
                          <td className="hidden sm:table-cell text-right tabular-nums">{formatCurrency(f.paid)}</td>
                          <td className="text-right tabular-nums">
                            <span className={cn('font-semibold', f.toPay > 0 && 'text-red-700 dark:text-red-400')}>{f.toPay > 0 ? formatCurrency(f.toPay) : '—'}</span>
                            {f.toPay > 0 && f.oldDues > 0 && <span className="block text-sm text-slate-600 dark:text-slate-400">{formatCurrency(f.oldDues)} old dues</span>}
                            {f.toPay < 0 && <span className="block text-sm text-emerald-800 dark:text-emerald-400">{formatCurrency(-f.toPay)} advance</span>}
                          </td>
                          <td className="text-right">
                            <span className="inline-flex flex-col-reverse items-end gap-1 sm:flex-row sm:justify-end">
                              {f.lastReceiptId && <Button variant="ghost" size="sm" onClick={() => setReceiptOf({ receiptId: f.lastReceiptId!, flatPublicId: f.flatPublicId })}>Receipt</Button>}
                              {f.toPay > 0 && isAdmin && <PlanButton variant="outline" size="sm" onClick={() => setPayFor(f.flatPublicId)}>Add payment</PlanButton>}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {shown.length === 0 && <tr><td colSpan={7} className="py-10 text-center">{query ? 'No flat matches your search.' : 'No flats here.'}</td></tr>}
                    </tbody>
                  </table>
                )}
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
          onSaved={(payment) => { setPayFor(null); closeSaved(); setSaved(payment); }}
        />
      )}
      {payMany && <ManyPaymentsPanel flats={[...flats].sort((a, b) => a.flatNo.localeCompare(b.flatNo, undefined, { numeric: true }))} minDate={minDate} onClose={() => setPayMany(false)} onSaved={(payments) => { setPayMany(false); closeSaved(); setSavedMany(payments); }} />}
      {receiptOf && (
        <ReceiptPanel receiptId={receiptOf.receiptId} flatPublicId={receiptOf.flatPublicId} onUndo={isAdmin ? undo : undefined} onClose={() => setReceiptOf(null)} />
      )}

      {(saved || savedMany) && (
        <div role="status" className="fixed bottom-6 left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl bg-emerald-950 py-2.5 pl-5 pr-2.5 text-[15px] text-white shadow-xl lg:left-[calc(50%+8rem)]">
          <span className="mr-3 font-medium">
            {savedMany ? `${savedMany.receiptIds.length} ${savedMany.receiptIds.length === 1 ? 'payment' : 'payments'} saved, ${formatCurrency(savedMany.amount)}` : saved && `${formatCurrency(saved.amount)} saved for Flat ${saved.flatNo}`}
          </span>
          {savedMany && <button type="button" className="rounded-lg px-3 py-1.5 font-medium hover:bg-white/10" disabled={undoPayments.isPending} onClick={() => tryAction(() => undoMany(savedMany.receiptIds))}>Undo</button>}
          {saved?.receiptId && (
            <>
              <button type="button" className="rounded-lg bg-white px-3 py-1.5 font-medium text-emerald-950" onClick={() => tryAction(() => shareReceipt(saved.receiptId!))}>Share receipt</button>
              <button type="button" className="rounded-lg px-3 py-1.5 font-medium hover:bg-white/10" disabled={deletePayment.isPending} onClick={() => tryAction(() => undo(saved.receiptId!))}>Undo</button>
            </>
          )}
          <button type="button" className="rounded-lg px-3 py-1.5 text-emerald-200 hover:bg-white/10" onClick={closeSaved}>Close</button>
        </div>
      )}
    </DashboardLayout>
  );
}
