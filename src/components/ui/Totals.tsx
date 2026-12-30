import { cn } from '../../lib/utils';

export interface Total {
  label: string;
  value: string;
  /** owed = red, for money still to collect. */
  tone?: 'owed' | 'good';
}

/** One slim row of totals above a list. The first one is the largest. */
export default function Totals({ items, progress }: { items: Total[]; progress?: number }) {
  return (
    <div>
      <dl className="flex flex-wrap items-end gap-x-12 gap-y-4">
        {items.map((item, i) => (
          <div key={item.label}>
            <dt className="text-sm text-slate-600 dark:text-slate-400">{item.label}</dt>
            <dd
              className={cn(
                'mt-0.5 font-semibold tabular-nums',
                i === 0 ? 'text-3xl' : 'text-xl',
                item.tone === 'owed' ? 'text-red-700 dark:text-red-400'
                  : item.tone === 'good' ? 'text-emerald-800 dark:text-emerald-400'
                    : 'text-slate-900 dark:text-white'
              )}
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      {progress !== undefined && (
        <div className="mt-4 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-label="Received" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}
    </div>
  );
}
