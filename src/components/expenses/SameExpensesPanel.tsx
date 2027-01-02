import { useState } from 'react';
import type { ExpenseResponse } from '../../api/expensesApi';
import { useCreateManyExpenses } from '../../hooks/useExpenses';
import { formatCurrency, formatDate, formatLocalDateInput } from '../../lib/utils';
import { amountError, apiMessage, dateError } from '../../lib/validation';
import Button from '../ui/Button';
import Input from '../ui/Input';
import SidePanel from '../ui/SidePanel';
import TickList from '../ui/TickList';

interface Props {
  /** Last month's expenses that are not added this month yet. */
  expenses: ExpenseResponse[];
  nameOf: (categoryCode: string) => string;
  minDate?: string;
  onClose: () => void;
  onSaved: (count: number) => void;
}

/** Adds the expenses that come every month together. All of them are saved, or none. */
export default function SameExpensesPanel({ expenses, nameOf, minDate, onClose, onSaved }: Props) {
  const createMany = useCreateManyExpenses();
  const today = formatLocalDateInput(new Date());
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [date, setDate] = useState(today);
  const [error, setError] = useState('');

  const chosen = expenses.filter((e) => e.publicId in amounts);
  const total = chosen.reduce((sum, e) => sum + Number(amounts[e.publicId]), 0);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const wrong = chosen.find((e) => amountError(amounts[e.publicId]));
    const problem = chosen.length === 0 ? 'Tick what you paid.'
      : wrong ? `${nameOf(wrong.categoryCode)}: ${amountError(amounts[wrong.publicId])}`
        : dateError(date, minDate, today);
    setError(problem);
    if (problem) return;
    try {
      await createMany.mutateAsync(chosen.map((e) => ({ date, categoryCode: e.categoryCode, vendor: e.vendor, description: e.description, amount: Number(amounts[e.publicId]) })));
      onSaved(chosen.length);
    } catch (err) {
      setError(apiMessage(err, 'No answer from the server. Check the list of expenses first, because it may be saved already.'));
    }
  };

  return (
    <SidePanel title="Same as last month" onClose={createMany.isPending ? () => {} : onClose}>
      <form onSubmit={save} onChange={() => setError('')} className="space-y-5" noValidate>
        <p className="text-[15px]">Tick what you paid. Change the amount if it is different.</p>
        <Input label="Date" type="date" min={minDate} max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        <fieldset disabled={createMany.isPending}>
          <legend className="sr-only">Expenses of last month</legend>
          <TickList
            allLabel={`All ${expenses.length} expenses`}
            items={expenses.map((e) => ({
              id: e.publicId,
              label: nameOf(e.categoryCode),
              title: nameOf(e.categoryCode),
              note: [e.vendor, e.description].filter(Boolean).join(', ') || formatDate(e.dateIncurred),
              amount: e.amount,
            }))}
            amounts={amounts}
            onChange={setAmounts}
          />
        </fieldset>
        {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
        <Button type="submit" className="w-full" size="lg" isLoading={createMany.isPending}>
          {chosen.length > 0 ? `Save ${chosen.length} ${chosen.length === 1 ? 'expense' : 'expenses'}, ${formatCurrency(total)}` : 'Save'}
        </Button>
      </form>
    </SidePanel>
  );
}
