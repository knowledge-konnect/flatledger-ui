import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { billingApi } from '../api/billingApi';
import type { FlatLedgerBillDto } from '../api/flatsApi';
import { formatCurrency } from '../lib/utils';
import Button from './ui/Button';
import Input from './ui/Input';
import Modal, { ModalFooter } from './ui/Modal';
import { useToast } from './ui/Toast';

/** Corrects one bill. Amount 0 cancels it. */
export default function CorrectBillModal({ bill, onClose }: { bill: FlatLedgerBillDto; onClose: () => void }) {
  const [amount, setAmount] = useState(String(bill.amount));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const cancels = amount.trim() !== '' && Number(amount) === 0;
  const canSave = amount.trim() !== '' && Number(amount) >= 0 && reason.trim() !== '' && !saving;

  const save = async () => {
    setSaving(true);
    try {
      await billingApi.correctBill(bill.billPublicId!, Number(amount), reason.trim());
      showToast(cancels ? 'Bill cancelled' : 'Bill corrected', 'success');
      await queryClient.invalidateQueries();
      onClose();
    } catch (e: any) {
      showToast(e?.response?.data?.message || e?.message || 'Could not save. Try again.', 'error');
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={`Correct bill for ${bill.period}`} size="sm">
      <div className="space-y-4">
        <Input label="Right amount (₹)" type="number" min={0} value={amount} onChange={e => setAmount(e.target.value)} />
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {cancels ? 'This cancels the bill. You can bring it back by entering an amount again.' : 'Enter 0 to cancel the bill.'}
          {bill.paidAmount > 0 && ` ${formatCurrency(bill.paidAmount)} is already paid, so it can't be less than that.`}
        </p>
        <Input label="Reason" value={reason} maxLength={200} placeholder="For example: flat was empty" onChange={e => setReason(e.target.value)} />
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose}>Close</Button>
        <Button onClick={save} disabled={!canSave}>{saving ? 'Saving...' : cancels ? 'Cancel this bill' : 'Save'}</Button>
      </ModalFooter>
    </Modal>
  );
}
