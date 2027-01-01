import { useQuery } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { paymentApi } from '../api/paymentApi';
import Button from '../components/ui/Button';
import { FLAT_LEDGER_ICON_SIZES, FlatLedgerIcon } from '../components/ui/FlatLedgerIcon';
import LoadFailed from '../components/ui/LoadFailed';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { BRAND_NAME, SUPPORT_EMAIL } from '../config/branding';
import { useRazorpayPayment } from '../hooks/useRazorpayPayment';
import { formatCurrency } from '../lib/utils';

/** Opened by the mobile app to pay for a plan. It needs no login, because the phone's browser has none. */
export default function Pay() {
  const { orderId = '' } = useParams();
  const [isPaid, setIsPaid] = useState(false);
  const { data: order, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => paymentApi.getOrder(orderId),
  });
  const { isPaying, isWaiting, problem, payOrder } = useRazorpayPayment(() => setIsPaid(true));
  const isWrongLink = (error as any)?.response?.status === 404;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="mb-6 flex items-center gap-3">
        <FlatLedgerIcon size={FLAT_LEDGER_ICON_SIZES.navbarDesktop} />
        <span className="text-xl font-semibold text-slate-900 dark:text-white">{BRAND_NAME}</span>
      </div>

      <section className="card w-full max-w-sm text-center">
        {isLoading && <LoadingSpinner centered />}
        {isWrongLink && <p className="text-[15px]">This payment link does not work. Open the app and choose your plan again.</p>}
        {error && !isWrongLink && <LoadFailed what="your plan" onRetry={() => void refetch()} />}

        {order && (isPaid || order.isPaid) && (
          <>
            <CheckCircle2 className="mx-auto h-14 w-14 text-primary" />
            <h1 className="mt-4 text-2xl font-semibold">Payment done</h1>
            <p className="mt-2 text-[15px]">Your plan is active. You can add and change entries now.</p>
            <a href="flatledger://plan" className="btn btn-primary btn-lg mt-6 w-full">Back to the app</a>
          </>
        )}

        {order && !isPaid && !order.isPaid && (
          <>
            <h1 className="text-base font-semibold">Up to {order.maxFlats} flats, {order.durationMonths === 12 ? '1 year' : '1 month'}</h1>
            <p className="mt-2 text-4xl font-semibold tabular-nums text-slate-900 dark:text-white">{formatCurrency(order.amount)}</p>
            {problem && <p role="alert" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[15px] text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">{problem}</p>}
            {isWaiting ? (
              <Button size="lg" className="mt-6 w-full" disabled={isFetching} onClick={() => void refetch()}>{isFetching ? 'Checking...' : 'Check again'}</Button>
            ) : (
              <Button size="lg" className="mt-6 w-full" disabled={isPaying} onClick={() => void payOrder(order)}>
                {isPaying ? 'Opening payment...' : `Pay ${formatCurrency(order.amount)}`}
              </Button>
            )}
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Paid safely through Razorpay with UPI, card or net banking.</p>
          </>
        )}
      </section>

      <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">Need help? Write to <a className="font-medium text-primary hover:underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
    </main>
  );
}
