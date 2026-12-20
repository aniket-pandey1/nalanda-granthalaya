import type { ReactNode } from 'react';

interface BadgeProps {
  tone?: 'emerald' | 'amber' | 'rose' | 'slate' | 'sky' | 'indigo';
  children: ReactNode;
}

const TONE_CLASSES: Record<NonNullable<BadgeProps['tone']>, string> = {
  emerald: 'bg-emerald-50 text-emerald-900 border-emerald-200/80 shadow-[0_1px_2px_rgba(6,78,59,0.05)]',
  amber: 'bg-amber-50 text-amber-900 border-amber-200/80 shadow-[0_1px_2px_rgba(120,53,15,0.05)]',
  rose: 'bg-rose-50 text-rose-900 border-rose-200/80 shadow-[0_1px_2px_rgba(136,19,55,0.05)]',
  slate: 'bg-stone-100 text-stone-800 border-stone-200/90',
  sky: 'bg-sky-50 text-sky-900 border-sky-200/80 shadow-[0_1px_2px_rgba(12,74,110,0.05)]',
  indigo: 'bg-indigo-50 text-indigo-900 border-indigo-200/80 shadow-[0_1px_2px_rgba(49,46,129,0.06)]',
};

export function StatusBadge({ tone = 'slate', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${TONE_CLASSES[tone]}`}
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
