import { useQuery } from '@tanstack/react-query';
import apiClient, { getInMemoryAccessToken } from '../api/client';

// ─── Domain Types ─────────────────────────────────────────────────────────────

export interface DashboardPeriod {
  start: string;
  end: string;
  period_key?: string;
}

export interface DashboardSnapshot {
  total_flats: number;
  total_billed: number;
  total_collected: number;
  cash_received?: number;
  other_income?: number;
  collection_rate: number;
  bill_outstanding: number;
  period_bill_outstanding?: number;
  opening_dues_remaining: number;
  total_member_outstanding: number;
  total_expense: number;
  net_cash_flow: number;
  bank_balance: number;
  opening_fund_balance?: number;
  period_fund_inflow?: number;
  period_fund_outflow?: number;
  closing_fund_balance?: number;
  present_balance?: number;
  /** Total count of flats with any outstanding dues in the selected period. */
  pending_flats_count?: number;
}

export interface TrendMeta {
  window_months?: number;
  end_month?: string;
}

export interface TrendItem {
  label: string;
  income: number;
  other_income?: number;
  expense: number;
}

export interface ExpenseBreakdownItem {
  category: string;
  amount: number;
  percentage: number;
}

export interface TopDefaulter {
  flat_no: string;
  outstanding: number;
  oldest_due_period?: string | null;
}

export interface RecentActivityItem {
  type: 'payment' | 'expense';
  amount: number;
  date: string;
  description: string;
}

export interface DashboardResponse {
  period: DashboardPeriod;
  snapshot: DashboardSnapshot;
  trend_meta?: TrendMeta;
  trends: TrendItem[];
  expense_breakdown: ExpenseBreakdownItem[];
  top_defaulters: TopDefaulter[];
  recent_activity: RecentActivityItem[];
  insights?: string[];
}

// ─── Params ───────────────────────────────────────────────────────────────────

interface DashboardParams {
  startDate?: string;
  endDate?: string;
}

/**
 * Hook: useDashboard
 * Purpose: Fetches the society's financial dashboard snapshot for a given date range.
 * Includes KPIs, income/expense trends, expense breakdown, top defaulters, and recent activity.
 *
 * enabled: only fires when an access token is present — prevents 401s on the
 * landing page or during the initial auth loading phase.
 *
 * staleTime: 0 — dashboard data should always reflect the latest state since
 * payments and expenses can change frequently.
 */
export function useDashboard(params?: DashboardParams) {
  return useQuery({
    queryKey: ['dashboard', params?.startDate, params?.endDate],
    queryFn: async (): Promise<DashboardResponse> => {
      const queryParams =
        params?.startDate && params?.endDate
          ? { startDate: params.startDate, endDate: params.endDate }
          : {};
      const response = await apiClient.get('/dashboard', { params: queryParams });
      return response.data.data;
    },
    enabled: !!getInMemoryAccessToken(),
    // Dashboard values are highly dynamic and must react immediately
    // to period changes and financial mutations.
    staleTime: 0,
    refetchOnMount: 'always',
  });
}
