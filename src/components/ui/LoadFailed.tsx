import Button from './Button';

/** Says that something did not load, so an empty page is never taken for missing data. */
export default function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="card flex items-center justify-between gap-4">
      <p>Could not load {what}. Your data is safe.</p>
      <Button variant="outline" onClick={onRetry}>Try again</Button>
    </div>
  );
}
