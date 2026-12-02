import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, BarChart2, Divide, Droplet, Edit, Hammer, Home, IndianRupee, Lightbulb, Plus, Search, Shield, Trash2, TrendingDown, TrendingUp, Wrench, X, Zap } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import ReactApexChart from 'react-apexcharts';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ExpenseResponse } from '../api/expensesApi';
import DashboardLayout from '../components/layout/DashboardLayout';
import Button from '../components/ui/Button';
import Card, { CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import Input from '../components/ui/Input';
import Modal, { ModalFooter } from '../components/ui/Modal';
import PageHeader from '../components/ui/PageHeader';
import Select from '../components/ui/Select';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../contexts/AuthProvider';
import { useTheme } from '../contexts/ThemeContext';
import { useApiErrorToast } from '../hooks/useApiErrorHandler';
import { useCreateExpense, useDeleteExpense, useExpenseCategories, useExpenses, useUpdateExpense } from '../hooks/useExpenses';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { formatCurrency, formatDate } from '../lib/utils';
import { collectUserRoles, isAdminRole } from '../types/roles';

const expenseSchema = z.object({
  date: z.string().min(1, 'Date is required'),
  categoryCode: z.string().min(1, 'Category is required'),
  vendor: z.string().optional(),
  description: z.string().optional(),
  amount: z.string().min(1, 'Amount is required'),
});

type ExpenseFormData = z.infer<typeof expenseSchema>;

// Fallback palette — used only when a category has no color from the API
// Ordered so consecutive picks are maximally different
const colorPalette = [
  '#F59E0B', '#06B6D4', '#F43F5E', '#84CC16', '#EC4899',
  '#10B981', '#F97316', '#8B5CF6', '#2563EB', '#EAB308',
  '#14B8A6', '#22C55E', '#A855F7', '#0EA5E9', '#D946EF',
];

// Icon mapping for known category codes
const defaultCategoryIcons: Record<string, any> = {
  electricity: Lightbulb,
  water: Droplet,
  security: Shield,
  cctv_maintenance: Shield,
  repairs: Hammer,
  repair: Hammer,
  maintenance: Wrench,
  general_maintenance: Wrench,
  lift_maintenance: Wrench,
  utilities: Zap,
  internet_wifi: Zap,
  salary: IndianRupee,
  watchman_salary: IndianRupee,
  cleaning_salary: IndianRupee,
  other: Home,
  others: Home,
};

// Date inputs represent calendar dates, so format them in local time.
const toLocalDateInputValue = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function Expenses() {
  const { minDate } = useSocietyPeriodBounds();
  const { user } = useAuth();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const isAdmin = isAdminRole(collectUserRoles(user));
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const today = new Date();
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const [startDate, setStartDate] = useState(toLocalDateInputValue(firstDayOfMonth));
  const [endDate, setEndDate] = useState(toLocalDateInputValue(today));
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('date-desc');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
  const [draftStartDate, setDraftStartDate] = useState(toLocalDateInputValue(firstDayOfMonth));
  const [draftEndDate, setDraftEndDate] = useState(toLocalDateInputValue(today));
  const [selectedExpense, setSelectedExpense] = useState<ExpenseResponse | null>(null);
  // New: formError state for business/general errors
  const [formError, setFormError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseResponse | null>(null);

  // API hooks
  const { data: expensesData = [], isLoading, isError, refetch } = useExpenses();
  const { data: categoriesData = [] } = useExpenseCategories();
  const createMutation = useCreateExpense();
  const updateMutation = useUpdateExpense();
  const deleteMutation = useDeleteExpense();
  const { showToast } = useToast();
  const { showErrorToast } = useApiErrorToast();

  const { register, handleSubmit, formState: { errors }, reset, setValue } = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseSchema),
  });

  const getDefaultExpenseFormValues = (prefill?: Partial<ExpenseFormData>): ExpenseFormData => ({
    date: toLocalDateInputValue(today),
    categoryCode: '',
    vendor: '',
    description: '',
    amount: '',
    ...prefill,
  });

  const lastExpense = useMemo(() => {
    if (!expensesData.length) return null;
    return [...expensesData].sort((a, b) => new Date(b.dateIncurred).getTime() - new Date(a.dateIncurred).getTime())[0];
  }, [expensesData]);

  const applyExpenseFilters = () => {
    setStartDate(draftStartDate);
    setEndDate(draftEndDate);
  };

  useEffect(() => {
    setDraftStartDate(startDate);
    setDraftEndDate(endDate);
  }, [startDate, endDate]);

  /* =====================================================
     HELPER FUNCTIONS
  ===================================================== */

  // Build color map: API color takes priority, palette is last-resort fallback
  const categoryColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    categoriesData.forEach((category, index) => {
      const code = category.code.toLowerCase();
      // 1. Prefer color from API (seeded in DB)
      // 2. Fall back to palette slot by index
      map[code] = category.color ?? colorPalette[index % colorPalette.length];
    });
    return map;
  }, [categoriesData]);

  // Build dynamic icon map from categories
  const categoryIconMap = useMemo(() => {
    const map: Record<string, any> = { ...defaultCategoryIcons };

    categoriesData.forEach((category) => {
      const code = category.code.toLowerCase();
      // If not in default map, use Home icon
      if (!map[code]) {
        map[code] = Home;
      }
    });

    return map;
  }, [categoriesData]);

  const getCategoryLabel = (code: string): string => {
    const category = categoriesData.find(c => c.code === code);
    return category?.displayName || code;
  };

  const getCategoryColor = (code: string): string => {
    return categoryColorMap[code.toLowerCase()] || '#6b7280';
  };

  const getCategoryIcon = (code: string): any => {
    return categoryIconMap[code.toLowerCase()] || Home;
  };

  const renderCategoryIcon = (code: string, size: 'sm' | 'md' = 'md', useWhite: boolean = false) => {
    const Icon = getCategoryIcon(code);
    const color = getCategoryColor(code);
    const sizeClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
    const iconColor = useWhite ? 'white' : color;
    return <Icon className={`${sizeClass} transition-colors`} style={{ color: iconColor, strokeWidth: 2.5 }} />;
  };

  const filteredAndSortedExpenses = useMemo(() => {
    let filtered = expensesData.filter(expense => {
      // Date range filter
      const expenseDate = expense.dateIncurred.substring(0, 10);
      if (expenseDate < startDate || expenseDate > endDate) return false;

      // Search filter
      if (searchTerm) {
        const search = searchTerm.toLowerCase();
        const categoryLabel = getCategoryLabel(expense.categoryCode).toLowerCase();
        if (!expense.vendor?.toLowerCase().includes(search) &&
          !expense.description?.toLowerCase().includes(search) &&
          !categoryLabel.includes(search)) {
          return false;
        }
      }

      // Category filter
      if (selectedCategoryFilter && expense.categoryCode !== selectedCategoryFilter) {
        return false;
      }

      return true;
    });

    // Sorting
    switch (sortBy) {
      case 'amount-asc':
        filtered.sort((a, b) => a.amount - b.amount);
        break;
      case 'amount-desc':
        filtered.sort((a, b) => b.amount - a.amount);
        break;
      case 'date-asc':
        filtered.sort((a, b) => new Date(a.dateIncurred).getTime() - new Date(b.dateIncurred).getTime());
        break;
      case 'date-desc':
      default:
        filtered.sort((a, b) => new Date(b.dateIncurred).getTime() - new Date(a.dateIncurred).getTime());
        break;
    }

    return filtered;
  }, [startDate, endDate, searchTerm, sortBy, selectedCategoryFilter, expensesData]);

  const totalExpenses = useMemo(
    () => filteredAndSortedExpenses.reduce((sum, e) => sum + e.amount, 0),
    [filteredAndSortedExpenses]
  );

  const categoryData = useMemo(
    () =>
      Object.entries(
        filteredAndSortedExpenses.reduce((acc, expense) => {
          acc[expense.categoryCode] = (acc[expense.categoryCode] || 0) + expense.amount;
          return acc;
        }, {} as Record<string, number>)
      ).map(([categoryCode, value]) => ({
        name: getCategoryLabel(categoryCode),
        value,
        color: getCategoryColor(categoryCode),
        categoryKey: categoryCode,
      })),
    // getCategoryLabel depends on categoriesData; getCategoryColor depends on categoryColorMap
    [filteredAndSortedExpenses, categoriesData, categoryColorMap]
  );

  // Keep KPI comparisons aligned with the currently selected filter context.
  const previousPeriodMetrics = useMemo(() => {
    const parseLocalDate = (value: string) => {
      const [year, month, day] = value.split('-').map(Number);
      return new Date(year, month - 1, day);
    };
    const start = parseLocalDate(startDate);
    const end = parseLocalDate(endDate);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      return { total: 0, start: '', end: '' };
    }

    const DAY_MS = 24 * 60 * 60 * 1000;
    const toUtcDay = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    const periodLength = Math.floor((toUtcDay(end) - toUtcDay(start)) / DAY_MS) + 1;
    const prevEnd = new Date(start);
    prevEnd.setDate(prevEnd.getDate() - 1);
    const prevStart = new Date(prevEnd);
    prevStart.setDate(prevStart.getDate() - (periodLength - 1));

    const formatDateInput = (date: Date) => {
      const yyyy = date.getFullYear();
      const mm = String(date.getMonth() + 1).padStart(2, '0');
      const dd = String(date.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    const prevStartStr = formatDateInput(prevStart);
    const prevEndStr = formatDateInput(prevEnd);

    const previousPeriodTotal = expensesData
      .filter((expense) => {
        const expenseDate = expense.dateIncurred.substring(0, 10);
        if (expenseDate < prevStartStr || expenseDate > prevEndStr) return false;

        if (searchTerm) {
          const search = searchTerm.toLowerCase();
          const categoryLabel = getCategoryLabel(expense.categoryCode).toLowerCase();
          if (!expense.vendor?.toLowerCase().includes(search) &&
            !expense.description?.toLowerCase().includes(search) &&
            !categoryLabel.includes(search)) {
            return false;
          }
        }

        if (selectedCategoryFilter && expense.categoryCode !== selectedCategoryFilter) {
          return false;
        }

        return true;
      })
      .reduce((sum, expense) => sum + expense.amount, 0);

    return {
      total: previousPeriodTotal,
      start: prevStartStr,
      end: prevEndStr,
    };
  }, [startDate, endDate, expensesData, searchTerm, selectedCategoryFilter, categoriesData]);

  const { monthOverMonthChangePct, monthOverMonthDisplay } = useMemo(() => {
    const changePct = previousPeriodMetrics.total > 0
      ? ((totalExpenses - previousPeriodMetrics.total) / previousPeriodMetrics.total) * 100
      : null;

    const display = changePct !== null
      ? {
        value: `${changePct > 0 ? '+' : ''}${changePct.toFixed(1)}%`,
        valueClass: changePct > 0
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-emerald-600 dark:text-emerald-400',
        subtitle: 'vs previous period',
      }
      : totalExpenses > 0
        ? {
          value: 'New',
          valueClass: 'text-blue-600 dark:text-blue-400',
          subtitle: 'No previous-period expenses',
        }
        : {
          value: '0.0%',
          valueClass: 'text-slate-900 dark:text-white',
          subtitle: 'No expenses in both periods',
        };

    return { monthOverMonthChangePct: changePct, monthOverMonthDisplay: display };
  }, [previousPeriodMetrics.total, totalExpenses]);

  const { topCategory, topCategorySharePct } = useMemo(() => {
    const top = categoryData.reduce((max, category) => (
      !max || category.value > max.value ? category : max
    ), null as (typeof categoryData[number] | null));
    const pct = totalExpenses > 0 && top ? (top.value / totalExpenses) * 100 : 0;
    return { topCategory: top, topCategorySharePct: pct };
  }, [categoryData, totalExpenses]);

  const onSubmit = async (data: ExpenseFormData, optionsOrEvent?: any) => {
    const options: { closeAfterSave?: boolean } | undefined = (optionsOrEvent && typeof optionsOrEvent === 'object' && 'closeAfterSave' in optionsOrEvent)
      ? optionsOrEvent as { closeAfterSave?: boolean }
      : undefined;

    if (localSubmitting) return;
    setLocalSubmitting(true);
    setFormError(null); // Reset error at start
    try {
      const vendorInput = (data.vendor || '').trim();
      const normalizedVendor = vendorInput.toLowerCase();
      const normalizedDate = data.date;
      const normalizedCategory = data.categoryCode.trim().toLowerCase();
      const normalizedAmount = Number(data.amount);
      const editingPublicId = selectedExpense?.publicId;

      const hasDuplicateExpense = expensesData.some((expense) => {
        if (editingPublicId && expense.publicId === editingPublicId) return false;
        return (
          expense.dateIncurred.substring(0, 10) === normalizedDate
          && expense.categoryCode.trim().toLowerCase() === normalizedCategory
          && Number(expense.amount) === normalizedAmount
          && (expense.vendor || '').trim().toLowerCase() === normalizedVendor
        );
      });

      if (hasDuplicateExpense) {
        const duplicateMessage = 'A matching expense already exists for the same date, category, amount, and vendor.';
        setFormError(duplicateMessage);
        showToast(duplicateMessage, 'error');
        return;
      }

      if (selectedExpense) {
        // Update
        const updatedExpense = await updateMutation.mutateAsync({
          publicId: selectedExpense.publicId,
          payload: {
            date: data.date,
            categoryCode: data.categoryCode,
            vendor: vendorInput || undefined,
            description: data.description,
            amount: Number(data.amount),
          },
        });
        showToast((updatedExpense as any).__message || 'Expense updated successfully', 'success');
      } else {
        // Create
        const createdExpense = await createMutation.mutateAsync({
          date: data.date,
          categoryCode: data.categoryCode,
          vendor: vendorInput || undefined,
          description: data.description,
          amount: Number(data.amount),
        });
        showToast((createdExpense as any).__message || 'Expense added successfully', 'success');

        // After successful create: either close the modal or keep it open to add another.
        // Preserve date and category for convenience, but clear vendor, description and amount.
        if (options?.closeAfterSave) {
          handleCloseModal();
        } else {
          reset({
            date: data.date,
            categoryCode: data.categoryCode,
            vendor: '',
            description: '',
            amount: '',
          });
        }
      }

      if (selectedExpense) {
        // After update, close modal (existing behavior)
        handleCloseModal();
      }
    } catch (error: any) {
      if (error?.response?.data) {
        const errorData = error.response.data;

        // Support both documented API errors (array of { field, messages })
        // and ASP.NET ProblemDetails-style errors ({ field: [messages] }).
        const fieldErrors = Array.isArray(errorData.errors)
          ? errorData.errors.reduce(
            (acc: any, err: any) => {
              if (err?.field && Array.isArray(err?.messages)) {
                acc[err.field] = err.messages;
              }
              return acc;
            },
            {}
          )
          : errorData.errors && typeof errorData.errors === 'object'
            ? errorData.errors
            : undefined;

        const firstFieldError = fieldErrors && Object.keys(fieldErrors).length > 0
          ? Object.values(fieldErrors).flat().find((msg) => typeof msg === 'string')
          : undefined;

        const apiMessage =
          errorData.message ||
          errorData.detail ||
          errorData.title ||
          firstFieldError ||
          'Error saving expense';

        setFormError(apiMessage);
        showErrorToast({
          ok: false,
          message: apiMessage,
          code: errorData.code,
          fieldErrors,
          traceId: errorData.traceId,
        });
      } else {
        const fallbackMessage = error?.message || 'Error saving expense';
        setFormError(fallbackMessage);
        showToast(fallbackMessage, 'error');
      }
    }
    finally {
      setLocalSubmitting(false);
    }
  };

  const handleSaveAdd = handleSubmit((data: ExpenseFormData) => onSubmit(data, { closeAfterSave: false }));
  const handleSaveClose = handleSubmit((data: ExpenseFormData) => onSubmit(data, { closeAfterSave: true }));

  const openAddExpenseModal = (prefill?: Partial<ExpenseFormData>) => {
    setSelectedExpense(null);
    setFormError(null);
    reset(getDefaultExpenseFormValues(prefill));
    setShowAddModal(true);
  };

  const handleEditExpense = (expense: ExpenseResponse) => {
    setSelectedExpense(expense);
    setValue('date', expense.dateIncurred);
    setValue('categoryCode', expense.categoryCode);
    setValue('vendor', expense.vendor ?? '');
    setValue('description', expense.description ?? '');
    setValue('amount', String(expense.amount));
    setShowAddModal(true);
  };

  const handleDeleteExpense = async () => {
    if (!deleteTarget) return;

    try {
      await deleteMutation.mutateAsync(deleteTarget.publicId);
      showToast('Expense deleted successfully', 'success');
      setShowDeleteModal(false);
      setDeleteTarget(null);
    } catch (error: any) {
      if (error?.response?.data) {
        showErrorToast({
          ok: false,
          message: error.response.data.message || 'Error deleting expense',
          code: error.response.data.code,
          traceId: error.response.data.traceId,
        });
      } else {
        showToast('Error deleting expense', 'error');
      }
    }
  };

  const handlePieChartClick = (data: any) => {
    const categoryKey = categoryData.find(d => d.name === data.name)?.categoryKey;
    if (categoryKey) {
      setSelectedCategoryFilter(selectedCategoryFilter === categoryKey ? '' : categoryKey);
    }
  };

  const handleCloseModal = () => {
    setShowAddModal(false);
    setSelectedExpense(null);
    setFormError(null);
    reset(getDefaultExpenseFormValues());
  };

  /* =====================================================
     SKELETON LOADER COMPONENT
  ===================================================== */

  const SkeletonRow = () => (
    <tr>
      <td className="px-6 py-3"><div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-20 animate-pulse"></div></td>
      <td className="px-6 py-3"><div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-24 animate-pulse"></div></td>
      <td className="px-6 py-3"><div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-32 animate-pulse"></div></td>
      <td className="px-6 py-3"><div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-16 animate-pulse"></div></td>
      <td className="px-6 py-3 hidden sm:table-cell"><div className="h-6 bg-slate-200 dark:bg-slate-700 rounded-full w-20 animate-pulse"></div></td>
      <td className="px-6 py-3"><div className="h-8 bg-slate-200 dark:bg-slate-700 rounded w-16 ml-auto animate-pulse"></div></td>
    </tr>
  );

  /* =====================================================
     LOADING & ERROR STATES
  ===================================================== */

  if (isError) {
    return (
      <DashboardLayout title="Expenses">
        <div className="flex items-center justify-center py-12">
          <Card className="max-w-md bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 text-red-600 dark:text-red-400 mb-2">
                <AlertCircle className="w-5 h-5" />
                <p className="font-semibold">Failed to load expenses</p>
              </div>
              <p className="text-sm text-red-600 dark:text-red-400 mb-4">Please check your connection and try again.</p>
              <Button onClick={() => refetch()} size="sm" variant="outline" className="w-full">
                Try Again
              </Button>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  /* =====================================================
     EMPTY STATE COMPONENT
  ===================================================== */



  return (
    <DashboardLayout title="Expenses">
      <div className="space-y-4 sm:space-y-6">
        {/* Page Header */}
        <PageHeader
          title="Expenses"
          description="Track and manage society expenses"
          icon={TrendingDown}
          actions={
            isAdmin && (
              <Button size="md" onClick={() => openAddExpenseModal()}>
                <Plus className="w-4 h-4" />
                Add Expense
              </Button>
            )
          }
        />

        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800/80">
                <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">From</label>
                <input
                  type="date"
                  value={draftStartDate}
                  onChange={(e) => setDraftStartDate(e.target.value)}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800/80">
                <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">To</label>
                <input
                  type="date"
                  value={draftEndDate}
                  onChange={(e) => setDraftEndDate(e.target.value)}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                {filteredAndSortedExpenses.length} records
              </span>
              <Button size="sm" onClick={applyExpenseFilters}>
                Apply
              </Button>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-700 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-red-100 dark:border-red-900/40 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Expenses</p>
                <div className="w-8 h-8 rounded-lg bg-red-100 dark:bg-red-900/40 flex items-center justify-center flex-shrink-0">
                  <TrendingDown className="w-4 h-4 text-red-500 dark:text-red-400" />
                </div>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{formatCurrency(totalExpenses)}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{filteredAndSortedExpenses.length} expense{filteredAndSortedExpenses.length !== 1 ? 's' : ''}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-teal-100 dark:border-teal-900/40 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Expense Count</p>
                <div className="w-8 h-8 rounded-lg bg-teal-100 dark:bg-teal-900/40 flex items-center justify-center flex-shrink-0">
                  <Divide className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                </div>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{filteredAndSortedExpenses.length}</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Transactions in selected range</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-blue-100 dark:border-blue-900/40 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Previous Period Change</p>
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center flex-shrink-0">
                  {monthOverMonthChangePct !== null && monthOverMonthChangePct <= 0 ? (
                    <TrendingDown className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  )}
                </div>
              </div>
              <div>
                <p className={`text-2xl sm:text-3xl font-bold ${monthOverMonthDisplay.valueClass}`}>
                  {monthOverMonthDisplay.value}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{monthOverMonthDisplay.subtitle}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-emerald-100 dark:border-emerald-900/40 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Top Category Share</p>
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center flex-shrink-0">
                  <BarChart2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">{topCategorySharePct.toFixed(0)}%</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                  {topCategory ? `${topCategory.name} leads` : 'No category data'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Breakdown Chart and Categories */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="text-xl font-bold mb-1">Spending Breakdown</CardTitle>
                <p className="text-xs text-gray-600 dark:text-gray-400">By category</p>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {categoryData.length > 0 ? (
                <>
                  <ReactApexChart
                    type="donut"
                    height={320}
                    series={categoryData.map((d: any) => d.value)}
                    options={{
                      chart: {
                        background: 'transparent',
                        events: {
                          dataPointSelection: (_: any, __: any, config: any) => {
                            const entry = categoryData[config.dataPointIndex];
                            if (entry) handlePieChartClick(entry);
                          },
                        },
                      },
                      labels: categoryData.map((d: any) => d.name),
                      colors: categoryData.map((d: any) => d.color),
                      theme: { mode: isDark ? 'dark' : 'light' },
                      legend: {
                        position: 'bottom',
                        fontSize: '12px',
                        labels: { colors: isDark ? '#94a3b8' : '#475569' },
                      },
                      dataLabels: {
                        enabled: true,
                        formatter: (val: number) => `${val.toFixed(0)}%`,
                        style: { fontSize: '11px', colors: ['#fff'] },
                        dropShadow: { enabled: false },
                      },
                      plotOptions: { pie: { donut: { size: '65%', labels: { show: true, total: { show: true, label: 'Total', fontSize: '13px', fontWeight: '600', color: isDark ? '#94a3b8' : '#64748b', formatter: () => formatCurrency(totalExpenses) }, value: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: '16px', fontWeight: '700' } } } } },
                      tooltip: { y: { formatter: (v: number) => formatCurrency(v) }, theme: isDark ? 'dark' : 'light' },
                    }}
                  />
                  <p className="mt-3 text-center text-[11px] text-slate-400 dark:text-slate-500">Click a slice to filter the table below</p>

                </>
              ) : (
                <div className="flex items-center justify-center h-[320px]">
                  <p className="text-sm text-gray-500 dark:text-gray-400">No data available for this date range</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-md">
            <div className="px-4 pt-4 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Categories</p>
              <div className="flex items-center gap-3">
                {totalExpenses > 0 && (
                  <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">{formatCurrency(totalExpenses)}</span>
                )}
                {selectedCategoryFilter && (
                  <button onClick={() => setSelectedCategoryFilter('')} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline">Clear</button>
                )}
              </div>
            </div>
            <CardContent className="p-3">
              <div className="grid grid-cols-2 gap-1.5">
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-8 bg-slate-200 dark:bg-slate-700 rounded-lg animate-pulse"></div>
                  ))
                ) : categoriesData.length > 0 ? (
                  [...categoriesData]
                    .sort((a, b) => {
                      const amtA = categoryData.find(d => d.categoryKey === a.code)?.value || 0;
                      const amtB = categoryData.find(d => d.categoryKey === b.code)?.value || 0;
                      return amtB - amtA;
                    })
                    .map((category) => {
                      const amount = categoryData.find(d => d.categoryKey === category.code)?.value || 0;
                      const pct = totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0;
                      const isSelected = selectedCategoryFilter === category.code;
                      const color = getCategoryColor(category.code);
                      return (
                        <div
                          key={category.code}
                          onClick={() => amount > 0 ? setSelectedCategoryFilter(isSelected ? '' : category.code) : undefined}
                          className={`flex items-center gap-2 px-2 py-2 rounded-lg transition-all duration-150 border ${amount === 0 ? 'opacity-40 cursor-default' : 'cursor-pointer'} ${isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-300 dark:border-emerald-700'
                            : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:border-slate-200 dark:hover:border-slate-700'
                            }`}
                        >
                          <div
                            className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0"
                            style={{ backgroundColor: `${color}22` }}
                          >
                            {renderCategoryIcon(category.code, 'sm')}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{category.displayName}</span>
                              <span className="text-[10px] font-semibold tabular-nums" style={{ color }}>{pct.toFixed(0)}%</span>
                            </div>
                            <div className="h-1 rounded-full bg-slate-100 dark:bg-slate-700 mt-1 overflow-hidden">
                              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: color }} />
                            </div>
                          </div>
                        </div>
                      );
                    })
                ) : (
                  <p className="col-span-2 text-xs text-slate-400 dark:text-slate-500 py-4 text-center">No categories available</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="shadow-lg">
          <CardHeader className="border-b border-gray-200 dark:border-gray-700">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle className="text-xl font-bold mb-1">Recent Expenses</CardTitle>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Manage and track all your expenses</p>
                </div>
                <div className="flex gap-2 flex-col sm:flex-row">
                  <div className="relative flex-1 sm:flex-initial">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search vendor, description, category..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-8 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition"
                    />
                    {searchTerm && (
                      <button
                        onClick={() => setSearchTerm('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition"
                        aria-label="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <Select
                    options={[
                      { value: 'date-desc', label: 'Newest' },
                      { value: 'date-asc', label: 'Oldest' },
                      { value: 'amount-desc', label: 'Highest' },
                      { value: 'amount-asc', label: 'Lowest' },
                    ]}
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="!py-2 text-sm"
                  />
                  {isAdmin && (
                    <Button size="sm" onClick={() => openAddExpenseModal()}>
                      <Plus className="w-4 h-4 mr-1" />
                      Add Expense
                    </Button>
                  )}
                </div>
              </div>

              {lastExpense && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300">
                  Tip: new expenses will use today’s date and the last expense details so recurring entries are faster.
                </div>
              )}

              {/* ACTIVE FILTER INDICATORS */}
              {(searchTerm || selectedCategoryFilter) && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {searchTerm && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-medium">
                      <Search className="w-3 h-3" />
                      Search: "{searchTerm}"
                      <button onClick={() => setSearchTerm('')} className="ml-1 hover:opacity-70">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {selectedCategoryFilter && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 rounded-full text-xs font-medium">
                      <span>{getCategoryLabel(selectedCategoryFilter)}</span>
                      <button onClick={() => setSelectedCategoryFilter('')} className="ml-1 hover:opacity-70">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setSelectedCategoryFilter('');
                    }}
                    className="px-3 py-1 text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 transition"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
                <table className="w-full">
                  <thead>
                    <tr className="bg-emerald-800 dark:bg-emerald-950 border-b border-emerald-700 dark:border-emerald-900 divide-x divide-emerald-700 dark:divide-emerald-900">
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Date</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Category</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Vendor</th>
                      <th className="px-6 py-3 text-right text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Amount</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider hidden sm:table-cell">Added By</th>
                      <th className="px-6 py-3 text-center text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <SkeletonRow key={i} />
                    ))}
                  </tbody>
                </table>
              </div>
            ) : filteredAndSortedExpenses.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4">
                  <TrendingDown className="w-8 h-8 text-slate-400 dark:text-slate-500" />
                </div>
                <p className="text-lg font-semibold text-slate-900 dark:text-white mb-2">No expenses found</p>
                <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 max-w-sm text-center">
                  {searchTerm ? 'No expenses match your search. Try adjusting your filters.' : 'Start tracking expenses to get insights into your spending patterns.'}
                </p>
                {!searchTerm && isAdmin && (
                  <Button onClick={() => openAddExpenseModal()}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Your First Expense
                  </Button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
                <table className="w-full">
                  <thead>
                    <tr className="bg-emerald-800 dark:bg-emerald-950 border-b border-emerald-700 dark:border-emerald-900 divide-x divide-emerald-700 dark:divide-emerald-900">
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Date</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Category</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Vendor</th>
                      <th className="px-6 py-3 text-right text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Amount</th>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider hidden sm:table-cell">Added By</th>
                      <th className="px-6 py-3 text-center text-xs font-semibold text-slate-100 dark:text-slate-100 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredAndSortedExpenses.map((expense) => (
                      <tr key={expense.publicId} className="group hover:bg-gradient-to-r hover:from-emerald-50/50 hover:to-purple-50/50 dark:hover:from-emerald-950/20 dark:hover:to-purple-950/20 transition-all duration-200 divide-x divide-slate-100 dark:divide-slate-700/60">
                        <td className="px-6 py-3 whitespace-nowrap">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{formatDate(expense.dateIncurred)}</span>
                        </td>
                        <td className="px-6 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0"
                              style={{ backgroundColor: `${getCategoryColor(expense.categoryCode)}22` }}
                            >
                              {renderCategoryIcon(expense.categoryCode, 'sm')}
                            </div>
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{getCategoryLabel(expense.categoryCode)}</span>
                          </div>
                        </td>
                        <td className="px-6 py-3">
                          <div className="text-sm font-medium text-slate-700 dark:text-slate-300">{expense.vendor}</div>
                          {expense.description && (
                            <div className="text-xs text-slate-400 dark:text-slate-500 truncate max-w-[200px]">{expense.description}</div>
                          )}
                        </td>
                        <td className="px-6 py-3 whitespace-nowrap text-right">
                          <span className="text-sm font-bold text-rose-600 dark:text-rose-400">{formatCurrency(expense.amount)}</span>
                        </td>
                        <td className="px-6 py-3 whitespace-nowrap hidden sm:table-cell">
                          <span className="text-sm text-slate-600 dark:text-slate-400">{expense.createdByName || '—'}</span>
                        </td>
                        <td className="px-6 py-3 whitespace-nowrap">
                          {isAdmin && (
                            <div className="flex gap-2 justify-center items-center">
                              <button
                                aria-label="Edit expense"
                                onClick={() => handleEditExpense(expense)}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-200
                                         bg-emerald-50 text-emerald-600 hover:bg-emerald-100 hover:scale-110
                                         dark:bg-emerald-950/50 dark:text-emerald-400 dark:hover:bg-emerald-900/50
                                         focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                aria-label="Delete expense"
                                onClick={() => { setDeleteTarget(expense); setShowDeleteModal(true); }}
                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-200
                                         bg-rose-50 text-rose-600 hover:bg-rose-100 hover:scale-110
                                         dark:bg-rose-950/50 dark:text-rose-400 dark:hover:bg-rose-900/50
                                         focus:outline-none focus:ring-2 focus:ring-rose-500/50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-700/50 border-t-2 border-slate-200 dark:border-slate-700">
                      <td className="px-6 py-3 text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-widest">Total</td>
                      <td className="px-6 py-3 text-xs text-slate-400">{filteredAndSortedExpenses.length} items</td>
                      <td className="px-6 py-3"></td>
                      <td className="px-6 py-3 text-right">
                        <span className="text-sm font-bold text-rose-600 dark:text-rose-400">{formatCurrency(totalExpenses)}</span>
                      </td>
                      <td className="px-6 py-3 text-xs text-slate-400 dark:text-slate-500 hidden sm:table-cell">
                        Avg: {filteredAndSortedExpenses.length > 0 ? formatCurrency(totalExpenses / filteredAndSortedExpenses.length) : formatCurrency(0)}
                      </td>
                      <td className="px-6 py-3"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            {isAdmin && (
              <Modal
                isOpen={showAddModal}
                onClose={handleCloseModal}
                title={selectedExpense ? 'Edit Expense' : 'Add New Expense'}
                size="xl"
              >
                <form onSubmit={handleSubmit((d) => onSubmit(d, { closeAfterSave: true }))}>
                  {/* ── General/Business Rule Error Banner ── */}
                  {formError && (
                    <div className="mb-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-3 flex items-start gap-3">
                      <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-red-900 dark:text-red-100">{formError}</p>
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-6">
                    {/* Left column */}
                    <div className="space-y-4">
                      <Input
                        label="Expense Date"
                        type="date"
                        min={minDate}
                        error={errors.date?.message}
                        {...register('date')}
                      />
                      <Select
                        label="Category"
                        options={[
                          { value: '', label: 'Select a category...' },
                          ...categoriesData.map((cat) => ({
                            value: cat.code,
                            label: cat.displayName,
                          })),
                        ]}
                        error={errors.categoryCode?.message}
                        {...register('categoryCode')}
                      />
                      <Input
                        label="Amount (₹)"
                        type="number"
                        placeholder="1500"
                        step="0.01"
                        error={errors.amount?.message}
                        {...register('amount')}
                      />
                    </div>
                    {/* Right column */}
                    <div className="space-y-4">
                      <Input
                        label="Vendor Name (Optional)"
                        placeholder="e.g., ACME Plumbing"
                        error={errors.vendor?.message}
                        {...register('vendor')}
                      />
                      <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                          Description (Optional)
                        </label>
                        <textarea
                          rows={4}
                          placeholder="e.g., Pipe repair in building"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-y min-h-[104px]"
                          {...register('description')}
                        />
                        {errors.description?.message && (
                          <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.description.message}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </form>
                <ModalFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCloseModal}
                    disabled={createMutation.isPending || updateMutation.isPending || localSubmitting}
                  >
                    Cancel
                  </Button>

                  <Button
                    type="button"
                    onClick={handleSaveAdd}
                    disabled={createMutation.isPending || updateMutation.isPending || localSubmitting}
                  >
                    {createMutation.isPending || updateMutation.isPending || localSubmitting ? (
                      <>
                        <div className="w-4 h-4 mr-2 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        {selectedExpense ? 'Updating...' : 'Saving...'}
                      </>
                    ) : 'Save & Add Another'}
                  </Button>

                  <Button
                    type="button"
                    onClick={handleSaveClose}
                    disabled={createMutation.isPending || updateMutation.isPending || localSubmitting}
                  >
                    {createMutation.isPending || updateMutation.isPending || localSubmitting ? (
                      <>
                        <div className="w-4 h-4 mr-2 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        {selectedExpense ? 'Updating...' : 'Saving...'}
                      </>
                    ) : selectedExpense ? 'Update Expense' : 'Save & Close'}
                  </Button>
                </ModalFooter>
              </Modal>
            )}
          </CardContent>
        </Card>

        {/* Delete Confirmation Modal */}
        {isAdmin && (
          <Modal
            isOpen={showDeleteModal}
            onClose={() => {
              setShowDeleteModal(false);
              setDeleteTarget(null);
            }}
            title="🗑️ Delete Expense"
            size="sm"
          >
            <div className="space-y-4 p-4 sm:p-6">
              {deleteTarget && (
                <>
                  <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-lg border border-emerald-200 dark:border-emerald-700">
                    <p className="text-sm text-gray-700 dark:text-gray-300 mb-2">
                      You're about to delete this expense:
                    </p>
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-semibold text-gray-900 dark:text-white">{deleteTarget.vendor}</p>
                        <p className="text-xs text-gray-600 dark:text-gray-400">{formatDate(deleteTarget.dateIncurred)}</p>
                      </div>
                      <p className="text-lg font-bold text-red-600 dark:text-red-400">{formatCurrency(deleteTarget.amount)}</p>
                    </div>
                  </div>
                  <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-lg border border-red-200 dark:border-red-700">
                    <p className="text-xs font-bold text-red-900 dark:text-red-100 mb-1">⚠️ Warning</p>
                    <p className="text-xs text-red-800 dark:text-red-200">This action cannot be undone. The expense will be permanently deleted.</p>
                  </div>
                </>
              )}
            </div>

            <ModalFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteTarget(null);
                }}
                disabled={deleteMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                variant="outline"
                onClick={handleDeleteExpense}
                disabled={deleteMutation.isPending}
                className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white dark:border-red-500 dark:text-red-400"
              >
                {deleteMutation.isPending ? (
                  <>
                    <div className="w-4 h-4 mr-2 border-2 border-red-600 border-t-transparent rounded-full animate-spin dark:border-red-400"></div>
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </>
                )}
              </Button>
            </ModalFooter>
          </Modal>
        )}
      </div>
    </DashboardLayout>
  );
}
