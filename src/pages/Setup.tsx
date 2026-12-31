import { Check } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/layout/DashboardLayout';
import LoadFailed from '../components/ui/LoadFailed';
import { PlanButton, PlanLink } from '../components/ui/PlanButton';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../contexts/AuthProvider';
import { useConfirmNoOpeningBalances, useUndoNoOpeningBalancesConfirmation } from '../hooks/useOpeningBalance';
import { useSetupProgress } from '../hooks/useSetupProgress';
import { useMaintenanceConfig, useOwnSociety, useSetStartDate, useUpdateMaintenanceConfig } from '../hooks/useSocieties';
import { useSocietyPeriodBounds } from '../hooks/useSocietyPeriodBounds';
import { cn, formatDate, formatLocalDateInput } from '../lib/utils';
import { amountError, apiMessage } from '../lib/validation';

const STEPS = [
  { id: 'maintenance-config', title: 'Start date and monthly maintenance' },
  { id: 'flats', title: 'Add your flats' },
  { id: 'opening-balance', title: 'Opening balance' },
];

/** First-time setup, one step at a time. */
export default function Setup() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user } = useAuth();
  const societyId = user?.societyPublicId || '';
  const { steps, isLoading, isError, retry } = useSetupProgress();
  const { data: config } = useMaintenanceConfig(societyId);
  const saveConfig = useUpdateMaintenanceConfig(societyId);
  const startFromZero = useConfirmNoOpeningBalances();
  const undoStartFromZero = useUndoNoOpeningBalancesConfirmation();
  const saveStartDate = useSetStartDate(societyId);
  const { minDate } = useSocietyPeriodBounds();
  const canChangeStartDate = Boolean(useOwnSociety().data?.canChangeStartDate);
  const [amount, setAmount] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');

  const today = formatLocalDateInput(new Date());
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  const [startDate, setStartDate] = useState(firstOfMonth);

  const isDone = (id: string) => Boolean(steps.find((s) => s.id === id)?.completed);
  const current = editing ? 0 : STEPS.findIndex((s) => !isDone(s.id)); // -1 = all done
  const flatsText = steps.find((s) => s.id === 'flats')?.description;

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (e: any) {
      showToast(apiMessage(e), 'error');
    }
  };

  const saveAmount = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = amountError(amount);
    setError(problem);
    if (problem) return;
    run(async () => {
      if (canChangeStartDate && startDate !== minDate) await saveStartDate.mutateAsync(startDate);
      await saveConfig.mutateAsync({
        defaultMonthlyCharge: Number(amount),
        dueDayOfMonth: config?.dueDayOfMonth || 5,
        lateFeePerMonth: config?.lateFeePerMonth ?? 0,
        gracePeriodDays: config?.gracePeriodDays ?? 0,
      });
      setEditing(false);
    });
  };

  const change = () => {
    setAmount(String(config?.defaultMonthlyCharge ?? ''));
    setStartDate(minDate === today ? today : firstOfMonth);
    setEditing(true);
  };

  const startOptions = [
    { date: firstOfMonth, title: `From ${formatDate(firstOfMonth)}`, note: 'Recommended. You can add all payments and expenses of this month.' },
    { date: today, title: `From today, ${formatDate(today)}`, note: 'Only new entries. This month has no bills; add unpaid amounts as old dues.' },
  ].filter((option, i) => i === 0 || option.date !== firstOfMonth);

  const body: Record<string, JSX.Element> = {
    'maintenance-config': (
      <form onSubmit={saveAmount} className="max-w-md space-y-5" noValidate>
        {canChangeStartDate && <fieldset>
          <legend className="label">From which date do you want to keep accounts here?</legend>
          <div className="space-y-2">
            {startOptions.map((option) => (
              <label key={option.date} className={cn('flex cursor-pointer gap-3 rounded-lg border px-4 py-3', startDate === option.date ? 'border-primary bg-emerald-50 dark:bg-emerald-950/40' : 'border-slate-300 dark:border-slate-700')}>
                <input type="radio" name="startDate" className="mt-1 accent-emerald-600" checked={startDate === option.date} onChange={() => setStartDate(option.date)} />
                <span>
                  <span className="block text-[15px] font-medium text-slate-900 dark:text-white">{option.title}</span>
                  <span className="block text-sm text-slate-600 dark:text-slate-400">{option.note}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>}
        <Input label="How much does each flat pay every month? (₹)" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} error={error || undefined} />
        <PlanButton type="submit" isLoading={saveConfig.isPending || saveStartDate.isPending}>Save</PlanButton>
      </form>
    ),
    flats: (
      <>
        <p className="text-[15px]">Add many together, such as 101 to 104, or bring them from an Excel sheet. If a flat pays a different amount, you can change it there.</p>
        <PlanLink to="/flats" className="btn btn-primary mt-4">Add flats</PlanLink>
      </>
    ),
    'opening-balance': (
      <>
        <p className="text-[15px]">Enter the society's balance{minDate ? ` on ${formatDate(minDate)}` : ''} and the old dues of each flat. If there are none, choose "No opening balance".</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <PlanLink to="/settings/opening-balance" className="btn btn-primary">Enter opening balance</PlanLink>
          <PlanButton variant="outline" isLoading={startFromZero.isPending} onClick={() => run(() => startFromZero.mutateAsync())}>No opening balance</PlanButton>
          <PlanLink to="/flats" className="btn btn-ghost">Add more flats</PlanLink>
        </div>
      </>
    ),
  };

  return (
    <DashboardLayout title="Setup">
      {isError ? <LoadFailed what="the setup" onRetry={retry} /> : isLoading ? <LoadingSpinner centered /> : (
        <div className="mx-auto max-w-2xl space-y-6">
          <div>
            <h1 className="page-header-title">{current === -1 ? 'You are ready' : 'Set up your society'}</h1>
            <p className="page-header-description">{current === -1 ? 'Next, add payments and expenses as they come.' : `Step ${current + 1} of ${STEPS.length}`}</p>
          </div>

          <ol className="card divide-y divide-slate-200 p-0 dark:divide-slate-800">
            {STEPS.map((step, i) => {
              const active = i === current;
              const done = isDone(step.id) && !active;
              const fromZero = step.id === 'opening-balance' && steps.find((s) => s.id === step.id)?.skipped;
              return (
                <li key={step.id} className="flex gap-4 px-6 py-5" aria-current={active ? 'step' : undefined}>
                  <span className={cn('flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold', done ? 'bg-emerald-100 text-emerald-800' : active ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300')}>
                    {done ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className={cn('text-base font-semibold leading-7', !done && !active && 'text-slate-500')}>{step.title}</h2>
                    {done && (
                      <p className="text-[15px]">
                        {step.id === 'maintenance-config' && config ? `₹${config.defaultMonthlyCharge.toLocaleString('en-IN')} for each flat${minDate ? `, accounts from ${formatDate(minDate)}` : ''}` : step.id === 'flats' ? flatsText : fromZero ? 'No opening balance' : 'Saved'}
                        {step.id === 'maintenance-config' && canChangeStartDate && <button type="button" className="ml-3 text-sm font-medium text-primary hover:underline" onClick={change}>Change</button>}
                        {fromZero && <button type="button" className="ml-3 text-sm font-medium text-primary hover:underline" disabled={undoStartFromZero.isPending} onClick={() => run(() => undoStartFromZero.mutateAsync())}>Change</button>}
                      </p>
                    )}
                    {active && <div className="mt-3">{body[step.id]}</div>}
                  </div>
                </li>
              );
            })}
          </ol>

          {current === -1 && (
            <div className="flex gap-2">
              <Button onClick={() => navigate('/maintenance')}>Go to Maintenance</Button>
              <Button variant="ghost" onClick={() => navigate('/dashboard')}>Open the dashboard</Button>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
