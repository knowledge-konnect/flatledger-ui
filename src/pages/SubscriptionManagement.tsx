"use client"

import { Check } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import DashboardLayout from '../components/layout/DashboardLayout';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import LoadFailed from '../components/ui/LoadFailed';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import Modal, { ModalFooter } from '../components/ui/Modal';
import PageHeader from '../components/ui/PageHeader';
import { useToast } from '../components/ui/Toast';
import { SUPPORT_EMAIL } from '../config/branding';
import { useAuth } from '../contexts/AuthProvider';
import { useApiErrorToast } from '../hooks/useApiErrorHandler';
import { useCurrentSubscription } from '../hooks/useCurrentSubscription';
import {
  pickPlanForCycle,
  planBillingLabel,
  resolvePlanDisplay,
  usePlanGroups,
  yearlySavingsLabel,
} from '../hooks/usePlanGroups';
import { usePlans } from '../hooks/usePlans';
import { useRazorpayPayment } from '../hooks/useRazorpayPayment';
import { useSubscription } from '../hooks/useSubscription';
import { cn, formatCurrency, formatDate } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';

const PLAN_FEATURES = [
  'Monthly bills for every flat',
  'Payments, receipts and old dues',
  'Expenses and other income',
  'Pending dues, income and expenses, cash book',
  'Excel download',
  'Separate logins for committee members',
];

