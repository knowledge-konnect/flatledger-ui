import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';

interface Props {
  title: string;
  note?: string;
  link?: { to: string; label: string };
  className?: string;
  children: ReactNode;
}

/** A titled card on a page. */
export default function Section({ title, note, link, className, children }: Props) {
  return (
    <section className={cn('card flex flex-col p-5 shadow-sm', className)}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
          {note && <p className="text-sm text-slate-600 dark:text-slate-400">{note}</p>}
        </div>
        {link && <Link to={link.to} className="whitespace-nowrap text-sm font-medium text-primary hover:underline">{link.label}</Link>}
      </header>
      {children}
    </section>
  );
}
