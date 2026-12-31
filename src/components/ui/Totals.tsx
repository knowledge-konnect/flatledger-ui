import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

export interface Total {
  label: string;
  value: string;
  icon?: LucideIcon;
  /** Small line under the number. */
  note?: string;
  /** due = red, for money that flats still owe. */
  tone?: 'due';
  /** 0 to 100 */
  progress?: number;
  /** Page with the details. */
  to?: string;
}

/** The row of number cards at the top of a page. */
export default function Totals({ items }: { items: Total[] }) {
  return (
    <dl className={cn('grid grid-cols-2 gap-3 sm:gap-4', items.length >= 4 ? 'xl:grid-cols-4' : items.length === 3 && 'lg:grid-cols-3')}>
      {items.map((item) => <TotalCard key={item.label} {...item} />)}
    </dl>
  );
}

function TotalCard({ label, value, icon: Icon, note, tone, progress, to }: Total) {
  const isDue = tone === 'due';
  return (
    <div className={cn('card relative p-4 last:odd:col-span-2 sm:p-5 sm:last:odd:col-span-1', to && 'transition-shadow hover:shadow-md')}>
      <div className="flex items-start justify-between gap-3">
        <dt className="text-sm font-medium text-slate-600 dark:text-slate-400">
          {to ? <Link to={to} className="after:absolute after:inset-0 after:rounded-xl">{label}</Link> : label}
        </dt>
        {Icon && (
          <span className={cn('hidden h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg sm:flex', isDue ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400')}>
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
        )}
      </div>
      <dd className={cn('mt-1 break-words text-xl font-semibold sm:text-2xl tabular-nums', isDue ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-white')}>{value}</dd>
      {progress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}
      {note && <dd className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{note}</dd>}
    </div>
  );
}
