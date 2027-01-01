import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { MaintenanceMonth, MonthFlat } from '../../api/maintenanceApi';
import { cn } from '../../lib/utils';
import ReceiptPanel from '../maintenance/ReceiptPanel';
import { PlanLink } from '../ui/PlanButton';

const FEW = 24; // a society with more flats shows only the ones that have not paid
const MOST = 12; // and not more than these

const STATES = [
  { status: 'paid', label: 'Paid' },
  { status: 'partPaid', label: 'Partly paid' },
  { status: 'due', label: 'Unpaid' },
] as const;

// Gold for paid, half gold for partly paid, only an outline for unpaid: clear without the colours too
const LOOK: Record<MonthFlat['status'], string> = {
  paid: 'border-amber-400 bg-amber-400 text-amber-950',
  partPaid: 'border-slate-400 bg-[linear-gradient(to_right,#FBBF24_50%,transparent_50%)] bg-[length:100%_6px] bg-bottom bg-no-repeat text-slate-900 dark:border-slate-500 dark:text-white',
  due: 'border-slate-400 text-slate-900 dark:border-slate-500 dark:text-white',
};

const BOX = 'flex h-10 min-w-[3rem] items-center justify-center rounded-lg border-[1.5px] px-1.5 text-[15px] font-semibold tabular-nums hover:ring-2 hover:ring-primary/40';

/** Every flat of a month with its number. A click adds the payment, or opens the receipt of a flat that has paid. */
export default function PaidFlats({ month, canAdd }: { month: MaintenanceMonth; canAdd: boolean }) {
  const [receipt, setReceipt] = useState<MonthFlat | null>(null);
  const flats = [...month.flats].sort((a, b) => a.flatNo.localeCompare(b.flatNo, undefined, { numeric: true }));
  const unpaid = flats.filter((f) => f.status !== 'paid');
  const all = flats.length <= FEW;
  const shown = all ? flats : unpaid.slice(0, unpaid.length > MOST ? MOST - 1 : MOST);
  const more = all ? 0 : unpaid.length - shown.length;

  return (
    <div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
        {STATES.map(({ status, label }) => (
          <li key={status} className="flex items-center gap-2">
            <span className={cn('h-3.5 w-4 rounded-[4px] border-[1.5px]', LOOK[status])} />
            {label}
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{flats.filter((f) => f.status === status).length}</span>
          </li>
        ))}
      </ul>
      {!all && unpaid.length > 0 && <p className="mt-4 text-[15px]">Not fully paid yet</p>}
      <div className={cn('flex flex-wrap gap-1.5', all ? 'mt-4' : 'mt-2')}>
        {shown.map((f) => {
          const look = { className: cn(BOX, LOOK[f.status]), 'aria-label': `Flat ${f.flatNo}, ${STATES.find((s) => s.status === f.status)!.label}` };
          if (f.status === 'paid' && f.lastReceiptId) return <button key={f.flatNo} type="button" {...look} title="See receipt" onClick={() => setReceipt(f)}>{f.flatNo}</button>;
          if (f.status === 'paid' || !canAdd) return <Link key={f.flatNo} {...look} title="All bills and payments" to={`/flats/${f.flatPublicId}/ledger`}>{f.flatNo}</Link>;
          return <PlanLink key={f.flatNo} {...look} title="Add payment" to={`/maintenance?add=1&flat=${encodeURIComponent(f.flatNo)}&month=${month.period}`}>{f.flatNo}</PlanLink>;
        })}
        {more > 0 && <Link to={`/maintenance?month=${month.period}`} aria-label={`See ${more} more flats`} className={cn(BOX, 'border-transparent text-primary')}>+{more}</Link>}
      </div>
      {receipt && <ReceiptPanel receiptId={receipt.lastReceiptId!} flatPublicId={receipt.flatPublicId} onClose={() => setReceipt(null)} />}
    </div>
  );
}
