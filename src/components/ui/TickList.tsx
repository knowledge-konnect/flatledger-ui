import { formatCurrency } from '../../lib/utils';

export interface TickItem {
  id: string;
  title: React.ReactNode;
  label: string;
  note?: string;
  amount: number;
}

interface Props {
  items: TickItem[];
  /** The typed amount of each ticked one. */
  amounts: Record<string, string>;
  onChange: (amounts: Record<string, string>) => void;
  /** "All 9 flats" */
  allLabel: string;
}

/** Tick some of a list, and change the amount where it is different. */
export default function TickList({ items, amounts, onChange, allLabel }: Props) {
  const allTicked = items.every(({ id }) => id in amounts);
  const toggle = ({ id, amount }: TickItem) => {
    const { [id]: was, ...others } = amounts;
    onChange(was === undefined ? { ...amounts, [id]: String(amount) } : others);
  };
  return (
    <div className="divide-y divide-slate-200 rounded-lg border border-slate-300 dark:divide-slate-800 dark:border-slate-700">
      {items.length > 1 && (
        <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-[15px] font-medium">
          <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={allTicked} onChange={() => onChange(allTicked ? {} : Object.fromEntries(items.map(({ id, amount }) => [id, amounts[id] ?? String(amount)])))} />
          {allLabel}
        </label>
      )}
      {items.map((item) => (
        <div key={item.id} className="flex min-h-[3.75rem] items-center gap-3 pr-4 text-[15px]">
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 pl-4">
            <input type="checkbox" className="h-5 w-5 flex-shrink-0 accent-emerald-600" checked={item.id in amounts} onChange={() => toggle(item)} />
            <span className="min-w-0">
              {item.title}
              {item.note && <span className="block text-sm text-slate-600 dark:text-slate-400">{item.note}</span>}
            </span>
          </label>
          {item.id in amounts
            ? <input type="number" min={1} step="0.01" inputMode="decimal" aria-label={`Amount for ${item.label}`} className="input h-10 w-28 flex-shrink-0 text-right tabular-nums" value={amounts[item.id]} onChange={(e) => onChange({ ...amounts, [item.id]: e.target.value })} />
            : <span className="tabular-nums">{formatCurrency(item.amount)}</span>}
        </div>
      ))}
    </div>
  );
}
