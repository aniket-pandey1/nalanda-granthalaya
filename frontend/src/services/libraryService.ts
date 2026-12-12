import type {
  AuditLogEntry,
  Book,
  Copy,
  Fine,
  LibraryDatabase,
  LibrarySettings,
  Loan,
  Member,
  MemberRole,
  PatronNotification,
  ReadingListItem,
  Reservation,
} from '../schemas/index.ts';
import {
  CatalogSearchEngine,
  appendAudit,
  approveBorrowRequest,
  cancelHold,
  checkoutCopy,
  computeLibraryKPIs,
  generateUuid,
  placeHold,
  recordFinePayment,
  rejectBorrowRequest,
  renewLoan,
  returnCopy,
  runDailyOverdueScan,
  submitBorrowRequest,
  waiveFine,
  type CatalogFilterState,
  type EnrichedBook,
  type LibraryKPIs,
} from '../domain/index.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from './demoSeed.ts';
import { getSupabaseClient } from './supabaseClient.ts';

export type ConnectionMode = 'supabase' | 'demo';

export interface AuthContextState {
  mode: ConnectionMode;
  member: Member | null;
}

export interface LibrarySnapshot {
  books: Book[];
  copies: Copy[];
  library_settings: LibrarySettings;
  // Populated based on role (RLS-restricted for patrons/guests!)
  members: Member[];
  loans: Loan[];
  reservations: Reservation[];
  fines: Fine[];
  reading_lists: ReadingListItem[];
  notifications: PatronNotification[];
  audit_logs: AuditLogEntry[];
  // Anonymized public catalog view computed by search_books() RPC or local engine
  enrichedCatalog: EnrichedBook[];
}

export interface SignUpOutcome {
  sessionCreated: boolean;
  needsEmailConfirmation: boolean;
  email: string;
}

export interface LibraryService {
  getMode(): ConnectionMode;
  getCurrentMember(): Promise<Member | null>;
  signInWithPassword(email: string, password: string): Promise<Member | null>;
  signUpWithPassword(email: string, password: string, fullName: string): Promise<SignUpOutcome>;
  resendSignupConfirmation(email: string): Promise<void>;
  signInWithGitHubOAuth(): Promise<void>;
  signOut(): Promise<void>;
  switchDemoRole?(memberId: string | null): void;
  resetDemoData?(): void;

  loadSnapshot(filters?: CatalogFilterState): Promise<LibrarySnapshot>;
  getKPIs(): Promise<LibraryKPIs>;

  // Catalog & Inventory CRUD
  upsertBook(book: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<Book>;
  bulkImportBooks(books: Book[]): Promise<number>;
  upsertCopy(copy: Omit<Copy, 'id' | 'created_at'> & { id?: string }): Promise<Copy>;
  deleteCopy(copyId: string): Promise<void>;

  // Circulation & Holds
  checkoutCopy(input: { copyId?: string; bookId?: string; memberId: string }): Promise<Loan>;
  returnCopy(copyId: string): Promise<{ loan: Loan; assignedHold: Reservation | null }>;
  renewLoan(loanId: string): Promise<Loan>;
  submitBorrowRequest(bookId: string, notes?: string): Promise<Loan>;
  approveBorrowRequest(loanId: string, copyId?: string): Promise<Loan>;
  rejectBorrowRequest(loanId: string, reason: string): Promise<Loan>;
  placeHold(bookId: string, memberId?: string): Promise<{ reservation: Reservation; queuePosition: number }>;
  cancelHold(reservationId: string): Promise<Reservation>;

  // Fines & Overdue Cron
  recordFinePayment(fineId: string, amount: number, notes: string): Promise<Fine>;
  waiveFine(fineId: string, notes: string): Promise<Fine>;
  runOverdueScan(scanDate?: string): Promise<{ newlyOverdue: number; finesUpdated: number; expiredHolds: number }>;

  // Patron Profile & Reading Lists & Notifications
  toggleReadingList(bookId: string): Promise<boolean>;
  markNotificationRead(notificationId: string): Promise<void>;
  updateOwnProfile(updates: { full_name: string; phone: string; notify_email: boolean }): Promise<Member>;

  // Member Management & Admin Settings
  updateMemberAdmin(
    memberId: string,
    updates: Partial<Pick<Member, 'full_name' | 'phone' | 'github_username' | 'role' | 'status' | 'max_loans_override' | 'notify_email'>>
  ): Promise<Member>;
  updateSettings(settings: Partial<LibrarySettings>): Promise<LibrarySettings>;
}

const DEMO_STORAGE_KEY = 'nalanda_demo_db_v1';
const DEMO_ACTOR_KEY = 'nalanda_demo_actor_v1';

export class DemoLibraryService implements LibraryService {
  private db: LibraryDatabase;
  private activeMemberId: string | null;

