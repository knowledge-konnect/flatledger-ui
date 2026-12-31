import { useMemo } from 'react';
import type { Plan } from './usePlans';

export interface PlanGroup {
  key: string;
  monthlyPlan: Plan | undefined;
  yearlyPlan: Plan | undefined;
  minOrder: number;
}

/** Flat limit of each plan, used only when the server does not send one. */
const FLATS_BY_PLAN: Record<string, number> = { basic: 25, standard: 50 };

const baseName = (plan: Plan) => plan.name.replace(/ - (Monthly|Yearly)$/i, '');

export function groupPlans(plans: Plan[]): PlanGroup[] {
  const map: Record<string, { monthly?: Plan; yearly?: Plan; minOrder: number }> = {};

  plans
    .filter((p) => p.isActive !== false)
    .forEach((p) => {
      // The monthly and yearly price of one plan share a name, such as "Basic - Monthly".
      const key = p.planGroup || baseName(p).toLowerCase();
      if (!map[key]) map[key] = { minOrder: Infinity };

      const dur = Number(p.durationMonths);
      if (dur === 1) map[key].monthly = p;
      else if (dur === 12) map[key].yearly = p;

      map[key].minOrder = Math.min(map[key].minOrder, Number(p.displayOrder ?? 999));
    });

  return Object.entries(map)
    .sort(([, a], [, b]) => a.minOrder - b.minOrder || Number((a.monthly ?? a.yearly)?.price) - Number((b.monthly ?? b.yearly)?.price))
    .map(([key, g]) => ({
      key,
      monthlyPlan: g.monthly,
      yearlyPlan: g.yearly,
      minOrder: g.minOrder,
    }))
    .filter((grp) => (grp.yearlyPlan ?? grp.monthlyPlan) != null);
}

export function pickPlanForCycle(group: PlanGroup, billingCycle: 'monthly' | 'yearly'): Plan | undefined {
  return billingCycle === 'yearly'
    ? (group.yearlyPlan ?? group.monthlyPlan)
    : (group.monthlyPlan ?? group.yearlyPlan);
}

export function planBillingLabel(plan: Plan | null | undefined): string {
  if (!plan) return 'month';
  return Number(plan.durationMonths) === 12 ? 'year' : 'month';
}

export function resolvePlanDisplay(plan: Plan, groupKey?: string) {
  const name = baseName(plan);
  const maxFlats = Number(plan.maxFlats) || FLATS_BY_PLAN[(groupKey ?? name).toLowerCase()] || FLATS_BY_PLAN[name.toLowerCase()] || 0;
  return { title: maxFlats > 0 ? `Up to ${maxFlats} flats` : name, maxFlats };
}

export function yearlySavingsLabel(groups: PlanGroup[]): string {
  const grp = groups[0];
  if (!grp) return 'Save with yearly';

  const monthly = Number(grp.monthlyPlan?.price ?? 0);
  const yearly = Number(grp.yearlyPlan?.price ?? 0);
  if (monthly > 0 && yearly > 0) {
    const monthsFree = Math.round((monthly * 12 - yearly) / monthly);
    if (monthsFree > 0) return `${monthsFree} months free`;
  }

  const discount = grp.yearlyPlan?.discountPercentage ?? grp.monthlyPlan?.discountPercentage;
  if (discount != null && discount > 0) return `${discount}% off`;

  return 'Save with yearly';
}

export function usePlanGroups(plans: Plan[]) {
  return useMemo(() => groupPlans(plans), [plans]);
}
