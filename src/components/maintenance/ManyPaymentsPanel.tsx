import { useRef, useState } from 'react';
import type { MonthFlat } from '../../api/maintenanceApi';
import { useCreateMaintenancePayment, usePaymentModes } from '../../hooks/useBilling';
import { formatCurrency, formatLocalDateInput } from '../../lib/utils';
import { apiMessage, dateError } from '../../lib/validation';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Select from '../ui/Select';
import SidePanel from '../ui/SidePanel';
import { useToast } from '../ui/Toast';

const plural = (n: number) => `${n} ${n === 1 ? 'payment' : 'payments'}`;

/** For flats that paid everything they owe: tick them and save together. */
export default function ManyPaymentsPanel({ flats, minDate, onClose }: { flats: MonthFlat[]; minDate?: string; onClose: () => void }) {
  const { data: modes = [] } = usePaymentModes();
  const createPayment = useCreateMaintenancePayment();
  const { showToast } = useToast();
  const today = formatLocalDateInput(new Date());

  const [picked, setPicked] = useState<string[]>([]);
  const [modeCode, setModeCode] = useState('upi');
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(0); // which one is being saved, 0 = none
  const [error, setError] = useState('');
  const [problems, setProblems] = useState<Record<string, string>>({});
  // The same key when a flat is tried again, so it can never be saved twice.
  const keys = useRef<Record<string, string>>({});

  const unpaid = flats.filter((f) => f.toPay > 0);
  const chosen = unpaid.filter((f) => picked.includes(f.flatPublicId));
  const total = chosen.reduce((sum, f) => sum + f.toPay, 0);
  const allPicked = chosen.length === unpaid.length;
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = chosen.length === 0 ? 'Tick the flats that paid.' : dateError(date, minDate, today);
    setError(problem);
    if (problem) return;

    const failed: Record<string, string> = {};
    for (const [i, flat] of chosen.entries()) {
      setSaving(i + 1);
      const id = flat.flatPublicId;
      const keyFor = `${id}|${flat.toPay}|${date}|${modeCode}`;
      keys.current[keyFor] ??= crypto.randomUUID();
      try {
        await createPayment.mutateAsync({
          payload: { flatPublicId: id, amount: flat.toPay, paymentDate: `${date}T00:00:00Z`, paymentModeId: modeCode },
          idempotencyKey: keys.current[keyFor],
        });
      } catch (err) {
        failed[id] = apiMessage(err);
      }
    }
    setSaving(0);

    const savedCount = chosen.length - Object.keys(failed).length;
    if (savedCount > 0) showToast(`${plural(savedCount)} saved`, 'success');
    if (savedCount === chosen.length) return onClose();
    setPicked(Object.keys(failed));
    setProblems(failed);
    setError(`${plural(Object.keys(failed).length)} not saved. See the reason under each flat.`);
  };

  return (
    <SidePanel title="Mark several paid" onClose={saving ? () => {} : onClose}>
      <form onSubmit={save} className="space-y-5" noValidate>
        <p className="text-[15px]">Tick the flats that paid their full pending dues. For any other amount, use Add payment.</p>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Paid by" options={modes.map((m) => ({ value: m.code, label: m.displayName }))} value={modeCode} onChange={(e) => setModeCode(e.target.value)} />
          <Input label="Date received" type="date" min={minDate} max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>

        <fieldset disabled={saving > 0}>
          <legend className="sr-only">Flats with pending dues</legend>
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-300 dark:divide-slate-800 dark:border-slate-700">
            {unpaid.length > 1 && <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-[15px] font-medium">
              <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={allPicked} onChange={() => setPicked(allPicked ? [] : unpaid.map((f) => f.flatPublicId))} />
              All {unpaid.length} flats
            </label>}
            {unpaid.map((f) => (
              <label key={f.flatPublicId} className="flex cursor-pointer items-center gap-3 px-4 py-3 text-[15px]">
                <input type="checkbox" className="h-5 w-5 flex-shrink-0 accent-emerald-600" checked={picked.includes(f.flatPublicId)} onChange={() => toggle(f.flatPublicId)} />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{f.flatNo}</span> {f.tenantName || f.ownerName}
                  {problems[f.flatPublicId] && <span className="block text-sm text-red-700 dark:text-red-400">{problems[f.flatPublicId]}</span>}
                </span>
                <span className="tabular-nums">{formatCurrency(f.toPay)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
        <Button type="submit" className="w-full" size="lg" disabled={saving > 0}>
          {saving > 0 ? `Saving ${saving} of ${chosen.length}` : chosen.length > 0 ? `Save ${plural(chosen.length)}, ${formatCurrency(total)}` : 'Save'}
        </Button>
      </form>
    </SidePanel>
  );
}