  constructor() {
    this.db = this.readDb();
    if (typeof window !== 'undefined') {
      const savedActor = window.localStorage.getItem(DEMO_ACTOR_KEY);
      this.activeMemberId = savedActor === '' ? null : savedActor ?? DEMO_USER_IDS.admin;
    } else {
      this.activeMemberId = DEMO_USER_IDS.admin;
    }
  }

  private readDb(): LibraryDatabase {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          return JSON.parse(raw) as LibraryDatabase;
        }
      } catch {
        // reset below
      }
    }
    const seed = createInitialDemoDatabase();
    this.writeDb(seed);
    return seed;
  }

  private writeDb(next: LibraryDatabase): void {
    this.db = next;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
    }
  }

  private currentMemberSync(): Member | null {
    if (!this.activeMemberId) return null;
    return this.db.members.find((m) => m.id === this.activeMemberId) ?? null;
  }

  private requireStaff(): Member {
    const m = this.currentMemberSync();
    if (!m || (m.role !== 'librarian' && m.role !== 'admin')) {
      throw new Error('RLS Denied: Librarian or Admin role required.');
    }
    return m;
  }

  private requireAdmin(): Member {
    const m = this.currentMemberSync();
    if (!m || m.role !== 'admin') {
      throw new Error('RLS Denied: Administrator role required.');
    }
    return m;
  }

  getMode(): ConnectionMode {
    return 'demo';
  }

  async getCurrentMember(): Promise<Member | null> {
    return this.currentMemberSync();
  }

  async signInWithPassword(email: string, password: string): Promise<Member | null> {
    if (!password) {
      throw new Error('Password is required.');
    }
    const match = this.db.members.find(
      (m) => m.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!match) {
      throw new Error(
        `No demo member matches ${email}. Try arundhati@nalanda.in (Admin), raghav@nalanda.in (Librarian), or ananya@nalanda.in (Patron).`
      );
    }
    this.switchDemoRole(match.id);
    return match;
  }

  async signUpWithPassword(
    email: string,
    password: string,
    fullName: string
  ): Promise<SignUpOutcome> {
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const existing = this.db.members.find(
      (m) => m.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (existing) throw new Error('Email is already registered.');
    const now = new Date().toISOString();
    const id = generateUuid();
    const cleanEmail = email.trim().toLowerCase();
    const newMember: Member = {
      id,
      member_code: `MEM-${String(this.db.members.length + 1).padStart(3, '0')}`,
      full_name: fullName.trim() || cleanEmail.split('@')[0]!,
      email: cleanEmail,
      phone: '',
      github_username: null,
      role: 'patron',
      status: 'Active',
      max_loans_override: null,
      notify_email: true,
      joined_at: now,
    };
    this.writeDb({
      ...this.db,
      members: [...this.db.members, newMember],
      audit_logs: appendAudit(this.db, id, 'INSERT', 'members', id, { new: newMember }, now),
    });
    this.switchDemoRole(id);
    return {
      sessionCreated: true,
      needsEmailConfirmation: false,
      email: cleanEmail,
    };
  }

  async resendSignupConfirmation(): Promise<void> {
    // Demo Sandbox accounts are immediately active
  }

  async signInWithGitHubOAuth(): Promise<void> {
    this.switchDemoRole(DEMO_USER_IDS.ananya);
  }

  async signOut(): Promise<void> {
    this.switchDemoRole(null);
  }

  switchDemoRole(memberId: string | null): void {
    this.activeMemberId = memberId;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEMO_ACTOR_KEY, memberId ?? '');
    }
  }

  resetDemoData(): void {
    const seed = createInitialDemoDatabase();
    this.writeDb(seed);
  }

  async loadSnapshot(): Promise<LibrarySnapshot> {
    const actor = this.currentMemberSync();
    const isStaff = actor?.role === 'librarian' || actor?.role === 'admin';
    const isAdmin = actor?.role === 'admin';
    const engine = new CatalogSearchEngine(this.db);

    return {
      books: this.db.books,
      copies: this.db.copies,
      library_settings: this.db.library_settings,
      members: isStaff ? this.db.members : actor ? [actor] : [],
      loans: isStaff
        ? this.db.loans
        : actor
          ? this.db.loans.filter((l) => l.member_id === actor.id)
          : [],
      reservations: isStaff
        ? this.db.reservations
        : actor
          ? this.db.reservations.filter((r) => r.member_id === actor.id)
          : [],
      fines: isStaff
        ? this.db.fines
        : actor
          ? this.db.fines.filter((f) => f.member_id === actor.id)
          : [],
      reading_lists: actor
        ? this.db.reading_lists.filter((r) => r.member_id === actor.id)
        : [],
      notifications: isStaff
        ? this.db.notifications
        : actor
          ? this.db.notifications.filter((n) => n.member_id === actor.id)
          : [],
      audit_logs: isAdmin ? this.db.audit_logs : [],
      enrichedCatalog: engine.getAll(),
    };
  }

  async getKPIs(): Promise<LibraryKPIs> {
    this.requireStaff();
    return computeLibraryKPIs(this.db);
  }

  async upsertBook(input: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<Book> {
    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const existing = input.id ? this.db.books.find((b) => b.id === input.id) : undefined;
    const book: Book = {
      ...input,
      id: existing?.id ?? input.id ?? generateUuid(),
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    if (book.is_archived) {
      const hasOpenLoan = this.db.loans.some(
        (l) => l.book_id === book.id && (l.status === 'Active' || l.status === 'Overdue')
      );
      if (hasOpenLoan && !existing?.is_archived) {
        // Soft-archive is allowed even when active loans exist, per Section 5.3!
      }
    }
    const books = existing
      ? this.db.books.map((b) => (b.id === book.id ? book : b))
      : [book, ...this.db.books];

    this.writeDb({
      ...this.db,
      books,
      audit_logs: appendAudit(
        this.db,
        actor.id,
        existing ? 'UPDATE' : 'INSERT',
        'books',
        book.id,
        existing ? { old: existing, new: book } : { new: book },
        now
      ),
    });
    return book;
  }

  async bulkImportBooks(booksToImport: Book[]): Promise<number> {
    const actor = this.requireAdmin();
    const now = new Date().toISOString();
    const existingByIsbn = new Map(
      this.db.books.filter((b) => b.isbn_13).map((b) => [b.isbn_13, b])
    );
    const nextBooks = [...this.db.books];
    let imported = 0;

    for (const incoming of booksToImport) {
      const dup = incoming.isbn_13 ? existingByIsbn.get(incoming.isbn_13) : undefined;
      if (dup) {
        const idx = nextBooks.findIndex((b) => b.id === dup.id);
        nextBooks[idx] = { ...incoming, id: dup.id, created_at: dup.created_at, updated_at: now };
      } else {
        nextBooks.unshift(incoming);
      }
      imported += 1;
    }

    this.writeDb({
      ...this.db,
      books: nextBooks,
      audit_logs: appendAudit(
        this.db,
        actor.id,
        'BULK_IMPORT',
        'books',
        'batch',
        { imported_count: imported },
        now
      ),
    });
    return imported;
  }

  async upsertCopy(input: Omit<Copy, 'id' | 'created_at'> & { id?: string }): Promise<Copy> {
    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const existing = input.id ? this.db.copies.find((c) => c.id === input.id) : undefined;
    const copy: Copy = {
      ...input,
      id: existing?.id ?? input.id ?? generateUuid(),
      created_at: existing?.created_at ?? now,
    };

    const copies = existing
      ? this.db.copies.map((c) => (c.id === copy.id ? copy : c))
      : [...this.db.copies, copy];

    this.writeDb({
      ...this.db,
      copies,
      audit_logs: appendAudit(
        this.db,
        actor.id,
        existing ? 'UPDATE' : 'INSERT',
        'copies',
        copy.id,
        existing ? { old: existing, new: copy } : { new: copy },
        now
      ),
    });
    return copy;
  }

  async deleteCopy(copyId: string): Promise<void> {
    const actor = this.requireStaff();
    const hasHistory = this.db.loans.some((l) => l.copy_id === copyId);
    if (hasHistory) {
      throw new Error('Cannot delete copy with loan history; set status to Lost or Maintenance instead.');
    }
    const existing = this.db.copies.find((c) => c.id === copyId);
    if (!existing) return;
    this.writeDb({
      ...this.db,
      copies: this.db.copies.filter((c) => c.id !== copyId),
      audit_logs: appendAudit(
        this.db,
        actor.id,
        'DELETE',
        'copies',
        copyId,
        { old: existing },
        new Date().toISOString()
      ),
    });
  }

  async checkoutCopy(input: { copyId?: string; bookId?: string; memberId: string }): Promise<Loan> {
    const actor = this.requireStaff();
    const res = checkoutCopy(this.db, { ...input, issuedBy: actor.id });
    this.writeDb(res.db);
    return res.loan;
  }

  async returnCopy(copyId: string): Promise<{ loan: Loan; assignedHold: Reservation | null }> {
    const actor = this.requireStaff();
    const res = returnCopy(this.db, { copyId, actorId: actor.id });
    this.writeDb(res.db);
    return { loan: res.loan, assignedHold: res.assignedHold };
  }

  async renewLoan(loanId: string): Promise<Loan> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const target = this.db.loans.find((l) => l.id === loanId);
    if (actor.role === 'patron' && target?.member_id !== actor.id) {
      throw new Error('RLS Denied: Patrons can only renew their own loans.');
    }
    const res = renewLoan(this.db, { loanId, actorId: actor.id });
    this.writeDb(res.db);
    return res.loan;
  }

  async submitBorrowRequest(bookId: string, notes = ''): Promise<Loan> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Please sign in to submit a borrow request.');
    const res = submitBorrowRequest(this.db, { bookId, memberId: actor.id, notes });
    this.writeDb(res.db);
    return res.loan;
  }

  async approveBorrowRequest(loanId: string, copyId?: string): Promise<Loan> {
    const actor = this.requireStaff();
    const res = approveBorrowRequest(this.db, { loanId, copyId, actorId: actor.id });
    this.writeDb(res.db);
    return res.loan;
  }

  async rejectBorrowRequest(loanId: string, reason: string): Promise<Loan> {
    const actor = this.requireStaff();
    const res = rejectBorrowRequest(this.db, { loanId, reason, actorId: actor.id });
    this.writeDb(res.db);
    return res.loan;
  }

  async placeHold(bookId: string, memberId?: string): Promise<{ reservation: Reservation; queuePosition: number }> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required to join waitlist.');
    const targetId = memberId ?? actor.id;
    if (targetId !== actor.id && actor.role === 'patron') {
      throw new Error('RLS Denied.');
    }
    const res = placeHold(this.db, { bookId, memberId: targetId });
    this.writeDb(res.db);
    return { reservation: res.reservation, queuePosition: res.queuePosition };
  }

  async cancelHold(reservationId: string): Promise<Reservation> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const existing = this.db.reservations.find((r) => r.id === reservationId);
    if (actor.role === 'patron' && existing?.member_id !== actor.id) {
      throw new Error('RLS Denied.');
    }
    const res = cancelHold(this.db, { reservationId, actorId: actor.id });
    this.writeDb(res.db);
    return res.reservation;
  }

  async recordFinePayment(fineId: string, amount: number, notes: string): Promise<Fine> {
    const actor = this.requireStaff();
    const res = recordFinePayment(this.db, {
      fineId,
      paymentAmount: amount,
      actorId: actor.id,
      notes,
    });
    this.writeDb(res.db);
    return res.fine;
  }

  async waiveFine(fineId: string, notes: string): Promise<Fine> {
    const actor = this.requireStaff();
    const res = waiveFine(this.db, { fineId, actorId: actor.id, notes });
    this.writeDb(res.db);
    return res.fine;
  }

  async runOverdueScan(scanDate?: string): Promise<{ newlyOverdue: number; finesUpdated: number; expiredHolds: number }> {
    this.requireAdmin();
    const iso = scanDate ? `${scanDate}T00:05:00.000Z` : new Date().toISOString();
    const res = runDailyOverdueScan(this.db, iso);
    this.writeDb(res.db);
    return {
      newlyOverdue: res.newlyOverdueLoanIds.length,
      finesUpdated: res.createdFineIds.length + res.updatedFineIds.length,
      expiredHolds: res.expiredHoldIds.length,
    };
  }

  async toggleReadingList(bookId: string): Promise<boolean> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to save titles to your synced reading list.');
    const exists = this.db.reading_lists.find(
      (r) => r.member_id === actor.id && r.book_id === bookId
    );
    if (exists) {
      this.writeDb({
        ...this.db,
        reading_lists: this.db.reading_lists.filter((r) => r.id !== exists.id),
      });
      return false;
    }
    const item: ReadingListItem = {
      id: generateUuid(),
      member_id: actor.id,
      book_id: bookId,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      reading_lists: [item, ...this.db.reading_lists],
    });
    return true;
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    const actor = this.currentMemberSync();
    if (!actor) return;
    this.writeDb({
      ...this.db,
      notifications: this.db.notifications.map((n) =>
        n.id === notificationId && (n.member_id === actor.id || actor.role !== 'patron')
          ? { ...n, is_read: true }
          : n
      ),
    });
  }

  async updateOwnProfile(updates: { full_name: string; phone: string; notify_email: boolean }): Promise<Member> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const updated: Member = {
      ...actor,
      full_name: updates.full_name.trim(),
      phone: updates.phone.trim(),
      notify_email: updates.notify_email,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      members: this.db.members.map((m) => (m.id === actor.id ? updated : m)),
      audit_logs: appendAudit(
        this.db,
        actor.id,
        'UPDATE',
        'members',
        actor.id,
        { old: actor, new: updated },
        new Date().toISOString()
      ),
    });
    return updated;
  }

  async updateMemberAdmin(
    memberId: string,
    updates: Partial<Pick<Member, 'full_name' | 'phone' | 'github_username' | 'role' | 'status' | 'max_loans_override' | 'notify_email'>>
  ): Promise<Member> {
    const actor = this.requireStaff();
    const target = this.db.members.find((m) => m.id === memberId);
    if (!target) throw new Error('Member not found.');
    if (updates.role && updates.role !== target.role && actor.role !== 'admin') {
      throw new Error('Only administrators can change member roles.');
    }
    const updated: Member = {
      ...target,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      members: this.db.members.map((m) => (m.id === memberId ? updated : m)),
      audit_logs: appendAudit(
        this.db,
        actor.id,
        'UPDATE',
        'members',
        memberId,
        { old: target, new: updated },
        new Date().toISOString()
      ),
    });
    return updated;
  }

  async updateSettings(settings: Partial<LibrarySettings>): Promise<LibrarySettings> {
    const actor = this.requireAdmin();
    const now = new Date().toISOString();
    const updated: LibrarySettings = {
      ...this.db.library_settings,
      ...settings,
      id: 1,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      library_settings: updated,
      audit_logs: appendAudit(
        this.db,
        actor.id,
        'UPDATE',
        'library_settings',
        '1',
        { old: this.db.library_settings, new: updated },
        now
      ),
    });
    return updated;
  }
}

