import { paymentApi, type RazorpayOrderResponse } from '../api/paymentApi';
import { BRAND_NAME } from '../config/branding';

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
let script: Promise<void> | null = null;

/** Loads Razorpay once. After a failure it can be tried again. */
function loadRazorpay(): Promise<void> {
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = SCRIPT;
    tag.onload = () => resolve();
    tag.onerror = () => {
      tag.remove();
      script = null;
      reject(new Error('Payment could not be opened. Check your internet and try again.'));
    };
    document.body.appendChild(tag);
  });
  return script;
}

interface Paid {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

/**
 * - paid: the plan is active
 * - waiting: the money was paid but the server did not answer. Razorpay tells the server too, so the plan starts by itself
 * - closed: the payment window was closed without paying
 */
export type PaymentResult = 'paid' | 'waiting' | 'closed';

export const PAYMENT_WAITING = 'Your payment was received. Your plan will start in a few minutes. Please do not pay again.';

/** Opens Razorpay for an order and confirms the payment with the server. */
export async function payOrder(order: RazorpayOrderResponse, email?: string): Promise<PaymentResult> {
  await loadRazorpay();
  const paid = await new Promise<Paid | null>((resolve) => {
    new (window as any).Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: Math.round(order.amount * 100), // in paise
      currency: order.currency,
      name: BRAND_NAME,
      description: 'FlatLedger plan',
      prefill: email ? { email } : {},
      handler: resolve,
      modal: { ondismiss: () => resolve(null) },
    }).open();
  });
  if (!paid) return 'closed';

  // Confirming twice is safe: the server counts a payment only once.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { isValid } = await paymentApi.verifyPayment({
        orderId: paid.razorpay_order_id,
        paymentId: paid.razorpay_payment_id,
        signature: paid.razorpay_signature,
      });
      return isValid ? 'paid' : 'waiting';
    } catch {
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  return 'waiting';
}
