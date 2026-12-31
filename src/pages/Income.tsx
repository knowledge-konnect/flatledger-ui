import { Building2, IndianRupee, Landmark, Plus } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { MaintenancePaymentDto } from '../api/maintenanceApi';
import CategoryDonut from '../components/charts/CategoryDonut';
import DashboardLayout from '../components/layout/DashboardLayout';
import { PlanButton } from '../components/ui/PlanButton';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import Modal, { ModalFooter } from '../components/ui/Modal';
import MonthSwitcher from '../components/ui/MonthSwitcher';
import PageHeader from '../components/ui/PageHeader';
import Section from '../components/ui/Section';
import Select from '../components/ui/Select';
import { useToast } from '../components/ui/Toast';
import Totals from '../components/ui/Totals';
import { useAuth } from '../contexts/AuthProvider';
import { useCreateMaintenancePayment, useDeleteMaintenancePayment, useIncomePayments, usePaymentModes } from '../hooks/useBilling';
import { useFlats } from '../hooks/useFlats';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { getCurrentYearMonth } from '../lib/periodFilters';
import { formatCurrency, formatDate, formatLocalDateInput, formatPeriodLabel } from '../lib/utils';
import { amountField, apiMessage, dateError, isPossibleDuplicate } from '../lib/validation';
import { collectUserRoles, isAdminRole } from '../types/roles';

const incomeTypeOptions = [
    { value: 'lift_usage_charges', label: 'Lift usage charges' },
    { value: 'parking_income', label: 'Parking income' },
    { value: 'bank_interest', label: 'Bank interest' },
    { value: 'other_income', label: 'Other income' },
];

const incomeTypeLabels: Record<string, string> = incomeTypeOptions.reduce((acc, option) => {
    acc[option.value] = option.label;
    return acc;
}, {} as Record<string, string>);

const incomeSchema = z.object({
    flatPublicId: z.string().optional(),
    category: z.string().min(1, 'Please select a type'),
    amount: amountField,
    paymentModeId: z.string().min(1, 'Please select a payment mode'),
    paymentDate: z.string(),
    referenceNumber: z.string().max(100, 'Use not more than 100 characters.').optional(),
    notes: z.string().max(500).optional(),
});

type IncomeForm = z.infer<typeof incomeSchema>;

