import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { maintenanceApi, type PaymentReceipt } from '../../api/maintenanceApi';
import { formatCurrency, formatDate, formatPeriodLabel, pastMonthWarning } from '../../lib/utils';
import Button from '../ui/Button';
import { PlanButton } from '../ui/PlanButton';
import LoadingSpinner from '../ui/LoadingSpinner';
import SidePanel from '../ui/SidePanel';

/** Opens WhatsApp with the receipt typed in. Nothing is sent until the user presses send there. */
export async function shareReceipt(receiptId: string) {
  // Opened before the request, or the browser blocks it as a pop-up.
  const tab = window.open('', '_blank');
  try {
    const receipt = await maintenanceApi.getReceipt(receiptId);
    const mobile = (receipt.contactMobile ?? '').replace(/\D/g, '').slice(-10);
    const url = `https://wa.me/${mobile.length === 10 ? `91${mobile}` : ''}?text=${encodeURIComponent(receiptText(receipt))}`;
    if (tab) tab.location.href = url;
    else window.location.href = url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}

function paidFor(r: PaymentReceipt) {
  return [
    ...(r.oldDues > 0 ? [{ label: 'Old dues', amount: r.oldDues }] : []),
    ...r.bills.map((b) => ({ label: formatPeriodLabel(b.period), amount: b.amount })),
    ...(r.advance > 0 ? [{ label: 'Advance', amount: r.advance }] : []),
  ];
}

function receiptText(r: PaymentReceipt) {
  return [
    r.societyName ?? '',
    `Received ${formatCurrency(r.amount)} for Flat ${r.flatNo} on ${formatDate(r.paymentDate)} by ${r.paymentModeName}.`,
    ...paidFor(r).map((p) => `${p.label}: ${formatCurrency(p.amount)}`),
    (r.stillToPay ?? 0) > 0 ? `Pending dues: ${formatCurrency(r.stillToPay)}` : 'No pending dues. Thank you.',
  ].join('\n');
}

interface Props {
  receiptId: string;
  /** Adds a link to the flat's own page. */
  flatPublicId?: string;
  /** Left out for members who can only view. */
  onUndo?: (receiptId: string) => Promise<void>;
  onClose: () => void;
}

export default function ReceiptPanel({ receiptId, flatPublicId, onUndo, onClose }: Props) {
  const { data: r, isError } = useQuery({ queryKey: ['receipt', receiptId], queryFn: () => maintenanceApi.getReceipt(receiptId), staleTime: 0 });
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SidePanel title="Receipt" onClose={onClose}>
      {isError && <p role="alert" className="text-red-700 dark:text-red-400">Could not open this receipt. Close it and try again.</p>}
      {!r && !isError && <LoadingSpinner centered />}
      {r && (
        <div className="space-y-5">
          <div>
            <p className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">{formatCurrency(r.amount)}</p>
            <p className="mt-1 text-[15px]">Flat {r.flatNo}{r.ownerName ? `, ${r.ownerName}` : ''}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">{formatDate(r.paymentDate)}, {r.paymentModeName}{r.referenceNumber ? `, ${r.referenceNumber}` : ''}</p>
          </div>

          <dl className="divide-y divide-slate-200 border-y border-slate-200 text-[15px] dark:divide-slate-800 dark:border-slate-800">
            {paidFor(r).map((p) => (
              <div key={p.label} className="flex justify-between py-2.5"><dt>{p.label}</dt><dd className="tabular-nums">{formatCurrency(p.amount)}</dd></div>
            ))}
            <div className="flex justify-between py-2.5 font-semibold">
              <dt>Pending dues</dt>
              <dd className={(r.stillToPay ?? 0) > 0 ? 'tabular-nums text-red-700 dark:text-red-400' : 'tabular-nums'}>{formatCurrency(r.stillToPay ?? 0)}</dd>
            </div>
          </dl>

          {r.recordedByName && <p className="text-sm text-slate-600 dark:text-slate-400">Saved by {r.recordedByName}</p>}
          {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}

          <Button className="w-full" size="lg" disabled={busy} onClick={() => run(() => shareReceipt(receiptId))}>Share on WhatsApp</Button>
          <div className="flex items-center justify-between">
            {flatPublicId ? <Link to={`/flats/${flatPublicId}/ledger`} className="text-sm font-medium text-primary hover:underline">All bills and payments</Link> : <span />}
            {onUndo && !confirming && <PlanButton variant="ghost" size="sm" onClick={() => setConfirming(true)}>Undo payment</PlanButton>}
          </div>
          {onUndo && confirming && (
            <div className="rounded-lg border border-slate-300 p-4 dark:border-slate-700">
              <p className="text-[15px]">Undo this {formatCurrency(r.amount)} payment? The dues come back.{pastMonthWarning(r.paymentDate)}</p>
              <div className="mt-3 flex gap-2">
                <Button variant="outline" size="sm" isLoading={busy} onClick={() => run(() => onUndo(receiptId))}>Yes, undo</Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>Keep it</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </SidePanel>
  );
}
