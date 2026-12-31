import Button from './Button';

/** Shown when a half-filled form is about to close. */
export default function LeaveQuestion({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  return (
    <div role="alertdialog" aria-label="Leave without saving?" className="flex flex-shrink-0 flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-3 text-[15px] text-amber-950 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100 sm:px-6">
      <p className="font-medium">Leave without saving?</p>
      <div className="flex gap-2">
        <Button type="button" size="sm" autoFocus onClick={onStay}>Keep editing</Button>
        <Button type="button" size="sm" variant="outline" onClick={onLeave}>Leave</Button>
      </div>
    </div>
  );
}
