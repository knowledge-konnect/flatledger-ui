import { Loader2 } from 'lucide-react';
import { useIsConnecting } from '../../lib/connection';

/** Shown on every page while the server is waking up or cannot be reached. */
export default function ConnectingMessage() {
  if (!useIsConnecting()) return null;
  return (
    <div role="status" className="fixed inset-x-4 bottom-6 z-[60] mx-auto flex w-fit max-w-full items-center gap-3 rounded-lg bg-[#022C22] px-5 py-3 text-[15px] font-medium text-white shadow-lg">
      <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin" aria-hidden="true" />
      Connecting to FlatLedger. This can take up to a minute.
    </div>
  );
}
