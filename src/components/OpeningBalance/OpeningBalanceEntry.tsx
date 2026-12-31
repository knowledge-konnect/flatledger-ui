import { Clock, Landmark, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthProvider';
import { useFlats } from '../../hooks/useFlats';
import { useOpeningBalanceStatus, useOpeningBalanceSummary, useSubmitOpeningBalance } from '../../hooks/useOpeningBalance';
import { useSocietyPeriodBounds } from '../../hooks/useSocietyPeriodBounds';
import { formatCurrency, formatDate, formatLocalDateInput } from '../../lib/utils';
import { amountError, apiMessage } from '../../lib/validation';
import DashboardLayout from '../layout/DashboardLayout';
import Button from '../ui/Button';
import LoadFailed from '../ui/LoadFailed';
import { PlanButton } from '../ui/PlanButton';
import Input from '../ui/Input';
import LoadingSpinner from '../ui/LoadingSpinner';
import Modal, { ModalFooter } from '../ui/Modal';
import PageHeader from '../ui/PageHeader';
import { useToast } from '../ui/Toast';
import Totals from '../ui/Totals';

interface Draft {
  bank: string;
  dues: Record<string, string>;
  advance: Record<string, string>;
}

const emptyDraft: Draft = { bank: '', dues: {}, advance: {} };

function readDraft(key: string): Draft {
  try {
    return { ...emptyDraft, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
  } catch {
    return emptyDraft;
  }
}

const sum = (values: Record<string, string>) => Object.values(values).reduce((total, v) => total + (Number(v) || 0), 0);

/** Where the society stands on day one: money in the bank, and what each flat owes or has paid ahead. */
export default function OpeningBalanceEntry() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { minDate } = useSocietyPeriodBounds();
  const { data: status, isLoading: statusLoading, refetch: refetchStatus } = useOpeningBalanceStatus();
  const { data: flats, isLoading: flatsLoading, refetch: refetchFlats } = useFlats();
  const submit = useSubmitOpeningBalance();

  // Kept in this browser until saved, so a closed tab does not lose the typing.
  const draftKey = `opening_balance_v2_${user?.societyId ?? ''}`;
  const [draft, setDraft] = useState(() => readDraft(draftKey));
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      // Private browsing: the form still works, only the draft is not kept.
    }
  }, [draft, draftKey]);

  const bank = Number(draft.bank) || 0;
  const dues = sum(draft.dues);
  const advance = sum(draft.advance);

  // A flat owes money or has paid ahead, never both.
  const setFlat = (field: 'dues' | 'advance', id: string, value: string) => {
    const other = field === 'dues' ? 'advance' : 'dues';
    setDraft((d) => ({ ...d, [field]: { ...d[field], [id]: value }, [other]: { ...d[other], [id]: '' } }));
  };

  const review = () => {
    const amounts = [draft.bank, ...Object.values(draft.dues), ...Object.values(draft.advance)];
    const problem = amounts.filter(Boolean).map((v) => amountError(v, { zeroAllowed: true })).find(Boolean);
    if (problem) return setError(problem);
    if (bank + dues + advance === 0) return setError('Enter at least one amount. If there is nothing to enter, go back and choose "No opening balance".');
    setError('');
    setConfirming(true);
  };

  const save = async () => {
    try {
      await submit.mutateAsync({
        transactionDate: minDate ?? formatLocalDateInput(new Date()),
        society_opening_amount: bank,
        items: (flats ?? [])
          .map((f) => ({ flatPublicId: f.publicId, amount: (Number(draft.dues[f.publicId]) || 0) - (Number(draft.advance[f.publicId]) || 0) }))
          .filter((item) => item.amount !== 0),
      });
      localStorage.removeItem(draftKey);
      showToast('Opening balance saved', 'success');
      navigate('/setup');
    } catch (e: any) {
      setConfirming(false);
      setError(apiMessage(e));
    }
  };

  if (statusLoading || flatsLoading) return <DashboardLayout title="Opening balance"><LoadingSpinner centered /></DashboardLayout>;
  if (!status || !flats) return <DashboardLayout title="Opening balance"><LoadFailed what="the opening balance" onRetry={() => { refetchStatus(); refetchFlats(); }} /></DashboardLayout>;
  if (status?.isApplied && !submit.isSuccess) return <Saved on={status.appliedAt} by={status.appliedBy} />;

  return (
    <DashboardLayout title="Opening balance">
      <div className="mx-auto max-w-4xl space-y-6">
        <PageHeader
          title="Opening balance"
          description={`What the society has and what flats owe before FlatLedger starts${minDate ? `, as on ${formatDate(minDate)}` : ''}.`}
        />

        <section className="card">
          <h2 className="text-base font-semibold">1. Society balance{minDate ? ` on ${formatDate(minDate)}` : ''}</h2>
          <p className="mt-1 text-[15px]">Bank balance and cash in hand together.</p>
          <div className="mt-4 max-w-xs">
            <Input label="Amount (₹)" type="number" min={0} placeholder="0" value={draft.bank} onChange={(e) => setDraft({ ...draft, bank: e.target.value })} />
          </div>
        </section>

        <section className="card overflow-hidden p-0">
          <div className="px-6 py-5">
            <h2 className="text-base font-semibold">2. Old dues and advance of each flat</h2>
            <p className="mt-1 text-[15px]">Fill only the flats that have old dues or have paid in advance. Leave the rest empty.</p>
          </div>
          <table className="table border-t border-slate-200 dark:border-slate-800">
            <thead>
              <tr>
                <th className="text-left">Flat</th>
                <th className="text-left">Owner</th>
                <th className="w-44 text-left">Old dues (₹)</th>
                <th className="w-44 text-left">Advance (₹)</th>
              </tr>
            </thead>
            <tbody>
              {flats.map((f) => (
                <tr key={f.publicId}>
                  <td className="font-semibold">{f.flatNo}</td>
                  <td>{f.ownerName || '—'}</td>
                  {(['dues', 'advance'] as const).map((field) => (
                    <td key={field}>
                      <input
                        className="input h-10"
                        type="number"
                        min={0}
                        placeholder="0"
                        aria-label={`Flat ${f.flatNo} ${field === 'dues' ? 'old dues' : 'advance'}`}
                        value={draft[field][f.publicId] ?? ''}
                        onChange={(e) => setFlat(field, f.publicId, e.target.value)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {error && <p role="alert" className="text-[15px] font-medium text-red-700 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => navigate('/setup')}>Back</Button>
          <PlanButton onClick={review}>Check and save</PlanButton>
        </div>
      </div>

      <Modal isOpen={confirming} onClose={() => setConfirming(false)} title="Is this right?" size="sm">
        <dl className="space-y-2 text-[15px]">
          <div className="flex justify-between"><dt>Society balance</dt><dd className="font-semibold tabular-nums">{formatCurrency(bank)}</dd></div>
          <div className="flex justify-between"><dt>Old dues</dt><dd className="font-semibold tabular-nums">{formatCurrency(dues)}</dd></div>
          <div className="flex justify-between"><dt>Advance paid by flats</dt><dd className="font-semibold tabular-nums">{formatCurrency(advance)}</dd></div>
        </dl>
        <p className="mt-4 text-[15px]">You can save this only once, so please check it. The start date cannot be changed after this.</p>
        <ModalFooter>
          <Button variant="ghost" onClick={() => setConfirming(false)}>Change</Button>
          <Button onClick={save} isLoading={submit.isPending}>Yes, save</Button>
        </ModalFooter>
      </Modal>
    </DashboardLayout>
  );
}

function Saved({ on, by }: { on: string | null; by: string | null }) {
  const { data } = useOpeningBalanceSummary(true);
  return (
    <DashboardLayout title="Opening balance">
      <div className="mx-auto max-w-4xl space-y-6">
        <PageHeader title="Opening balance" description={`Saved${on ? ` on ${formatDate(on)}` : ''}${by ? ` by ${by}` : ''}. It cannot be changed here. If something is wrong, write to us from Contact.`} />
        {data && (
          <Totals
            items={[
              { label: 'Society balance', value: formatCurrency(data.societyOpeningAmount), icon: Landmark, note: 'Cash and bank when you started' },
              { label: 'Old dues', value: formatCurrency(data.totalMemberDues), icon: Clock, note: 'Flats had to pay this' },
              { label: 'Advance paid by flats', value: formatCurrency(data.totalMemberAdvance), icon: Wallet, note: 'Paid before it was due' },
            ]}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
