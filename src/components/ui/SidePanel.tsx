import { X } from 'lucide-react';
import { ReactNode } from 'react';
import { useCloseGuard } from '../../hooks/useCloseGuard';
import LeaveQuestion from './LeaveQuestion';

/** A panel on the right, so the list stays visible behind it. */
export default function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { tryClose, asking, markTyped, stay } = useCloseGuard(true, onClose);

  return (
    <div className="fixed inset-0 !m-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={tryClose} aria-hidden="true" />
      <section role="dialog" aria-modal="true" aria-label={title} className="relative flex h-full w-full max-w-md flex-col bg-white shadow-xl dark:bg-slate-900">
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-6">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={tryClose} aria-label="Close" className="-mr-2 rounded-lg p-2.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </header>
        {asking && <LeaveQuestion onStay={stay} onLeave={onClose} />}
        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6" onChange={markTyped}>{children}</div>
      </section>
    </div>
  );
}
