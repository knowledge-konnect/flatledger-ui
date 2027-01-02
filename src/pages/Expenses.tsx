import { zodResolver } from '@hookform/resolvers/zod';
import { History, Plus, Tag, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useState } from 'react';
import ReactApexChart from 'react-apexcharts';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ExpenseResponse } from '../api/expensesApi';
import SameExpensesPanel from '../components/expenses/SameExpensesPanel';
import CategoryDonut from '../components/charts/CategoryDonut';
import DashboardLayout from '../components/layout/DashboardLayout';
import { PlanButton } from '../components/ui/PlanButton';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import Modal, { ModalFooter } from '../components/ui/Modal';
import MonthSwitcher from '../components/ui/MonthSwitcher';
import PageHeader from '../components/ui/PageHeader';
import SearchBox from '../components/ui/SearchBox';
import Section from '../components/ui/Section';
import Select from '../components/ui/Select';
import { useToast } from '../components/ui/Toast';
import Totals from '../components/ui/Totals';
import { useAuth } from '../contexts/AuthProvider';
import { useApiErrorToast } from '../hooks/useApiErrorHandler';
import { useCreateExpense, useDeleteExpense, useExpenseCategories, useExpensesByDateRange, useUpdateExpense } from '../hooks/useExpenses';
import { useOpenFromLink } from '../hooks/useOpenFromLink';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { axisLabelStyle, baseChartOptions, baseGrid, currencyK, currencyTooltip } from '../lib/chartOptions';
import { getCurrentYearMonth } from '../lib/periodFilters';
import { formatCurrency, formatDate, formatLocalDateInput, formatPeriodLabel, lastDayOf, shiftMonth, pastMonthWarning } from '../lib/utils';
import { amountField, dateError } from '../lib/validation';
import { collectUserRoles, isAdminRole } from '../types/roles';

const expenseSchema = z.object({
  date: z.string().min(1, 'Date is required'),
  categoryCode: z.string().min(1, 'Category is required'),
  vendor: z.string().max(200, 'Use not more than 200 characters.').optional(),
  description: z.string().max(1000, 'Use not more than 1000 characters.').optional(),
  amount: amountField,
});

type ExpenseFormData = z.infer<typeof expenseSchema>;

