/** A name with a small line under it, and the first letter in a circle. */
export default function PersonCell({ name, note }: { name?: string | null; note?: string | null }) {
  if (!name) return <span>—</span>;
  return (
    <span className="flex items-center gap-3">
      <span className="hidden h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:flex" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
      <span className="min-w-0">
        <span className="block truncate font-medium text-slate-900 dark:text-white">{name}</span>
        {note && <span className="block truncate text-sm text-slate-600 dark:text-slate-400">{note}</span>}
      </span>
    </span>
  );
}
