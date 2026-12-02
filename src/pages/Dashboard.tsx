import {
  AlertCircle,
  ArrowDownCircle,
  ChevronRight,
  Clock,
  Home,
  Info,
  Plus,
  ReceiptText,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ActivityItem } from '../components/dashboard/ActivityItem';
import BillingReminderBanner from '../components/dashboard/BillingReminderBanner';
import { KpiCard } from '../components/dashboard/KpiCard';
import { OccupancyCard } from '../components/dashboard/OccupancyCard';
import SetupBanner from '../components/dashboard/SetupBanner';
import DashboardLayout from '../components/layout/DashboardLayout';
import WelcomeModal, { WELCOME_MODAL_SEEN_KEY } from '../components/setup/WelcomeModal';
import { SubscriptionSummary } from '../components/SubscriptionSummary';
import Card from '../components/ui/Card';
import Modal, { ModalFooter } from '../components/ui/Modal';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../contexts/AuthProvider';
import { useBillingStatus, useGenerateBilling } from '../hooks/useBillingStatus';
import { useDashboard } from '../hooks/useDashboard';
import { useDebounce } from '../hooks/useDebounce';
import { useFlats } from '../hooks/useFlats';
import { useSetupProgress } from '../hooks/useSetupProgress';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { axisLabelStyle, baseChartOptions, baseGrid, currencyK, currencyTooltip } from '../lib/chartOptions';
import { cn, formatCurrency, formatPeriodLabel } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';
const ReactApexChart = lazy(() => import('react-apexcharts'));

const dashboardAxisLabelStyle = {
  ...axisLabelStyle,
  colors: '#0F172A',
};

// ─── Chart color palette — consistent across all dashboard charts ─────────────
const CHART_COLORS = ['#10B981', '#F59E0B', '#6366F1', '#EF4444', '#14B8A6', '#EC4899', '#3B82F6'];

// ─── Skeleton helpers ─────────────────────────────────────────────────────────
function KpiSkeleton() {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm animate-pulse">
      <div className="flex items-start justify-between">
        <div className="flex-1 space-y-3">
          <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="h-7 w-32 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="h-2.5 w-20 rounded bg-slate-200 dark:bg-slate-700" />
        </div>
        <div className="h-11 w-11 rounded-xl bg-slate-200 dark:bg-slate-700" />
      </div>
    </div>
  );
}

function ChartSkeleton({ height = 320 }: { height?: number }) {
  return (
    <div className="animate-pulse" style={{ height }}>
      <div className="h-full rounded-xl bg-slate-100 dark:bg-slate-800" />
    </div>
  );
}

function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-3">
          <div className="h-9 w-9 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-48 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-2.5 w-24 rounded bg-slate-200 dark:bg-slate-700" />
          </div>
          <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-700" />
        </div>
      ))}
    </div>
  );
}

// ─── Insight classifier ───────────────────────────────────────────────────────
// Maps AI-generated insight text to a visual style (color + icon) based on
// whether the insight is positive, negative, or neutral.
function getInsightStyle(text: string) {
  const lower = text.toLowerCase();
  if (/outstanding|overdue|pending|unpaid|deficit|shortfall|behind|low collect/i.test(lower)) {
    return {
      icon: <AlertCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />,
      bg: 'bg-red-50 dark:bg-red-950/20',
      border: 'border-red-100 dark:border-red-900/30',
      text: 'text-red-700 dark:text-red-300',
    };
  }
  if (/collect|surplus|good|great|excellent|on track|paid in full|above/i.test(lower)) {
    return {
      icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />,
      bg: 'bg-emerald-50 dark:bg-emerald-950/20',
      border: 'border-emerald-100 dark:border-emerald-900/30',
      text: 'text-emerald-700 dark:text-emerald-300',
    };
  }
  return {
    icon: <Info className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />,
    bg: 'bg-blue-50 dark:bg-blue-950/20',
    border: 'border-blue-100 dark:border-blue-900/30',
    text: 'text-blue-700 dark:text-blue-300',
  };
}

// ─── Period helpers ───────────────────────────────────────────────────────────
type PeriodTab = 'this-month' | 'last-month' | 'custom';

function getThisMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(start), end: fmt(end) };
}

function getLastMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const end = new Date(now.getFullYear(), now.getMonth(), 0);
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(start), end: fmt(end) };
}

export default function Dashboard() {
  const { user } = useAuth();
  const { minDate, minMonth, maxMonth, clampDate, clampMonth } = useSocietyPeriodBounds();
  // ...existing code...
  const navigate = useNavigate();
  const {
    isComplete: setupComplete,
    isLoading: setupLoading,
    isOpeningBalancePending,
    steps: setupSteps,
  } = useSetupProgress();

  // Show welcome modal on first visit when setup is not yet complete.
  // Stored in localStorage so it only shows once per browser.
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_MODAL_SEEN_KEY) !== 'true';
    } catch {
      return false;
    }
  });

  // Always redirect to /setup when setup is not yet complete, after the welcome
  // modal is dismissed.
  useEffect(() => {
    if (setupLoading) return; // Wait for setup data before deciding
    const needsSetupRedirect = !setupComplete || isOpeningBalancePending;
    if (showWelcome && needsSetupRedirect) return; // Let the welcome modal show first
    if (needsSetupRedirect) {
      navigate('/setup', { replace: true });
    }
  }, [setupComplete, setupLoading, setupSteps, navigate, showWelcome, isOpeningBalancePending]);

  const [periodTab, setPeriodTab] = useState<PeriodTab>('this-month');
  const [startDate, setStartDate] = useState(() => getThisMonthRange().start);
  const [endDate, setEndDate] = useState(() => getThisMonthRange().end);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return clampMonth(currentMonth) ?? currentMonth;
  });
  const canUseLastMonth = !minMonth || minMonth < maxMonth;

  useEffect(() => {
    const nextStart = clampDate(startDate);
    const nextEnd = clampDate(endDate);
    if (nextStart !== startDate) setStartDate(nextStart);
    if (nextEnd !== endDate) setEndDate(nextEnd);
  }, [startDate, endDate, clampDate]);

  // Debounce custom date inputs to prevent an API call on every keystroke
  const debouncedStart = useDebounce(startDate, 600);
  const debouncedEnd = useDebounce(endDate, 600);

  const handlePeriodTab = (tab: PeriodTab) => {
    if (tab === 'last-month' && !canUseLastMonth) {
      tab = 'this-month';
    }
    setPeriodTab(tab);
    if (tab === 'this-month') {
      const r = getThisMonthRange();
      const month = clampMonth(`${r.start.slice(0, 7)}`) ?? `${r.start.slice(0, 7)}`;
      setSelectedMonth(month);
      setStartDate(clampDate(r.start));
      setEndDate(r.end);
    } else if (tab === 'last-month') {
      const r = getLastMonthRange();
      const month = clampMonth(`${r.start.slice(0, 7)}`) ?? `${r.start.slice(0, 7)}`;
      setSelectedMonth(month);
      setStartDate(clampDate(r.start));
      setEndDate(clampDate(r.end));
    }
  };

  const {
    data: dashboardData,
    isLoading,
    isError: dashboardError,
    isRefetchError: dashboardRefreshError,
    refetch: refetchDashboard,
  } = useDashboard(
    debouncedStart?.length === 10 && debouncedEnd?.length === 10
      ? { startDate: debouncedStart, endDate: debouncedEnd }
      : undefined
  );

  const { data: flats = [], isLoading: flatsLoading } = useFlats();
  // Determine the currently selected billing period (YYYY-MM) from the date filter
  const selectedPeriod = periodTab === 'custom' ? startDate?.slice(0, 7) : selectedMonth;

  const {
    data: billingStatus,
    isLoading: billingStatusLoading,
    isError: billingStatusError,
    refetch: refetchBillingStatus,
  } = useBillingStatus(selectedPeriod);
  const generateBilling = useGenerateBilling();
  // Use billingStatus when it refers to the same period. Otherwise infer generation
  // from the dashboard snapshot (if any bills were created for the selected period).
  // snapshot used for KPIs

  const snap = dashboardData?.snapshot;

  const hasBillingStatusForSelected = billingStatus?.currentMonth === selectedPeriod;
  const isGeneratedForSelected = hasBillingStatusForSelected && Boolean(billingStatus?.isGenerated);

  const { showToast } = useToast();

  // Modal + selected period state for manual generation
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [selectedBillingPeriod, setSelectedBillingPeriod] = useState<string>(() => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return clampMonth(currentMonth) ?? currentMonth;
  });
  const [showConfirmGenerate, setShowConfirmGenerate] = useState(false);

  // When billingStatus becomes available, prefer its currentMonth as the default
  useEffect(() => {
    if (billingStatus?.currentMonth) {
      const nextMonth = clampMonth(billingStatus.currentMonth) ?? billingStatus.currentMonth;
      setSelectedBillingPeriod(nextMonth);
    }
  }, [billingStatus?.currentMonth, clampMonth]);

  // Billing generation is now handled by backend service. Manual trigger removed.

  const zeroAmountFlatsCount = useMemo(() => {
    if (billingStatusLoading || billingStatusError || !hasBillingStatusForSelected) return 0;
    // If bills for the selected period are already generated, hide the zero-amount warning
    if (isGeneratedForSelected) return 0;
    return (flats as any[]).filter((f) => !f.maintenanceAmount || f.maintenanceAmount === 0).length;
  }, [flats, billingStatusLoading, billingStatusError, hasBillingStatusForSelected, isGeneratedForSelected]);

  const billingMonthLabel = useMemo(() => {
    const selected = periodTab === 'custom' ? startDate?.slice(0, 7) || billingStatus?.currentMonth : selectedMonth || billingStatus?.currentMonth;
    return formatPeriodLabel(selected, 'Current Month');
  }, [billingStatus?.currentMonth, startDate, selectedMonth, periodTab]);



  const trends = dashboardData?.trends ?? [];
  const expBreakdown = dashboardData?.expense_breakdown ?? [];
  const topDefaulters = dashboardData?.top_defaulters ?? [];
  const recentActivity = dashboardData?.recent_activity ?? [];
  const insights = dashboardData?.insights ?? [];
  const trendMeta = dashboardData?.trend_meta;

  const trendWindow = trendMeta?.window_months ?? 6;
  const visibleTrends = trends.slice(-trendWindow);

  const totalBilled = snap?.total_billed ?? 0;
  const totalCollected = snap?.total_collected ?? 0;
  const currentBillCoverage = totalBilled > 0 ? (totalCollected / totalBilled) * 100 : 0;
  const pendingFlatsCount = snap?.pending_flats_count ?? topDefaulters?.length ?? 0;

  const periodOutstanding = snap?.period_bill_outstanding ?? snap?.total_member_outstanding ?? 0;
  const presentBalance = snap?.present_balance ?? snap?.closing_fund_balance ?? snap?.bank_balance ?? 0;
  const lastUpdated = new Date().toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

  const collectionColor = currentBillCoverage >= 80 ? 'green' : currentBillCoverage >= 50 ? 'amber' : 'red' as any;
  const needsSetupRedirect = !setupComplete;

  // Show a skeleton while setup status is loading or redirect is pending
  if (setupLoading || needsSetupRedirect) {
    return (
      <DashboardLayout title="Dashboard">
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 animate-pulse">
            <div className="h-6 w-48 rounded bg-slate-200 dark:bg-slate-700 mb-2" />
            <div className="h-4 w-64 rounded bg-slate-200 dark:bg-slate-700" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => <KpiSkeleton key={i} />)}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartSkeleton />
            <ChartSkeleton />
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (dashboardError && !dashboardData) {
    return (
      <DashboardLayout title="Dashboard">
        <div role="alert" className="mx-auto max-w-xl rounded-xl border border-red-200 bg-red-50 p-5 text-center dark:border-red-900/40 dark:bg-red-950/20">
          <h2 className="text-base font-semibold text-red-900 dark:text-red-100">Dashboard data is unavailable</h2>
          <p className="mt-1 text-sm text-red-700 dark:text-red-300">We could not load the financial summary. Your balances have not been replaced with zero values.</p>
          <button type="button" onClick={() => refetchDashboard()} className="mt-3 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500">Retry</button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Dashboard">
      {showWelcome && !setupComplete && <WelcomeModal onClose={() => setShowWelcome(false)} />}
      <div className="space-y-4" data-testid="dashboard-content">
        {dashboardRefreshError && dashboardData && (
          <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
            The latest refresh failed. The figures shown may be out of date.
          </div>
        )}

        {/* ── Page Header ─────────────────────────────────────────────────── */}
        <div className="bg-white dark:bg-slate-900 rounded-xl px-5 py-4 border border-[#E2E8F0] dark:border-slate-800" style={{ boxShadow: '0 4px 20px rgba(0,0,0,0.04)' }}>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-xl font-semibold text-[#0F172A] dark:text-white">
                  Welcome back, {user?.name?.split(' ')[0] || 'User'} 👋
                </h2>
                <SubscriptionSummary compact />
              </div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                Here's your society's financial overview
              </p>
            </div>
            <div className="flex w-full lg:w-auto flex-wrap items-center gap-2 sm:gap-3">
              {/* Period Tabs */}
              <div className="flex w-full sm:flex-1 lg:w-auto lg:flex-none items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 gap-0.5">
                {([
                  { key: 'this-month', label: 'This Month', disabled: false },
                  { key: 'last-month', label: 'Last Month', disabled: !canUseLastMonth },
                  { key: 'custom', label: 'Custom', disabled: false },
                ] as { key: PeriodTab; label: string; disabled: boolean }[]).map(({ key, label, disabled }) => (
                  <button
                    key={key}
                    onClick={() => handlePeriodTab(key)}
                    disabled={disabled}
                    className={cn(
                      'flex-1 sm:flex-none px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-150 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed',
                      periodTab === key
                        ? 'bg-white dark:bg-slate-700 text-[#0F172A] dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {periodTab !== 'custom' && (
                <input
                  type="month"
                  value={selectedMonth}
                  min={minMonth}
                  max={maxMonth}
                  onChange={(e) => {
                    const v = clampMonth(e.target.value) ?? e.target.value;
                    setSelectedMonth(v);
                    const [y, m] = v.split('-');
                    const start = `${y}-${m}-01`;
                    const monthIndex = Number(m) - 1;
                    const lastDay = new Date(Number(y), monthIndex + 1, 0).getDate();
                    const end = `${y}-${m}-${String(lastDay).padStart(2, '0')}`;
                    setStartDate(clampDate(start));
                    setEndDate(clampDate(end));
                  }}
                  className="input input-sm w-full sm:flex-1 lg:w-[200px] lg:flex-none"
                  aria-label="Select month"
                />
              )}
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <Clock className="w-3 h-3" />
              Updated {lastUpdated}
            </span>
            <span className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold',
              currentBillCoverage >= 80
                ? 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                : currentBillCoverage >= 50
                  ? 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400'
                  : 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-400'
            )}>
              <TrendingUp className="w-3 h-3" />
              {currentBillCoverage.toFixed(0)}% collected · {formatCurrency(totalCollected)} of {formatCurrency(totalBilled)}
            </span>
            {pendingFlatsCount > 0 && (
              <button
                type="button"
                onClick={() => navigate('/reports/defaulters')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-100 dark:bg-red-950/30 text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-950/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                <AlertCircle className="w-3 h-3" />
                {pendingFlatsCount} flat{pendingFlatsCount !== 1 ? 's have' : ' has'} pending dues
              </button>
            )}
          </div>
          {periodTab === 'custom' && (
            <div className="flex flex-col gap-3 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-slate-500 mr-2">Quick ranges:</span>
                <div className="flex items-center gap-2">
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      const r = getThisMonthRange();
                      setStartDate(clampDate(r.start));
                      setEndDate(r.end);
                    }}
                  >This Month</button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      const r = getLastMonthRange();
                      setStartDate(clampDate(r.start));
                      setEndDate(clampDate(r.end));
                    }}
                  >Last Month</button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      const now = new Date();
                      const end = new Date(now.getFullYear(), now.getMonth(), 0);
                      const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
                      const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                      setStartDate(clampDate(fmt(start)));
                      setEndDate(fmt(end));
                    }}
                  >Last 3 Months</button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      const now = new Date();
                      const start = new Date(now.getFullYear(), 0, 1);
                      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                      const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                      setStartDate(clampDate(fmt(start)));
                      setEndDate(fmt(end));
                    }}
                  >Year to date</button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      const now = new Date();
                      const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
                      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
                      const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                      setStartDate(clampDate(fmt(start)));
                      setEndDate(fmt(end));
                    }}
                  >Last 12 Months</button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-xs font-medium text-slate-500 whitespace-nowrap">From</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    min={minDate}
                    className="input input-sm flex-1"
                  />
                </div>
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-xs font-medium text-slate-500 whitespace-nowrap">To</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    min={minDate}
                    className="input input-sm flex-1"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                {startDate && endDate && startDate > endDate && (
                  <div className="text-xs text-red-600">Invalid range: "From" must be before "To".</div>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      const r = getThisMonthRange();
                      setPeriodTab('this-month');
                      setSelectedMonth(r.start.slice(0, 7));
                      setStartDate(clampDate(r.start));
                      setEndDate(r.end);
                    }}
                  >Reset</button>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      // Re-clamp and apply current values
                      setStartDate(clampDate(startDate));
                      setEndDate(clampDate(endDate));
                    }}
                    disabled={!startDate || !endDate || startDate > endDate}
                  >Apply</button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Contextual Banners ────────────────────────────────────────── */}
        {!setupComplete ? (
          <SetupBanner />
        ) : (
          <>
            <BillingReminderBanner
              monthLabel={billingMonthLabel}
              isGenerated={isGeneratedForSelected}
              isLoading={billingStatusLoading}
              hasError={billingStatusError}
              onRetry={() => refetchBillingStatus()}
              isGenerating={Boolean(generateBilling.isPending)}
              zeroAmountFlatsCount={zeroAmountFlatsCount}
              onGenerate={
                // Only enable the banner's Generate Now action for admins — it will open the modal for the selected period
                isAdminRole(collectUserRoles(user))
                  ? () => {
                    if (selectedPeriod) setSelectedBillingPeriod(selectedPeriod);
                    setShowGenerateModal(true);
                  }
                  : undefined
              }
            />

            {/* Generate Bills Modal (Admin only) */}
            <Modal isOpen={showGenerateModal} onClose={() => setShowGenerateModal(false)} title="Generate Bills">
              <div className="p-6">
                <p className="text-sm text-slate-700 dark:text-slate-300 mb-3">
                  Generate maintenance bills for the selected period. This will create charges for all flats in the society.
                </p>
                <label className="text-xs font-medium text-slate-500">Billing Period</label>
                <input
                  type="month"
                  value={selectedBillingPeriod}
                  min={minMonth}
                  max={maxMonth}
                  onChange={(e) => {
                    const nextPeriod = clampMonth(e.target.value) ?? e.target.value;
                    setSelectedBillingPeriod(nextPeriod);
                  }}
                  className="input mt-2 mb-4 w-full"
                />
                <p className="text-xs text-slate-500">Default: {billingStatus?.currentMonth ?? 'current month'}</p>
              </div>
              <ModalFooter>
                <button className="btn btn-ghost" onClick={() => setShowGenerateModal(false)}>Cancel</button>
                <button
                  className="btn btn-primary"
                  onClick={() => setShowConfirmGenerate(true)}
                  disabled={Boolean(generateBilling.isPending)}
                >
                  {generateBilling.isPending ? 'Generating...' : `Generate for ${selectedBillingPeriod}`}
                </button>
              </ModalFooter>
            </Modal>

            {/* Confirmation modal before actual generate */}
            <Modal
              isOpen={showConfirmGenerate}
              onClose={() => setShowConfirmGenerate(false)}
              title="Confirm Generate Bills"
            >
              <div className="p-6">
                <p className="text-sm text-slate-700 dark:text-slate-300 mb-3">
                  You are about to generate maintenance bills for <strong>{formatPeriodLabel(selectedBillingPeriod)}</strong>.
                </p>
                <p className="text-xs text-slate-500">This will create charges for all active flats in the society. This action cannot be undone.</p>
              </div>
              <ModalFooter>
                <button className="btn btn-ghost" onClick={() => setShowConfirmGenerate(false)}>Cancel</button>
                <button
                  className="btn btn-danger"
                  onClick={async () => {
                    try {
                      await generateBilling.mutateAsync({ period: selectedBillingPeriod });
                      showToast(`Bills generated for ${selectedBillingPeriod}`, 'success');
                      setShowConfirmGenerate(false);
                      setShowGenerateModal(false);
                    } catch (err: any) {
                      showToast(err?.message || 'Failed to generate bills', 'error');
                    }
                  }}
                  disabled={Boolean(generateBilling.isPending)}
                >
                  {generateBilling.isPending ? 'Generating...' : `Confirm Generate`}
                </button>
              </ModalFooter>
            </Modal>
          </>
        )}

        {/* ── Primary financial KPIs ─────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => <KpiSkeleton key={i} />)
          ) : (
            <>
              <KpiCard
                label="Maintenance Billed"
                value={formatCurrency(totalBilled)}
                color="indigo"
                onClick={() => navigate('/reports/collection-summary')}
              />
              <KpiCard
                label="Maintenance Collected"
                value={formatCurrency(totalCollected)}
                color={collectionColor}
                progress={currentBillCoverage}
                progressLabel={`${currentBillCoverage.toFixed(1)}% of current bills`}
                onClick={() => navigate('/maintenance')}
              />
              <KpiCard
                label="Pending Dues"
                value={formatCurrency(periodOutstanding)}
                color={periodOutstanding > 0 ? 'red' : 'emerald'}
                sub={`${pendingFlatsCount} flat${pendingFlatsCount !== 1 ? 's' : ''} pending`}
                onClick={() => navigate('/reports/defaulters')}
              />
              <KpiCard
                label="Fund Balance at Period End"
                value={formatCurrency(presentBalance)}
                color={presentBalance >= 0 ? 'emerald' : 'red'}
                onClick={() => navigate('/reports/fund-ledger')}
              />
              <KpiCard
                label="Other Income"
                value={formatCurrency(snap?.other_income ?? 0)}
                color="indigo"
                onClick={() => navigate('/income')}
              />
            </>
          )}
        </div>

        {/* ── Quick Actions & Follow-Up ─────────────────────────────── */}
        <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_0.95fr] gap-4">
          <Card className="p-4 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Quick actions</h3>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Common tasks for daily society management</p>
              </div>
              <div className="rounded-full bg-emerald-50 dark:bg-emerald-950/30 p-2 text-emerald-600 dark:text-emerald-400">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { label: 'Record payment', icon: Wallet, route: '/maintenance' },
                { label: 'Add income', icon: Plus, route: '/income' },
                { label: 'Manage flats', icon: Home, route: '/flats' },
                { label: 'Add expense', icon: ArrowDownCircle, route: '/expenses' },
                { label: 'View dues', icon: ReceiptText, route: '/reports/defaulters' },
              ].map(({ label, icon: Icon, route }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => navigate(route)}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-2 transition hover:border-emerald-200 hover:bg-emerald-50 dark:hover:border-emerald-800 dark:hover:bg-emerald-950/20"
                >
                  <div className="flex items-center gap-2">
                    <div className="rounded-lg bg-white dark:bg-slate-900 p-1.5 shadow-sm">
                      <Icon className="w-3.5 h-3.5 text-slate-700 dark:text-slate-300" />
                    </div>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{label}</span>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-5 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Action required</h3>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Follow-ups for the selected period</p>
              </div>
            </div>
            <div className="space-y-2.5 text-sm">
              {hasBillingStatusForSelected && !isGeneratedForSelected && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900/40 dark:bg-amber-950/20 p-3 text-amber-700 dark:text-amber-300">
                  <div className="font-semibold">Billing has not been generated yet</div>
                  <div className="text-xs mt-1">Create the current month’s bills to keep maintenance tracking accurate.</div>
                </div>
              )}
              {zeroAmountFlatsCount > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900/40 dark:bg-red-950/20 p-3 text-red-700 dark:text-red-300">
                  <div className="font-semibold">{zeroAmountFlatsCount} flat{zeroAmountFlatsCount !== 1 ? 's' : ''} need a maintenance amount</div>
                  <div className="text-xs mt-1">Review flat settings so monthly billing stays consistent.</div>
                </div>
              )}
              {pendingFlatsCount > 0 && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50 p-3 text-slate-700 dark:text-slate-300">
                  <div className="font-semibold">{pendingFlatsCount} flat{pendingFlatsCount !== 1 ? 's' : ''} still have pending dues</div>
                  <div className="text-xs mt-1">Use the dues report to follow up quickly.</div>
                </div>
              )}
              {hasBillingStatusForSelected && isGeneratedForSelected && zeroAmountFlatsCount === 0 && pendingFlatsCount === 0 && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900/40 dark:bg-emerald-950/20 p-3 text-emerald-700 dark:text-emerald-300">
                  <div className="font-semibold">Everything looks on track</div>
                  <div className="text-xs mt-1">Bills are generated and there are no obvious follow-ups for the month.</div>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* ── Smart Insights ───────────────────────────────────────────── */}
        {!isLoading && insights.length > 0 && (
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2.5 px-0.5">💡 Smart Insights</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {insights.map((insight: string, idx: number) => {
                const style = getInsightStyle(insight);
                return (
                  <div key={idx} className={`flex items-start gap-2.5 px-4 py-3 rounded-xl border ${style.bg} ${style.border}`}>
                    <span className="mt-0.5">{style.icon}</span>
                    <p className={`text-xs font-medium leading-relaxed ${style.text}`}>{insight}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Charts + Occupancy ────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* Bar Chart — maintenance, other income and expenses */}
          <Card className="lg:col-span-2 p-5 rounded-2xl shadow-sm" data-testid="income-expense-chart">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">{trendWindow}-Month Cash Flow</h3>
            {isLoading ? (
              <ChartSkeleton height={260} />
            ) : trends.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[260px] gap-3 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <TrendingUp className="w-6 h-6 text-slate-400 dark:text-slate-500" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400">No trend data yet</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Appears once bills are created</p>
                </div>
              </div>
            ) : (
              <Suspense fallback={<ChartSkeleton height={260} />}>
                <ReactApexChart
                  type="bar"
                  height={260}
                  options={{
                    ...baseChartOptions,
                    plotOptions: { bar: { borderRadius: 5, columnWidth: '55%', borderRadiusApplication: 'end' } },
                    stroke: { show: true, width: 2, colors: ['transparent'] },
                    xaxis: {
                      categories: visibleTrends.map((t: any) => t.label),
                      axisBorder: { show: false },
                      axisTicks: { show: false },
                      labels: { style: dashboardAxisLabelStyle },
                    },
                    yaxis: {
                      labels: {
                        style: dashboardAxisLabelStyle,
                        formatter: (v: number) => currencyK(v),
                      },
                    },
                    grid: { ...baseGrid, strokeDashArray: 4, xaxis: { lines: { show: false } } },
                    fill: { opacity: 1 },
                    tooltip: {
                      y: { formatter: (v: number) => currencyTooltip(v) },
                      theme: 'light',
                    },
                    legend: { position: 'top', horizontalAlign: 'right', fontSize: '12px', labels: { colors: '#64748b' } },
                    colors: ['#10B981', '#6366F1', '#EF4444'],
                  }}
                  series={[
                    { name: 'Maintenance', data: visibleTrends.map((t: any) => t.income ?? 0) },
                    { name: 'Other income', data: visibleTrends.map((t: any) => t.other_income ?? 0) },
                    { name: 'Expense', data: visibleTrends.map((t: any) => t.expense ?? 0) },
                  ]}
                />
              </Suspense>
            )}
          </Card>

          {/* Flat Occupancy */}
          <OccupancyCard flats={flats} loading={flatsLoading} />
        </div>

        {/* ── Bottom Row: Pie + Dues + Activity ─────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* Expense Breakdown Donut */}
          <Card className="p-5 rounded-2xl shadow-sm" data-testid="expense-pie-chart">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Where Money Was Spent</h3>
            {isLoading ? (
              <ChartSkeleton height={220} />
            ) : expBreakdown.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[220px] gap-3 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <ArrowDownCircle className="w-6 h-6 text-slate-400 dark:text-slate-500" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400">No expenses yet</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Add expenses to see the breakdown</p>
                </div>
              </div>
            ) : (
              <div>
                <Suspense fallback={<ChartSkeleton height={200} />}>
                  <ReactApexChart
                    type="donut"
                    height={200}
                    options={{
                      ...baseChartOptions,
                      chart: { ...baseChartOptions.chart, animations: { speed: 400 } },
                      labels: expBreakdown.map((e: any) => e.category),
                      colors: CHART_COLORS,
                      plotOptions: { pie: { donut: { size: '65%', labels: { show: true, total: { show: true, label: 'Total', formatter: () => formatCurrency(snap?.total_expense ?? expBreakdown.reduce((s: number, e: any) => s + e.amount, 0)) } } } } },
                      legend: { show: false },
                      stroke: { width: 2 },
                      tooltip: { y: { formatter: (v: number) => currencyTooltip(v) }, theme: 'light' },
                    }}
                    series={expBreakdown.map((e: any) => e.amount)}
                  />
                </Suspense>
                <ul className="w-full mt-3 space-y-2">
                  {expBreakdown.slice(0, 5).map((item: any, i: number) => (
                    <li key={i} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-slate-600 dark:text-slate-400 truncate">
                        <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                        {item.category}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300 pl-2 tabular-nums">{item.percentage.toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          {/* Top five pending dues */}
          <Card className="p-5 rounded-2xl shadow-sm" data-testid="top-defaulters">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">Top 5 Pending Dues</h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-4">
              Showing 5 of {pendingFlatsCount} flats with outstanding balances
            </p>
            {isLoading ? (
              <ListSkeleton rows={5} />
            ) : topDefaulters.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[200px] text-center gap-3">
                <span className="text-3xl">🎉</span>
                <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">No outstanding balances</p>
                <p className="text-xs text-slate-400">All members are up to date</p>
              </div>
            ) : (
              <>
                <ul className="space-y-2">
                  {topDefaulters.map((d, i) => {
                    const isTop = i === 0;
                    return (
                      <li
                        key={d.flat_no}
                        onClick={() => navigate('/reports/defaulters')}
                        className={cn(
                          'flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-colors duration-150 group',
                          isTop
                            ? 'bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/40'
                            : 'bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-700/70'
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={cn(
                            'flex-shrink-0 text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center',
                            isTop ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300' : 'bg-slate-200 dark:bg-slate-600 text-slate-600 dark:text-slate-300'
                          )}>{i + 1}</span>
                          <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">Flat {d.flat_no}</span>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <span className={cn('text-sm font-semibold tabular-nums', isTop ? 'text-red-600 dark:text-red-400' : 'text-orange-600 dark:text-orange-400')}>
                            {formatCurrency(d.outstanding)}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => navigate('/reports/defaulters')}
                    className="flex-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center justify-center gap-1 py-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-colors"
                  >
                    View all dues <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => navigate('/maintenance')}
                    className="flex-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 flex items-center justify-center gap-1 py-2 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/20 transition-colors"
                  >
                    Record Payment →
                  </button>
                </div>
              </>
            )}
          </Card>

          {/* Recent Transactions */}
          <Card className="p-5 rounded-2xl shadow-sm" data-testid="recent-activity">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Transactions</h3>
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-4">Latest payments &amp; expenses</p>
            {isLoading ? (
              <ListSkeleton rows={6} />
            ) : recentActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[200px] gap-3 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <ReceiptText className="w-6 h-6 text-slate-400 dark:text-slate-500" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400">No transactions yet</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Payments and expenses will appear here</p>
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800" style={{ maxHeight: 260 }}>
                  {recentActivity.slice(0, 5).map((item, i) => (
                    <ActivityItem
                      key={i}
                      type={item.type}
                      description={item.type === 'payment' && !item.description.toLowerCase().startsWith('multiple') ? `Flat ${item.description}` : item.description}
                      amount={item.amount}
                      date={item.date}
                    />
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => navigate('/maintenance')}
                    className="flex-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-200 dark:hover:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-colors"
                  >
                    Payments <ChevronRight className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => navigate('/expenses')}
                    className="flex-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-orange-600 dark:hover:text-orange-400 flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-orange-200 dark:hover:border-orange-800 hover:bg-orange-50 dark:hover:bg-orange-950/20 transition-colors"
                  >
                    Expenses <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </>
            )}
          </Card>
        </div>

      </div>
    </DashboardLayout>
  );
}
