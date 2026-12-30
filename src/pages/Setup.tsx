import { Check } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/layout/DashboardLayout';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../contexts/AuthProvider';
import { useConfirmNoOpeningBalances, useUndoNoOpeningBalancesConfirmation } from '../hooks/useOpeningBalance';
import { useSetupProgress } from '../hooks/useSetupProgress';
import { useMaintenanceConfig, useUpdateMaintenanceConfig } from '../hooks/useSocieties';
import { cn } from '../lib/utils';

const STEPS = [
  { id: 'maintenance-config', title: 'Monthly maintenance' },
  { id: 'flats', title: 'Add your flats' },
  { id: 'opening-balance', title: 'Opening balance' },
];

/** First-time setup, one step at a time. */
export default function Setup() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user } = useAuth();
  const societyId = user?.societyPublicId || '';
  const { steps, isLoading } = useSetupProgress();
  const { data: config } = useMaintenanceConfig(societyId);
  const saveConfig = useUpdateMaintenanceConfig(societyId);
  const startFromZero = useConfirmNoOpeningBalances();
  const undoStartFromZero = useUndoNoOpeningBalancesConfirmation();
  const [amount, setAmount] = useState('');

  const isDone = (id: string) => Boolean(steps.find((s) => s.id === id)?.completed);
  const current = STEPS.findIndex((s) => !isDone(s.id)); // -1 = all done
  const flatsText = steps.find((s) => s.id === 'flats')?.description;

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'Could not save. Try again.', 'error');
    }
  };

  const saveAmount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(Number(amount) > 0)) return showToast('Enter the monthly amount.', 'error');
    run(() => saveConfig.mutateAsync({
      defaultMonthlyCharge: Number(amount),
      dueDayOfMonth: config?.dueDayOfMonth || 5,
      lateFeePerMonth: config?.lateFeePerMonth ?? 0,
      gracePeriodDays: config?.gracePeriodDays ?? 0,
    }));
  };

  const body: Record<string, JSX.Element> = {
    'maintenance-config': (
      <form onSubmit={saveAmount} className="flex max-w-md items-end gap-3">
        <div className="flex-1"><Input label="How much does each flat pay every month? (₹)" type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></div>
        <Button type="submit" className="h-11" isLoading={saveConfig.isPending}>Save</Button>
      </form>
    ),
    flats: (
      <>
        <p className="text-[15px]">Add them one by one, or bring them from an Excel sheet. If a flat pays a different amount, you can change it there.</p>
        <Link to="/flats" className="btn btn-primary mt-4">Add flats</Link>
      </>
    ),
    'opening-balance': (
      <>
        <p className="text-[15px]">Enter the society's balance today and the old dues of each flat. If there are none, choose "No opening balance".</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/settings/opening-balance" className="btn btn-primary">Enter opening balance</Link>
          <Button variant="outline" isLoading={startFromZero.isPending} onClick={() => run(() => startFromZero.mutateAsync())}>No opening balance</Button>
          <Link to="/flats" className="btn btn-ghost">Add more flats</Link>
        </div>
      </>
    ),
  };

  return (
    <DashboardLayout title="Setup">
      {isLoading ? <LoadingSpinner centered /> : (
        <div className="mx-auto max-w-2xl space-y-6">
          <div>
            <h1 className="page-header-title">{current === -1 ? 'You are ready' : 'Set up your society'}</h1>
            <p className="page-header-description">{current === -1 ? 'Next, make the first bills and add payments as they come.' : `Step ${current + 1} of ${STEPS.length}`}</p>
          </div>

          <ol className="card divide-y divide-slate-200 p-0 dark:divide-slate-800">
            {STEPS.map((step, i) => {
              const done = isDone(step.id);
              const active = i === current;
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
                        {step.id === 'maintenance-config' && config ? `₹${config.defaultMonthlyCharge.toLocaleString('en-IN')} for each flat` : step.id === 'flats' ? flatsText : fromZero ? 'No opening balance' : 'Saved'}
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
