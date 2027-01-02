import { useMemo, useState } from 'react';
import type { MonthFlat } from '../../api/maintenanceApi';
import { useCreateManyPayments, usePaymentModes } from '../../hooks/useBilling';
import { formatCurrency, formatLocalDateInput } from '../../lib/utils';
import { amountError, apiMessage, dateError, isPossibleDuplicate } from '../../lib/validation';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Select from '../ui/Select';
import SidePanel from '../ui/SidePanel';
import TickList from '../ui/TickList';

export interface SavedMany {
  receiptIds: string[];
  amount: number;
}

interface Props {
  flats: MonthFlat[];
  minDate?: string;
  onClose: () => void;
  onSaved: (payments: SavedMany) => void;
}

/** Flats that paid on the same day in the same way. All of them are saved, or none. */
export default function ManyPaymentsPanel({ flats, minDate, onClose, onSaved }: Props) {
  const { data: modes = [] } = usePaymentModes();
  const createMany = useCreateManyPayments();
  const today = formatLocalDateInput(new Date());

  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [modeCode, setModeCode] = useState('upi');
  const [date, setDate] = useState(today);
  const [error, setError] = useState('');
  const [question, setQuestion] = useState(''); // what looks like the same payment again
  // One key per opened form, so a double click or a retry never saves twice.
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const unpaid = flats.filter((f) => f.toPay > 0);
  const chosen = unpaid.filter((f) => f.flatPublicId in amounts).map((f) => ({ flatNo: f.flatNo, flatPublicId: f.flatPublicId, amount: Number(amounts[f.flatPublicId]) }));
  const total = chosen.reduce((sum, f) => sum + f.amount, 0);

  const save = async (allowDuplicate: boolean) => {
    const wrong = chosen.find((f) => amountError(amounts[f.flatPublicId]));
    const problem = chosen.length === 0 ? 'Tick the flats that paid.'
      : wrong ? `Flat ${wrong.flatNo}: ${amountError(amounts[wrong.flatPublicId])}`
        : dateError(date, minDate, today);
    setError(problem);
    setQuestion('');
    if (problem) return;
    try {
      const saved = await createMany.mutateAsync({
        payload: { paymentDate: `${date}T00:00:00Z`, paymentModeCode: modeCode, flats: chosen.map(({ flatPublicId, amount }) => ({ flatPublicId, amount })), allowDuplicate },
        idempotencyKey,
      });
      onSaved({ receiptIds: saved.map((p) => p.receiptId), amount: total });
    } catch (err) {
      if (isPossibleDuplicate(err)) setQuestion(`${apiMessage(err)} Save all anyway?`);
      else setError(apiMessage(err));
    }
  };

  return (
    <SidePanel title="Add many payments" onClose={createMany.isPending ? () => {} : onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(false); }} onChange={() => { setQuestion(''); setError(''); }} className="space-y-5" noValidate>
        <p className="text-[15px]">For flats that paid on the same day in the same way. Tick them, and change the amount if it is different.</p>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Paid by" options={modes.map((m) => ({ value: m.code, label: m.displayName }))} value={modeCode} onChange={(e) => setModeCode(e.target.value)} />
          <Input label="Date received" type="date" min={minDate} max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>

        <fieldset disabled={createMany.isPending}>
          <legend className="sr-only">Flats with pending dues</legend>
          <TickList
            allLabel={`All ${unpaid.length} flats`}
            items={unpaid.map((f) => ({
              id: f.flatPublicId,
              label: `flat ${f.flatNo}`,
              title: <><span className="font-semibold">{f.flatNo}</span> {f.tenantName || f.ownerName}</>,
              note: f.oldDues > 0 ? `${formatCurrency(f.oldDues)} old dues` : f.paid > 0 ? `${formatCurrency(f.paid)} paid before` : undefined,
              amount: f.toPay,
            }))}
            amounts={amounts}
            onChange={setAmounts}
          />
        </fieldset>

        {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
        {question ? (
          <div role="alert" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[15px] text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <p>{question}</p>
            <div className="flex gap-2">
              <Button type="button" onClick={() => save(true)}>Yes, save all</Button>
              <Button type="button" variant="ghost" onClick={() => setQuestion('')}>No, go back</Button>
            </div>
          </div>
        ) : (
          <Button type="submit" className="w-full" size="lg" isLoading={createMany.isPending}>
            {chosen.length > 0 ? `Save ${chosen.length} ${chosen.length === 1 ? 'payment' : 'payments'}, ${formatCurrency(total)}` : 'Save'}
          </Button>
        )}
      </form>
    </SidePanel>
  );
}
