import type { ReactNode } from 'react';

interface BadgeProps {
  tone?: 'emerald' | 'amber' | 'rose' | 'slate' | 'sky';
  children: ReactNode;
}

const TONE_CLASSES: Record<NonNullable<BadgeProps['tone']>, string> = {
  emerald: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  amber: 'bg-amber-50 text-amber-900 border-amber-200',
  rose: 'bg-rose-50 text-rose-900 border-rose-200',
  slate: 'bg-stone-100 text-stone-800 border-stone-200',
  sky: 'bg-sky-50 text-sky-900 border-sky-200',
};

export function StatusBadge({ tone = 'slate', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

export function copyStatusTone(status: string): NonNullable<BadgeProps['tone']> {
  switch (status) {
    case 'Available':
      return 'emerald';
    case 'Reserved':
      return 'amber';
    case 'CheckedOut':
      return 'sky';
    case 'Lost':
    case 'Maintenance':
      return 'rose';
    default:
      return 'slate';
  }
}

export function loanStatusTone(status: string): NonNullable<BadgeProps['tone']> {
  switch (status) {
    case 'Active':
      return 'emerald';
    case 'Pending':
      return 'amber';
    case 'Overdue':
    case 'Rejected':
      return 'rose';
    case 'Returned':
    default:
      return 'slate';
  }
}
