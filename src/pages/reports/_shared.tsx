import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { cn, formatCurrency } from '../../lib/utils';
import Button from '../../components/ui/Button';

/* ─────────────────── Date helpers ─────────────────── */

const pad2 = (n: number) => String(n).padStart(2, '0');
const formatLocalDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const formatLocalYearMonth = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;

export const today = () => formatLocalDate(new Date());
export const startOfMonth = () => {
  const now = new Date();
  return formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 1));
};
export const startOfYear = () => formatLocalDate(new Date(new Date().getFullYear(), 0, 1));
export const currentYearMonth = () => formatLocalYearMonth(new Date());
export const startYearMonth = () => `${new Date().getFullYear()}-01`;

export const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export const fmtDate = (dateStr: string): string => {
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return `${String(d.getDate()).padStart(2,'0')} ${MONTH_ABBR[d.getMonth()]} ${d.getFullYear()}`;
  } catch { return dateStr; }
};

export const fmtPeriod = (periodStr: string): string => {
  try {
    const d = new Date(periodStr + '-01T00:00:00');
    return `${MONTH_ABBR[d.getMonth()]} ${d.getFullYear()}`;
  } catch { return periodStr; }
};

export function presetDate(preset: 'thisMonth' | 'lastMonth' | 'last3Months' | 'thisYear'): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const tod = formatLocalDate(now);
  if (preset === 'thisMonth') {
    return { start: formatLocalDate(new Date(y, m, 1)), end: tod };
  }
  if (preset === 'lastMonth') {
    const s = new Date(y, m - 1, 1);
    const e = new Date(y, m, 0);
    return { start: formatLocalDate(s), end: formatLocalDate(e) };
  }
  if (preset === 'last3Months') {
    return { start: formatLocalDate(new Date(y, m - 2, 1)), end: tod };
  }
  return { start: formatLocalDate(new Date(y, 0, 1)), end: tod };
}

/* ─────────────────── Types ─────────────────── */

export interface ReportState<T> {
  loading: boolean;
  error: string | null;
  data: T | null;
}

export function initialState<T>(): ReportState<T> {
  return { loading: false, error: null, data: null };
}

export const CHART_COLORS = [
  '#10B981', '#F59E0B', '#6366F1', '#EF4444',
  '#14B8A6', '#EC4899', '#3B82F6',
];

/* ─────────────────── UI Components ─────────────────── */

export function ReportLoading({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400 dark:text-slate-500">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
      <p className="text-sm">Loading {label}…</p>
    </div>
  );
}

export function ReportError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3 text-red-500">
      <AlertCircle className="w-8 h-8" />
      <p className="text-sm font-medium">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw className="w-3.5 h-3.5 mr-1" /> Retry
      </Button>
    </div>
  );
}

const PRESET_DATE_LABELS = [
  { key: 'thisMonth',   label: 'This month' },
  { key: 'lastMonth',   label: 'Last month' },
  { key: 'last3Months', label: 'Last 3 months' },
  { key: 'thisYear',    label: 'This year' },
] as const;

export type DatePresetKey = typeof PRESET_DATE_LABELS[number]['key'];

/** From, to, and quick ranges. Loads as soon as a date changes. */
export function ReportDates({ start, end, min, max, onChange }: { start: string; end: string; min?: string; max: string; onChange: (start: string, end: string) => void }) {
  const presets = PRESET_DATE_LABELS.map((p) => {
    const range = presetDate(p.key);
    return { ...p, from: min && range.start < min ? min : range.start, to: range.end };
  });
  // For a new society, two choices can mean the same dates; mark only the first.
  const activeKey = presets.find((p) => p.from === start && p.to === end)?.key;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {presets.map((p) => {
        const active = p.key === activeKey;
        return (
          <button
            key={p.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(p.from, p.to)}
            className={cn('rounded-lg px-3 py-1.5 text-[15px] font-medium', active ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800')}
          >
            {p.label}
          </button>
        );
      })}
      <span className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
        <input type="date" aria-label="From" className="input h-10 w-0 min-w-0 flex-1 sm:w-44 sm:flex-none" value={start} min={min} max={end} onChange={(e) => e.target.value && onChange(e.target.value, end)} />
        <span>to</span>
        <input type="date" aria-label="To" className="input h-10 w-0 min-w-0 flex-1 sm:w-44 sm:flex-none" value={end} min={start} max={max} onChange={(e) => e.target.value && onChange(start, e.target.value)} />
      </span>
    </div>
  );
}

// Re-export formatCurrency so pages only need one import
export { formatCurrency };
