import { useMemo, useState } from 'react';
import type { MonthFlat } from '../../api/maintenanceApi';
import { useCreateMaintenancePayment, usePaymentModes } from '../../hooks/useBilling';
import { cn, formatCurrency, formatLocalDateInput, formatPeriodLabel } from '../../lib/utils';
import { amountError, apiMessage, dateError, isPossibleDuplicate } from '../../lib/validation';
import Button from '../ui/Button';
import Input from '../ui/Input';
import SidePanel from '../ui/SidePanel';

export interface SavedPayment {
  receiptId?: string;
  amount: number;
  flatNo: string;
}

interface Props {
  flats: MonthFlat[];
  /** Flat to start with; empty lets the user choose. */
  flatPublicId?: string;
  period: string;
  minDate?: string;
  onClose: () => void;
  onSaved: (payment: SavedPayment) => void;
}

/** Records one payment. The server clears old dues first, then the oldest bill; extra stays as advance. */
export default function PaymentPanel({ flats, flatPublicId = '', period, minDate, onClose, onSaved }: Props) {
  const { data: modes = [] } = usePaymentModes();
  const createPayment = useCreateMaintenancePayment();
  const today = formatLocalDateInput(new Date());

  const toPayOf = (id: string) => flats.find((f) => f.flatPublicId === id)?.toPay ?? 0;
  const amountFor = (id: string) => (toPayOf(id) > 0 ? String(toPayOf(id)) : '');

  const [flatId, setFlatId] = useState(flatPublicId);
  const [amount, setAmount] = useState(() => amountFor(flatPublicId));
  const [modeCode, setModeCode] = useState('upi');
  const [date, setDate] = useState(today);
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  // What to ask before saving: an advance, or what looks like the same payment again.
  const [question, setQuestion] = useState<{ text: string; duplicate: boolean } | null>(null);
  // One key per opened form, so a double click or a retry never saves twice.
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const flat = flats.find((f) => f.flatPublicId === flatId);
  const value = Number(amount) || 0;
  const left = (flat?.toPay ?? 0) - value;
  const hint = !flat || value <= 0 ? ''
    : left === 0 ? 'This clears everything.'
      : left > 0 ? `${formatCurrency(left)} will still be pending.`
        : `${formatCurrency(-left)} extra is kept as advance.`;

  const check = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = !flat ? 'Choose a flat.' : amountError(amount) || dateError(date, minDate, today);
    setError(problem);
    if (problem) return;
    if (left < 0) return setQuestion({ text: `This is ${formatCurrency(-left)} more than the dues. Keep it as advance?`, duplicate: false });
    save(false);
  };

  const save = async (allowDuplicate: boolean) => {
    if (!flat) return;
    setQuestion(null);
    try {
      const saved = await createPayment.mutateAsync({
        payload: { flatPublicId: flat.flatPublicId, amount: value, paymentDate: `${date}T00:00:00Z`, paymentModeId: modeCode, referenceNumber: reference.trim() || undefined, notes: notes.trim() || undefined, allowDuplicate },
        idempotencyKey,
      });
      onSaved({ receiptId: saved.receiptId, amount: value, flatNo: flat.flatNo });
    } catch (err) {
      if (isPossibleDuplicate(err)) setQuestion({ text: `${apiMessage(err)} Save it again?`, duplicate: true });
      else setError(apiMessage(err));
    }
  };

  return (
    <SidePanel title="Add payment" onClose={onClose}>
      <form onSubmit={check} onChange={() => setQuestion(null)} className="space-y-5" noValidate>
        <div>
          <label className="label" htmlFor="pay-flat">Flat</label>
          <select id="pay-flat" className="input" value={flatId} onChange={(e) => { setFlatId(e.target.value); setAmount(amountFor(e.target.value)); }}>
            <option value="">Choose a flat</option>
            {flats.map((f) => <option key={f.flatPublicId} value={f.flatPublicId}>{f.flatNo}{f.ownerName ? ` - ${f.ownerName}` : ''}</option>)}
          </select>
        </div>

        {flat && (
          <dl className="space-y-1.5 rounded-lg bg-slate-50 px-4 py-3 text-[15px] dark:bg-slate-800/50">
            {flat.oldDues > 0 && <Line label="Old dues" value={flat.oldDues} />}
            {flat.oldDues < 0 && flat.toPay > 0 && <Line label="Advance paid before" value={flat.oldDues} />}
            {flat.toPay - flat.oldDues > 0 && <Line label={formatPeriodLabel(period)} value={flat.toPay - flat.oldDues} />}
            <Line label="Total due" value={flat.toPay} strong />
          </dl>
        )}

        <div>
          <Input label="Amount received (₹)" type="number" min={1} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          {hint && <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400" aria-live="polite">{hint}</p>}
        </div>

        <fieldset>
          <legend className="label">Paid by</legend>
          <div className="flex flex-wrap gap-2">
            {modes.map((m) => (
              <button
                key={m.code}
                type="button"
                aria-pressed={modeCode === m.code}
                onClick={() => setModeCode(m.code)}
                className={cn(
                  'rounded-lg border px-4 py-2 text-[15px] font-medium',
                  modeCode === m.code
                    ? 'border-primary bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                )}
              >
                {m.displayName}
              </button>
            ))}
          </div>
        </fieldset>

        <Input label="Date received" type="date" min={minDate} max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label="UPI or cheque number (optional)" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
        <Input label="Note (optional)" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />

        {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
        {question ? (
          <div role="alert" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[15px] text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <p>{question.text}</p>
            <div className="flex gap-2">
              <Button type="button" onClick={() => save(question.duplicate)}>Yes, save</Button>
              <Button type="button" variant="ghost" onClick={() => setQuestion(null)}>No, go back</Button>
            </div>
          </div>
        ) : (
          <Button type="submit" className="w-full" size="lg" isLoading={createPayment.isPending}>
            {value > 0 ? `Save ${formatCurrency(value)}` : 'Save'}
          </Button>
        )}
      </form>
    </SidePanel>
  );
}

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between', strong ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400')}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatCurrency(value)}</dd>
    </div>
  );
}