export default function Income() {
    const { user } = useAuth();
    const { data: flats = [] } = useFlats();
    const { data: paymentModes = [] } = usePaymentModes();
    const createPayment = useCreateMaintenancePayment();
    const deletePayment = useDeleteMaintenancePayment();
    const { showToast } = useToast();
    const isAdmin = isAdminRole(collectUserRoles(user));
    const { minDate, minMonth, maxMonth } = useSocietyPeriodBounds();
    const [month, setMonth] = useState(getCurrentYearMonth);
    const [showAddModal, setShowAddModal] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<MaintenancePaymentDto | null>(null);
    const { data: incomePayments = [], isLoading, isError, refetch } = useIncomePayments(month, 1, 200);

    const incomeRows = useMemo(() => {
        return [...incomePayments]
            .filter((payment) => {
                const category = (payment.category ?? 'maintenance').trim().toLowerCase();
                return category !== 'maintenance'
                    && category.length > 0
                    && !payment.isReversed
                    && !payment.reversedAt;
            })
            .sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());
    }, [incomePayments]);

    const typeOf = (row: MaintenancePaymentDto) => incomeTypeLabels[(row.category ?? '').toLowerCase()] ?? 'Other income';
    const byType = incomeTypeOptions.map(({ label }) => ({ name: label, amount: incomeRows.filter((row) => typeOf(row) === label).reduce((sum, row) => sum + row.amount, 0) }));
    const fromFlats = incomeRows.filter((row) => row.flatNumber).reduce((sum, row) => sum + row.amount, 0);
    const total = incomeRows.reduce((sum, row) => sum + row.amount, 0);
    const today = formatLocalDateInput(new Date());

    const { register, handleSubmit, formState: { errors, isSubmitting }, reset, setError } = useForm<IncomeForm>({
        resolver: zodResolver(incomeSchema),
        defaultValues: {
            flatPublicId: '',
            category: '',
            amount: '',
            paymentModeId: 'upi',
            paymentDate: formatLocalDateInput(new Date()),
            referenceNumber: '',
            notes: '',
        }
    });

    // The reference number that was already used, once the API has asked about it.
    const [usedReference, setUsedReference] = useState('');

    const onSubmit = async (data: IncomeForm) => {
        const wrongDate = dateError(data.paymentDate, minDate, today);
        if (wrongDate) return setError('paymentDate', { message: wrongDate });
        const reference = data.referenceNumber?.trim();
        try {
            await createPayment.mutateAsync({
                payload: {
                    flatPublicId: data.flatPublicId || undefined,
                    amount: Number(data.amount),
                    paymentDate: new Date(data.paymentDate).toISOString(),
                    paymentModeId: data.paymentModeId,
                    paymentModeCode: data.paymentModeId,
                    referenceNumber: reference || undefined,
                    allowDuplicate: Boolean(reference) && reference === usedReference,
                    notes: data.notes || undefined,
                    category: data.category,
                }
            });
            showToast(`${formatCurrency(Number(data.amount))} saved`, 'success');
            setShowAddModal(false);
            reset();
        } catch (err) {
            if (!isPossibleDuplicate(err)) return showToast(apiMessage(err), 'error');
            setUsedReference(reference ?? '');
            setError('referenceNumber', { message: `${apiMessage(err)} Press Save again if it is right.` });
        }
    };

    const undoIncome = async () => {
        try {
            await deletePayment.mutateAsync(deleteTarget!.publicId);
            showToast('Income undone', 'success');
            setDeleteTarget(null);
        } catch (err: any) {
            showToast(err?.response?.data?.message || 'Could not undo. Try again.', 'error');
        }
    };

    return (
        <DashboardLayout title="Income">
            <div className="space-y-6">
                <PageHeader
                    title="Other income"
                    description="Income that is not maintenance, such as bank interest or parking"
                    beside={<MonthSwitcher month={month} min={minMonth} max={maxMonth} onChange={setMonth} />}
                    actions={isAdmin && <PlanButton onClick={() => setShowAddModal(true)}><Plus className="h-4 w-4" />Add income</PlanButton>}
                />

                {isLoading && <LoadingSpinner centered />}
                {isError && (
                    <div role="alert" className="card flex items-center justify-between">
                        <p>Could not load income.</p>
                        <Button variant="outline" onClick={() => refetch()}>Try again</Button>
                    </div>
                )}

                {!isLoading && !isError && (
                    <>
                        <Totals items={[
                            { label: 'Total other income', value: formatCurrency(total), icon: IndianRupee, note: `${incomeRows.length} ${incomeRows.length === 1 ? 'entry' : 'entries'} in ${formatPeriodLabel(month)}` },
                            { label: 'From flats', value: formatCurrency(fromFlats), icon: Building2, note: 'Parking, lift and other charges' },
                            { label: 'From other sources', value: formatCurrency(total - fromFlats), icon: Landmark, note: 'Bank interest and similar' },
                        ]} />
                        <div className="grid items-start gap-6 xl:grid-cols-3">
                        <div className="card overflow-x-auto p-0 xl:col-span-2">
                            <table className="table">
                                <thead>
                                    <tr>
                                        <th className="text-left">Date</th>
                                        <th className="text-left">Type</th>
                                        <th className="hidden sm:table-cell text-left">From</th>
                                        <th className="hidden sm:table-cell text-left">Paid by</th>
                                        <th className="hidden sm:table-cell text-left">Note</th>
                                        <th className="text-right">Amount</th>
                                        <th><span className="sr-only">Actions</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {incomeRows.map((row) => (
                                        <tr key={row.publicId}>
                                            <td className="whitespace-nowrap">{formatDate(row.paymentDate)}</td>
                                            <td><Badge variant="success">{typeOf(row)}</Badge>{row.flatNumber && <span className="mt-1 block text-sm text-slate-600 dark:text-slate-400 sm:hidden">Flat {row.flatNumber}</span>}</td>
                                            <td className="hidden sm:table-cell">{row.flatNumber ? `Flat ${row.flatNumber}` : 'Society'}</td>
                                            <td className="hidden sm:table-cell">{row.paymentModeName || '—'}</td>
                                            <td className="hidden sm:table-cell max-w-xs truncate">{[row.referenceNumber, row.notes].filter(Boolean).join(', ') || '—'}</td>
                                            <td className="text-right font-semibold tabular-nums">{formatCurrency(row.amount)}</td>
                                            <td className="text-right">{isAdmin && <PlanButton variant="ghost" size="sm" onClick={() => setDeleteTarget(row)}>Undo</PlanButton>}</td>
                                        </tr>
                                    ))}
                                    {incomeRows.length === 0 && <tr><td colSpan={7} className="py-10 text-center">No other income in {formatPeriodLabel(month)}.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                            <Section title="Income by type" note={formatPeriodLabel(month)}>
                                <CategoryDonut items={byType} names={incomeTypeOptions.map((o) => o.label)} empty="No other income in this month." />
                            </Section>
                        </div>
                    </>
                )}
            </div>

            {deleteTarget && (
                <Modal isOpen onClose={() => setDeleteTarget(null)} title="Undo income" size="sm">
                    <p className="text-[15px]">Remove this {formatCurrency(deleteTarget.amount)} income from the accounts?</p>
                    <ModalFooter>
                        <Button variant="ghost" onClick={() => setDeleteTarget(null)}>Keep it</Button>
                        <Button variant="outline" isLoading={deletePayment.isPending} onClick={undoIncome}>Yes, undo</Button>
                    </ModalFooter>
                </Modal>
            )}

            <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="Add income" size="md">
                <form id="income-form" noValidate onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Input label="Amount (₹)" type="number" step="0.01" error={errors.amount?.message} {...register('amount')} />
                    <Select label="Type" options={[{ value: '', label: 'Choose a type' }, ...incomeTypeOptions]} error={errors.category?.message} {...register('category')} />
                    <Select
                        label="From"
                        options={[{ value: '', label: 'Society (no flat)' }, ...flats.map((flat) => ({ value: flat.publicId, label: flat.ownerName ? `${flat.flatNo} - ${flat.ownerName}` : flat.flatNo }))]}
                        {...register('flatPublicId')}
                    />
                    <Select label="Paid by" options={paymentModes.map((mode) => ({ value: mode.code, label: mode.displayName }))} error={errors.paymentModeId?.message} {...register('paymentModeId')} />
                    <Input label="Date received" type="date" min={minDate} max={today} error={errors.paymentDate?.message} {...register('paymentDate')} />
                    <Input label="Reference number (optional)" error={errors.referenceNumber?.message} {...register('referenceNumber')} />
                    <div className="md:col-span-2"><Input label="Note (optional)" maxLength={500} {...register('notes')} /></div>
                </form>

                <ModalFooter>
                    <Button type="button" variant="ghost" onClick={() => setShowAddModal(false)}>
                        Cancel
                    </Button>
                    <Button type="submit" form="income-form" variant="primary" isLoading={isSubmitting}>
                        Save
                    </Button>
                </ModalFooter>
            </Modal>
        </DashboardLayout>
    );
}
