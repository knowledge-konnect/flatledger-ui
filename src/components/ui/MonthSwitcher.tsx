import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatPeriodLabel } from '../../lib/utils';

function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

interface Props {
  /** YYYY-MM */
  month: string;
  min?: string;
  max: string;
  onChange: (month: string) => void;
}

/** Previous / next month. Clicking the month opens the browser's month picker. */
export default function MonthSwitcher({ month, min, max, onChange }: Props) {
  const button = 'p-2.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800';
  return (
    <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
      <button type="button" className={button} aria-label="Previous month" disabled={!!min && month <= min} onClick={() => onChange(shiftMonth(month, -1))}>
        <ChevronLeft className="h-4 w-4" />
      </button>
      <label className="relative cursor-pointer px-2 text-[15px] font-medium text-slate-900 dark:text-white">
        {formatPeriodLabel(month)}
        <input
          type="month"
          aria-label="Choose month"
          className="absolute inset-0 cursor-pointer opacity-0"
          value={month}
          min={min}
          max={max}
          onClick={(e) => (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.()}
          onChange={(e) => e.target.value && e.target.value <= max && (!min || e.target.value >= min) && onChange(e.target.value)}
        />
      </label>
      <button type="button" className={button} aria-label="Next month" disabled={month >= max} onClick={() => onChange(shiftMonth(month, 1))}>
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
