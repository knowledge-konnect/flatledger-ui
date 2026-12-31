import { ArrowRight, Check } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { pickPlanForCycle, resolvePlanDisplay, usePlanGroups, yearlySavingsLabel, type PlanGroup } from '../../hooks/usePlanGroups';
import { usePlans, type Plan } from '../../hooks/usePlans';
import { cn, formatCurrency } from '../../lib/utils';

interface PricingSectionProps {
  onChoosePlan: (planId: string) => void;
  isBusy?: boolean;
  currentPlanId?: string | null;
  /** Landing page only: shows the usual prices until the server answers, as it can take a minute to wake up. */
  showUsualPrices?: boolean;
}

/** Without an id, so they are only shown and never bought. Keep them the same as the plans in the database. */
const USUAL_PLANS: Plan[] = [
  { id: '', name: 'Basic - Monthly', price: 99, currency: 'INR', durationMonths: 1, maxFlats: 25, displayOrder: 1 },
  { id: '', name: 'Basic - Yearly', price: 990, currency: 'INR', durationMonths: 12, maxFlats: 25, displayOrder: 1 },
  { id: '', name: 'Standard - Monthly', price: 199, currency: 'INR', durationMonths: 1, maxFlats: 50, displayOrder: 2 },
  { id: '', name: 'Standard - Yearly', price: 1990, currency: 'INR', durationMonths: 12, maxFlats: 50, displayOrder: 2 },
];

const BENEFITS = [
  'Monthly bills for all flats',
  'Payments and receipts',
  'Old dues and pending dues',
  'Expenses and other income',
  'Dashboard and reports',
  'Excel download',
  'Logins for committee members',
  'Import flats from Excel',
];

export function PricingSection({ onChoosePlan, isBusy = false, currentPlanId = null, showUsualPrices = false }: PricingSectionProps) {
  const { plans, plansLoading, plansError, trialText, isLaunchOffer } = usePlans();
  const [billingCycle, setBillingCycle] = useState<'yearly' | 'monthly'>('monthly');
  const isUsual = showUsualPrices && plans.length === 0;
  const groups = usePlanGroups(isUsual ? USUAL_PLANS : plans);

  if (plansLoading && !isUsual) {
    return <div className="mx-auto h-80 max-w-3xl animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-emerald-900 dark:bg-[#0B2A24]" aria-label="Loading prices" />;
  }

  if ((plansError && !isUsual) || groups.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-emerald-900 dark:bg-[#0B2A24]">
        <p className="text-slate-700 dark:text-slate-200">Prices could not be loaded. Refresh the page to see them, or start your free trial now.</p>
        <Link to="/signup" className="btn btn-primary mt-5">Start free trial</Link>
      </div>
    );
  }

  const cards = groups.map((group) => (
    <PlanCard
      key={group.key}
      group={group}
      billingCycle={billingCycle}
      isCurrent={currentPlanId != null && [group.monthlyPlan?.id, group.yearlyPlan?.id].includes(currentPlanId)}
      isBusy={isBusy}
      trialText={trialText}
      onChoose={onChoosePlan}
    />
  ));
  const single = groups.length === 1;

  return (
    <div className="space-y-8">
      {isLaunchOffer && (
        <p className="mx-auto w-fit rounded-lg bg-amber-100 px-4 py-2 text-center text-[15px] font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          Launch offer: the first 50 societies get {trialText} free
        </p>
      )}

      {groups.some((g) => g.monthlyPlan && g.yearlyPlan) && (
        <BillingToggle billingCycle={billingCycle} setBillingCycle={setBillingCycle} yearlyLabel={yearlySavingsLabel(groups)} />
      )}

      <div className={cn('mx-auto overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-emerald-900 dark:bg-[#0B2A24]', single ? 'grid max-w-4xl md:grid-cols-2' : 'max-w-5xl')}>
        <div className={cn('grid divide-y divide-slate-200 dark:divide-emerald-900 md:divide-y-0', groups.length === 2 && 'md:grid-cols-2 md:divide-x', groups.length > 2 && 'md:grid-cols-3 md:divide-x')}>{cards}</div>
        <div className={cn('border-t border-slate-200 bg-slate-50 p-6 dark:border-emerald-900 dark:bg-[#082420] sm:p-8', single && 'md:border-l md:border-t-0')}>
          <h3 className="font-semibold text-slate-900 dark:text-white">{single ? 'Everything is included' : 'Every plan includes everything'}</h3>
          <ul className={cn('mt-4 grid gap-3 text-[15px] text-slate-700 dark:text-slate-200', !single && 'sm:grid-cols-2 lg:grid-cols-4')}>
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                {b}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="text-center text-[15px] text-slate-600 dark:text-slate-300">
        More than 50 flats? <Link to="/contact" className="font-medium text-primary hover:underline">Contact us</Link>
      </p>
    </div>
  );
}

