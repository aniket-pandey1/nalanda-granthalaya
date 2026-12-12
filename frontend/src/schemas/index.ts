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

export type ReadingShelf = 'want_to_read' | 'reading' | 'finished';

export interface ReadingListItem {
  id: string;
  member_id: string;
  book_id: string;
  shelf?: ReadingShelf;
  created_at: string;
}

export interface BookReview {
  id: string;
  book_id: string;
  member_id: string;
  reviewer_name: string;
  rating: number;
  review_text: string;
  created_at: string;
  updated_at: string;
}

export type SuggestionStatus = 'Pending' | 'Approved' | 'Ordered' | 'Added' | 'Rejected';

export interface BookSuggestion {
  id: string;
  requested_by: string;
  requester_name: string;
  isbn: string;
  title: string;
  authors: string;
  notes: string;
  status: SuggestionStatus;
  staff_notes: string;
  added_book_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface SuggestionUpvote {
  id: string;
  suggestion_id: string;
  member_id: string;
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
  book_reviews?: BookReview[];
  book_suggestions?: BookSuggestion[];
  suggestion_upvotes?: SuggestionUpvote[];
  notifications: PatronNotification[];
  library_settings: LibrarySettings;
  audit_logs: AuditLogEntry[];
}
