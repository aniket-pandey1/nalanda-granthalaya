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

export type StudySpaceType = 'SilentDesk' | 'GroupPod' | 'MediaCarrel';
export type StudySlot = 'Morning' | 'Afternoon' | 'Evening';
export type SpaceBookingStatus = 'Confirmed' | 'CheckedIn' | 'Cancelled' | 'Completed' | 'Maintenance';

export interface StudySpace {
  id: string;
  space_code: string;
  name: string;
  space_type: StudySpaceType;
  floor: number;
  wing: string;
  branch?: string;
  capacity: number;
  amenities: string[];
  is_active: boolean;
  created_at: string;
}

export interface SpaceBooking {
  id: string;
  space_id: string;
  member_id: string;
  member_name: string;
  booking_date: string;
  slot: StudySlot;
  status: SpaceBookingStatus;
  purpose: string;
  series_id?: string | null;
  is_maintenance?: boolean;
  checked_in_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SpaceSlotAvailability {
  space_id: string;
  slot: StudySlot;
  status: SpaceBookingStatus;
}

export type LibraryEventType = 'BookClub' | 'AuthorTalk' | 'Workshop' | 'ReadingChallenge';
export type EventRsvpStatus = 'Going' | 'Waitlist' | 'Cancelled';

export interface LibraryEvent {
  id: string;
  title: string;
  club_name: string;
  event_type: LibraryEventType;
  description: string;
  location: string;
  starts_at: string;
  duration_minutes: number;
  capacity: number;
  featured_book_id: string | null;
  created_by: string | null;
  is_cancelled: boolean;
  created_at: string;
  updated_at: string;
}

export interface EventRsvp {
  id: string;
  event_id: string;
  member_id: string;
  member_name: string;
  status: EventRsvpStatus;
  created_at: string;
  updated_at: string;
}

export interface EventRsvpCount {
  event_id: string;
  going_count: number;
  waitlist_count: number;
}

export interface ClubDiscussion {
  id: string;
  event_id: string;
  member_id: string;
  author_name: string;
  message: string;
  created_at: string;
}

export type DonationStatus = 'Submitted' | 'Accepted' | 'AddedToCatalog' | 'Declined';

export interface BookDonation {
  id: string;
  donor_id: string;
  donor_name: string;
  isbn: string;
  title: string;
  authors: string;
  condition_notes: string;
  copy_condition: 'New' | 'Good' | 'Fair';
  dropoff_date: string | null;
  status: DonationStatus;
  staff_notes: string;
  cataloged_book_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PatronBookNote {
  id: string;
  member_id: string;
  book_id: string;
  current_page: number;
  total_pages: number;
  quotes_notes: string;
  bookmarks: number[];
  last_read_at: string;
  updated_at: string;
}

export interface StocktakeAudit {
  id: string;
  conducted_by: string;
  conductor_name: string;
  wing_filter: string;
  total_expected: number;
  scanned_count: number;
  missing_count: number;
  misplaced_count: number;
  scanned_barcodes: string[];
  missing_barcodes: string[];
  misplaced_barcodes: string[];
  notes: string;
  created_at: string;
}

export type CopyConditionEventType = 'Checkout' | 'Return' | 'Audit' | 'DamageClaim';
export type ConditionSeverity = 'None' | 'Minor' | 'Moderate' | 'Severe';

export interface CopyConditionLog {
  id: string;
  copy_id: string;
  loan_id: string | null;
  recorded_by: string | null;
  recorder_name: string;
  event_type: CopyConditionEventType;
  condition: Copy['condition'];
  severity: ConditionSeverity;
  photo_url: string;
  damage_fee: number;
  notes: string;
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
  study_spaces?: StudySpace[];
  space_bookings?: SpaceBooking[];
  space_slot_availability?: SpaceSlotAvailability[];
  library_events?: LibraryEvent[];
  event_rsvps?: EventRsvp[];
  event_rsvp_counts?: EventRsvpCount[];
  club_discussions?: ClubDiscussion[];
  book_donations?: BookDonation[];
  patron_book_notes?: PatronBookNote[];
  stocktake_audits?: StocktakeAudit[];
  copy_condition_logs?: CopyConditionLog[];
  notifications: PatronNotification[];
  library_settings: LibrarySettings;
  audit_logs: AuditLogEntry[];
}