export class SupabaseLibraryService implements LibraryService {
  private client() {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('Supabase is not configured.');
    return sb;
  }

  getMode(): ConnectionMode {
    return 'supabase';
  }

  private getAuthRedirectUrl(): string | undefined {
    if (typeof window === 'undefined') return undefined;
    return `${window.location.origin}${window.location.pathname}`;
  }

  async getCurrentMember(): Promise<Member | null> {
    const sb = this.client();
    const { data: userData } = await sb.auth.getUser();
    if (!userData.user) return null;
    const { data, error } = await sb
      .from('members')
      .select('*')
      .eq('id', userData.user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return data as Member;

    const fallbackCode = `MEM-${userData.user.id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
    const meta = (userData.user.user_metadata ?? {}) as Record<string, unknown>;
    const fullName =
      String(meta.full_name ?? meta.name ?? meta.user_name ?? '').trim() ||
      (userData.user.email?.split('@')[0] ?? 'Reader');
    const { data: created, error: insertErr } = await (sb.from('members') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: Member; error: { message: string } | null }> } };
    })
      .insert({
        id: userData.user.id,
        member_code: fallbackCode,
        full_name: fullName,
        email: userData.user.email ?? `${fallbackCode}@users.noreply.library.local`,
        github_username: typeof meta.user_name === 'string' ? meta.user_name : null,
        role: 'patron',
        status: 'Active',
      })
      .select()
      .single();
    if (insertErr) throw new Error(insertErr.message);
    return created;
  }

  async signInWithPassword(email: string, password: string): Promise<Member | null> {
    const sb = this.client();
    const { data, error } = await sb.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed')) {
        throw new Error(
          'Email not confirmed yet. Check your inbox for the verification link, click "Resend Verification Email" below, or disable "Confirm email" in Supabase Auth Providers -> Email.'
        );
      }
      throw new Error(error.message);
    }
    if (!data.session) {
      throw new Error('Sign in succeeded without an active session. Check email confirmation.');
    }
    return this.getCurrentMember();
  }

  async signUpWithPassword(
    email: string,
    password: string,
    fullName: string
  ): Promise<SignUpOutcome> {
    const sb = this.client();
    const cleanEmail = email.trim();
    const { data, error } = await sb.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: this.getAuthRedirectUrl(),
      },
    });
    if (error) throw new Error(error.message);
    return {
      sessionCreated: Boolean(data.session),
      needsEmailConfirmation: Boolean(data.user && !data.session),
      email: data.user?.email ?? cleanEmail,
    };
  }

  async resendSignupConfirmation(email: string): Promise<void> {
    const sb = this.client();
    const { error } = await sb.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: this.getAuthRedirectUrl() },
    });
    if (error) throw new Error(error.message);
  }

  async signInWithGitHubOAuth(): Promise<void> {
    const sb = this.client();
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: this.getAuthRedirectUrl() },
    });
    if (error) throw new Error(error.message);
  }

  async signOut(): Promise<void> {
    const sb = this.client();
    const { error } = await sb.auth.signOut();
    if (error) throw new Error(error.message);
  }

  async loadSnapshot(filters?: CatalogFilterState): Promise<LibrarySnapshot> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    const role: MemberRole | null = member?.role ?? null;
    const isStaff = role === 'librarian' || role === 'admin';
    const isAdmin = role === 'admin';

    const [
      booksRes,
      copiesRes,
      settingsRes,
      searchRes,
      membersRes,
      loansRes,
      reservationsRes,
      finesRes,
      readingRes,
      notifRes,
      auditRes,
    ] = await Promise.all([
      sb.from('books').select('id,isbn_13,isbn_10,title,authors,publisher,pub_year,edition,genres,tags,language,format,synopsis,cover_url,call_number,replacement_cost,is_archived,created_at,updated_at').order('created_at', { ascending: false }),
      sb.from('copies').select('*').order('copy_code', { ascending: true }),
      sb.from('library_settings').select('*').eq('id', 1).single(),
      (sb as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown[]; error: { message: string } | null }> }).rpc('search_books', {
        p_query: filters?.query ?? '',
        p_genre: filters?.genre ?? 'all',
        p_availability: filters?.availability ?? 'all',
        p_language: filters?.language ?? 'all',
        p_format: filters?.format ?? 'all',
        p_year_min: filters?.yearMin ?? null,
        p_year_max: filters?.yearMax ?? null,
        p_include_archived: filters?.includeArchived ?? false,
        p_sort_by: filters?.sortBy ?? 'relevance',
        p_limit: 100,
        p_offset: 0,
      }),
      member ? sb.from('members').select('*').order('member_code', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('loans').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('reservations').select('*').order('requested_at', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('fines').select('*').order('assessed_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('reading_lists').select('*') : Promise.resolve({ data: [], error: null }),
      member ? sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      isAdmin ? sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200) : Promise.resolve({ data: [], error: null }),
    ]);

    if (booksRes.error) throw new Error(booksRes.error.message);
    if (copiesRes.error) throw new Error(copiesRes.error.message);
    if (settingsRes.error) throw new Error(settingsRes.error.message);

    const books = (booksRes.data ?? []) as Book[];
    const copies = (copiesRes.data ?? []) as Copy[];
    const copiesByBook = new Map<string, Copy[]>();
    for (const c of copies) {
      const list = copiesByBook.get(c.book_id) ?? [];
      list.push(c);
      copiesByBook.set(c.book_id, list);
    }

    const searchRows = (searchRes.data ?? []) as Array<{
      book: Book;
      total_copies: number;
      available_copies: number;
      checked_out_copies: number;
      reserved_copies: number;
      maintenance_or_lost_copies: number;
      next_available_date: string | null;
      waitlist_count: number;
      total_borrow_count: number;
    }>;

    const enrichedCatalog: EnrichedBook[] = searchRows.map((row) => ({
      book: row.book,
      copies: copiesByBook.get(row.book.id) ?? [],
      totalCopies: Number(row.total_copies),
      availableCopies: Number(row.available_copies),
      checkedOutCopies: Number(row.checked_out_copies),
      reservedCopies: Number(row.reserved_copies),
      maintenanceOrLostCopies: Number(row.maintenance_or_lost_copies),
      nextAvailableDate: row.next_available_date,
      waitlistCount: Number(row.waitlist_count),
      totalBorrowCount: Number(row.total_borrow_count),
    }));

    return {
      books,
      copies,
      library_settings: settingsRes.data as LibrarySettings,
      members: isStaff ? ((membersRes.data ?? []) as Member[]) : member ? [member] : [],
      loans: (loansRes.data ?? []) as Loan[],
      reservations: (reservationsRes.data ?? []) as Reservation[],
      fines: (finesRes.data ?? []) as Fine[],
      reading_lists: (readingRes.data ?? []) as ReadingListItem[],
      notifications: (notifRes.data ?? []) as PatronNotification[],
      audit_logs: (auditRes.data ?? []) as AuditLogEntry[],
      enrichedCatalog,
    };
  }

  async getKPIs(): Promise<LibraryKPIs> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string) => Promise<{ data: LibraryKPIs; error: { message: string } | null }>;
    }).rpc('get_library_kpis');
    if (error) throw new Error(error.message);
    return data;
  }

  async upsertBook(book: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<Book> {
    const sb = this.client();
    const { data, error } = await (sb.from('books') as unknown as {
      upsert: (v: unknown) => { select: () => { single: () => Promise<{ data: Book; error: { message: string } | null }> } };
    })
      .upsert(book)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async bulkImportBooks(books: Book[]): Promise<number> {
    const sb = this.client();
    const { data, error } = await (sb.from('books') as unknown as {
      upsert: (v: unknown, opts?: unknown) => { select: (cols: string) => Promise<{ data: unknown[]; error: { message: string } | null }> };
    })
      .upsert(books, { onConflict: 'isbn_13' })
      .select('id');
    if (error) throw new Error(error.message);
    return data?.length ?? books.length;
  }

  async upsertCopy(copy: Omit<Copy, 'id' | 'created_at'> & { id?: string }): Promise<Copy> {
    const sb = this.client();
    const { data, error } = await (sb.from('copies') as unknown as {
      upsert: (v: unknown) => { select: () => { single: () => Promise<{ data: Copy; error: { message: string } | null }> } };
    })
      .upsert(copy)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async deleteCopy(copyId: string): Promise<void> {
    const sb = this.client();
    const { error } = await sb.from('copies').delete().eq('id', copyId);
    if (error) throw new Error(error.message);
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (n: string, a: Record<string, unknown>) => Promise<{ data: T; error: { message: string } | null }>;
    }).rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  }

  async checkoutCopy(input: { copyId?: string; bookId?: string; memberId: string }): Promise<Loan> {
    return this.rpc<Loan>('checkout_copy', {
      p_copy_id: input.copyId ?? null,
      p_member_id: input.memberId,
      p_book_id: input.bookId ?? null,
    });
  }

  async returnCopy(copyId: string): Promise<{ loan: Loan; assignedHold: Reservation | null }> {
    const res = await this.rpc<{ loan: Loan; assigned_hold: Reservation | null }>('return_copy', {
      p_copy_id: copyId,
    });
    return { loan: res.loan, assignedHold: res.assigned_hold };
  }

  async renewLoan(loanId: string): Promise<Loan> {
    return this.rpc<Loan>('renew_loan', { p_loan_id: loanId });
  }

  async submitBorrowRequest(bookId: string, notes = ''): Promise<Loan> {
    return this.rpc<Loan>('submit_borrow_request', {
      p_book_id: bookId,
      p_notes: notes,
    });
  }

  async approveBorrowRequest(loanId: string, copyId?: string): Promise<Loan> {
    return this.rpc<Loan>('approve_borrow_request', {
      p_loan_id: loanId,
      p_copy_id: copyId ?? null,
    });
  }

  async rejectBorrowRequest(loanId: string, reason: string): Promise<Loan> {
    return this.rpc<Loan>('reject_borrow_request', {
      p_loan_id: loanId,
      p_reason: reason,
    });
  }

  async placeHold(bookId: string, memberId?: string): Promise<{ reservation: Reservation; queuePosition: number }> {
    const res = await this.rpc<{ reservation: Reservation; queue_position: number }>('place_hold', {
      p_book_id: bookId,
      p_member_id: memberId ?? null,
    });
    return { reservation: res.reservation, queuePosition: res.queue_position };
  }

  async cancelHold(reservationId: string): Promise<Reservation> {
    return this.rpc<Reservation>('cancel_hold', { p_reservation_id: reservationId });
  }

  async recordFinePayment(fineId: string, amount: number, notes: string): Promise<Fine> {
    return this.rpc<Fine>('record_fine_payment', {
      p_fine_id: fineId,
      p_payment_amount: amount,
      p_notes: notes,
    });
  }

  async waiveFine(fineId: string, notes: string): Promise<Fine> {
    return this.rpc<Fine>('waive_fine', {
      p_fine_id: fineId,
      p_notes: notes,
    });
  }

  async runOverdueScan(scanDate?: string): Promise<{ newlyOverdue: number; finesUpdated: number; expiredHolds: number }> {
    const res = await this.rpc<{ newly_overdue: number; fines_updated: number; expired_holds: number }>(
      'process_overdue_loans',
      scanDate ? { p_scan_date: scanDate } : {}
    );
    return {
      newlyOverdue: res.newly_overdue,
      finesUpdated: res.fines_updated,
      expiredHolds: res.expired_holds,
    };
  }

  async toggleReadingList(bookId: string): Promise<boolean> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required.');
    const { data: existing } = await sb
      .from('reading_lists')
      .select('id')
      .eq('member_id', member.id)
      .eq('book_id', bookId)
      .maybeSingle();

    if (existing) {
      await sb.from('reading_lists').delete().eq('id', (existing as { id: string }).id);
      return false;
    }
    const { error } = await (sb.from('reading_lists') as unknown as {
      insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert({ member_id: member.id, book_id: bookId });
    if (error) throw new Error(error.message);
    return true;
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    const sb = this.client();
    const { error } = await (sb.from('notifications') as unknown as {
      update: (v: unknown) => { eq: (col: string, val: string) => Promise<{ error: { message: string } | null }> };
    })
      .update({ is_read: true })
      .eq('id', notificationId);
    if (error) throw new Error(error.message);
  }

  async updateOwnProfile(updates: { full_name: string; phone: string; notify_email: boolean }): Promise<Member> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required.');
    const { data, error } = await (sb.from('members') as unknown as {
      update: (v: unknown) => { eq: (c: string, val: string) => { select: () => { single: () => Promise<{ data: Member; error: { message: string } | null }> } } };
    })
      .update(updates)
      .eq('id', member.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async updateMemberAdmin(
    memberId: string,
    updates: Partial<Pick<Member, 'full_name' | 'phone' | 'github_username' | 'role' | 'status' | 'max_loans_override' | 'notify_email'>>
  ): Promise<Member> {
    const sb = this.client();
    const { data, error } = await (sb.from('members') as unknown as {
      update: (v: unknown) => { eq: (c: string, val: string) => { select: () => { single: () => Promise<{ data: Member; error: { message: string } | null }> } } };
    })
      .update(updates)
      .eq('id', memberId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async updateSettings(settings: Partial<LibrarySettings>): Promise<LibrarySettings> {
    const sb = this.client();
    const { data, error } = await (sb.from('library_settings') as unknown as {
      update: (v: unknown) => { eq: (c: string, val: number) => { select: () => { single: () => Promise<{ data: LibrarySettings; error: { message: string } | null }> } } };
    })
      .update(settings)
      .eq('id', 1)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }
}
