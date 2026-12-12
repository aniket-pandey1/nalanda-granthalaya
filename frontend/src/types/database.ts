import type {
  AuditLogEntry,
  Book,
  Copy,
  Fine,
  LibrarySettings,
  Loan,
  Member,
  PatronNotification,
  ReadingListItem,
  Reservation,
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
        Update: never;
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
