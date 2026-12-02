import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Calendar, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, ChevronUp, CreditCard, Edit, Eye, Home, IndianRupee, Lock, Plus, RotateCcw, Search, TrendingUp, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { flatsApi } from '../api/flatsApi';
import DashboardLayout from '../components/layout/DashboardLayout';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import Modal, { ModalFooter } from '../components/ui/Modal';
import PageHeader from '../components/ui/PageHeader';
import Select from '../components/ui/Select';
import { SignedBalanceDisplay } from '../components/ui/SignedBalanceDisplay';
import { useToast } from '../components/ui/Toast';
import Tooltip from '../components/ui/Tooltip';
import { useAuth } from '../contexts/AuthProvider';
import { useApiErrorToast } from '../hooks/useApiErrorHandler';
import { useCreateMaintenancePayment, useDeleteMaintenancePayment, useMaintenancePayments, useMaintenanceSummary, usePaymentModes, useUpdateMaintenancePayment } from '../hooks/useBilling';
import { useBillingStatus } from '../hooks/useBillingStatus';
import { useFlatFinancialSummary, useFlatLedger, useFlats } from '../hooks/useFlats';
import { useMaintenanceConfig } from '../hooks/useSocieties';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { resolvePaymentStatus } from '../lib/paymentStatus';
import { getMonthOptions as buildMonthOptions } from '../lib/periodFilters';
import { formatCurrency, formatDate, formatPeriodLabel } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';

const paymentSchema = z.object({
  flatPublicId: z.string().min(1, 'Please select a flat'),
  amount: z.string()
    .min(1, 'Amount is required')
    .refine(val => Number(val) > 0, { message: 'Amount must be greater than \u20b90' }),
  paymentModeId: z.string().min(1, 'Please select a payment mode'),
  paymentDate: z.string()
    .min(1, 'Payment date is required'),
  notes: z.string().max(500, 'Notes must be 500 characters or less').optional(),
});

type PaymentFormData = z.infer<typeof paymentSchema>;

function getCurrentMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getFYStartDateString(): string {
  const now = new Date();
  const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${fyStartYear}-04-01`;
}

function getTodayDateString(): string {
  return new Date().toISOString().split('T')[0];
}

function getDefaultPaymentDateForPeriod(periodValue: string): string {
  if (!/^\d{4}-\d{2}$/.test(periodValue)) return getTodayDateString();
  const today = getTodayDateString();
  return today.slice(0, 7) === periodValue ? today : `${periodValue}-01`;
}

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function normalizeBillStatus(status?: string) {
  return (status || '').trim().toLowerCase();
}


/**
 * Editing lock: payment details older than 30 days cannot be edited.
 * Reversal remains available because it is the auditable correction path for
 * historical receipts and is implemented atomically by the backend.
 */
function isPaymentEditLocked(payment: any): boolean {
  if (!payment?.paymentDate) return false;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  return new Date(payment.paymentDate) < cutoff;
}

function isPaymentReversed(payment: any): boolean {
  return Boolean(payment?.isReversed || payment?.reversedAt);
}

function MtSortIcon({ field, sortField, sortDir }: { field: 'paymentDate' | 'flatNumber' | 'amount'; sortField: string; sortDir: string }) {
  if (sortField !== field) return <ChevronsUpDown className="w-3 h-3 ml-1 opacity-40" />;
  return sortDir === 'asc'
    ? <ChevronUp className="w-3 h-3 ml-1" />
    : <ChevronDown className="w-3 h-3 ml-1" />;
}

export default function Maintenance() {
  const { minDate, minMonth, clampMonth } = useSocietyPeriodBounds();
  const [showAddModal, setShowAddModal] = useState(false);
  const [period, setPeriod] = useState(getCurrentMonth());
  const monthOptions = useMemo(
    () => buildMonthOptions(minMonth, minMonth ? 6 : 24),
    [minMonth]
  );
  // New: formError state for business/general errors
  const [formError, setFormError] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [flatFilter, setFlatFilter] = useState('all');
  const [sortField, setSortField] = useState<'paymentDate' | 'flatNumber' | 'amount'>('paymentDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 10; // Rows shown per page in the table

  useEffect(() => {
    const clamped = clampMonth(period);
    if (clamped !== period) {
      setPeriod(clamped);
    }
  }, [period, clampMonth]);

  const toggleSort = (field: 'paymentDate' | 'flatNumber' | 'amount') => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };



  // SortIcon is defined at module level as MtSortIcon — see above
  const [selectedPayment, setSelectedPayment] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [viewTarget, setViewTarget] = useState<any>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [flatSearch, setFlatSearch] = useState('');
  const [flatDropdownOpen, setFlatDropdownOpen] = useState(false);
  const [allocationAmounts, setAllocationAmounts] = useState<Record<string, string>>({});
  const [openingBalanceAllocationAmounts, setOpeningBalanceAllocationAmounts] = useState<Record<string, string>>({});
  const [advanceAmount, setAdvanceAmount] = useState('');
  const flatComboboxRef = useRef<HTMLDivElement>(null);
  const flatSearchInputRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const { showToast } = useToast();
  const { showErrorToast } = useApiErrorToast();

  // Reset to page 1 whenever the selected period changes to avoid showing stale pages
  useEffect(() => { setCurrentPage(1); }, [period]);

  // useForm must be declared before data fetches so watch() values (e.g. paymentDateValue)
  // are available for hooks that depend on them (e.g. duplicate-payment period fetch).
  const { register, handleSubmit, formState: { errors, isSubmitting }, reset, watch, setValue, setError } = useForm<PaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      flatPublicId: '',
      amount: '',
      paymentModeId: '',
      paymentDate: new Date().toISOString().split('T')[0],
      notes: '',
    },
  });

  // Handlers for the two save actions in the Add Payment modal
  const handleSaveAdd = handleSubmit((data: PaymentFormData) => onSubmit(data, { closeAfterSave: false }));
  const handleSaveClose = handleSubmit((data: PaymentFormData) => onSubmit(data, { closeAfterSave: true }));

  const paymentDateValue = watch('paymentDate');
  // Derive the billing period from the entered payment date (YYYY-MM).
  // Falls back to current month so duplicate-detection still works when no date is typed yet.
  const enteredPeriod = paymentDateValue ? paymentDateValue.substring(0, 7) : getCurrentMonth();

  // Fetch data
  const { data: payments = [], isLoading: paymentsLoading } = useMaintenancePayments(period, currentPage, PAGE_SIZE);
  const { data: nextPagePayments = [] } = useMaintenancePayments(
    period,
    currentPage + 1,
    PAGE_SIZE,
    { enabled: payments.length === PAGE_SIZE }
  );
  const { data: summary, isLoading: summaryLoading } = useMaintenanceSummary(period);
  const { data: billingStatus } = useBillingStatus();
  const { data: flats = [] } = useFlats();
  const { data: maintenanceConfig } = useMaintenanceConfig(user?.societyId || '');
  const {
    data: paymentModes = [],
    isLoading: paymentModesLoading,
    error: paymentModesError,
  } = usePaymentModes();
  const createPayment = useCreateMaintenancePayment();
  const updatePayment = useUpdateMaintenancePayment();
  const deletePayment = useDeleteMaintenancePayment();

  // Ensure arrays are always arrays to guard against unexpected API response shapes
  const safeFlats = Array.isArray(flats) ? flats : [];
  const safePaymentModes = Array.isArray(paymentModes) ? paymentModes : [];

  // Fetch payments for the period matching the entered payment date, so duplicate detection
  // correctly catches "already recorded for April" when entering a backdated April payment.
  // Use the actual flat count as page size so all payments are fetched regardless of society size.
  // safeFlats must be declared before this line.
  const duplicateCheckPageSize = Math.max(safeFlats.length, 200);
  const { data: allCurrentPeriodPayments = [] } = useMaintenancePayments(
    enteredPeriod, 1, duplicateCheckPageSize,
    { enabled: showAddModal && !isEditing }
  );

  const maintenanceOnlyCurrentPeriodPayments = useMemo(
    () => allCurrentPeriodPayments.filter((p) => (p.category ?? 'maintenance') === 'maintenance'),
    [allCurrentPeriodPayments]
  );

  const flatOwnerMap = useMemo(
    () => new Map(safeFlats.map(f => [f.publicId, f.ownerName])),
    [safeFlats]
  );



  // Pre-fill the amount field from the society's default monthly charge when opening the add modal
  useEffect(() => {
    if (showAddModal && !isEditing && maintenanceConfig?.defaultMonthlyCharge) {
      setValue('amount', String(maintenanceConfig.defaultMonthlyCharge));
    }
  }, [showAddModal, isEditing, maintenanceConfig?.defaultMonthlyCharge]);

  // Watch remaining form fields needed for UI logic
  const selectedFlatPublicId = watch('flatPublicId');
  const paymentAmount = watch('amount');
  const { data: selectedFlatLedger } = useFlatLedger(selectedFlatPublicId || undefined);
  // The current ledger endpoint returns `entries`; bill-selection support is
  // rendered only when a compatible `{ bills: [...] }` payload is available.
  // This prevents older/live API responses from crashing the payment screen.
  const selectableLedgerBills = Array.isArray((selectedFlatLedger as any)?.bills)
    ? (selectedFlatLedger as any).bills
    : [];
  const selectableOpeningBalances = Array.isArray((selectedFlatLedger as any)?.openingBalances)
    ? (selectedFlatLedger as any).openingBalances.filter((item: any) => Number(item.remainingAmount) > 0)
    : [];
  const { data: flatSummary } = useFlatFinancialSummary(
    selectedFlatPublicId || undefined
  );
  const outstandingAmount = flatSummary?.totalOutstanding ?? 0;
  const hasZeroOutstanding = flatSummary != null && flatSummary.totalOutstanding === 0;
  // Backend guarantees totalOutstanding is non-negative; no credit state with new model
  const paymentAmountNumber = Number(paymentAmount || 0);
  const selectedAllocationTotal = Object.values(allocationAmounts)
    .reduce((sum, value) => sum + (Number(value) || 0), 0);
  const selectedOpeningBalanceTotal = Object.values(openingBalanceAllocationAmounts)
    .reduce((sum, value) => sum + (Number(value) || 0), 0);
  const advanceAmountNumber = Number(advanceAmount || 0);
  const allocationTotalMatchesReceipt = Math.abs(
    selectedAllocationTotal + selectedOpeningBalanceTotal + advanceAmountNumber - paymentAmountNumber
  ) < 0.005;
  const hasExplicitAllocationData = selectableLedgerBills.length > 0 || selectableOpeningBalances.length > 0;

  useEffect(() => {
    if (!isEditing) {
      setAllocationAmounts({});
      setOpeningBalanceAllocationAmounts({});
      setAdvanceAmount('');
    }
  }, [selectedFlatPublicId, isEditing]);
  // In edit mode the existing payment is already deducted from totalOutstanding,
  // so add it back to get the true "before this payment" balance for the preview.
  const originalPaymentAmount = isEditing && selectedPayment ? (selectedPayment.amount ?? 0) : 0;
  const effectiveOutstanding = outstandingAmount + originalPaymentAmount;
  const outstandingReduction = hasExplicitAllocationData && !isEditing
    ? selectedAllocationTotal + selectedOpeningBalanceTotal
    : paymentAmountNumber;
  const effectiveOutstandingAfterPayment = Math.max(
    effectiveOutstanding - outstandingReduction,
    0
  );

  // Flats that already have at least one payment recorded in the entered period.
  const alreadyPaidFlatIds = useMemo(
    () => new Set(
      maintenanceOnlyCurrentPeriodPayments
        .filter((p) => (p.paymentDate || '').slice(0, 7) === enteredPeriod)
        .map((p) => p.flatPublicId)
    ),
    [maintenanceOnlyCurrentPeriodPayments, enteredPeriod]
  );

  // True when the flat already has a payment recorded for the entered period.
  // This is informational only; multiple installments in the same period are valid.
  const isDuplicatePayment = !isEditing && !!selectedFlatPublicId &&
    alreadyPaidFlatIds.has(selectedFlatPublicId);

  // Guard against any backend period leakage: only keep rows whose payment date
  // falls in the selected month for table/filter rendering.
  const periodScopedPayments = useMemo(
    () => payments.filter((p) =>
      (p.paymentDate || '').slice(0, 7) === period &&
      ((p.category ?? 'maintenance') === 'maintenance')
    ),
    [payments, period]
  );

  const paymentFlatIds = useMemo(
    () => [...new Set(periodScopedPayments.map((p) => p.flatPublicId).filter(Boolean))],
    [periodScopedPayments]
  );

  const { data: paymentFlatBulkSummaries = [] } = useQuery({
    queryKey: ['flat-financial-summary-bulk', paymentFlatIds],
    queryFn: () => flatsApi.getBulkFinancialSummary(paymentFlatIds),
    staleTime: 30_000,
    enabled: paymentFlatIds.length > 0,
  });

  const paymentFlatOutstandingNowMap = useMemo(() => {
    const map = new Map<string, number>();
    paymentFlatBulkSummaries.forEach((s) => {
      if (s.flatPublicId) map.set(s.flatPublicId, s.totalOutstanding);
    });
    return map;
  }, [paymentFlatBulkSummaries]);
  const paymentBalanceById = useMemo(() => {
    const grouped = new Map<string, any[]>();
    periodScopedPayments.forEach((payment) => {
      const list = grouped.get(payment.flatPublicId) || [];
      list.push(payment);
      grouped.set(payment.flatPublicId, list);
    });

    const result = new Map<string, { before: number; after: number; status: 'Cleared' | 'Unpaid' | 'Partial' }>();
    grouped.forEach((flatPayments, flatPublicId) => {
      const outstandingNow = paymentFlatOutstandingNowMap.get(flatPublicId);
      if (outstandingNow == null) return;

      const chronological = [...flatPayments].sort(
        (a, b) => new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime()
      );

      // Check if all payments in this group have the backend-supplied outstandingAfterPayment.
      // If so, use it directly   it is the authoritative snapshot from the time of allocation.
      const allHaveBackendValue = chronological.every(
        (p) => p.outstandingAfterPayment != null
      );

      if (allHaveBackendValue) {
        chronological.forEach((payment) => {
          const after = payment.outstandingAfterPayment as number;
          const before = after + (payment.amount || 0);
          const status: 'Cleared' | 'Unpaid' | 'Partial' =
            after === 0 ? 'Cleared' : after < before ? 'Partial' : 'Unpaid';
          result.set(payment.publicId, { before, after, status });
        });
        return;
      }

      // Fallback: reconstruct balances from current outstanding for older records
      // created before outstandingAfterPayment was persisted by the backend.
      const totalPaidInList = chronological.reduce((sum, p) => sum + (p.amount || 0), 0);
      let runningDue = Math.max(outstandingNow + totalPaidInList, 0);

      chronological.forEach((payment) => {
        const before = runningDue;
        const after = Math.max(before - (payment.amount || 0), 0);
        // If the flat is now fully settled, every payment contributed to clearing it.
        const status: 'Cleared' | 'Unpaid' | 'Partial' =
          outstandingNow === 0
            ? 'Cleared'
            : after === 0
              ? 'Cleared'
              : after < before
                ? 'Partial'
                : 'Unpaid';
        result.set(payment.publicId, { before, after, status });
        runningDue = after;
      });
    });

    return result;
  }, [periodScopedPayments, paymentFlatOutstandingNowMap]);

  const onSubmit = async (data: PaymentFormData, optionsOrEvent?: any) => {
    // Accept either an options object or an event (from react-hook-form).
    const options: { closeAfterSave?: boolean } | undefined = (optionsOrEvent && typeof optionsOrEvent === 'object' && 'closeAfterSave' in optionsOrEvent)
      ? optionsOrEvent as { closeAfterSave?: boolean }
      : undefined;

    if (localSubmitting) return;
    setLocalSubmitting(true);
    setFormError(null); // Reset error at start
    try {
      if (!user) {
        setFormError('User not authenticated');
        return;
      }

      // Keep the client-side rule aligned with the backend: the society
      // onboarding date, not the Indian financial-year start, is the earliest
      // valid ledger date.
      if (minDate && data.paymentDate < minDate) {
        setError('paymentDate', {
          type: 'validate',
          message: `Payment date cannot be before the society onboarding date (${minDate}).`,
        });
        return;
      }

      if (isEditing && selectedPayment) {
        // Update payment
        await updatePayment.mutateAsync({
          publicId: selectedPayment.publicId,
          payload: {
            amount: Number(data.amount),
            paymentDate: new Date(data.paymentDate).toISOString(),
            paymentModeCode: data.paymentModeId,
            notes: data.notes || undefined,
          }
        });
        showToast('Payment updated successfully', 'success');
        setShowAddModal(false);
        setIsEditing(false);
        setSelectedPayment(null);
        setFormError(null);
        reset();
      } else {
        // Enforce the receipt equation only when the API supplied selectable
        // bill rows. The current ledger endpoint returns entries instead of
        // bill IDs, so the backend's existing allocation fallback remains
        // valid when no explicit allocation UI is available.
        if (hasExplicitAllocationData && !allocationTotalMatchesReceipt) {
          setFormError('Cash received must equal bill allocations plus advance.');
          return;
        }
        const idempotencyKey = generateIdempotencyKey();

        await createPayment.mutateAsync({
          payload: {
            flatPublicId: data.flatPublicId,
            amount: Number(data.amount),
            paymentDate: new Date(data.paymentDate).toISOString(),
            paymentModeId: data.paymentModeId,
            paymentModeCode: data.paymentModeId,
            notes: data.notes || undefined,
            // Only send explicit allocation fields when the API supplied
            // selectable bills. Omitting them preserves the backend's safe
            // automatic-allocation path for older ledger responses.
            ...(hasExplicitAllocationData
              ? {
                  allocations: Object.entries(allocationAmounts)
                    .filter(([, value]) => Number(value) > 0)
                    .map(([billPublicId, value]) => ({ billPublicId, amount: Number(value) })),
                  openingBalanceAllocations: Object.entries(openingBalanceAllocationAmounts)
                    .filter(([, value]) => Number(value) > 0)
                    .map(([adjustmentPublicId, value]) => ({ adjustmentPublicId, amount: Number(value) })),
                  advanceAmount: advanceAmountNumber,
                }
              : {}),
          },
          idempotencyKey,
        });

        showToast('Payment recorded and allocated successfully', 'success');

        // After successful create: either close the modal or keep it open to add another.
        // Preserve payment date and payment mode for convenience, but clear flat, amount and notes.
        if (options?.closeAfterSave) {
          setShowAddModal(false);
          // fully reset form state
          reset();
        } else {
          reset({
            flatPublicId: '',
            amount: '',
            paymentModeId: data.paymentModeId,
            paymentDate: data.paymentDate,
            notes: '',
          });
          setAllocationAmounts({});
          setOpeningBalanceAllocationAmounts({});
          setAdvanceAmount('');
          // clear selection UI state
          setFlatSearch('');
          setFlatDropdownOpen(false);
        }
      }
    } catch (error: any) {
      // Prefer formError for business/general errors
      if (error?.response?.data) {
        const message = error.response.data.message || 'Failed to save payment';
        // If there are no fieldErrors, treat as general error
        if (!error.response.data.errors || error.response.data.errors.length === 0) {
          setFormError(message);
        }
        showErrorToast({
          ok: false,
          message,
          code: error.response.data.code,
          fieldErrors: error.response.data.errors?.reduce(
            (acc: any, err: any) => {
              acc[err.field] = err.messages;
              return acc;
            },
            {}
          ),
          traceId: error.response.data.traceId,
        });
      } else {
        setFormError(error?.message || 'Failed to save payment. Please try again.');
        showToast(error?.message || 'Failed to save payment. Please try again.', 'error');
      }
    } finally {
      setLocalSubmitting(false);
    }
  };

  const openEditModal = (payment: any) => {
    setSelectedPayment(payment);
    setIsEditing(true);
    // Resolve the mode code: prefer stored code, fall back to lookup by display name
    const resolvedModeCode =
      payment.paymentModeCode ||
      safePaymentModes.find(
        (m) => m.displayName.toLowerCase() === (payment.paymentModeName || '').toLowerCase()
      )?.code ||
      '';
    reset({
      flatPublicId: payment.flatPublicId,
      amount: String(payment.amount),
      paymentModeId: resolvedModeCode,
      paymentDate: payment.paymentDate.split('T')[0],
      notes: payment.notes || payment.referenceNumber || '',
    });
    setShowAddModal(true);
  };

  const handleDelete = async () => {
    if (isPaymentReversed(deleteTarget)) {
      showToast('This receipt has already been reversed.', 'error');
      setShowDeleteModal(false);
      setDeleteTarget(null);
      return;
    }
    try {
      await deletePayment.mutateAsync(deleteTarget.publicId);
      showToast('Receipt reversed successfully', 'success');
      setShowDeleteModal(false);
      setDeleteTarget(null);
    } catch (error: any) {
      if (error?.response?.data) {
        showErrorToast({
          ok: false,
          message: error.response.data.message || 'Failed to reverse receipt',
          code: error.response.data.code,
          fieldErrors: error.response.data.errors?.reduce(
            (acc: any, err: any) => {
              acc[err.field] = err.messages;
              return acc;
            },
            {}
          ),
          traceId: error.response.data.traceId,
        });
      } else {
          showToast(error?.message || 'Failed to reverse receipt. Please try again.', 'error');
      }
    }
  };

  // Filter by search query after client-side period scoping.
  const searchFilteredPayments = useMemo(
    () =>
      searchQuery
        ? periodScopedPayments.filter(p => {
          const q = searchQuery.toLowerCase();
          const ownerName = (flatOwnerMap.get(p.flatPublicId) || '').toLowerCase();
          const paymentDate = (p.paymentDate || '').toLowerCase();
          const amountText = String(p.amount || '').toLowerCase();
          const modeName = (p.paymentModeName || '').toLowerCase();
          const forMonth = /^\d{4}-\d{2}$/.test((p.paymentDate || '').slice(0, 7))
            ? formatPeriodLabel((p.paymentDate || '').slice(0, 7), '', 'short').toLowerCase()
            : '';
          const statusText = normalizeBillStatus(p.billStatus || '').toLowerCase();

          return (
            (p.flatNumber || '').toLowerCase().includes(q) ||
            ownerName.includes(q) ||
            paymentDate.includes(q) ||
            amountText.includes(q) ||
            modeName.includes(q) ||
            statusText.includes(q) ||
            forMonth.includes(q) ||
            (p.notes || '').toLowerCase().includes(q) ||
            (p.referenceNumber || '').toLowerCase().includes(q) ||
            (p.recordedByName || '').toLowerCase().includes(q)
          );
        })
        : periodScopedPayments,
    [periodScopedPayments, searchQuery, flatOwnerMap]
  );

  const filteredPayments = useMemo(
    () =>
      searchFilteredPayments.filter((payment) => {
        if (flatFilter !== 'all' && payment.flatPublicId !== flatFilter) return false;
        return true;
      }),
    [searchFilteredPayments, flatFilter]
  );

  const sortedPayments = useMemo(
    () =>
      [...filteredPayments].sort((a, b) => {
        let cmp = 0;
        if (sortField === 'paymentDate') {
          cmp = new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime();
        } else if (sortField === 'flatNumber') {
          cmp = (a.flatNumber || '').localeCompare(b.flatNumber || '', undefined, { numeric: true });
        } else if (sortField === 'amount') {
          cmp = a.amount - b.amount;
        }
        return sortDir === 'asc' ? cmp : -cmp;
      }),
    [filteredPayments, sortField, sortDir]
  );

  const periodScopedNextPagePayments = useMemo(
    () => nextPagePayments.filter((p) => (p.paymentDate || '').slice(0, 7) === period),
    [nextPagePayments, period]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    flatFilter !== 'all';

  const clearAllFilters = () => {
    setSearchQuery('');
    setFlatFilter('all');
    setCurrentPage(1);
  };

  // Reset to page 1 whenever filters or sort change to avoid showing an empty page
  useEffect(() => { setCurrentPage(1); }, [searchQuery, flatFilter, sortField, sortDir]);

  // Server-side pagination: detect next-page existence by prefetching one page ahead.
  // This avoids false "next" visibility when the current page has exactly PAGE_SIZE rows.
  // NOTE: sort and filter are applied client-side on the current page only. When filters are
  // active across multiple pages, results may be incomplete   this is a known limitation of
  // server-side pagination without a total-count endpoint.
  const hasNextPage = periodScopedPayments.length === PAGE_SIZE && periodScopedNextPagePayments.length > 0;
  const pagedPayments = sortedPayments;

  return (
    <DashboardLayout title="Maintenance Payments">
      <div className="space-y-4 sm:space-y-6">
        {/* Page Header */}
        <PageHeader
          title="Maintenance Payments"
          description="Track and manage maintenance fee payments"
          icon={CreditCard}
          actions={
            isAdmin && period >= getFYStartDateString().substring(0, 7) && (
              <Button
                size="md"
                onClick={() => {
                  setIsEditing(false);
                  setSelectedPayment(null);
                  reset({
                    flatPublicId: '',
                    amount: '',
                    paymentModeId: '',
                    paymentDate: getDefaultPaymentDateForPeriod(period),
                    notes: '',
                  });
                  setShowAddModal(true);
                }}
              >
                <Plus className="w-4 h-4" />
                Add Payment
              </Button>
            )
          }
        />

        {/* -- Period Selector + Summary Cards ------------------------------ */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          {/* Period header bar */}
          <div className="flex flex-col gap-2 px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-emerald-50/80 via-white to-teal-50/70 dark:from-emerald-950/20 dark:via-slate-900 dark:to-teal-950/10 sm:flex-row sm:items-center sm:justify-between lg:py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center flex-shrink-0 lg:w-7 lg:h-7">
                  <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="min-w-0 flex items-baseline gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 whitespace-nowrap">Period</p>
                  <p className="text-base font-bold text-slate-900 dark:text-white leading-tight lg:text-[15px] truncate">{monthOptions.find((option) => option.value === period)?.label || period}</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 self-start sm:self-auto">
              {/* Prev month button */}
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  const idx = monthOptions.findIndex(o => o.value === period);
                  if (idx < monthOptions.length - 1) setPeriod(monthOptions[idx + 1].value);
                }}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-30 lg:p-1.5"
                disabled={monthOptions.findIndex(o => o.value === period) >= monthOptions.length - 1}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Styled select */}
              <div className="relative">
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-2 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white/90 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-colors hover:border-emerald-400 dark:hover:border-emerald-500 shadow-sm lg:py-1.5"
                >
                  {monthOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <ChevronRight className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none rotate-90" />
              </div>

              {/* Next month button */}
              <button
                type="button"
                aria-label="Next month"
                onClick={() => {
                  const idx = monthOptions.findIndex(o => o.value === period);
                  if (idx > 0) setPeriod(monthOptions[idx - 1].value);
                }}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-30 lg:p-1.5"
                disabled={monthOptions.findIndex(o => o.value === period) <= 0}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Summary stat strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-slate-50/40 dark:bg-slate-900/20 lg:gap-2.5 lg:p-3">

            {/* Total Charges */}
            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900 px-4 py-3 shadow-sm min-w-0 lg:gap-2.5 lg:px-3 lg:py-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center flex-shrink-0 lg:w-8 lg:h-8">
                <IndianRupee className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 truncate">Total Charges</p>
                <p className="text-base font-bold text-slate-900 dark:text-white leading-tight mt-0.5 lg:text-sm">
                  {summaryLoading ? <span className="text-slate-300">…</span> : formatCurrency(summary?.totalCharges || 0)}
                </p>
              </div>
            </div>

            {/* Collected */}
            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900 px-4 py-3 shadow-sm min-w-0 lg:gap-2.5 lg:px-3 lg:py-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center flex-shrink-0 lg:w-8 lg:h-8">
                <CreditCard className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 truncate">Collected</p>
                <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 leading-tight mt-0.5 lg:text-sm">
                  {summaryLoading ? <span className="text-slate-300">…</span> : formatCurrency(summary?.totalCollected || 0)}
                </p>
              </div>
            </div>

            {/* Outstanding Balance */}
            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900 px-4 py-3 shadow-sm min-w-0 lg:gap-2.5 lg:px-3 lg:py-2.5">
              <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0 lg:w-8 lg:h-8">
                <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 truncate">Outstanding Balance</p>
                <p className={`text-base font-bold leading-tight mt-0.5 lg:text-sm ${(summary?.totalOutstanding || 0) > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-400 dark:text-slate-500'
                  }`}>
                  {summaryLoading ? <span className="text-slate-300">…</span> : formatCurrency(summary?.totalOutstanding || 0)}
                </p>
              </div>
            </div>

            {/* Collection % */}
            <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900 px-4 py-3 shadow-sm min-w-0 lg:gap-2.5 lg:px-3 lg:py-2.5">
              <div className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center flex-shrink-0 lg:w-8 lg:h-8">
                <TrendingUp className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400 truncate">Collection Rate</p>
                {summaryLoading ? (
                  <p className="text-base font-bold text-slate-300 mt-0.5 lg:text-sm">…</p>
                ) : (summary?.totalCharges || 0) === 0 ? (
                  <p className="text-base font-bold text-slate-400 dark:text-slate-500 mt-0.5 lg:text-sm">N/A</p>
                ) : (
                  <>
                    <p className="text-base font-bold text-teal-600 dark:text-teal-400 leading-tight mt-0.5 lg:text-sm">
                      {(summary?.collectionPercentage || 0).toFixed(1)}%
                    </p>
                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-1.5 overflow-hidden lg:mt-1">
                      <div
                        className="bg-teal-500 h-full rounded-full transition-all duration-700"
                        style={{ width: `${Math.min(summary?.collectionPercentage || 0, 100)}%` }}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

          </div>{/* end stat strip */}

          {/* No-bills warning inside the card */}
          {!summaryLoading &&
            (summary?.totalCharges || 0) === 0 &&
            !(billingStatus?.isGenerated && period === billingStatus?.currentMonth) && (
              <div className="flex items-start gap-2.5 border-t border-amber-100 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/20 px-4 py-2.5">
                <AlertCircle className="w-4 h-4 text-amber-500 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  <span className="font-semibold">No bills generated for this period.</span>{' '}
                  Charges, pending amounts and collection rate will show once bills are generated.{' '}
                  <Link to="/dashboard" className="font-semibold underline underline-offset-2 hover:text-amber-900 dark:hover:text-amber-100 transition-colors">Generate Bills &rarr;</Link>
                </p>
              </div>
            )}

        </div>{/* end period+cards section */}

        {/* Payment History Table */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
          {/* Table Toolbar */}
          <div className="flex flex-col gap-3 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Payment Records</h3>
              {!paymentsLoading && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded-full">
                    {filteredPayments.length} {filteredPayments.length === 1 ? 'entry' : 'entries'}
                  </span>
                  {hasActiveFilters && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      of {payments.length}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5 xl:justify-end">
              <div className="relative w-full sm:w-[220px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search flat, owner, date, amount, mode, status, month..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input pl-9 py-1.5 text-sm w-full"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">Flat</span>
                <select
                  value={flatFilter}
                  onChange={(e) => setFlatFilter(e.target.value)}
                  className="min-w-[150px] max-w-[220px] w-full text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                >
                  <option value="all">All Flats</option>
                  {safeFlats.map((flat) => (
                    <option key={flat.publicId} value={flat.publicId}>
                      {flat.flatNo}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 whitespace-nowrap"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {paymentsLoading ? (
            <div className="py-20">
              <LoadingSpinner centered />
            </div>
          ) : filteredPayments.length === 0 && periodScopedPayments.length > 0 ? (
            <div className="px-6 py-14 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No records match the current filters
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try changing search text or flat selection.
              </p>
              <div>
                <Button size="sm" variant="outline" onClick={clearAllFilters}>
                  Reset filters
                </Button>
              </div>
            </div>
          ) : filteredPayments.length === 0 ? (
            <div className="py-16">
              <EmptyState
                icon={CreditCard}
                title="No payments found"
                description="Record your first payment to get started"
                action={isAdmin && period >= getFYStartDateString().substring(0, 7) ? {
                  label: 'Add Payment',
                  onClick: () => {
                    setIsEditing(false);
                    setSelectedPayment(null);
                    reset({
                      flatPublicId: '',
                      amount: '',
                      paymentModeId: '',
                      paymentDate: getDefaultPaymentDateForPeriod(period),
                      notes: '',
                    });
                    setShowAddModal(true);
                  },
                  icon: Plus,
                } : undefined}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px]">
                <thead>
                  <tr className="bg-emerald-800 dark:bg-emerald-950 border-b border-emerald-700 dark:border-emerald-900 divide-x divide-emerald-700 dark:divide-emerald-900">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-100 uppercase tracking-wider">
                      <button
                        type="button"
                        onClick={() => toggleSort('flatNumber')}
                        className="inline-flex items-center rounded focus:outline-none focus:ring-2 focus:ring-white/60"
                        aria-label={`Sort by flat number (${sortField === 'flatNumber' && sortDir === 'asc' ? 'ascending' : 'descending'})`}
                      >
                        Flat <MtSortIcon field="flatNumber" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-100 uppercase tracking-wider">Paid Date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-100 uppercase tracking-wider">Owner</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-slate-100 uppercase tracking-wider">
                      <button
                        type="button"
                        onClick={() => toggleSort('amount')}
                        className="inline-flex items-center justify-end w-full rounded focus:outline-none focus:ring-2 focus:ring-white/60"
                        aria-label={`Sort by amount (${sortField === 'amount' && sortDir === 'asc' ? 'ascending' : 'descending'})`}
                      >
                        Amount <MtSortIcon field="amount" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-100 uppercase tracking-wider">Mode</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-100 uppercase tracking-wider">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-100 uppercase tracking-wider">For Month</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-slate-100 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedPayments.map((payment) => {
                    const ownerName = flatOwnerMap.get(payment.flatPublicId);
                    const balance = paymentBalanceById.get(payment.publicId);
                    return (
                      <tr
                        key={payment.publicId}
                        onClick={() => { setViewTarget(payment); setShowViewModal(true); }}
                        className="group cursor-pointer transition-all duration-150 divide-x divide-slate-100 dark:divide-slate-700/60 even:bg-slate-50/40 dark:even:bg-slate-900/10 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          <div className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50">
                            <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                              {payment.flatNumber || '-'}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          <span className="text-sm text-slate-700 dark:text-slate-300">{formatDate(payment.paymentDate)}</span>
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          {ownerName ? (
                            <span className="text-sm text-slate-700 dark:text-slate-300 truncate max-w-[130px] block">{ownerName}</span>
                          ) : (
                            <span className="text-sm text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap text-right">
                          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(payment.amount)}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {payment.paymentModeName || '—'}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          {(() => {
                            if (isPaymentReversed(payment)) {
                              return (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                  Reversed
                                </span>
                              );
                            }
                            // Prefer the authoritative billStatus from the API.
                            // Fall back to the client-computed balance status for advance/OB rows
                            // (no bill linked) or older records that predate the field.
                            const apiStatus = payment.billStatus
                              ? normalizeBillStatus(payment.billStatus)
                              : null;

                            const displayStatus = resolvePaymentStatus({
                              apiStatus,
                              computedStatus: balance?.status,
                              paymentAmount: payment.amount,
                            });

                            const statusClass =
                              displayStatus === 'Cleared'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : displayStatus === 'Partial'
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                  : displayStatus === 'Overdue'
                                    ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300';

                            return (
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusClass}`}>
                                {displayStatus}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="px-3 py-1.5 w-[140px]">
                          {(() => {
                            const paymentPeriod = (payment.paymentDate || '').slice(0, 7);
                            if (!paymentPeriod) return <span className="text-xs text-slate-400">-</span>;
                            return (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                {formatPeriodLabel(paymentPeriod, '', 'short')}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap w-[118px]" onClick={e => e.stopPropagation()}>
                          <div className="flex gap-1 justify-center items-center">
                            <button
                              aria-label="View payment details"
                              onClick={(e) => { e.stopPropagation(); setViewTarget(payment); setShowViewModal(true); }}
                              className="inline-flex items-center justify-center w-7 h-7 rounded-lg transition-all duration-200
                                         bg-slate-100 text-slate-600 hover:bg-slate-200 hover:scale-110
                                         dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600
                                         focus:outline-none focus:ring-2 focus:ring-slate-400/50"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {isAdmin && (<>
                              {(payment.allocations?.length ?? 0) > 0 || isPaymentEditLocked(payment) || isPaymentReversed(payment) ? (
                                <Tooltip
                                  content={
                                    isPaymentReversed(payment)
                                      ? 'This receipt has already been reversed.'
                                      : isPaymentEditLocked(payment)
                                      ? 'Payments older than 30 days cannot be edited.'
                                      : 'This payment is linked to a bill. To edit, delete and recreate.'
                                  }
                                  side="top"
                                >
                                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg
                                                 bg-slate-100 dark:bg-slate-800 cursor-not-allowed opacity-50">
                                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                                  </span>
                                </Tooltip>
                              ) : (
                                <button
                                  aria-label="Edit payment"
                                  onClick={(e) => { e.stopPropagation(); openEditModal(payment); }}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-lg transition-all duration-200
                                           bg-emerald-50 text-emerald-600 hover:bg-emerald-100 hover:scale-110
                                           dark:bg-emerald-950/50 dark:text-emerald-400 dark:hover:bg-emerald-900/50
                                           focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                              aria-label="Reverse receipt"
                                disabled={isPaymentReversed(payment)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isPaymentReversed(payment)) {
                                    showToast('This receipt has already been reversed.', 'error');
                                    return;
                                  }
                                  setDeleteTarget(payment);
                                  setShowDeleteModal(true);
                                }}
                                className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition-all duration-200
                                         focus:outline-none focus:ring-2 focus:ring-rose-500/50
                                         ${isPaymentReversed(payment)
                                    ? 'bg-slate-100 dark:bg-slate-800 opacity-50 cursor-not-allowed'
                                    : 'bg-rose-50 text-rose-600 hover:bg-rose-100 hover:scale-110 dark:bg-rose-950/50 dark:text-rose-400 dark:hover:bg-rose-900/50'
                                  }`}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </>)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {/* Pagination bar */}
              {(currentPage > 1 || hasNextPage) && (
                <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40">
                  <div className="flex items-center gap-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Page {currentPage}</p>
                    {hasNextPage ? (
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 rounded-full">
                        More pages available
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Last page</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Previous page"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-300 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Prev
                    </button>
                    <span className="min-w-[28px] h-7 flex items-center justify-center rounded-lg text-xs font-semibold bg-emerald-600 text-white">
                      {currentPage}
                    </span>
                    <button
                      type="button"
                      aria-label="Next page"
                      onClick={() => setCurrentPage(p => p + 1)}
                      disabled={!hasNextPage}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-300 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <Modal
          isOpen={showAddModal}
          onClose={() => {
            setShowAddModal(false);
            setFormError(null);
            setFlatSearch('');
            setFlatDropdownOpen(false);
            reset();
          }}
          title={isEditing ? "Edit Payment" : "Add Payment"}
          size="xl"
        >

          <form onSubmit={handleSubmit((d) => onSubmit(d, { closeAfterSave: true }))} className="flex flex-col">
            {/* -- General/Business Rule Error Banner -- */}
            {formError && (
              <div className="mx-6 mt-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-3 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-red-900 dark:text-red-100">{formError}</p>
                </div>
              </div>
            )}

            {/* -- No-bills warning banner   only relevant when the entered payment date is in the current (ungenerated) month -- */}
            {!isEditing && enteredPeriod === billingStatus?.currentMonth && !billingStatus?.isGenerated && (
              <div className="flex items-start gap-3 mx-6 mt-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                    Bills not yet generated for {billingStatus?.currentMonth
                      ? (() => { const [y, m] = billingStatus.currentMonth.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); })()
                      : 'this month'}
                  </p>
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                    Payment will be recorded as advance and automatically allocated once bills are generated.{' '}
                    <Link
                      to="/dashboard"
                      className="font-semibold underline underline-offset-2 hover:text-amber-900 dark:hover:text-amber-100 transition-colors whitespace-nowrap"
                    >
                      Generate Bills &rarr;
                    </Link>
                  </p>
                </div>
              </div>
            )}

            {/* -- Existing-payment banner: informational only, does not block submit -- */}
            {!isEditing && isDuplicatePayment && !localSubmitting && !createPayment.isPending && (
              <div className="mx-6 mt-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">Payment already exists for this period</p>
                    <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                      This flat already has a payment in {enteredPeriod}. You can still record another installment if needed.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* -- Zero-outstanding info   soft warning, does NOT block submit (payment goes as advance) -- */}
            {!isEditing && !!selectedFlatPublicId && hasZeroOutstanding && (
              <div className="mx-6 mt-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">No outstanding balance</p>
                    <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                      This flat has no unpaid dues. The payment will be recorded as an advance and automatically allocated once bills are generated.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* -- Two-column body --------------------------------------------- */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-0 p-4 sm:p-6 pb-0">

              {/* -- LEFT: Flat selector + outstanding breakdown --------------- */}
              <div className="md:pr-6 md:border-r border-slate-200 dark:border-slate-700 space-y-4">

                {/* Section label */}
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Flat Details
                </p>

                {/* Flat searchable combobox */}
                <div className="form-field" ref={flatComboboxRef}>
                  <label className="label">Select Flat</label>
                  {isEditing ? (
                    <>
                      <div className="input bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed">
                        {safeFlats.find(f => f.publicId === selectedFlatPublicId)
                          ? `${safeFlats.find(f => f.publicId === selectedFlatPublicId)!.flatNo} · ${safeFlats.find(f => f.publicId === selectedFlatPublicId)!.ownerName}`
                          : 'Choose a flat...'}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">Flat cannot be changed when editing a payment</p>
                    </>
                  ) : (
                    <div className="relative">
                      <div
                        className={`input flex items-center gap-2 cursor-text ${errors.flatPublicId ? 'input-error' : ''
                          }`}
                        onClick={() => flatSearchInputRef.current?.focus()}
                      >
                        <Search className="w-4 h-4 text-slate-400 shrink-0" />
                        <input
                          ref={flatSearchInputRef}
                          className="flex-1 bg-transparent outline-none text-sm placeholder:text-slate-400"
                          placeholder={selectedFlatPublicId
                            ? (safeFlats.find(f => f.publicId === selectedFlatPublicId)
                              ? `${safeFlats.find(f => f.publicId === selectedFlatPublicId)!.flatNo} · ${safeFlats.find(f => f.publicId === selectedFlatPublicId)!.ownerName}`
                              : 'Choose a flat...')
                            : 'Search flat no. or owner...'}
                          value={flatSearch}
                          onChange={e => { setFlatSearch(e.target.value); setFlatDropdownOpen(true); }}
                          onFocus={() => setFlatDropdownOpen(true)}
                          onBlur={() => setTimeout(() => setFlatDropdownOpen(false), 200)}
                        />
                        {selectedFlatPublicId && (
                          <button
                            type="button"
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 shrink-0"
                            onClick={e => { e.stopPropagation(); setValue('flatPublicId', ''); setFlatSearch(''); }}
                            tabIndex={-1}
                          >
                            ×
                          </button>
                        )}
                      </div>
                      {flatDropdownOpen && (
                        <ul className="absolute z-50 mt-1 w-full max-h-52 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg">
                          {safeFlats
                            .filter(flat => {
                              const q = flatSearch.toLowerCase();
                              return !q || flat.flatNo.toLowerCase().includes(q) || (flat.ownerName ?? '').toLowerCase().includes(q);
                            })
                            .map(flat => {
                              const alreadyPaid = alreadyPaidFlatIds.has(flat.publicId);
                              const isSelected = flat.publicId === selectedFlatPublicId;
                              return (
                                <li
                                  key={flat.publicId}
                                  className={`flex items-center justify-between px-3 py-2 text-sm cursor-pointer ${isSelected
                                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                                    }`}
                                  onMouseDown={() => {
                                    setValue('flatPublicId', flat.publicId, { shouldValidate: true });
                                    setFlatSearch('');
                                    setFlatDropdownOpen(false);
                                  }}
                                >
                                  <span>{flat.flatNo} · {flat.ownerName}</span>
                                  {alreadyPaid && <span className="text-xs text-amber-500 ml-2">⚠ Paid</span>}
                                </li>
                              );
                            })}
                          {safeFlats.filter(flat => {
                            const q = flatSearch.toLowerCase();
                            return !q || flat.flatNo.toLowerCase().includes(q) || (flat.ownerName ?? '').toLowerCase().includes(q);
                          }).length === 0 && (
                              <li className="px-3 py-2 text-sm text-slate-400">No flats found</li>
                            )}
                        </ul>
                      )}
                      <input type="hidden" {...register('flatPublicId')} />
                    </div>
                  )}
                  {errors.flatPublicId && <p className="error-text">{errors.flatPublicId.message}</p>}
                </div>

                {/* Outstanding balance   always visible when flat selected */}
                {selectedFlatPublicId && flatSummary ? (
                  <div className="rounded-xl border overflow-hidden">
                    {/* Row: Outstanding Balance + Pay Full */}
                    <div className={`flex items-center justify-between px-4 py-3 ${outstandingAmount > 0
                      ? 'border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/30'
                      : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30'
                      }`}>
                      <div>
                        <p className={`text-sm font-bold ${outstandingAmount === 0
                          ? 'text-emerald-800 dark:text-emerald-200'
                          : 'text-orange-800 dark:text-orange-200'
                          }`}>
                          Outstanding Balance
                        </p>
                        {outstandingAmount === 0 && (
                          <p className="text-xs text-emerald-600 dark:text-emerald-400">All clear</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {outstandingAmount > 0 && !isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              // A full payment must populate the explicit allocation
                              // rows as well as the receipt amount. Setting only the
                              // amount leaves the receipt equation unbalanced.
                              const fullAllocations = selectableLedgerBills
                                .filter((bill: any) => bill.billPublicId && Number(bill.balanceAmount || 0) > 0)
                                .reduce((result: Record<string, string>, bill: any) => {
                                  result[bill.billPublicId] = String(Number(bill.balanceAmount || 0));
                                  return result;
                                }, {});
                              const fullOpeningBalanceAllocations = selectableOpeningBalances
                                .reduce((result: Record<string, string>, item: any) => {
                                  result[item.adjustmentPublicId] = String(Number(item.remainingAmount || 0));
                                  return result;
                                }, {});
                              setAllocationAmounts(fullAllocations);
                              setOpeningBalanceAllocationAmounts(fullOpeningBalanceAllocations);
                              setAdvanceAmount('0');
                              setValue('amount', String(outstandingAmount), { shouldValidate: true });
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-orange-600 hover:bg-orange-700 text-white transition-colors"
                          >
                            <Zap className="w-3 h-3" />
                            Pay Full
                          </button>
                        )}
                        <div className="text-xl font-bold">
                          <SignedBalanceDisplay
                            amount={outstandingAmount}
                            size="large"
                            showLabel={false}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Placeholder when no flat selected */
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/20 h-36 gap-2">
                    <Home className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                    <p className="text-sm text-slate-400 dark:text-slate-500">Select a flat to see outstanding dues</p>
                  </div>
                )}

                {!isEditing && selectedFlatPublicId && hasExplicitAllocationData && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Allocate receipt</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Select bills and opening balances explicitly. Any remaining amount must be recorded as advance.</p>
                    </div>
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {selectableOpeningBalances.map((item: any) => {
                        const key = item.adjustmentPublicId;
                        const checked = Object.prototype.hasOwnProperty.call(openingBalanceAllocationAmounts, key);
                        return (
                          <div key={key} className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => setOpeningBalanceAllocationAmounts((current) => {
                                const next = { ...current };
                                if (event.target.checked) {
                                  const available = Math.max(0, paymentAmountNumber - selectedAllocationTotal - selectedOpeningBalanceTotal);
                                  const allocation = Math.min(Number(item.remainingAmount), available);
                                  if (allocation > 0) next[key] = String(allocation);
                                }
                                else delete next[key];
                                return next;
                              })}
                            />
                            <span className="flex-1">Opening balance · due {formatCurrency(item.remainingAmount)}</span>
                            {checked && (
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                className="input w-28"
                                value={openingBalanceAllocationAmounts[key] || ''}
                                onChange={(event) => setOpeningBalanceAllocationAmounts((current) => ({
                                  ...current,
                                  [key]: event.target.value,
                                }))}
                              />
                            )}
                          </div>
                        );
                      })}
                      {selectableLedgerBills.filter((b: any) => b.billPublicId && (b.balanceAmount || 0) > 0).map((bill: any) => {
                        const checked = Object.prototype.hasOwnProperty.call(allocationAmounts, bill.billPublicId || '');
                        return (
                          <div key={bill.billPublicId || bill.period} className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => setAllocationAmounts((current) => {
                                const next = { ...current };
                                const key = bill.billPublicId || '';
                                if (event.target.checked) {
                                  const available = Math.max(0, paymentAmountNumber - selectedAllocationTotal - selectedOpeningBalanceTotal);
                                  const allocation = Math.min(Number(bill.balanceAmount || 0), available);
                                  if (allocation > 0) next[key] = String(allocation);
                                }
                                else delete next[key];
                                return next;
                              })}
                            />
                            <span className="flex-1">{bill.period} · due {formatCurrency(bill.balanceAmount || 0)}</span>
                            {checked && (
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                className="input w-28"
                                value={allocationAmounts[bill.billPublicId || ''] || ''}
                                onChange={(event) => setAllocationAmounts((current) => ({
                                  ...current,
                                  [bill.billPublicId || '']: event.target.value,
                                }))}
                              />
                            )}
                          </div>
                        );
                      })}
                      {selectableLedgerBills.every((b: any) => (b.balanceAmount || 0) <= 0) && selectableOpeningBalances.length === 0 && (
                        <p className="text-xs text-amber-700 dark:text-amber-300">No outstanding bills. Record the receipt as advance.</p>
                      )}
                    </div>
                    <Input
                      label="Advance amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={advanceAmount}
                      onChange={(event) => setAdvanceAmount(event.target.value)}
                    />
                    {paymentAmountNumber > 0 && (
                      <p className={`text-xs font-medium ${allocationTotalMatchesReceipt ? 'text-emerald-600' : 'text-red-600'}`}>
                        Bills {formatCurrency(selectedAllocationTotal)} + opening balance {formatCurrency(selectedOpeningBalanceTotal)} + advance {formatCurrency(advanceAmountNumber)} of {formatCurrency(paymentAmountNumber)}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* -- RIGHT: Payment fields -------------------------------------- */}
              <div className="md:pl-6 space-y-4 mt-6 md:mt-0">

                {/* Section label */}
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Payment Details
                </p>

                {/* Amount large & prominent */}
                <div className="space-y-2">
                  <Input
                    label="Amount"
                    type="number"
                    step="0.01"
                    placeholder="Enter amount"
                    error={errors.amount?.message}
                    {...register('amount')}
                  />
                  {/* Live remaining balance preview */}
                  {paymentAmountNumber > 0 && selectedFlatPublicId && flatSummary && (
                    <div className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg ${hasExplicitAllocationData && !isEditing && !allocationTotalMatchesReceipt
                      ? 'bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800'
                      : effectiveOutstandingAfterPayment === 0
                      ? 'bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800'
                      : effectiveOutstandingAfterPayment < effectiveOutstanding
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700'
                      }`}>
                      <span className="text-slate-500 dark:text-slate-400">
                        Balance after payment:
                      </span>
                      <span className={`font-bold ${hasExplicitAllocationData && !isEditing && !allocationTotalMatchesReceipt
                        ? 'text-red-600'
                        : effectiveOutstandingAfterPayment === 0
                        ? 'text-blue-600 dark:text-blue-400'
                        : effectiveOutstandingAfterPayment < effectiveOutstanding
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-orange-600 dark:text-orange-400'
                        }`}>
                        {hasExplicitAllocationData && !isEditing && !allocationTotalMatchesReceipt
                          ? 'Allocations must equal cash received'
                          : effectiveOutstandingAfterPayment === 0
                            ? '\u2713 Fully cleared'
                            : formatCurrency(effectiveOutstandingAfterPayment)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Date + Mode side by side */}
                <div className="grid grid-cols-2 gap-3 items-start">
                  <div className="form-field">
                    <Input
                      label="Payment Date"
                      type="date"
                      min={minDate ?? getFYStartDateString()}
                      max={getTodayDateString()}
                      error={errors.paymentDate?.message}
                      {...register('paymentDate')}
                    />
                  </div>
                  <div className="form-field">
                    <Select
                      label="Payment Mode"
                      options={[
                        { value: '', label: 'Select mode...' },
                        ...safePaymentModes.map(mode => ({
                          value: mode.code,
                          label: mode.displayName
                        }))
                      ]}
                      error={errors.paymentModeId?.message}
                      helperText={paymentModesLoading ? 'Loading...' : paymentModesError ? 'Unavailable' : undefined}
                      disabled={paymentModesLoading || !!paymentModesError}
                      {...register('paymentModeId')}
                    />
                  </div>
                </div>

                {/* Notes */}
                <div className="form-field">
                  <Input
                    label="Notes"
                    placeholder="Optional note for this payment"
                    error={errors.notes?.message}
                    {...register('notes')}
                  />
                </div>

              </div>
            </div>{/* end two-column grid */}

            {/* -- Footer ------------------------------------------------------ */}
            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowAddModal(false);
                  setIsEditing(false);
                  setSelectedPayment(null);
                  setFormError(null);
                  reset();
                }}
              >
                Cancel
              </Button>

              <Button
                type="button"
                onClick={handleSaveAdd}
                disabled={
                  isSubmitting ||
                  localSubmitting ||
                  createPayment.isPending ||
                  updatePayment.isPending ||
                  paymentModesLoading ||
                  !!paymentModesError
                }
              >
                <CreditCard className="w-4 h-4 mr-2" />
                {isSubmitting || createPayment.isPending || updatePayment.isPending ? 'Saving...' : 'Save & Add Another'}
              </Button>

              <Button
                type="button"
                onClick={handleSaveClose}
                disabled={
                  isSubmitting ||
                  localSubmitting ||
                  createPayment.isPending ||
                  updatePayment.isPending ||
                  paymentModesLoading ||
                  !!paymentModesError
                }
              >
                <CreditCard className="w-4 h-4 mr-2" />
                {isSubmitting || createPayment.isPending || updatePayment.isPending ? (isEditing ? 'Updating...' : 'Saving...') : (isEditing ? 'Update Payment' : 'Save & Close')}
              </Button>
            </ModalFooter>
          </form>
        </Modal>
      )}

      {/* -- Payment Detail View Modal ------------------------------------ */}
      <Modal
        isOpen={showViewModal}
        onClose={() => { setShowViewModal(false); setViewTarget(null); }}
        title="Payment Receipt"
        size="md"
      >
        {viewTarget && (() => {
          const vBalance = paymentBalanceById.get(viewTarget.publicId);
          const vOwner = flatOwnerMap.get(viewTarget.publicId);

          // Use the authoritative billStatus from the API; fall back to client-computed balance
          const apiStatus = normalizeBillStatus(viewTarget.billStatus);
          const vStatus = isPaymentReversed(viewTarget)
            ? 'Reversed'
            : resolvePaymentStatus({
            apiStatus,
            computedStatus: vBalance?.status,
            paymentAmount: viewTarget.amount,
          });

          const isToday = !!viewTarget.paymentDate &&
            new Date(viewTarget.paymentDate).toDateString() === new Date().toDateString();

          const statusConfig = {
            Reversed: { bg: 'bg-slate-200 dark:bg-slate-700', text: 'text-slate-700 dark:text-slate-200', dot: 'bg-slate-500', label: 'Reversed' },
            Cleared: { bg: 'bg-emerald-50 dark:bg-emerald-950/30', text: 'text-emerald-700 dark:text-emerald-300', dot: 'bg-emerald-500', label: 'Fully Paid' },
            Partial: { bg: 'bg-amber-50  dark:bg-amber-950/30', text: 'text-amber-700  dark:text-amber-300', dot: 'bg-amber-400', label: 'Partially Paid' },
            Overdue: { bg: 'bg-orange-50 dark:bg-orange-950/30', text: 'text-orange-700 dark:text-orange-300', dot: 'bg-orange-500', label: 'Overdue' },
            Unpaid: { bg: 'bg-rose-50   dark:bg-rose-950/30', text: 'text-rose-700   dark:text-rose-300', dot: 'bg-rose-500', label: 'Still Unpaid' },
          }[vStatus] ?? { bg: '', text: '', dot: '', label: vStatus };

          return (
            <div className="flex flex-col">

              {/* -- Top hero card --------------------------------------- */}
              <div className="px-6 pt-5 pb-5 bg-slate-50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800">

                {/* Amount + status */}
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mb-0.5">Amount Paid</p>
                    <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                      {formatCurrency(viewTarget.amount)}
                    </p>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold flex-shrink-0 mt-1 ${statusConfig.bg} ${statusConfig.text}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
                    {statusConfig.label}
                  </span>
                </div>

                {/* Flat + owner pill row */}
                <div className="flex items-center gap-2 mt-3 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                    <Home className="w-3.5 h-3.5" />{viewTarget.flatNumber || '—'}
                  </span>
                  <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{vOwner || viewTarget.ownerName || '—'}</span>
                </div>

                {/* Meta row */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatDate(viewTarget.paymentDate)}{isToday ? ' · Today' : ''}
                  </span>
                  <span className="flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5" />
                    {viewTarget.paymentModeName || '—'}
                  </span>
                  {viewTarget.referenceNumber && (
                    <span className="font-mono text-slate-400 dark:text-slate-500">
                      Ref: {viewTarget.referenceNumber}
                    </span>
                  )}
                  {viewTarget.receiptId && (
                    <span className="font-mono text-slate-400 dark:text-slate-500" title={viewTarget.receiptId}>
                      Receipt: {viewTarget.receiptId.slice(0, 8)}…
                    </span>
                  )}
                </div>
              </div>

              {/* -- Scrollable body ------------------------------------- */}
              <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800" style={{ maxHeight: '52vh' }}>

                {/* How this payment settled the balance */}
                {vBalance && (
                  <div className="px-6 py-4 space-y-3">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">How it settled the balance</p>
                    <div className="grid grid-cols-3 items-center text-center gap-2">
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-3 py-3">
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-1">Balance before</p>
                        <p className="text-base font-bold text-slate-700 dark:text-slate-200">{formatCurrency(vBalance.before)}</p>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <div className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
                          <ChevronRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          -{formatCurrency(viewTarget.amount)}
                        </span>
                      </div>
                      <div className={`rounded-xl px-3 py-3 ${vBalance.after === 0 ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'bg-orange-50 dark:bg-orange-950/20'}`}>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mb-1">Balance after</p>
                        <p className={`text-base font-bold ${vBalance.after === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-orange-600 dark:text-orange-400'}`}>
                          {vBalance.after === 0 ? 'All clear' : formatCurrency(vBalance.after)}
                        </p>
                      </div>
                    </div>
                    {vBalance.before > 0 && (
                      <div>
                        <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-2 bg-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${Math.min((viewTarget.amount / vBalance.before) * 100, 100)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">
                          This payment covered <strong>{Math.round(Math.min((viewTarget.amount / vBalance.before) * 100, 100))}%</strong> of the outstanding amount.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Notes */}
                {viewTarget.notes && (
                  <div className="px-6 py-4">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">Notes</p>
                    <p className="text-sm text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-lg px-4 py-3 leading-relaxed">{viewTarget.notes}</p>
                  </div>
                )}

              </div>

              {/* -- Footer ----------------------------------------------- */}
              <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex-shrink-0">
                {isAdmin && !isPaymentEditLocked(viewTarget) && !isPaymentReversed(viewTarget) && (viewTarget.allocations?.length ?? 0) === 0 && (
                  <Button size="sm" variant="outline"
                    onClick={() => { setShowViewModal(false); setViewTarget(null); openEditModal(viewTarget); }}
                  >
                    <Edit className="w-3.5 h-3.5 mr-1.5" />
                    Edit Payment
                  </Button>
                )}
                <Button size="sm" variant="outline"
                  onClick={() => { setShowViewModal(false); setViewTarget(null); }}
                >
                  Close
                </Button>
              </div>

            </div>
          );
        })()}
      </Modal>

      {isAdmin && (
        <Modal
          isOpen={showDeleteModal}
          onClose={() => {
            setShowDeleteModal(false);
            setDeleteTarget(null);
          }}
          title="Reverse Receipt"
          size="sm"
        >
          <div className="space-y-4 p-4 sm:p-6">
            <p className="text-foreground">
              Are you sure you want to reverse the whole receipt for <strong>Flat {deleteTarget?.flatNumber}</strong> of <strong>{formatCurrency(deleteTarget?.cashReceived ?? deleteTarget?.amount)}</strong>? Every allocation in this receipt will be reversed together and the affected bills and opening balances will be recalculated.
            </p>
            <p className="text-sm text-muted-foreground">
              This is a permanent accounting action. The receipt remains in history as reversed; record a new receipt if the payment needs to be corrected.
            </p>

            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteTarget(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={handleDelete}
                disabled={deletePayment.isPending}
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                {deletePayment.isPending ? 'Reversing...' : 'Reverse Receipt'}
              </Button>
            </ModalFooter>
          </div>
        </Modal>
      )}
    </DashboardLayout>
  );
}

