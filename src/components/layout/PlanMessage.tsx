import { X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCurrentSubscription } from '../../hooks/useCurrentSubscription';

const HIDE_KEY = 'sub_expiry_banner_dismissed';

/** One line under the header when the trial or plan has ended, or ends within 7 days. */
export default function PlanMessage({ isAdmin }: { isAdmin: boolean }) {
  const { pathname } = useLocation();
  const { status, planEnded, onlyTrial, currentPeriodEnd, trialEnd } = useCurrentSubscription();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(HIDE_KEY) === 'true');
  if (pathname.startsWith('/subscription/manage')) return null;

  const name = onlyTrial ? 'free trial' : 'plan';
  const end = status === 'trial' ? trialEnd : currentPeriodEnd;
  const daysLeft = end ? Math.round((new Date(end).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000) : null;

  let text = '';
  if (planEnded) {
    text = `Your ${name} has ended. You can see and download your accounts. ${isAdmin ? 'Choose a plan to add new entries.' : 'Ask your admin to choose a plan.'}`;
  } else if (isAdmin && daysLeft !== null && daysLeft <= 7 && !(hidden && daysLeft > 1)) {
    text = `Your ${name} ends ${daysLeft <= 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`}. Choose a plan to keep adding entries.`;
  }
  if (!text) return null;

  return (
    <div role="status" className="border-b border-amber-300 bg-amber-100 px-4 py-3 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100 sm:px-6">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <p className="text-[15px] font-medium">{text}</p>
        <div className="flex flex-shrink-0 items-center gap-1">
          {isAdmin && <Link to="/subscription/manage" className="btn btn-primary btn-sm">Choose a plan</Link>}
          {!planEnded && daysLeft! > 1 && (
            <button type="button" aria-label="Hide this message" className="rounded p-1.5 hover:bg-amber-200 dark:hover:bg-amber-900" onClick={() => { sessionStorage.setItem(HIDE_KEY, 'true'); setHidden(true); }}>
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