interface PlanCardProps {
  group: PlanGroup;
  billingCycle: 'monthly' | 'yearly';
  isCurrent: boolean;
  isBusy: boolean;
  trialText: string;
  onChoose: (planId: string) => void;
}

function PlanCard({ group, billingCycle, isCurrent, isBusy, trialText, onChoose }: PlanCardProps) {
  const plan = pickPlanForCycle(group, billingCycle);
  if (!plan) return null;

  const { title, maxFlats } = resolvePlanDisplay(plan, group.key);
  const isYearly = Number(plan.durationMonths) === 12;
  const price = Number(plan.price);
  const perFlat = maxFlats > 0 ? Math.ceil(price / maxFlats) : 0;
  const savings = Number(group.monthlyPlan?.price ?? 0) * 12 - Number(group.yearlyPlan?.price ?? 0);

  return (
    <div className="flex flex-col p-6 sm:p-8">
      <h3 className="text-xl font-semibold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-4 flex items-baseline gap-2">
        <span className="text-5xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-white">{formatCurrency(price)}</span>
        <span className="text-slate-600 dark:text-slate-300">a {isYearly ? 'year' : 'month'}</span>
      </p>
      <p className="mt-2 text-[15px] text-slate-600 dark:text-slate-300">
        {isYearly
          ? `About ${formatCurrency(Math.round(price / 12))} a month, paid once a year`
          : perFlat > 0 ? `About ${formatCurrency(perFlat)} a flat each month, for ${maxFlats} flats` : 'For the whole society'}
      </p>
      {savings > 0 && <p className="mt-1 text-[15px] font-medium text-emerald-800 dark:text-emerald-400">{isYearly ? `You save ${formatCurrency(savings)} a year` : `Save ${formatCurrency(savings)} a year if you pay yearly`}</p>}

      <div className="mt-auto pt-8">
        {isCurrent ? (
          <p className="rounded-lg bg-emerald-50 px-4 py-3 text-center font-medium text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">This is your plan</p>
        ) : (
          <button type="button" className="btn btn-primary w-full" disabled={isBusy} onClick={() => onChoose(plan.id)}>
            {isBusy ? 'Please wait...' : plan.id ? `Start free for ${trialText}` : 'Start free trial'}
            {!isBusy && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
        <p className="mt-3 text-center text-sm text-slate-600 dark:text-slate-300">No card needed. Cancel any time.</p>
      </div>
    </div>
  );
}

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
    <div className="flex justify-center">
      <div className="inline-flex rounded-full p-1.5 bg-slate-50 dark:bg-[#0B2A24] border border-slate-300 dark:border-[rgba(52,211,153,.15)] shadow-sm">
        <button
          type="button"
          onClick={() => setBillingCycle('monthly')}
          className={`px-5 py-2 rounded-full text-sm font-semibold transition-all duration-200 ${
            billingCycle === 'monthly'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-slate-700 dark:text-emerald-100 hover:text-emerald-700 dark:hover:text-emerald-300'
          }`}
        >
          Monthly
        </button>
        <button
          type="button"
          onClick={() => setBillingCycle('yearly')}
          className={`px-5 py-2 rounded-full text-sm font-semibold transition-all duration-200 ${
            billingCycle === 'yearly'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-slate-700 dark:text-emerald-100 hover:text-emerald-700 dark:hover:text-emerald-300'
          }`}
        >
          Yearly <span className="ml-1 text-xs font-bold opacity-80">({yearlyLabel})</span>
        </button>
      </div>
    </div>
  );
}
