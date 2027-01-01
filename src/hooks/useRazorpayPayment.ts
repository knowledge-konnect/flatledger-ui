import { useState } from 'react';
import { paymentApi, type RazorpayOrderResponse } from '../api/paymentApi';
import { PAYMENT_WAITING, payOrder } from '../lib/razorpay';

/** Pays for a plan: makes the order, opens Razorpay and confirms the payment. */
export function useRazorpayPayment(onPaid: () => void) {
  const [isPaying, setIsPaying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const pay = async (getOrder: () => Promise<RazorpayOrderResponse>, email?: string) => {
    setIsPaying(true);
    setProblem(null);
    try {
      const result = await payOrder(await getOrder(), email);
      if (result === 'paid') onPaid();
      if (result === 'waiting') setProblem(PAYMENT_WAITING);
    } catch (error: any) {
      // The server says why, for example when the plan is too small for the flats.
      setProblem(error?.response?.data?.message ?? error?.message ?? 'Payment could not be opened. Please try again.');
    } finally {
      setIsPaying(false);
    }
  };

  return {
    isPaying,
    problem,
    /** Paid, but not confirmed yet. They must not pay again. */
    isWaiting: problem === PAYMENT_WAITING,
    clearProblem: () => setProblem(null),
    payForPlan: (planId: string, email?: string) => pay(() => paymentApi.createOrder({ planId }), email),
    payOrder: (order: RazorpayOrderResponse) => pay(async () => order),
  };
}
