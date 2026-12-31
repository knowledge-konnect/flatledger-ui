import { useState } from 'react';
import { useBulkCreateFlats } from '../../hooks/useFlats';
import { parseFlatNumbers } from '../../lib/flatNumbers';
import { apiMessage } from '../../lib/validation';
import Button from '../ui/Button';
import Input from '../ui/Input';
import SidePanel from '../ui/SidePanel';
import { useToast } from '../ui/Toast';

const plural = (n: number) => `${n} ${n === 1 ? 'flat' : 'flats'}`;

interface Props {
  /** Flat numbers the society already has. */
  existing: string[];
  monthlyAmount?: number;
  onClose: () => void;
}

/** Adds flats by their numbers alone. Names and phones can be added later. */
export default function AddManyFlats({ existing, monthlyAmount, onClose }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const bulkCreate = useBulkCreateFlats();
  const { showToast } = useToast();

  const parsed = parseFlatNumbers(text);
  const have = new Set(existing.map((n) => n.trim().toUpperCase()));
  const toAdd = parsed.flats.filter((n) => !have.has(n));
  const already = parsed.flats.length - toAdd.length;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsed.error || toAdd.length === 0) {
      return setError(parsed.error || (already > 0 ? 'All these flats are already added.' : 'Enter the flat numbers.'));
    }
    setError('');
    try {
      const { succeeded, failed } = await bulkCreate.mutateAsync({ flats: toAdd.map((flatNo) => ({ flatNo, statusCode: 'owner_occupied' })) });
      if (succeeded.length > 0) showToast(`${plural(succeeded.length)} added`, 'success');
      if (failed.length === 0) return onClose();
      setText(failed.map((f) => f.flatNo).join(', '));
      setError(`${plural(failed.length)} not added: ${failed[0].error}`);
    } catch (err) {
      setError(apiMessage(err));
    }
  };

  return (
    <SidePanel title="Add many flats" onClose={onClose}>
      <form onSubmit={save} className="space-y-5" noValidate>
        <Input
          label="Flat numbers"
          placeholder="For example: 101-104, 201-204"
          helperText="Use a dash for a range and a comma between ranges."
          value={text}
          onChange={(e) => { setText(e.target.value); setError(''); }}
          autoFocus
        />
        {toAdd.length > 0 && (
          <div className="rounded-lg bg-slate-50 px-4 py-3 text-[15px] dark:bg-slate-800/50" aria-live="polite">
            <p className="font-semibold text-slate-900 dark:text-white">{plural(toAdd.length)} to add</p>
            <p className="mt-1 break-words">{toAdd.join(', ')}</p>
            {already > 0 && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{plural(already)} already added, so left out.</p>}
          </div>
        )}
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Each flat gets {monthlyAmount ? `₹${monthlyAmount.toLocaleString('en-IN')} a month` : 'your usual monthly maintenance'}. You can add names, phones and old dues later.
        </p>
        {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
        <Button type="submit" className="w-full" size="lg" isLoading={bulkCreate.isPending}>{toAdd.length > 0 ? `Add ${plural(toAdd.length)}` : 'Add flats'}</Button>
      </form>
    </SidePanel>
  );
}
