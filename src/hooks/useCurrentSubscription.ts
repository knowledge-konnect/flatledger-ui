import { useQuery } from '@tanstack/react-query';
import { subscriptionApi } from '../api/subscriptionApi';
import { useAuth } from '../contexts/AuthProvider';

/** The society's trial or plan. Shared by all pages, so it is asked for only once. */
export function useCurrentSubscription() {
  const { isAuthenticated } = useAuth();
  const { data, isSuccess, refetch } = useQuery({
    queryKey: ['subscription'],
    queryFn: () => subscriptionApi.getCurrent(),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  return {
    status: data?.status ?? null,
    subscribedAmount: data?.subscribedAmount ?? data?.monthlyAmount ?? null,
    currentPeriodEnd: data?.currentPeriodEnd ?? null,
    trialEnd: data?.trialEndDate ?? null,
    durationMonths: data?.durationMonths ?? 1,
    /** True only when the server says so: the accounts can be seen but not changed. */
    planEnded: isSuccess && !data?.accessAllowed,
    /** They never paid, so it was the free trial that ended. */
    onlyTrial: !data?.currentPeriodEnd,
    refresh: refetch,
  };
}
