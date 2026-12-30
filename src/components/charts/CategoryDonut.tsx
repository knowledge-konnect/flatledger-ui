import ReactApexChart from 'react-apexcharts';
import { useExpenseCategories } from '../../hooks/useExpenses';
import { baseChartOptions, currencyTooltip } from '../../lib/chartOptions';
import { cn, formatCurrency } from '../../lib/utils';

const COLORS = ['#257DE0', '#F47230', '#00B894', '#F2A600', '#EE7FAC', '#008A17', '#6A4CE2', '#EC4647', '#0E3D7E', '#8A5A00', '#7A1F4B', '#64748B'];

interface Props {
  /** Category names with their amounts. */
  items: { name: string; amount: number }[];
  /** Lets the user click a category to filter by it. */
  selected?: string;
  onSelect?: (name: string) => void;
  /** Largest ones to list; the rest are added up as "Others". */
  max?: number;
  /** All names in a fixed order, so each keeps its colour. Expense categories if not given. */
  names?: string[];
  empty?: string;
}

/** Where the money went: a ring with the total, and a list with amounts. */
export default function CategoryDonut({ items, selected, onSelect, max = 6, names, empty = 'No expenses in this month.' }: Props) {
  const { data: categories = [] } = useExpenseCategories();
  // A category keeps its colour in every month and on every page.
  const colorOf = (name: string) => {
    const i = (names ?? categories.map((c) => c.displayName)).indexOf(name);
    return i < 0 ? '#94A3B8' : COLORS[i % COLORS.length];
  };

  const sorted = items.filter((i) => i.amount > 0).sort((a, b) => b.amount - a.amount);
  const rest = sorted.slice(max);
  const shown = [
    ...sorted.slice(0, max).map((i) => ({ ...i, color: colorOf(i.name), isRest: false })),
    ...(rest.length ? [{ name: 'All others', amount: rest.reduce((s, i) => s + i.amount, 0), color: '#94A3B8', isRest: true }] : []),
  ];
  const total = sorted.reduce((s, i) => s + i.amount, 0);

  if (shown.length === 0) return <p className="flex flex-1 items-center justify-center py-14 text-center text-[15px]">{empty}</p>;

  return (
    <div className="flex flex-1 flex-wrap items-center justify-center gap-x-6 gap-y-4">
      <ReactApexChart
        type="donut"
        width={190}
        height={190}
        series={shown.map((i) => i.amount)}
        options={{
          ...baseChartOptions,
          labels: shown.map((i) => i.name),
          colors: shown.map((i) => i.color),
          stroke: { width: 2 },
          legend: { show: false },
          plotOptions: { pie: { donut: { size: '70%', labels: { show: true, value: { fontSize: '16px', fontWeight: 600, offsetY: 2, formatter: (v: string) => formatCurrency(Number(v)) }, total: { show: true, showAlways: true, label: 'Total', fontSize: '13px', color: '#64748B', formatter: () => formatCurrency(total) } } } } },
          tooltip: { y: { formatter: currencyTooltip }, theme: 'light' },
        }}
      />
      <ul className="min-w-[200px] flex-1 space-y-0.5">
        {shown.map((i) => {
          const row = (
            <>
              <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: i.color }} />
              <span className="min-w-0 flex-1 truncate text-left">{i.name}</span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{formatCurrency(i.amount)}</span>
              <span className="w-10 text-right tabular-nums text-slate-600 dark:text-slate-400">{Math.round((i.amount / total) * 100)}%</span>
            </>
          );
          const style = 'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 dark:text-slate-300';
          return (
            <li key={i.name}>
              {onSelect && !i.isRest
                ? <button type="button" aria-pressed={selected === i.name} onClick={() => onSelect(selected === i.name ? '' : i.name)} className={cn(style, selected === i.name ? 'bg-emerald-100 dark:bg-emerald-950' : 'hover:bg-slate-100 dark:hover:bg-slate-800')}>{row}</button>
                : <div className={style}>{row}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
