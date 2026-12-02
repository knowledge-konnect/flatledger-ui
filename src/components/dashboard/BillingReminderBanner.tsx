import { AlertTriangle, CheckCircle2, Home } from 'lucide-react';
import { useId } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../ui/Button';

interface BillingReminderBannerProps {
  monthLabel: string;
  isGenerated: boolean;
  isLoading?: boolean;
  hasError?: boolean;
  onRetry?: () => void;
  isGenerating?: boolean;
  zeroAmountFlatsCount?: number;
  onGenerate?: () => void;
}

export default function BillingReminderBanner({
  monthLabel,
  isGenerated,
  isLoading,
  hasError,
  onRetry,
  isGenerating,
  zeroAmountFlatsCount = 0,
  onGenerate,
}: BillingReminderBannerProps) {
  const navigate = useNavigate();
  const explainId = useId();

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">Loading billing status...</p>
      </div>
    );
  }

  if (hasError) {
    return (
      <div role="alert" className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/80 dark:bg-amber-950/20 px-4 py-3 flex items-center justify-between gap-3">
        <p className="text-sm text-amber-800 dark:text-amber-200">Could not load billing status for {monthLabel}.</p>
        {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button>}
      </div>
    );
  }

  if (isGenerated) {
    return (
      <div className="rounded-xl border border-green-200 dark:border-green-900/40 bg-green-50/80 dark:bg-green-950/20 px-4 py-3 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-green-900 dark:text-green-100">
            Bills generated for {monthLabel}.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Zero-amount flats warning */}
      {zeroAmountFlatsCount > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/80 dark:bg-amber-950/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <Home className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                {zeroAmountFlatsCount} flat{zeroAmountFlatsCount > 1 ? 's have' : ' has'} ₹0 maintenance amount.
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                Bills will be generated with no charge. Update flat amounts before generating.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate('/flats')}
            className="border-amber-400 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30 flex-shrink-0"
          >
            Fix Flats
          </Button>
        </div>
      )}
      {/* Not generated banner */}
      <div className="rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/80 dark:bg-red-950/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-red-900 dark:text-red-100">
              Maintenance bills for {monthLabel} not generated yet.
            </p>
            <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">
              Generate bills to create monthly maintenance charges for all flats. Residents can then be notified and tracked for payment.
            </p>
            <p id={explainId} className="text-xs text-slate-600 dark:text-slate-400 mt-1">Why generate? It updates KPIs, enables resident payments, and makes reports accurate.</p>
          </div>
        </div>
        {onGenerate && (
          <Button
            size="sm"
            variant="primary"
            onClick={onGenerate}
            isLoading={isGenerating}
            disabled={isGenerating}
            title={`Generate bills for ${monthLabel} (admin only).`}
            aria-describedby={explainId}
            className={`flex-shrink-0 ${!isGenerating ? 'animate-pulse ring-2 ring-amber-300/30' : ''}`}
          >
            {`Generate for ${monthLabel}`}
          </Button>
        )}
      </div>
    </div>
  );
}
