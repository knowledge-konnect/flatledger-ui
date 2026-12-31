import { Check } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../contexts/AuthProvider';
import { useUsers } from '../../hooks/useUsers';
import Button from '../ui/Button';
import { PlanLink } from '../ui/PlanButton';

/** After setup: the first things to do. Goes away when all are done, or when hidden. */
export default function NextSteps({ hasPayment, hasExpense }: { hasPayment: boolean; hasExpense: boolean }) {
  const { user } = useAuth();
  const { data: users } = useUsers();
  const key = `next-steps-hidden-${user?.societyPublicId}`;
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  });

  const steps = [
    { title: 'Add your first payment', note: 'Then share its receipt on WhatsApp.', to: '/maintenance?add=1', done: hasPayment },
    { title: 'Add your first expense', note: 'Such as electricity, water or cleaning.', to: '/expenses?add=1', done: hasExpense },
    { title: 'Add a committee member', note: 'They can check the accounts themselves.', to: '/users?add=1', done: (users?.length ?? 0) > 1 },
  ];
  if (hidden || !users || steps.every((s) => s.done)) return null;

  const hide = () => {
    try { localStorage.setItem(key, '1'); } catch { /* it only comes back next time */ }
    setHidden(true);
  };

  return (
    <section className="card p-0">
      <div className="flex items-center justify-between px-4 pt-3 sm:px-6">
        <h2 className="text-base font-semibold">What to do next</h2>
        <Button variant="ghost" size="sm" onClick={hide}>Hide</Button>
      </div>
      <ul className="grid divide-y divide-slate-200 dark:divide-slate-800 md:grid-cols-3 md:divide-x md:divide-y-0">
        {steps.map((s) => (
          <li key={s.title} className="px-4 py-3 sm:px-6">
            {s.done
              ? <p className="flex items-center gap-2 text-[15px] text-slate-600 dark:text-slate-400"><Check className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />{s.title}</p>
              : <PlanLink to={s.to} className="text-[15px] font-semibold text-primary hover:underline">{s.title}</PlanLink>}
            {!s.done && <p className="text-sm text-slate-600 dark:text-slate-400">{s.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
