import { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface PageHeaderProps {
  title: string;
  description?: string;
  /** Shown next to the title, such as the month. */
  beside?: ReactNode;
  /** Right side: one main button. */
  actions?: ReactNode;
  className?: string;
}

/** The top of every page: title on the left, main button on the right. */
export default function PageHeader({ title, description, beside, actions, className }: PageHeaderProps) {
  return (
    <div className={cn('page-header', className)}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="page-header-title">{title}</h1>
          {beside}
        </div>
        {description && <p className="page-header-description">{description}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </div>
  );
}
