import { useState } from 'react';
import { type Society } from '../../api/societiesApi';
import { useCancelDeletion, useRequestDeletion } from '../../hooks/useSocieties';
import { formatDate } from '../../lib/utils';
import { apiMessage } from '../../lib/validation';
import Button from '../ui/Button';
import Card, { CardContent } from '../ui/Card';
import { PasswordInput } from '../ui/PasswordInput';
import { useToast } from '../ui/Toast';

/** Asks for the society to be deleted after 30 days, or stops it. For admins. */
export default function DeleteAccount({ society }: { society: Society }) {
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');
  const request = useRequestDeletion(society.publicId);
  const cancel = useCancelDeletion(society.publicId);
  const { showToast } = useToast();

  const close = () => {
    setAsking(false);
    setPassword('');
    request.reset();
  };

  return (
    <Card>
      <CardContent className="max-w-xl space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">Delete account</h3>
        {society.deletionDate ? (
          <>
            <p className="text-[15px] text-red-700 dark:text-red-400">{society.name} will be deleted on {formatDate(society.deletionDate)}.</p>
            <p className="text-[15px]">Until then you can use everything as usual. If you keep the account, nothing is lost.</p>
            <Button isLoading={cancel.isPending} onClick={() => cancel.mutate(undefined, { onSuccess: () => showToast('Your account is safe', 'success'), onError: (error) => showToast(apiMessage(error), 'error') })}>
              Keep the account
            </Button>
          </>
        ) : (
          <>
            <p className="text-[15px]">This deletes {society.name}: all flats, payments, expenses and committee members. You have 30 days to change your mind. After that, no one can bring it back.</p>
            <p className="text-[15px]">If you need the accounts later, download the reports first.</p>
            {asking ? (
              <form
                className="max-w-sm space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  request.mutate(password, { onSuccess: () => { close(); showToast('It will be deleted after 30 days', 'success'); } });
                }}
              >
                <PasswordInput label="Your password" showStrength={false} value={password} onChange={setPassword} error={request.isError ? apiMessage(request.error) : undefined} />
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" variant="danger" disabled={!password} isLoading={request.isPending}>Delete account</Button>
                  <Button type="button" variant="outline" onClick={close}>Go back</Button>
                </div>
              </form>
            ) : (
              <Button variant="outline" onClick={() => setAsking(true)}>Delete account</Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