export default function Expenses() {
  const { minDate, minMonth, maxMonth } = useSocietyPeriodBounds();
  const today = formatLocalDateInput(new Date());
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const [showAddModal, setShowAddModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showSame, setShowSame] = useState(false);
  const [month, setMonth] = useState(getCurrentYearMonth);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
  const [selectedExpense, setSelectedExpense] = useState<ExpenseResponse | null>(null);
  // New: formError state for business/general errors
  const [formError, setFormError] = useState<string | null>(null);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseResponse | null>(null);

  // API hooks. Six months are loaded, for the graph and the comparison.
  const { data: expensesData = [], isLoading, isError, refetch } = useExpensesByDateRange(`${shiftMonth(month, -5)}-01`, lastDayOf(maxMonth));
  const { data: categoriesData = [] } = useExpenseCategories();
  const createMutation = useCreateExpense();
  const updateMutation = useUpdateExpense();
  const deleteMutation = useDeleteExpense();
  const { showToast } = useToast();
  const { showErrorToast } = useApiErrorToast();

  const { register, handleSubmit, formState: { errors, isDirty }, reset, setError } = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseSchema),
  });

  const getDefaultExpenseFormValues = (prefill?: Partial<ExpenseFormData>): ExpenseFormData => ({
    date: formatLocalDateInput(new Date()),
    categoryCode: '',
    vendor: '',
    description: '',
    amount: '',
    ...prefill,
  });

  const getCategoryLabel = (code: string): string => {
    const category = categoriesData.find(c => c.code === code);
    return category?.displayName || code;
  };

  const search = searchTerm.trim().toLowerCase();
  const inMonth = (m: string) => expensesData.filter((e) => e.dateIncurred.startsWith(m));
  const sum = (list: ExpenseResponse[]) => list.reduce((s, e) => s + e.amount, 0);
  const monthExpenses = inMonth(month);
  const total = sum(monthExpenses);

  const byCategory = [...new Set(monthExpenses.map((e) => e.categoryCode))]
    .map((code) => ({ code, name: getCategoryLabel(code), amount: sum(monthExpenses.filter((e) => e.categoryCode === code)) }))
    .sort((a, b) => b.amount - a.amount);

  const lastSixMonths = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5)).map((m) => ({ month: m, amount: sum(inMonth(m)) }));
  const previous = lastSixMonths[4];
  const change = previous.amount > 0 ? Math.round(((total - previous.amount) / previous.amount) * 100) : null;

  // Last month's expenses that are not added this month yet
  const notAddedYet = month !== getCurrentYearMonth() ? [] : inMonth(previous.month).filter((old) => !monthExpenses.some((e) =>
    e.categoryCode === old.categoryCode && (e.vendor ?? '') === (old.vendor ?? '') && (e.description ?? '') === (old.description ?? '')));

  const shown = monthExpenses
    .filter((e) => (!selectedCategoryFilter || e.categoryCode === selectedCategoryFilter)
      && (!search || `${e.vendor ?? ''} ${e.description ?? ''} ${getCategoryLabel(e.categoryCode)}`.toLowerCase().includes(search)))
    .sort((a, b) => b.dateIncurred.localeCompare(a.dateIncurred));

  const onSubmit = async (data: ExpenseFormData, optionsOrEvent?: any) => {
    const options: { closeAfterSave?: boolean } | undefined = (optionsOrEvent && typeof optionsOrEvent === 'object' && 'closeAfterSave' in optionsOrEvent)
      ? optionsOrEvent as { closeAfterSave?: boolean }
      : undefined;

    if (localSubmitting) return;
    const wrongDate = dateError(data.date, minDate, today);
    if (wrongDate) return setError('date', { message: wrongDate });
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

  const saving = createMutation.isPending || updateMutation.isPending || localSubmitting;

  const openAddExpenseModal = (prefill?: Partial<ExpenseFormData>) => {
    setSelectedExpense(null);
    setFormError(null);
    reset(getDefaultExpenseFormValues(prefill));
    setShowAddModal(true);
  };

  useOpenFromLink(isAdmin, () => openAddExpenseModal());

  const handleEditExpense = (expense: ExpenseResponse) => {
    setSelectedExpense(expense);
    reset({ date: expense.dateIncurred, categoryCode: expense.categoryCode, vendor: expense.vendor ?? '', description: expense.description ?? '', amount: String(expense.amount) });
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

  const handleCloseModal = () => {
    setShowAddModal(false);
    setSelectedExpense(null);
    setFormError(null);
    reset(getDefaultExpenseFormValues());
  };

  return (
    <DashboardLayout title="Expenses">
      <div className="space-y-6">
        <PageHeader
          title="Expenses"
          description="Everything the society has spent"
          beside={<MonthSwitcher month={month} min={minMonth} max={maxMonth} onChange={setMonth} />}
          actions={isAdmin && (
            <>
              {notAddedYet.length > 0 && <PlanButton variant="outline" onClick={() => setShowSame(true)}><History className="h-4 w-4" />Same as last month</PlanButton>}
              <PlanButton onClick={() => openAddExpenseModal()}><Plus className="h-4 w-4" />Add expense</PlanButton>
            </>
          )}
        />

        {isLoading && <LoadingSpinner centered />}
        {isError && (
          <div role="alert" className="card flex items-center justify-between">
            <p>Could not load expenses.</p>
            <Button variant="outline" onClick={() => refetch()}>Try again</Button>
          </div>
        )}

        {!isLoading && !isError && (
          <>
            <Totals items={[
              { label: 'Total expenses', value: formatCurrency(total), icon: Wallet, note: `${monthExpenses.length} ${monthExpenses.length === 1 ? 'entry' : 'entries'} in ${formatPeriodLabel(month)}` },
              { label: 'Compared to last month', value: change === null ? '—' : change === 0 ? 'Same' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'}`, icon: change !== null && change > 0 ? TrendingUp : TrendingDown, note: `${formatPeriodLabel(previous.month)}: ${formatCurrency(previous.amount)}` },
              { label: 'Highest category', value: byCategory[0]?.name ?? '—', icon: Tag, note: byCategory[0] ? `${formatCurrency(byCategory[0].amount)}, ${Math.round((byCategory[0].amount / total) * 100)}% of the total` : 'No expenses yet' },
            ]} />

            <div className="grid gap-6 xl:grid-cols-2">
              <Section title="Expenses by category" note="Click a category to filter the list">
                <CategoryDonut
                  items={byCategory}
                  selected={selectedCategoryFilter ? getCategoryLabel(selectedCategoryFilter) : ''}
                  onSelect={(name) => setSelectedCategoryFilter(byCategory.find((c) => c.name === name)?.code ?? '')}
                />
              </Section>
              <Section title="Monthly expenses" note="Last 6 months">
                <ReactApexChart
                  type="bar"
                  height={220}
                  series={[{ name: 'Expenses', data: lastSixMonths.map((m) => m.amount) }]}
                  options={{
                    ...baseChartOptions,
                    colors: ['#EA7A2B'],
                    plotOptions: { bar: { borderRadius: 4, borderRadiusApplication: 'end', columnWidth: '40%' } },
                    xaxis: { categories: lastSixMonths.map((m) => formatPeriodLabel(m.month).replace(/^(\w{3})\w*/, '$1')), labels: { style: axisLabelStyle }, axisBorder: { show: false }, axisTicks: { show: false } },
                    yaxis: { labels: { style: axisLabelStyle, formatter: currencyK } },
                    grid: { ...baseGrid, strokeDashArray: 4 },
                    tooltip: { y: { formatter: currencyTooltip }, theme: 'light' },
                  }}
                />
              </Section>
            </div>

            <div className="card overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <select className="input h-10 w-60" aria-label="Category" value={selectedCategoryFilter} onChange={(e) => setSelectedCategoryFilter(e.target.value)}>
                  <option value="">All categories</option>
                  {categoriesData.map((c) => <option key={c.code} value={c.code}>{c.displayName}</option>)}
                </select>
                <SearchBox placeholder="Search vendor or note" value={searchTerm} onChange={setSearchTerm} />
              </div>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="text-left">Date</th>
                      <th className="text-left">Category</th>
                      <th className="hidden sm:table-cell text-left">Vendor</th>
                      <th className="hidden sm:table-cell text-left">Note</th>
                      <th className="text-right">Amount</th>
                      <th><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((expense) => (
                      <tr key={expense.publicId}>
                        <td className="whitespace-nowrap">{formatDate(expense.dateIncurred)}</td>
                        <td>{getCategoryLabel(expense.categoryCode)}{expense.vendor && <span className="block text-sm text-slate-600 dark:text-slate-400 sm:hidden">{expense.vendor}</span>}</td>
                        <td className="hidden sm:table-cell">{expense.vendor || '—'}</td>
                        <td className="hidden sm:table-cell max-w-xs truncate" title={expense.description ?? undefined}>{expense.description || '—'}</td>
                        <td className="text-right font-semibold tabular-nums">{formatCurrency(expense.amount)}</td>
                        <td className="whitespace-nowrap text-right">
                          {isAdmin && (
                            <>
                              <PlanButton variant="ghost" size="sm" onClick={() => handleEditExpense(expense)}>Edit</PlanButton>
                              <PlanButton variant="ghost" size="sm" aria-label="Delete expense" onClick={() => { setDeleteTarget(expense); setShowDeleteModal(true); }}>
                                <Trash2 className="h-4 w-4" />
                              </PlanButton>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                    {shown.length === 0 && (
                      <tr><td colSpan={6} className="py-10 text-center">{search || selectedCategoryFilter ? 'No expense matches.' : `No expenses in ${formatPeriodLabel(month)}.`}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {showSame && (
          <SameExpensesPanel
            expenses={notAddedYet}
            nameOf={getCategoryLabel}
            minDate={minDate}
            onClose={() => setShowSame(false)}
            onSaved={(count) => { setShowSame(false); showToast(count === 1 ? '1 expense saved' : `${count} expenses saved`, 'success'); }}
          />
        )}

        {isAdmin && (
          <Modal
            isOpen={showAddModal}
            onClose={handleCloseModal}
            title={selectedExpense ? 'Edit expense' : 'Add expense'}
            size="md"
            dirty={isDirty}
          >
            <form noValidate onSubmit={handleSubmit((d) => onSubmit(d, { closeAfterSave: true }))}>
              {formError && (
                <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-[15px] text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{formError}</p>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="Amount (₹)" type="number" step="0.01" error={errors.amount?.message} {...register('amount')} />
                <Select
                  label="Category"
                  options={[{ value: '', label: 'Choose a category' }, ...categoriesData.map((c) => ({ value: c.code, label: c.displayName }))]}
                  error={errors.categoryCode?.message}
                  {...register('categoryCode')}
                />
                <Input label="Date" type="date" min={minDate} max={today} error={errors.date?.message} {...register('date')} />
                <Input label="Vendor (optional)" placeholder="For example: Ravi Plumbing" error={errors.vendor?.message} {...register('vendor')} />
                <div className="sm:col-span-2">
                  <Input label="Note (optional)" placeholder="For example: pipe repair" error={errors.description?.message} {...register('description')} />
                </div>
              </div>
            </form>
            <ModalFooter>
              <Button type="button" variant="ghost" onClick={handleCloseModal} disabled={saving}>Cancel</Button>
              {!selectedExpense && <Button type="button" variant="outline" onClick={handleSaveAdd} disabled={saving}>Save and add another</Button>}
              <Button type="button" onClick={handleSaveClose} isLoading={saving}>Save</Button>
            </ModalFooter>
          </Modal>
        )}

        {/* Delete Confirmation Modal */}
        {isAdmin && (
          <Modal
            isOpen={showDeleteModal}
            onClose={() => {
              setShowDeleteModal(false);
              setDeleteTarget(null);
            }}
            title="Delete expense"
            size="sm"
          >
            {deleteTarget && (
              <p className="text-[15px]">
                Delete the {formatCurrency(deleteTarget.amount)} expense for {getCategoryLabel(deleteTarget.categoryCode)} on {formatDate(deleteTarget.dateIncurred)}?{pastMonthWarning(deleteTarget.dateIncurred)}
              </p>
            )}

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
              <Button variant="danger" onClick={handleDeleteExpense} isLoading={deleteMutation.isPending}>Delete</Button>
            </ModalFooter>
          </Modal>
        )}
      </div>
    </DashboardLayout>
  );
}
