import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';

interface Props<T extends string> {
  /** Read out by screen readers, such as "Show". */
  label: string;
  tabs: { key: T; label: string; count?: number }[];
  value: T;
  onChange: (key: T) => void;
}

/** Buttons that filter a list, each with its count. */
export default function FilterTabs<T extends string>({ label, tabs, value, onChange }: Props<T>) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <button
            key={tab.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.key)}
            className={cn('inline-flex items-center gap-2 rounded-lg px-3 py-2 sm:py-1.5 text-[15px] font-medium', active ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')}
          >
            {active && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
            {tab.label}
            {tab.count !== undefined && <span className={cn('rounded-md px-1.5 text-xs tabular-nums', active ? 'bg-white text-emerald-900' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300')}>{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
