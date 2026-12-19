import type {
  AuditLogEntry,
  Book,
  BookDonation,
  BookReview,
  BookSuggestion,
  ClubDiscussion,
  Copy,
  CopyConditionLog,
  EventRsvp,
  Fine,
  LibraryEvent,
  LibrarySettings,
  Loan,
  Member,
  PatronBookNote,
  PatronNotification,
  ReadingListItem,
  Reservation,
  SpaceBooking,
  StocktakeAudit,
  StudySpace,
  SuggestionUpvote,
} from '../schemas/index.ts';

export interface Database {
  public: {
    Tables: {
      books: {
        Row: Book;
        Insert: Omit<Book, 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
        };
        Update: Partial<Omit<Book, 'id' | 'created_at'>>;
      };
      copies: {
        Row: Copy;
        Insert: Omit<Copy, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Copy, 'id' | 'created_at'>>;
      };
      members: {
        Row: Member;
        Insert: Omit<Member, 'joined_at' | 'updated_at'>;
        Update: Partial<Omit<Member, 'id' | 'joined_at'>>;
      };
      loans: {
        Row: Loan;
        Insert: Omit<Loan, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Loan, 'id' | 'created_at'>>;
      };
      reservations: {
        Row: Reservation;
        Insert: Omit<Reservation, 'id'> & { id?: string };
        Update: Partial<Omit<Reservation, 'id'>>;
      };
      fines: {
        Row: Fine;
        Insert: Omit<Fine, 'id'> & { id?: string };
        Update: Partial<Omit<Fine, 'id'>>;
      };
      reading_lists: {
        Row: ReadingListItem;
        Insert: Omit<ReadingListItem, 'id' | 'created_at'>;
        Update: Partial<Pick<ReadingListItem, 'shelf'>>;
      };
      book_reviews: {
        Row: BookReview;
        Insert: Omit<BookReview, 'id' | 'reviewer_name' | 'created_at' | 'updated_at'> & {
          id?: string;
        };
        Update: Partial<Pick<BookReview, 'rating' | 'review_text'>>;
      };
      book_suggestions: {
        Row: BookSuggestion;
        Insert: Omit<
          BookSuggestion,
          'id' | 'requester_name' | 'status' | 'staff_notes' | 'added_book_id' | 'created_at' | 'updated_at'
        > & { id?: string };
        Update: Partial<Pick<BookSuggestion, 'status' | 'staff_notes' | 'added_book_id'>>;
      };
      suggestion_upvotes: {
        Row: SuggestionUpvote;
        Insert: Omit<SuggestionUpvote, 'id' | 'created_at'> & { id?: string };
        Update: never;
      };
      study_spaces: {
        Row: StudySpace;
        Insert: Omit<StudySpace, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<StudySpace, 'id' | 'created_at'>>;
      };
      space_bookings: {
        Row: SpaceBooking;
        Insert: Omit<SpaceBooking, 'id' | 'member_name' | 'status' | 'checked_in_at' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Pick<SpaceBooking, 'status' | 'checked_in_at' | 'purpose'>>;
      };
      library_events: {
        Row: LibraryEvent;
        Insert: Omit<LibraryEvent, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<LibraryEvent, 'id' | 'created_at'>>;
      };
      event_rsvps: {
        Row: EventRsvp;
        Insert: Omit<EventRsvp, 'id' | 'member_name' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Pick<EventRsvp, 'status'>>;
      };
      club_discussions: {
        Row: ClubDiscussion;
        Insert: Omit<ClubDiscussion, 'id' | 'author_name' | 'created_at'> & { id?: string };
        Update: never;
      };
      book_donations: {
        Row: BookDonation;
        Insert: Omit<BookDonation, 'id' | 'donor_name' | 'status' | 'staff_notes' | 'cataloged_book_id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Pick<BookDonation, 'status' | 'staff_notes' | 'cataloged_book_id'>>;
      };
      patron_book_notes: {
        Row: PatronBookNote;
        Insert: Omit<PatronBookNote, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Pick<PatronBookNote, 'current_page' | 'total_pages' | 'quotes_notes' | 'bookmarks' | 'last_read_at'>>;
      };
      stocktake_audits: {
        Row: StocktakeAudit;
        Insert: Omit<StocktakeAudit, 'id' | 'conductor_name' | 'created_at'> & { id?: string };
        Update: Partial<Pick<StocktakeAudit, 'notes'>>;
      };
      copy_condition_logs: {
        Row: CopyConditionLog;
        Insert: Omit<CopyConditionLog, 'id' | 'recorder_name' | 'created_at'> & { id?: string };
        Update: Partial<Pick<CopyConditionLog, 'notes' | 'severity' | 'damage_fee'>>;
      };
      notifications: {
        Row: PatronNotification;
        Insert: Omit<PatronNotification, 'id' | 'created_at'>;
        Update: Pick<PatronNotification, 'is_read'>;
      };
      library_settings: {
        Row: LibrarySettings;
        Insert: LibrarySettings;
        Update: Partial<Omit<LibrarySettings, 'id'>>;
      };
      audit_logs: {
        Row: AuditLogEntry;
        Insert: never;
        Update: never;
      };
    };
  };
}
