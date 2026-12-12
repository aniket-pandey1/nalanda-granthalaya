export * from './book.ts';
export * from './copy.ts';
export * from './member.ts';
export * from './loan.ts';
export * from './reservation.ts';
export * from './fine.ts';
export * from './settings.ts';

import type { Book } from './book.ts';
import type { Copy } from './copy.ts';
import type { Member } from './member.ts';
import type { Loan } from './loan.ts';
import type { Reservation } from './reservation.ts';
import type { Fine } from './fine.ts';
import type { LibrarySettings } from './settings.ts';

export interface ReadingListItem {
  id: string;
  member_id: string;
  book_id: string;
  created_at: string;
}

export interface PatronNotification {
  id: string;
  member_id: string;
  type: 'upcoming_due' | 'overdue' | 'hold_ready' | 'request_update';
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface AuditLogEntry {
  id: number;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface LibraryDatabase {
  books: Book[];
  copies: Copy[];
  members: Member[];
  loans: Loan[];
  reservations: Reservation[];
  fines: Fine[];
  reading_lists: ReadingListItem[];
  notifications: PatronNotification[];
  library_settings: LibrarySettings;
  audit_logs: AuditLogEntry[];
}