function BillingToggle({
  billingCycle,
  setBillingCycle,
  yearlyLabel,
}: {
  billingCycle: 'monthly' | 'yearly';
  setBillingCycle: (v: 'monthly' | 'yearly') => void;
  yearlyLabel: string;
}) {
  return (
    <div className="flex justify-center mb-5">
      <div className="inline-flex rounded-full p-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
        {(['monthly', 'yearly'] as const).map((cycle) => (
          <button
            key={cycle}
            type="button"
            onClick={() => setBillingCycle(cycle)}
            className={cn(
              'px-4 py-2 rounded-full text-sm font-semibold transition-all capitalize',
              billingCycle === cycle
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-emerald-700'
            )}
          >
            {cycle === 'yearly' ? `Yearly (${yearlyLabel})` : 'Monthly'}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function SubscriptionManagement() {
  const { showToast } = useToast();
  const { showErrorToast } = useApiErrorToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const {
    status,
    accessAllowed,
    trialDaysRemaining,
    planName,
    monthlyAmount,
    subscribedAmount: legacySubscribedAmount,
    trialEnd,
    loading,
    error,
    createTrial,
    cancelSubscription,
    refreshStatus,
    clearError,
  } = useSubscription();

  // Society-scoped subscription — source of truth for subscribedAmount / currentPeriodEnd
  // RULE: use currentSub.subscribedAmount for price display; never use plan.price for active subs
  const currentSub = useCurrentSubscription();
  const subscribedAmount = currentSub.subscribedAmount ?? legacySubscribedAmount ?? monthlyAmount;
  const currentPeriodEnd = currentSub.currentPeriodEnd;
  const durationMonths = currentSub.durationMonths ?? 1;
  const billingInterval = durationMonths === 12 ? 'year' : 'month';

  const { plans, plansLoading, plansError } = usePlans();
  const visibleGroups = usePlanGroups(plans);
  const savingsLabel = yearlySavingsLabel(visibleGroups);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showPlans, setShowPlans] = useState(false);

  // The plan they picked on the prices page is picked here too. With a single plan there is nothing to choose.
  const wantedId = useSearchParams()[0].get('plan');
  const wantedPlan = plans.find((plan) => plan.id === wantedId);
  const [chosenCycle, setBillingCycle] = useState<'monthly' | 'yearly' | null>(null);
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const billingCycle = chosenCycle ?? (wantedPlan?.durationMonths === 12 ? 'yearly' : 'monthly');
  const selectedGroup = visibleGroups.find((group) => chosenKey ? group.key === chosenKey : wantedPlan && [group.monthlyPlan, group.yearlyPlan].includes(wantedPlan))
    ?? (visibleGroups.length === 1 ? visibleGroups[0] : undefined);
  const selectedPlan = selectedGroup && pickPlanForCycle(selectedGroup, billingCycle);

  const { isPaying, isWaiting, problem: paymentError, clearProblem, payForPlan } = useRazorpayPayment(() => {
    // Refresh both legacy and society-scoped subscription state after payment
    Promise.all([refreshStatus(), currentSub.refresh()]).then(() => {
      showToast('Payment done. Your plan is active.', 'success');
      navigate('/dashboard');
    });
  });

  const handleRefreshStatus = async () => {
    setIsRefreshing(true);
    try { await Promise.all([refreshStatus(), currentSub.refresh()]); } finally { setIsRefreshing(false); }
  };

  const handleCreateTrial = async () => {
    try {
      await createTrial();
    } catch (err: any) {
      const d = err?.response?.data;
      if (d) {
        showErrorToast({ ok: false, message: d.message || 'Failed to create trial', code: d.code, traceId: d.traceId });
      } else {
        showToast('Failed to create trial', 'error');
      }
    }
  };

  const handleCancelSubscription = async () => {
    try {
      const isCancelled = await cancelSubscription('User requested cancellation');
      setShowCancelConfirm(false);
      if (!isCancelled) return; // the page shows why
      void currentSub.refresh();
      showToast('Your plan is cancelled. You can start again any time.', 'success');
    } catch (err: any) {
      const d = err?.response?.data;
      if (d) {
        showErrorToast({ ok: false, message: d.message || 'Failed to cancel subscription', code: d.code, traceId: d.traceId });
      } else {
        showToast('Failed to cancel subscription', 'error');
      }
    }
  };

  // ─── Status config ──────────────────────────────────────────────────────────
  const isExpired = status === 'expired';
  const canChoosePlan = isAdmin && status !== null && (status !== 'active' || showPlans);
  const usableUntil = accessAllowed ? status === 'trial' ? trialEnd : currentPeriodEnd : null;
  const heading = status === 'active' ? `${planName ?? 'Your'} plan`
    : status === 'trial' ? trialDaysRemaining !== null ? `${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'day' : 'days'} left` : 'Free trial'
      : isExpired ? `Your ${currentSub.onlyTrial ? 'free trial' : 'plan'} has ended` : status === 'cancelled' ? 'Your plan is cancelled' : 'No plan yet';
  const detail = status === 'active'
    ? [subscribedAmount ? `${formatCurrency(subscribedAmount)} a ${billingInterval}` : '', currentPeriodEnd ? `Paid until ${formatDate(currentPeriodEnd)}` : ''].filter(Boolean).join('. ')
    : status === 'trial' && trialEnd ? `Free until ${formatDate(trialEnd)}. Choose a plan before that to keep going.`
      : status === 'cancelled' && accessAllowed && currentPeriodEnd ? `You can use everything until ${formatDate(currentPeriodEnd)}.`
      : 'You can still see and download your accounts. Choose a plan to add and change entries again.';

  return (
    <DashboardLayout title="Subscription">
      <div className="mx-auto max-w-4xl space-y-6">
        <PageHeader title="Subscription" description="Your plan and payments to FlatLedger" />

        {status === null && loading && <LoadingSpinner centered />}
        {status === null && !loading && <LoadFailed what="your plan" onRetry={handleRefreshStatus} />}

        {status !== null && (error || paymentError) && (
          <div role="alert" className="flex items-center justify-between gap-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-[15px] text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
            {paymentError || error}
            {!isWaiting && <Button variant="ghost" size="sm" onClick={() => { clearError(); clearProblem(); }}>Close</Button>}
          </div>
        )}

        {status !== null && <section className="card flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-semibold">{heading}</h2>
              <Badge variant={status === 'active' ? 'success' : status === 'trial' || accessAllowed ? 'info' : 'error'}>{status === 'active' ? 'Active' : status === 'trial' ? 'Free trial' : accessAllowed ? 'Ends soon' : 'Not active'}</Badge>
            </div>
            <p className="mt-1 text-[15px]">{detail}</p>
          </div>
          <div className="flex gap-2">
            {isAdmin && status === 'none' && <Button onClick={handleCreateTrial} disabled={loading}>Start free trial</Button>}
            {isAdmin && status === 'active' && !showPlans && <Button onClick={() => setShowPlans(true)}>Pay early or change plan</Button>}
            {isAdmin && status === 'active' && <Button variant="ghost" onClick={() => setShowCancelConfirm(true)}>Cancel plan</Button>}
            <Button variant="ghost" onClick={handleRefreshStatus} disabled={loading || isRefreshing}>{isRefreshing ? 'Checking...' : 'Check again'}</Button>
          </div>
        </section>}

        {canChoosePlan && (
          <section className="card">
            <h2 className="text-center text-xl font-semibold">Choose a plan</h2>
            <p className="mb-5 mt-1 text-center text-[15px]">{usableUntil && `If you pay now, the new time is added after ${formatDate(usableUntil)}. You lose no days.`}</p>
            <BillingToggle billingCycle={billingCycle} setBillingCycle={setBillingCycle} yearlyLabel={savingsLabel} />

            {plansLoading && <LoadingSpinner centered />}
            {plansError && <p role="alert" className="text-center text-red-700 dark:text-red-400">{plansError}</p>}
            {!plansLoading && !plansError && visibleGroups.length === 0 && <p className="text-center">No plans are available right now.</p>}

            <div className={cn('mx-auto grid gap-4', visibleGroups.length > 1 ? 'max-w-3xl md:grid-cols-2' : 'max-w-sm')} role="radiogroup" aria-label="Plan">
              {visibleGroups.map((group) => {
                const plan = pickPlanForCycle(group, billingCycle);
                if (!plan) return null;
                const { title } = resolvePlanDisplay(plan, group.key);
                const isSelected = selectedGroup === group;
                return (
                  <button
                    key={group.key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setChosenKey(group.key)}
                    className={cn('rounded-xl border p-5 text-left', isSelected ? 'border-primary bg-emerald-50 ring-1 ring-primary dark:bg-emerald-950/30' : 'border-slate-300 hover:border-slate-400 dark:border-slate-700')}
                  >
                    <span className="block text-base font-semibold text-slate-900 dark:text-white">{title}</span>
                    <span className="mt-3 block text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(Number(plan.price ?? plan.monthlyAmount ?? 0))}
                      <span className="ml-1 text-[15px] font-normal text-slate-600 dark:text-slate-400">/ {planBillingLabel(plan)}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex flex-col items-center gap-2">
              <Button size="lg" onClick={() => selectedPlan && void payForPlan(selectedPlan.id, user?.email)} disabled={!selectedPlan || loading || isPaying || isWaiting}>
                {isPaying ? 'Opening payment...' : selectedPlan ? `Pay ${formatCurrency(selectedPlan.price)}` : 'Choose a plan'}
              </Button>
              <p className="text-sm text-slate-600 dark:text-slate-400">Paid safely through Razorpay with UPI, card or net banking. Cancel any time.</p>
            </div>
          </section>
        )}

        <section className="card">
          <h2 className="text-base font-semibold">Every plan includes</h2>
          <ul className="mt-3 grid gap-2 text-[15px] sm:grid-cols-2">
            {PLAN_FEATURES.map((feature) => <li key={feature} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />{feature}</li>)}
          </ul>
          <p className="mt-5 text-[15px]">Questions about your plan? Write to <a className="font-medium text-primary hover:underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
        </section>
      </div>

      <Modal isOpen={showCancelConfirm} onClose={() => setShowCancelConfirm(false)} title="Cancel your plan?" size="sm">
        <p className="text-[15px]">You can keep using FlatLedger until the paid period ends. You can start again any time.</p>
        <ModalFooter>
          <Button variant="ghost" onClick={() => setShowCancelConfirm(false)}>Keep plan</Button>
          <Button variant="danger" onClick={handleCancelSubscription} isLoading={loading}>Cancel plan</Button>
        </ModalFooter>
      </Modal>
    </DashboardLayout>
  );
}
