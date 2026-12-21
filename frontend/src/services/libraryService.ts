import type {
  AccessibilityRemediationRecord,
  AcquisitionClaim,
  AiProvenanceTelemetry,
  AlternativeFormatRequest,
  AnonymousCirculationStat,
  ArticleRequest,
  AuditLogEntry,
  AuthorityTerm,
  ArchivalEadNode,
  Book,
  BookCartItem,
  BookDonation,
  BookRelation,
  BookRelationType,
  BookReview,
  BookSuggestion,
  BulkEditProfile,
  CdlLoan,
  ChallengeEntry,
  CirculationOverride,
  ClubDiscussion,
  CoarNotification,
  CollectionCommunity,
  ConditionSeverity,
  ConservationTreatment,
  Copy,
  CopyCondition,
  CopyConditionEventType,
  CopyConditionLog,
  CounterUsageReport,
  Course,
  CourseReserveItem,
  CreditRoleEntry,
  DiyMemoryLabBooking,
  DonationStatus,
  EbaSelectionAllocation,
  EquipmentBundle,
  EquipmentItem,
  EquipmentLoan,
  EquipmentMaintenanceLog,
  EquipmentWaiver,
  ErmLicense,
  EventRsvp,
  EventRsvpCount,
  ExhibitItem,
  Fine,
  FiscalBudget,
  FulfillmentMode,
  HomeboundDelivery,
  IllRequest,
  IllStatus,
  ItemRecall,
  KbartHolding,
  LibrarianAppointment,
  LibraryDatabase,
  LibraryEvent,
  LibraryEventType,
  LibraryExhibit,
  LibraryHoliday,
  LibrarySettings,
  LinkRotAudit,
  Loan,
  MakerspaceJob,
  MarcStagingBatch,
  Member,
  MemberRole,
  NoticeTemplate,
  OralHistory,
  PatronBookNote,
  PatronConsentRecord,
  PatronIncident,
  PatronNotification,
  PosShift,
  PremisEvent,
  PreservationObject,
  PreservationTrain,
  ProxyAuthorization,
  PurchaseOrder,
  ReadingChallenge,
  ReadingListItem,
  ReadingLog,
  ReadingRoomCall,
  ReadingShelf,
  ReferenceTicket,
  RepositoryAccessRequest,
  RepositoryDocType,
  RepositoryItem,
  RepositorySupplement,
  Reservation,
  SavedSearchAlert,
  SerialFrequency,
  SerialIssue,
  SerialRoutingList,
  SerialSubscription,
  ShiftHandover,
  SpaceBooking,
  SpaceSlotAvailability,
  StocktakeAudit,
  StudySlot,
  StudySpace,
  SubjectGuide,
  SuggestionStatus,
  SuggestionUpvote,
  Vendor,
  CirculationEmailReceipt,
  CollectionConspectusEntry,
  PrismaScreeningRecord,
  RiskRegisterEntry,
  WebAnnotation,
  WebArchiveQaEntry,
  WebAuthnCredential,
} from '../schemas/index.ts';
import type { BulkBookImportItem } from './bulkTransfer.ts';
import {
  CatalogSearchEngine,
  advancePreservationTrainStage,
  appendAudit,
  approveBorrowRequest,
  buildCirculationReceiptText,
  cancelHold,
  checkoutCopy,
  computeLibraryKPIs,
  computePseudonymizedLoanHash,
  computeRecalledDueDate,
  evaluateEcardSelfRenewalEligibility,
  evaluateLostReplacementBilling,
  fuseReciprocalRank,
  generateUuid,
  placeHold,
  rankCatalogSemantically,
  recordFinePayment,
  rejectBorrowRequest,
  renewLoan,
  resolveBatchGroupHoldCompletion,
  returnCopy,
  runDailyOverdueScan,
  selectBestAvailableGroupBookId,
  simulateFiscalYearRollover,
  submitBorrowRequest,
  summarizePosShift,
  triageReferenceQuestion,
  validateOverrideReasonCode,
  waiveFine,
  type CatalogFilterState,
  type EnrichedBook,
  type LibraryKPIs,
} from '../domain/index.ts';
import { getMemberUnpaidFineTotal } from '../domain/eligibility.ts';
import { addDays, todayISODate } from '../domain/dateUtils.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from './demoSeed.ts';
import { getSupabaseClient } from './supabaseClient.ts';

export type ConnectionMode = 'supabase' | 'demo';

export interface AuthContextState {
  mode: ConnectionMode;
  member: Member | null;
}

export interface InitialCopiesSpec {
  count: number;
  shelfLocation: string;
  branch?: string;
  condition: CopyCondition;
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
  book_reviews: BookReview[];
  book_suggestions: BookSuggestion[];
  suggestion_upvotes: SuggestionUpvote[];
  study_spaces: StudySpace[];
  space_bookings: SpaceBooking[];
  space_slot_availability: SpaceSlotAvailability[];
  library_events: LibraryEvent[];
  event_rsvps: EventRsvp[];
  event_rsvp_counts: EventRsvpCount[];
  club_discussions: ClubDiscussion[];
  book_donations: BookDonation[];
  patron_book_notes: PatronBookNote[];
  stocktake_audits: StocktakeAudit[];
  copy_condition_logs: CopyConditionLog[];
  authority_terms?: AuthorityTerm[];
  book_relations?: BookRelation[];
  library_exhibits?: LibraryExhibit[];
  exhibit_items?: ExhibitItem[];
  reading_challenges?: ReadingChallenge[];
  challenge_entries?: ChallengeEntry[];
  cdl_loans?: CdlLoan[];
  anonymous_circulation_stats?: AnonymousCirculationStat[];
  equipment_items?: EquipmentItem[];
  equipment_loans?: EquipmentLoan[];
  courses?: Course[];
  course_reserve_items?: CourseReserveItem[];
  vendors?: Vendor[];
  fiscal_budgets?: FiscalBudget[];
  purchase_orders?: PurchaseOrder[];
  serial_subscriptions?: SerialSubscription[];
  serial_issues?: SerialIssue[];
  repository_items?: RepositoryItem[];
  ill_requests?: IllRequest[];
  web_annotations?: WebAnnotation[];
  oral_histories?: OralHistory[];
  archival_ead_nodes?: ArchivalEadNode[];
  reading_logs?: ReadingLog[];
  equipment_waivers?: EquipmentWaiver[];
  homebound_deliveries?: HomeboundDelivery[];
  marc_staging_batches?: MarcStagingBatch[];
  erm_licenses?: ErmLicense[];
  kbart_holdings?: KbartHolding[];
  counter_usage_reports?: CounterUsageReport[];
  preservation_objects?: PreservationObject[];
  premis_events?: PremisEvent[];
  makerspace_jobs?: MakerspaceJob[];
  webauthn_credentials?: WebAuthnCredential[];
  subject_guides?: SubjectGuide[];
  coar_notifications?: CoarNotification[];
  reference_tickets?: ReferenceTicket[];
  saved_searches?: SavedSearchAlert[];
  web_archive_qa?: WebArchiveQaEntry[];
  library_holidays?: LibraryHoliday[];
  equipment_maintenance_logs?: EquipmentMaintenanceLog[];
  librarian_appointments?: LibrarianAppointment[];
  notice_templates?: NoticeTemplate[];
  acquisition_claims?: AcquisitionClaim[];
  repository_access_requests?: RepositoryAccessRequest[];
  ai_provenance_telemetry?: AiProvenanceTelemetry[];
  item_recalls?: ItemRecall[];
  reading_room_calls?: ReadingRoomCall[];
  circulation_overrides?: CirculationOverride[];
  patron_consent_records?: PatronConsentRecord[];
  proxy_authorizations?: ProxyAuthorization[];
  article_requests?: ArticleRequest[];
  pos_shifts?: PosShift[];
  conservation_treatments?: ConservationTreatment[];
  link_rot_audits?: LinkRotAudit[];
  patron_incidents?: PatronIncident[];
  shift_handovers?: ShiftHandover[];
  diy_memory_lab_bookings?: DiyMemoryLabBooking[];
  serial_routing_lists?: SerialRoutingList[];
  alternative_format_requests?: AlternativeFormatRequest[];
  bulk_edit_profiles?: BulkEditProfile[];
  preservation_trains?: PreservationTrain[];
  equipment_bundles?: EquipmentBundle[];
  prisma_screening_records?: PrismaScreeningRecord[];
  collection_conspectus?: CollectionConspectusEntry[];
  risk_register_entries?: RiskRegisterEntry[];
  circulation_email_receipts?: CirculationEmailReceipt[];
  accessibility_remediation_records?: AccessibilityRemediationRecord[];
  book_cart_items?: BookCartItem[];
  collection_communities?: CollectionCommunity[];
  eba_selection_allocations?: EbaSelectionAllocation[];
  notifications: PatronNotification[];
  audit_logs: AuditLogEntry[];
  // Anonymized public catalog view computed by search_books() RPC or local engine
  enrichedCatalog: EnrichedBook[];
  totalCatalogMatches?: number;
}

function buildCopyPayloads(
  book: Pick<Book, 'id' | 'isbn_13' | 'call_number'>,
  spec: InitialCopiesSpec,
  existingCopyTotal: number,
  existingBookCopies: number
): Array<Omit<Copy, 'id' | 'created_at'>> {
  const count = Math.max(0, Math.min(50, Math.floor(spec.count)));
  const today = new Date().toISOString().slice(0, 10);
  const barcodePrefix =
    book.isbn_13 ||
    book.call_number.replace(/[^A-Za-z0-9]/g, '').slice(0, 10) ||
    book.id.slice(0, 8).toUpperCase();

  return Array.from({ length: count }, (_, idx) => {
    const num = existingCopyTotal + 1001 + idx;
    const seq = String(existingBookCopies + idx + 1).padStart(2, '0');
    return {
      copy_code: `COPY-${num}`,
      book_id: book.id,
      barcode: `${barcodePrefix}-${seq}`,
      shelf_location: spec.shelfLocation.trim() || 'Floor 1 · General · A1',
      branch: spec.branch?.trim() || 'Main Granthalaya',
      condition: spec.condition,
      status: 'Available' as const,
      acquired_at: today,
      notes: '',
    };
  });
}

interface SearchBookRpcRow {
  book: Book;
  total_copies: number;
  available_copies: number;
  checked_out_copies: number;
  reserved_copies: number;
  maintenance_or_lost_copies: number;
  next_available_date: string | null;
  waitlist_count: number;
  total_borrow_count: number;
  total_matches?: number;
}

function buildCatalogLookupMaps(
  copies: Copy[],
  reviews: Array<{ book_id: string; rating: number }>
) {
  const copiesByBook = new Map<string, Copy[]>();
  for (const c of copies) {
    const list = copiesByBook.get(c.book_id) ?? [];
    list.push(c);
    copiesByBook.set(c.book_id, list);
  }
  const reviewStats = new Map<string, { sum: number; count: number }>();
  for (const r of reviews) {
    const cur = reviewStats.get(r.book_id) ?? { sum: 0, count: 0 };
    cur.sum += r.rating;
    cur.count += 1;
    reviewStats.set(r.book_id, cur);
  }
  return { copiesByBook, reviewStats };
}

function mapSearchRowsToEnriched(
  rows: SearchBookRpcRow[],
  copiesByBook: Map<string, Copy[]>,
  reviewStats: Map<string, { sum: number; count: number }>
): EnrichedBook[] {
  return rows.map((row) => {
    const stats = reviewStats.get(row.book.id);
    return {
      book: {
        ...row.book,
        digital_url: row.book.digital_url ?? '',
        concept_tags: row.book.concept_tags ?? [],
      },
      copies: copiesByBook.get(row.book.id) ?? [],
      totalCopies: Number(row.total_copies),
      availableCopies: Number(row.available_copies),
      checkedOutCopies: Number(row.checked_out_copies),
      reservedCopies: Number(row.reserved_copies),
      maintenanceOrLostCopies: Number(row.maintenance_or_lost_copies),
      nextAvailableDate: row.next_available_date,
      waitlistCount: Number(row.waitlist_count),
      totalBorrowCount: Number(row.total_borrow_count),
      averageRating:
        stats && stats.count > 0 ? Math.round((stats.sum / stats.count) * 10) / 10 : null,
      reviewCount: stats?.count ?? 0,
    };
  });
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
  requestPasswordReset(email: string): Promise<void>;
  updateAccountPassword(newPassword: string): Promise<void>;
  signInWithGitHubOAuth(): Promise<void>;
  signOut(): Promise<void>;
  switchDemoRole?(memberId: string | null): void;
  resetDemoData?(): void;

  loadSnapshot(filters?: CatalogFilterState): Promise<LibrarySnapshot>;
  getKPIs(): Promise<LibraryKPIs>;

  // Catalog & Inventory CRUD
  upsertBook(book: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<Book>;
  upsertBookWithCopies(
    book: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string },
    initialCopies?: InitialCopiesSpec
  ): Promise<{ book: Book; copiesCreated: number }>;
  bulkImportBooks(entries: Array<Book | BulkBookImportItem>): Promise<number>;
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

  // Patron Profile, Reading Shelves, Reviews, Suggestions & Notifications
  toggleReadingList(bookId: string): Promise<boolean>;
  setReadingListShelf(bookId: string, shelf: ReadingShelf | null): Promise<ReadingShelf | null>;
  saveBookReview(
    bookId: string,
    rating: number,
    reviewText: string,
    extras?: { moodTags?: string[]; pace?: 'Slow' | 'Medium' | 'Fast' | null; contentWarning?: string }
  ): Promise<BookReview>;
  deleteBookReview(reviewId: string): Promise<void>;
  submitBookSuggestion(input: { isbn: string; title: string; authors: string; notes: string }): Promise<BookSuggestion>;
  toggleSuggestionUpvote(suggestionId: string): Promise<boolean>;
  updateSuggestionStatus(
    suggestionId: string,
    status: SuggestionStatus,
    staffNotes: string,
    addedBookId?: string | null
  ): Promise<BookSuggestion>;
  markNotificationRead(notificationId: string): Promise<void>;
  updateOwnProfile(updates: {
    full_name: string;
    phone: string;
    notify_email: boolean;
    reading_goal_yearly?: number;
    auto_purge_loan_history?: boolean;
    public_profile_enabled?: boolean;
  }): Promise<Member>;

  // Member Management & Admin Settings
  updateMemberAdmin(
    memberId: string,
    updates: Partial<Pick<Member, 'full_name' | 'phone' | 'github_username' | 'role' | 'status' | 'max_loans_override' | 'notify_email'>>
  ): Promise<Member>;
  updateSettings(settings: Partial<LibrarySettings>): Promise<LibrarySettings>;

  // Paginated Catalog & Semantic Search (#5, #9)
  searchCatalogPage(filters: CatalogFilterState): Promise<{
    items: EnrichedBook[];
    totalMatches: number;
    durationMs: number;
    serverBacked: boolean;
  }>;

  // Reading Rooms & Study Pods (#1)
  loadSpaceAvailability(bookingDate: string): Promise<SpaceSlotAvailability[]>;
  bookStudySpace(input: {
    spaceId: string;
    bookingDate: string;
    slot: StudySlot;
    purpose: string;
  }): Promise<SpaceBooking>;
  cancelStudyBooking(bookingId: string): Promise<void>;
  checkInStudySpace(spaceCode: string, bookingId?: string): Promise<SpaceBooking>;

  // Book Clubs & Library Events (#2)
  createLibraryEvent(input: {
    title: string;
    club_name: string;
    event_type: LibraryEventType;
    description: string;
    location: string;
    starts_at: string;
    duration_minutes: number;
    capacity: number;
    featured_book_id: string | null;
  }): Promise<LibraryEvent>;
  rsvpLibraryEvent(eventId: string, cancel?: boolean): Promise<EventRsvp>;
  postClubDiscussion(eventId: string, message: string): Promise<ClubDiscussion>;

  // Patron Donations (#3)
  submitBookDonation(input: {
    isbn: string;
    title: string;
    authors: string;
    copy_condition: 'New' | 'Good' | 'Fair';
    condition_notes: string;
    dropoff_date: string | null;
  }): Promise<BookDonation>;
  updateBookDonationStatus(
    donationId: string,
    status: DonationStatus,
    staffNotes: string,
    catalogedBookId?: string | null
  ): Promise<BookDonation>;

  // Digital Reader Progress & Private Quotes/Notes (#4)
  savePatronBookNote(input: {
    bookId: string;
    currentPage: number;
    totalPages: number;
    quotesNotes: string;
    bookmarks?: number[];
  }): Promise<PatronBookNote>;

  // Mobile Stocktake Audits (#8)
  saveStocktakeAudit(input: {
    wingFilter: string;
    totalExpected: number;
    scannedBarcodes: string[];
    missingBarcodes: string[];
    misplacedBarcodes: string[];
    notes: string;
  }): Promise<StocktakeAudit>;

  // Recurring Spaces, Maintenance, Copy Condition Claims & Patron UPI UTR (010)
  bookStudySpaceSeries(input: {
    spaceId: string;
    startDate: string;
    weeks: number;
    slot: StudySlot;
    purpose: string;
  }): Promise<SpaceBooking[]>;
  blockStudySpaceMaintenance(input: {
    spaceId: string;
    bookingDate: string;
    slot: StudySlot;
    reason: string;
  }): Promise<SpaceBooking>;
  recordCopyDamageClaim(input: {
    copyId: string;
    loanId?: string | null;
    eventType: CopyConditionEventType;
    condition: CopyCondition;
    severity: ConditionSeverity;
    damageFee: number;
    photoUrl: string;
    notes: string;
  }): Promise<CopyConditionLog>;
  submitFineUpiReference(fineId: string, upiReference: string): Promise<Fine>;

  // Phase 1-3 Features (0011 + 0012): CDL, Challenges, Exhibits, KG, Privacy, Kiosk, Equipment, Academic, Acquisitions, Serials, ILL
  acquireCdlSeat(bookId: string): Promise<CdlLoan>;
  releaseCdlSeat(bookId: string): Promise<void>;
  toggleChallengeEntry(challengeId: string, promptId: string, bookId?: string | null): Promise<ChallengeEntry | null>;
  createLibraryExhibit(input: {
    slug: string;
    title: string;
    subtitle: string;
    description: string;
    accentColor: string;
    bookIds: string[];
  }): Promise<LibraryExhibit>;
  saveBookRelation(input: {
    sourceBookId: string;
    targetBookId: string;
    relationType: BookRelationType;
    notes: string;
  }): Promise<BookRelation>;
  saveAuthorityTerm(input: {
    termType: 'Author' | 'Subject' | 'Title';
    variantTerm: string;
    authorizedTerm: string;
    seeAlso: string[];
  }): Promise<AuthorityTerm>;
  releaseStaleSpaceBookings(): Promise<number>;
  kioskCheckout(memberCode: string, copyBarcode: string): Promise<Loan>;
  checkoutEquipment(equipmentId: string, memberId?: string): Promise<EquipmentLoan>;
  returnEquipment(equipmentId: string): Promise<EquipmentLoan>;
  createCourseWithReserve(input: {
    courseCode: string;
    courseTitle: string;
    department: string;
    instructorName: string;
    term: string;
    bookId: string;
    loanWindowHours: number;
    priority: 'Required' | 'Recommended';
    notes: string;
  }): Promise<Course>;
  createPurchaseOrder(input: {
    vendorId: string;
    budgetId: string;
    title: string;
    quantity: number;
    unitPrice: number;
  }): Promise<PurchaseOrder>;
  receivePurchaseOrder(poId: string): Promise<PurchaseOrder>;
  createSerialSubscription(input: {
    issn: string;
    title: string;
    vendorId?: string | null;
    frequency: SerialFrequency;
    branch: string;
    volume: number;
    issueNumber: number;
  }): Promise<SerialSubscription>;
  receiveSerialIssue(issueId: string): Promise<SerialIssue>;
  submitRepositoryItem(input: {
    title: string;
    itemType: RepositoryDocType;
    authors: string[];
    orcidIds?: string[];
    department: string;
    publicationYear: number;
    abstract: string;
    doi?: string;
    license: string;
    fileUrl: string;
    rorId?: string;
    rorName?: string;
    creditRoles?: CreditRoleEntry[];
    supplements?: RepositorySupplement[];
    funderName?: string;
    grantNumber?: string;
    openAlexWorkId?: string;
  }): Promise<RepositoryItem>;
  reviewRepositoryItem(itemId: string, status: 'Published' | 'Rejected'): Promise<RepositoryItem>;
  submitIllRequest(input: {
    partnerLibrary: string;
    direction: 'IntraBranchTransit' | 'ExternalILL';
    title: string;
    author: string;
    isbnOrIssn: string;
    notes?: string;
  }): Promise<IllRequest>;
  updateIllStatus(
    illId: string,
    status: IllStatus,
    staffNotes?: string
  ): Promise<IllRequest>;
  saveWebAnnotation(input: {
    bookId: string;
    motivation: WebAnnotation['motivation'];
    selector: WebAnnotation['target_selector'];
    bodyValue: string;
    visibility: 'Private' | 'Public';
  }): Promise<WebAnnotation>;
  logReadingSession(input: {
    bookId?: string | null;
    minutesRead: number;
    pagesRead: number;
    notes?: string;
  }): Promise<ReadingLog>;
  signEquipmentWaiver(
    equipmentId: string,
    signerName: string,
    signatureDataUrl: string
  ): Promise<EquipmentWaiver>;
  returnCopyWithBranch(
    copyId: string,
    returnBranch: string
  ): Promise<{ loan: Loan; assignedHold: Reservation | null; copy: Copy }>;
  recordPdaPreview(bookId: string): Promise<{
    pdaPreviewCount: number;
    pdaThreshold: number;
    autoPoTriggered: boolean;
  }>;
  submitMakerspaceJob(input: {
    equipmentId: string;
    jobTitle: string;
    estimatedMinutes: number;
    materialGrams: number;
  }): Promise<MakerspaceJob>;
  updateMakerspaceJobStatus(
    jobId: string,
    status: MakerspaceJob['status']
  ): Promise<MakerspaceJob>;
  requestHomeboundDelivery(input: {
    copyId?: string | null;
    bookTitle: string;
    routeName?: string;
    notes?: string;
  }): Promise<HomeboundDelivery>;
  updateHomeboundStatus(
    deliveryId: string,
    status: HomeboundDelivery['status']
  ): Promise<HomeboundDelivery>;
  linkHouseholdMember(
    dependentMemberCode: string,
    role?: 'Adult' | 'Youth' | 'Minor'
  ): Promise<Member>;
  verifyMarrakeshMember(memberId: string, docNote: string): Promise<Member>;
  stageMarcRecords(
    sourceFilename: string,
    rawFormat: 'ISO2709' | 'MARCXML',
    records: Array<Record<string, unknown>>
  ): Promise<MarcStagingBatch>;
  saveErmLicense(input: {
    packageName: string;
    vendorName: string;
    startDate: string;
    endDate: string;
    annualCost: number;
    illElectronicPermitted: boolean;
    perpetualAccess: boolean;
    termsSummary: string;
  }): Promise<ErmLicense>;
  importKbartHoldings(
    licenseId: string | null,
    rows: Array<{
      publication_title: string;
      print_identifier: string;
      online_identifier: string;
      date_first_issue_online: string;
      coverage_depth: string;
      embargo_info: string;
      access_type: 'Controlled' | 'OA_Gold' | 'Free_To_Read';
      ill_electronic_permitted: boolean;
    }>
  ): Promise<number>;
  runPremisFixityAudit(): Promise<{ checkedObjects: number }>;
  saveOralHistory(input: {
    title: string;
    interviewee: string;
    interviewer: string;
    mediaUrl: string;
    vttTranscript: string;
    entities: string[];
  }): Promise<OralHistory>;
  saveArchivalEadNode(input: {
    collectionCode: string;
    parentId?: string | null;
    level: ArchivalEadNode['level'];
    unitTitle: string;
    unitDate: string;
    extent: string;
    scopeNote: string;
  }): Promise<ArchivalEadNode>;
  registerWebAuthnCredential(
    credentialId: string,
    rpId: string,
    deviceLabel: string
  ): Promise<WebAuthnCredential>;
  toggleHoldFreeze(
    reservationId: string,
    freeze: boolean,
    frozenUntil?: string | null
  ): Promise<Reservation>;
  createReferenceTicket(input: {
    subject: string;
    question: string;
    memberName?: string;
  }): Promise<ReferenceTicket>;
  replyReferenceTicket(
    ticketId: string,
    staffReply: string,
    status?: ReferenceTicket['status']
  ): Promise<ReferenceTicket>;
  saveSubjectGuide(input: {
    title: string;
    subjectArea: string;
    summary: string;
    featuredBookIds: string[];
    externalLinks: Array<{ label: string; url: string }>;
  }): Promise<SubjectGuide>;
  dispatchCoarNotifyOffer(input: {
    repositoryItemId: string;
    targetInbox: string;
    pattern?: string;
    payload: Record<string, unknown>;
  }): Promise<CoarNotification>;
  saveSavedSearchAlert(input: {
    label: string;
    queryText: string;
    filtersJson: Record<string, unknown>;
    frequency?: 'Daily' | 'Weekly';
  }): Promise<SavedSearchAlert>;
  deleteSavedSearchAlert(id: string): Promise<void>;
  saveWebArchiveQa(input: {
    title: string;
    sourceUrl: string;
    mementoUrl: string;
    waczChecksum?: string;
    qaGrade: WebArchiveQaEntry['qa_grade'];
    linkHealth: WebArchiveQaEntry['link_health'];
    qaNotes: string;
  }): Promise<WebArchiveQaEntry>;
  rolloverCourseReserve(
    courseId: string,
    newTerm: string,
    archiveSource?: boolean
  ): Promise<Course>;
  incrementRepoMetric(repositoryItemId: string, metric: 'views' | 'downloads'): Promise<void>;
  batchUpdateMemberStatus(memberIds: string[], status: Member['status']): Promise<number>;
  saveLibraryHoliday(input: {
    holidayDate: string;
    title: string;
    branch?: string;
    isRecurringYearly?: boolean;
    closedWeekday?: number | null;
  }): Promise<LibraryHoliday>;
  deleteLibraryHoliday(id: string): Promise<void>;
  batchUpdateCopies(
    copyIds: string[],
    patch: {
      branch?: string;
      shelfLocation?: string;
      status?: Copy['status'];
      isFloating?: boolean;
    }
  ): Promise<number>;
  logEquipmentMaintenance(input: {
    equipmentId: string;
    actionType: EquipmentMaintenanceLog['action_type'];
    notes: string;
    nextDueDate?: string | null;
  }): Promise<EquipmentMaintenanceLog>;
  bookLibrarianAppointment(input: {
    librarianName: string;
    topic: string;
    appointmentDate: string;
    slotTime: string;
    notes?: string;
  }): Promise<LibrarianAppointment>;
  updateAppointmentStatus(
    id: string,
    status: LibrarianAppointment['status']
  ): Promise<LibrarianAppointment>;
  saveNoticeTemplate(input: {
    templateKey: string;
    subjectTemplate: string;
    bodyTemplate: string;
    channel?: NoticeTemplate['channel'];
    isActive?: boolean;
  }): Promise<NoticeTemplate>;
  createAcquisitionClaim(input: {
    targetType: AcquisitionClaim['target_type'];
    targetId: string;
    vendorId?: string | null;
    claimNumber: string;
    edifactMessage: string;
  }): Promise<AcquisitionClaim>;
  requestEmbargoedRepositoryAccess(input: {
    repositoryItemId: string;
    requesterName: string;
    requesterEmail: string;
    justification: string;
  }): Promise<RepositoryAccessRequest>;
  reviewRepositoryAccessRequest(
    id: string,
    status: RepositoryAccessRequest['status'],
    reviewerNotes: string,
    expiresAt?: string | null
  ): Promise<RepositoryAccessRequest>;
  logAiProvenanceEvent(input: {
    eventType: AiProvenanceTelemetry['event_type'];
    bookId?: string | null;
    repositoryItemId?: string | null;
    queryTopic: string;
    verificationGrade?: string;
  }): Promise<void>;
  stageReservationFulfillment(
    reservationId: string,
    mode: FulfillmentMode,
    lockerCode?: string,
    curbsideBay?: string
  ): Promise<Reservation>;
  markCurbsideArrived(reservationId: string, bay?: string): Promise<Reservation>;
  issueItemRecall(loanId: string, reason: string): Promise<ItemRecall>;
  createReadingRoomCall(input: {
    bookId?: string | null;
    archivalNodeId?: string | null;
    callNumber: string;
    purpose: string;
    scheduledDate: string;
  }): Promise<ReadingRoomCall>;
  updateReadingRoomCallStatus(
    id: string,
    status: ReadingRoomCall['status'],
    tableAssignment?: string
  ): Promise<ReadingRoomCall>;
  recordCirculationOverride(input: {
    memberId?: string | null;
    bookId?: string | null;
    copyId?: string | null;
    overrideCode: CirculationOverride['override_code'];
    reason: string;
  }): Promise<CirculationOverride>;
  publishRepositoryVersion(input: {
    parentItemId: string;
    newTitle?: string;
    abstract: string;
    versionNotes: string;
    doi?: string;
  }): Promise<RepositoryItem>;
  updateRepositoryRetractionStatus(
    id: string,
    status: NonNullable<RepositoryItem['retraction_status']>,
    noticeUrl: string
  ): Promise<RepositoryItem>;
  savePatronConsent(
    purpose: PatronConsentRecord['purpose'],
    granted: boolean
  ): Promise<PatronConsentRecord>;
  executeDpdpErasure(): Promise<{ erasedLoans: number; erasedNotes: number }>;
  updateLoanClaimStatus(
    loanId: string,
    action: 'ClaimsReturned' | 'DeclaredLost' | 'AgedToLost' | 'FoundInLibrary' | 'PaidReplacement',
    replacementFee?: number
  ): Promise<Loan>;
  placeGroupHold(workGroupId: string, bookIds: string[]): Promise<{ reservation: Reservation; queuePosition: number }>;
  moveHoldTarget(reservationId: string, targetBookId: string, targetCopyId?: string | null): Promise<Reservation>;
  createProxyAuthorization(input: {
    proxyMemberId: string;
    proxyName: string;
    canCheckout: boolean;
    canPickupHolds: boolean;
    expiresAt: string;
  }): Promise<ProxyAuthorization>;
  revokeProxyAuthorization(id: string): Promise<ProxyAuthorization>;
  createArticleRequest(input: {
    bookId: string;
    chapterOrArticle: string;
    pageRange: string;
    purpose: string;
  }): Promise<ArticleRequest>;
  updateArticleRequestStatus(id: string, status: ArticleRequest['status'], scanUrl?: string): Promise<ArticleRequest>;
  openPosShift(input: { registerName: string; openingFloat: number; notes?: string }): Promise<PosShift>;
  closePosShift(id: string, actualCountedCash: number, notes?: string): Promise<PosShift>;
  executeFiscalYearRollover(
    targetYear: string,
    rolloverEncumbrances: boolean,
    carryOverPct: number,
    inflationPct?: number
  ): Promise<FiscalBudget[]>;
  softDeleteBook(bookId: string): Promise<Book>;
  restoreDeletedBook(bookId: string): Promise<Book>;
  recordConservationTreatment(input: {
    bookId?: string | null;
    copyId?: string | null;
    archivalNodeId?: string | null;
    treatmentType: ConservationTreatment['treatment_type'];
    vaultTempC: number;
    vaultRhPct: number;
    conditionBefore: string;
    conditionAfter: string;
    notes: string;
  }): Promise<ConservationTreatment>;
  tombstoneRepositoryItem(id: string, reason: string): Promise<RepositoryItem>;
  logLinkRotAudit(input: Omit<LinkRotAudit, 'id' | 'checked_at'>): Promise<LinkRotAudit>;
  issueVirtualLibraryCard(): Promise<Member>;
  updatePatronNoticePreferences(prefs: Record<string, unknown>): Promise<Member>;
  placeBatchHoldGroup(bookIds: string[]): Promise<Reservation[]>;
  fulfillBatchHoldWinner(reservationId: string): Promise<number>;
  pseudonymizeClosedLoans(): Promise<number>;
  recordPatronIncident(
    input: Omit<PatronIncident, 'id' | 'reported_by' | 'created_at'>
  ): Promise<PatronIncident>;
  resolvePatronIncident(id: string, status: PatronIncident['status']): Promise<PatronIncident>;
  saveShiftHandover(
    input: Omit<ShiftHandover, 'id' | 'staff_name' | 'created_at'>
  ): Promise<ShiftHandover>;
  bookMemoryLabStation(
    input: Omit<DiyMemoryLabBooking, 'id' | 'member_id' | 'member_name' | 'status' | 'created_at'>
  ): Promise<DiyMemoryLabBooking>;
  createSerialRoutingList(
    input: Omit<SerialRoutingList, 'id' | 'created_at'>
  ): Promise<SerialRoutingList>;
  advanceSerialRoutingHolder(id: string): Promise<SerialRoutingList>;
  requestAlternativeFormat(input: {
    bookId: string;
    requestedFormat: AlternativeFormatRequest['requested_format'];
  }): Promise<AlternativeFormatRequest>;
  saveBulkEditProfile(
    input: Omit<BulkEditProfile, 'id' | 'last_run_at' | 'created_at'>
  ): Promise<BulkEditProfile>;
  createPreservationTrain(input: {
    trainName: string;
    bookId?: string | null;
    notes: string;
  }): Promise<PreservationTrain>;
  advancePreservationTrain(id: string): Promise<PreservationTrain>;
  updateRepositoryReviewDecision(
    id: string,
    status: NonNullable<RepositoryItem['peer_review_status']>,
    reviewerName: string,
    reviewerNotes: string
  ): Promise<RepositoryItem>;
  trackEresourceOutboundClick(channel: string): Promise<void>;
  selfRenewEcard(): Promise<Member>;
  recordInHouseBookUse(bookId: string): Promise<number>;
  consumeAnalyticsDpBudget(epsilon: number): Promise<{
    dp_epsilon_consumed: number;
    dp_epsilon_budget_total: number;
  }>;
  setReservationPatronExpiry(reservationId: string, expiresAt: string | null): Promise<Reservation>;
  updateRepositoryStmAndEndorsement(
    id: string,
    input: {
      stmPeerReviewTags?: string[];
      unSdgTags?: string[];
      overlayEndorsements?: Array<{ journal: string; summary: string; endorsedAt: string }>;
    }
  ): Promise<RepositoryItem>;
  createPrismaCandidate(
    input: Omit<PrismaScreeningRecord, 'id' | 'screened_by' | 'created_at'>
  ): Promise<PrismaScreeningRecord>;
  updatePrismaStage(
    id: string,
    stage: PrismaScreeningRecord['stage'],
    exclusionReason?: string
  ): Promise<PrismaScreeningRecord>;
  saveConspectusEntry(
    input: Omit<CollectionConspectusEntry, 'id' | 'updated_at'>
  ): Promise<CollectionConspectusEntry>;
  saveRiskRegisterEntry(
    input: Omit<RiskRegisterEntry, 'id' | 'updated_at'>
  ): Promise<RiskRegisterEntry>;
  resolveRiskEntry(id: string, status: RiskRegisterEntry['status']): Promise<RiskRegisterEntry>;
  dispatchCirculationReceipt(input: {
    memberId: string;
    actionType: CirculationEmailReceipt['action_type'];
    bookTitle: string;
    dueDate: string | null;
  }): Promise<CirculationEmailReceipt>;
  addToBookCart(bookId: string, notes?: string): Promise<BookCartItem>;
  removeFromBookCart(bookId: string): Promise<void>;
  toggleHidePatronNamePreference(hide: boolean): Promise<Member>;
  updateRepositoryJavMetadata(
    id: string,
    input: {
      javStage?: RepositoryItem['jav_stage'];
      dataciteRrid?: string;
      dataciteCstr?: string;
      communitySlug?: string | null;
    }
  ): Promise<RepositoryItem>;
  joinCollectionCommunity(slug: string): Promise<CollectionCommunity>;
  saveArmRemediationRecord(
    input: Omit<AccessibilityRemediationRecord, 'id' | 'created_at'>
  ): Promise<AccessibilityRemediationRecord>;
  saveEbaAllocation(
    input: Omit<EbaSelectionAllocation, 'id' | 'updated_at'>
  ): Promise<EbaSelectionAllocation>;
  selectEbaPermanentTitle(id: string): Promise<EbaSelectionAllocation>;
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
          const parsed = JSON.parse(raw) as LibraryDatabase;
          const needsHydration =
            parsed.book_reviews === undefined ||
            parsed.book_suggestions === undefined ||
            parsed.suggestion_upvotes === undefined ||
            parsed.study_spaces === undefined ||
            parsed.library_events === undefined ||
            parsed.book_donations === undefined ||
            parsed.patron_book_notes === undefined ||
            parsed.stocktake_audits === undefined ||
            parsed.copy_condition_logs === undefined ||
            parsed.library_settings?.upi_id === undefined;
          const seed = needsHydration ? createInitialDemoDatabase() : null;
          const seedDigitalById = new Map(
            (seed?.books ?? []).map((b) => [b.id, b.digital_url])
          );
          return {
            ...parsed,
            book_reviews: parsed.book_reviews ?? seed?.book_reviews ?? [],
            book_suggestions: parsed.book_suggestions ?? seed?.book_suggestions ?? [],
            suggestion_upvotes: parsed.suggestion_upvotes ?? seed?.suggestion_upvotes ?? [],
            study_spaces: parsed.study_spaces ?? seed?.study_spaces ?? [],
            space_bookings: parsed.space_bookings ?? seed?.space_bookings ?? [],
            library_events: parsed.library_events ?? seed?.library_events ?? [],
            event_rsvps: parsed.event_rsvps ?? seed?.event_rsvps ?? [],
            club_discussions: parsed.club_discussions ?? seed?.club_discussions ?? [],
            book_donations: parsed.book_donations ?? seed?.book_donations ?? [],
            patron_book_notes: parsed.patron_book_notes ?? seed?.patron_book_notes ?? [],
            stocktake_audits: parsed.stocktake_audits ?? seed?.stocktake_audits ?? [],
            copy_condition_logs: parsed.copy_condition_logs ?? seed?.copy_condition_logs ?? [],
            books: (parsed.books ?? []).map((b) => ({
              ...b,
              digital_url: b.digital_url ?? seedDigitalById.get(b.id) ?? '',
            })),
            library_settings: {
              ...parsed.library_settings,
              upi_id: parsed.library_settings?.upi_id ?? seed?.library_settings.upi_id ?? '',
            },
          };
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
      reading_goal_yearly: 12,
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

  async requestPasswordReset(email: string): Promise<void> {
    const clean = email.trim().toLowerCase();
    const exists = this.db.members.some((m) => m.email.toLowerCase() === clean);
    if (!exists) {
      throw new Error(`No Demo Sandbox member found for ${clean}.`);
    }
  }

  async updateAccountPassword(newPassword: string): Promise<void> {
    if (newPassword.trim().length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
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

  async loadSnapshot(filters?: CatalogFilterState): Promise<LibrarySnapshot> {
    const actor = this.currentMemberSync();
    const isStaff = actor?.role === 'librarian' || actor?.role === 'admin';
    const isAdmin = actor?.role === 'admin';
    const engine = new CatalogSearchEngine(this.db);
    const today = todayISODate();
    const spaces = this.db.study_spaces ?? [];
    const bookings = this.db.space_bookings ?? [];
    const events = this.db.library_events ?? [];
    const rsvps = this.db.event_rsvps ?? [];
    const donations = this.db.book_donations ?? [];
    const notes = this.db.patron_book_notes ?? [];

    const spaceSlotAvailability: SpaceSlotAvailability[] = bookings
      .filter(
        (b) =>
          b.booking_date === today &&
          (b.status === 'Confirmed' || b.status === 'CheckedIn' || b.status === 'Maintenance')
      )
      .map((b) => ({ space_id: b.space_id, slot: b.slot, status: b.status }));

    const eventRsvpCounts: EventRsvpCount[] = events.map((ev) => ({
      event_id: ev.id,
      going_count: rsvps.filter((r) => r.event_id === ev.id && r.status === 'Going').length,
      waitlist_count: rsvps.filter((r) => r.event_id === ev.id && r.status === 'Waitlist').length,
    }));

    const searchResult = filters ? engine.search(filters) : null;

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
      book_reviews: this.db.book_reviews ?? [],
      book_suggestions: actor ? (this.db.book_suggestions ?? []) : [],
      suggestion_upvotes: actor ? (this.db.suggestion_upvotes ?? []) : [],
      study_spaces: spaces,
      space_bookings: isStaff
        ? bookings
        : actor
          ? bookings.filter((b) => b.member_id === actor.id)
          : [],
      space_slot_availability: spaceSlotAvailability,
      library_events: events,
      event_rsvps: isStaff
        ? rsvps
        : actor
          ? rsvps.filter((r) => r.member_id === actor.id)
          : [],
      event_rsvp_counts: eventRsvpCounts,
      club_discussions: this.db.club_discussions ?? [],
      book_donations: isStaff
        ? donations
        : actor
          ? donations.filter((d) => d.donor_id === actor.id)
          : [],
      patron_book_notes: actor ? notes.filter((n) => n.member_id === actor.id) : [],
      stocktake_audits: isStaff ? (this.db.stocktake_audits ?? []) : [],
      copy_condition_logs: isStaff
        ? (this.db.copy_condition_logs ?? [])
        : actor
          ? (this.db.copy_condition_logs ?? []).filter((log) =>
              this.db.loans.some((l) => l.id === log.loan_id && l.member_id === actor.id)
            )
          : [],
      notifications: isStaff
        ? this.db.notifications
        : actor
          ? this.db.notifications.filter((n) => n.member_id === actor.id)
          : [],
      authority_terms: this.db.authority_terms ?? [],
      book_relations: this.db.book_relations ?? [],
      library_exhibits: isStaff
        ? (this.db.library_exhibits ?? [])
        : (this.db.library_exhibits ?? []).filter((e) => e.is_published),
      exhibit_items: this.db.exhibit_items ?? [],
      reading_challenges: this.db.reading_challenges ?? [],
      challenge_entries: isStaff
        ? (this.db.challenge_entries ?? [])
        : actor
          ? (this.db.challenge_entries ?? []).filter((ce) => ce.member_id === actor.id)
          : [],
      cdl_loans: isStaff
        ? (this.db.cdl_loans ?? [])
        : actor
          ? (this.db.cdl_loans ?? []).filter((c) => c.member_id === actor.id)
          : [],
      anonymous_circulation_stats: this.db.anonymous_circulation_stats ?? [],
      equipment_items: this.db.equipment_items ?? [],
      equipment_loans: isStaff
        ? (this.db.equipment_loans ?? [])
        : actor
          ? (this.db.equipment_loans ?? []).filter((el) => el.member_id === actor.id)
          : [],
      courses: this.db.courses ?? [],
      course_reserve_items: this.db.course_reserve_items ?? [],
      vendors: isStaff ? (this.db.vendors ?? []) : [],
      fiscal_budgets: isStaff ? (this.db.fiscal_budgets ?? []) : [],
      purchase_orders: isStaff ? (this.db.purchase_orders ?? []) : [],
      serial_subscriptions: this.db.serial_subscriptions ?? [],
      serial_issues: this.db.serial_issues ?? [],
      repository_items: isStaff
        ? (this.db.repository_items ?? [])
        : (this.db.repository_items ?? []).filter(
            (r) => r.status === 'Published' || (actor && r.submitted_by === actor.id)
          ),
      ill_requests: isStaff
        ? (this.db.ill_requests ?? [])
        : actor
          ? (this.db.ill_requests ?? []).filter((i) => i.member_id === actor.id)
          : [],
      web_annotations: isStaff
        ? (this.db.web_annotations ?? [])
        : (this.db.web_annotations ?? []).filter(
            (w) => w.visibility === 'Public' || (actor && w.member_id === actor.id)
          ),
      oral_histories: isStaff
        ? (this.db.oral_histories ?? [])
        : (this.db.oral_histories ?? []).filter((o) => o.is_published),
      archival_ead_nodes: this.db.archival_ead_nodes ?? [],
      reading_logs: isStaff
        ? (this.db.reading_logs ?? [])
        : actor
          ? (this.db.reading_logs ?? []).filter((r) => r.member_id === actor.id)
          : [],
      equipment_waivers: isStaff
        ? (this.db.equipment_waivers ?? [])
        : actor
          ? (this.db.equipment_waivers ?? []).filter((w) => w.member_id === actor.id)
          : [],
      homebound_deliveries: isStaff
        ? (this.db.homebound_deliveries ?? [])
        : actor
          ? (this.db.homebound_deliveries ?? []).filter((h) => h.member_id === actor.id)
          : [],
      marc_staging_batches: isStaff ? (this.db.marc_staging_batches ?? []) : [],
      erm_licenses: isStaff ? (this.db.erm_licenses ?? []) : [],
      kbart_holdings: this.db.kbart_holdings ?? [],
      counter_usage_reports: isStaff ? (this.db.counter_usage_reports ?? []) : [],
      preservation_objects: isStaff ? (this.db.preservation_objects ?? []) : [],
      premis_events: isStaff ? (this.db.premis_events ?? []) : [],
      makerspace_jobs: isStaff
        ? (this.db.makerspace_jobs ?? [])
        : actor
          ? (this.db.makerspace_jobs ?? []).filter((m) => m.member_id === actor.id)
          : [],
      webauthn_credentials: actor
        ? (this.db.webauthn_credentials ?? []).filter((c) => c.member_id === actor.id)
        : [],
      subject_guides: (this.db.subject_guides ?? []).filter((g) => isStaff || g.is_published),
      coar_notifications: this.db.coar_notifications ?? [],
      reference_tickets: isStaff
        ? (this.db.reference_tickets ?? [])
        : actor
          ? (this.db.reference_tickets ?? []).filter((t) => t.member_id === actor.id)
          : [],
      saved_searches: actor
        ? (this.db.saved_searches ?? []).filter((s) => s.member_id === actor.id)
        : [],
      web_archive_qa: this.db.web_archive_qa ?? [],
      library_holidays: this.db.library_holidays ?? [],
      equipment_maintenance_logs: actor ? (this.db.equipment_maintenance_logs ?? []) : [],
      librarian_appointments: isStaff
        ? (this.db.librarian_appointments ?? [])
        : actor
          ? (this.db.librarian_appointments ?? []).filter((a) => a.member_id === actor.id)
          : [],
      notice_templates: isStaff ? (this.db.notice_templates ?? []) : [],
      acquisition_claims: isStaff ? (this.db.acquisition_claims ?? []) : [],
      repository_access_requests: isStaff
        ? (this.db.repository_access_requests ?? [])
        : actor
          ? (this.db.repository_access_requests ?? []).filter((r) => r.requester_id === actor.id)
          : [],
      ai_provenance_telemetry: this.db.ai_provenance_telemetry ?? [],
      item_recalls: isStaff
        ? (this.db.item_recalls ?? [])
        : actor
          ? (this.db.item_recalls ?? []).filter(
              (r) => r.requested_by === actor.id || this.db.loans.some((l) => l.id === r.loan_id && l.member_id === actor.id)
            )
          : [],
      reading_room_calls: isStaff
        ? (this.db.reading_room_calls ?? [])
        : actor
          ? (this.db.reading_room_calls ?? []).filter((c) => c.member_id === actor.id)
          : [],
      circulation_overrides: isStaff ? (this.db.circulation_overrides ?? []) : [],
      patron_consent_records: actor
        ? (this.db.patron_consent_records ?? []).filter((c) => c.member_id === actor.id)
        : [],
      proxy_authorizations: isStaff
        ? (this.db.proxy_authorizations ?? [])
        : actor
          ? (this.db.proxy_authorizations ?? []).filter((p) => p.patron_id === actor.id || p.proxy_member_id === actor.id)
          : [],
      article_requests: isStaff
        ? (this.db.article_requests ?? [])
        : actor
          ? (this.db.article_requests ?? []).filter((a) => a.member_id === actor.id)
          : [],
      pos_shifts: isStaff ? (this.db.pos_shifts ?? []) : [],
      conservation_treatments: this.db.conservation_treatments ?? [],
      link_rot_audits: this.db.link_rot_audits ?? [],
      patron_incidents: isStaff ? (this.db.patron_incidents ?? []) : [],
      shift_handovers: isStaff ? (this.db.shift_handovers ?? []) : [],
      diy_memory_lab_bookings: isStaff
        ? (this.db.diy_memory_lab_bookings ?? [])
        : actor
          ? (this.db.diy_memory_lab_bookings ?? []).filter((b) => b.member_id === actor.id)
          : [],
      serial_routing_lists: isStaff ? (this.db.serial_routing_lists ?? []) : [],
      alternative_format_requests: isStaff
        ? (this.db.alternative_format_requests ?? [])
        : actor
          ? (this.db.alternative_format_requests ?? []).filter((r) => r.member_id === actor.id)
          : [],
      bulk_edit_profiles: isStaff ? (this.db.bulk_edit_profiles ?? []) : [],
      preservation_trains: this.db.preservation_trains ?? [],
      equipment_bundles: this.db.equipment_bundles ?? [],
      prisma_screening_records: this.db.prisma_screening_records ?? [],
      collection_conspectus: this.db.collection_conspectus ?? [],
      risk_register_entries: isStaff ? (this.db.risk_register_entries ?? []) : [],
      circulation_email_receipts: actor
        ? isStaff
          ? (this.db.circulation_email_receipts ?? [])
          : (this.db.circulation_email_receipts ?? []).filter((r) => r.member_id === actor.id)
        : [],
      accessibility_remediation_records: this.db.accessibility_remediation_records ?? [],
      book_cart_items: actor
        ? isStaff
          ? (this.db.book_cart_items ?? [])
          : (this.db.book_cart_items ?? []).filter((c) => c.member_id === actor.id)
        : [],
      collection_communities: this.db.collection_communities ?? [],
      eba_selection_allocations: isStaff ? (this.db.eba_selection_allocations ?? []) : [],
      audit_logs: isAdmin ? this.db.audit_logs : [],
      enrichedCatalog: searchResult ? searchResult.items : engine.getAll(),
      totalCatalogMatches: searchResult ? searchResult.totalMatches : engine.getAll().length,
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

  async upsertBookWithCopies(
    input: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string },
    initialCopies?: InitialCopiesSpec
  ): Promise<{ book: Book; copiesCreated: number }> {
    const book = await this.upsertBook(input);
    const count = initialCopies?.count ?? 0;
    if (count <= 0) return { book, copiesCreated: 0 };

    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const existingBookCopies = this.db.copies.filter((c) => c.book_id === book.id).length;
    const newCopies: Copy[] = buildCopyPayloads(
      book,
      initialCopies!,
      this.db.copies.length,
      existingBookCopies
    ).map((c) => ({
      ...c,
      id: generateUuid(),
      created_at: now,
    }));

    this.writeDb({
      ...this.db,
      copies: [...this.db.copies, ...newCopies],
      audit_logs: appendAudit(
        this.db,
        actor.id,
        'INSERT',
        'copies',
        book.id,
        { batch_copies: newCopies.length },
        now
      ),
    });
    return { book, copiesCreated: newCopies.length };
  }

  async bulkImportBooks(entries: Array<Book | BulkBookImportItem>): Promise<number> {
    const actor = this.requireAdmin();
    const now = new Date().toISOString();
    const existingByIsbn = new Map(
      this.db.books.filter((b) => b.isbn_13).map((b) => [b.isbn_13, b])
    );
    const nextBooks = [...this.db.books];
    const nextCopies = [...this.db.copies];
    let imported = 0;

    for (const entry of entries) {
      const incoming = 'book' in entry ? entry.book : entry;
      const copyCount = 'book' in entry ? (entry.initialCopies ?? 0) : 0;
      const shelfLocation =
        'book' in entry
          ? (entry.shelfLocation || 'Floor 1 · General · A1')
          : 'Floor 1 · General · A1';

      const dup = incoming.isbn_13 ? existingByIsbn.get(incoming.isbn_13) : undefined;
      let savedId = incoming.id;
      if (dup) {
        const idx = nextBooks.findIndex((b) => b.id === dup.id);
        nextBooks[idx] = { ...incoming, id: dup.id, created_at: dup.created_at, updated_at: now };
        savedId = dup.id;
      } else {
        nextBooks.unshift(incoming);
      }

      if (copyCount > 0) {
        const existingBookCopies = nextCopies.filter((c) => c.book_id === savedId).length;
        const created = buildCopyPayloads(
          { ...incoming, id: savedId },
          { count: copyCount, shelfLocation, condition: 'New' },
          nextCopies.length,
          existingBookCopies
        ).map((c) => ({
          ...c,
          id: generateUuid(),
          created_at: now,
        }));
        nextCopies.push(...created);
      }

      imported += 1;
    }

    this.writeDb({
      ...this.db,
      books: nextBooks,
      copies: nextCopies,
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
    let nextDb = res.db;
    let finalLoan = res.loan;

    // Mirror SQL 0012 privacy auto-purge trigger + aggregate stat rollup
    const borrower = finalLoan.member_id
      ? nextDb.members.find((m) => m.id === finalLoan.member_id)
      : undefined;
    const book = nextDb.books.find((b) => b.id === finalLoan.book_id);
    const copy = nextDb.copies.find((c) => c.id === finalLoan.copy_id);
    const stats = [...(nextDb.anonymous_circulation_stats ?? [])];
    const month = new Date().toISOString().slice(0, 7);
    const subjectGenre = book?.genres[0] ?? 'General';
    const branch = copy?.branch ?? 'Main Granthalaya';
    const existingStatIdx = stats.findIndex(
      (s) =>
        s.genre === subjectGenre &&
        s.branch === branch &&
        s.stat_month === month
    );
    if (existingStatIdx >= 0) {
      stats[existingStatIdx] = {
        ...stats[existingStatIdx]!,
        borrow_count: stats[existingStatIdx]!.borrow_count + 1,
        updated_at: new Date().toISOString(),
      };
    } else if (book) {
      stats.push({
        id: generateUuid(),
        stat_month: month,
        genre: subjectGenre,
        format: book.format,
        branch,
        borrow_count: 1,
        updated_at: new Date().toISOString(),
      });
    }

    const hasUnpaidFine = nextDb.fines.some(
      (f) => f.loan_id === finalLoan.id && f.status === 'Unpaid'
    );
    if (borrower?.auto_purge_loan_history && !hasUnpaidFine) {
      finalLoan = {
        ...finalLoan,
        member_id: null,
        is_anonymized: true,
        request_notes: '',
      };
      nextDb = {
        ...nextDb,
        loans: nextDb.loans.map((l) => (l.id === finalLoan.id ? finalLoan : l)),
      };
    }

    this.writeDb({ ...nextDb, anonymous_circulation_stats: stats });
    return { loan: finalLoan, assignedHold: res.assignedHold };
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

  async setReadingListShelf(bookId: string, shelf: ReadingShelf | null): Promise<ReadingShelf | null> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to organize your reading shelves.');
    const exists = this.db.reading_lists.find(
      (r) => r.member_id === actor.id && r.book_id === bookId
    );
    if (shelf === null) {
      if (exists) {
        this.writeDb({
          ...this.db,
          reading_lists: this.db.reading_lists.filter((r) => r.id !== exists.id),
        });
      }
      return null;
    }
    if (exists) {
      this.writeDb({
        ...this.db,
        reading_lists: this.db.reading_lists.map((r) =>
          r.id === exists.id ? { ...r, shelf } : r
        ),
      });
      return shelf;
    }
    const item: ReadingListItem = {
      id: generateUuid(),
      member_id: actor.id,
      book_id: bookId,
      shelf,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      reading_lists: [item, ...this.db.reading_lists],
    });
    return shelf;
  }

  async toggleReadingList(bookId: string): Promise<boolean> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to save titles to your synced reading list.');
    const exists = this.db.reading_lists.find(
      (r) => r.member_id === actor.id && r.book_id === bookId
    );
    if (exists) {
      await this.setReadingListShelf(bookId, null);
      return false;
    }
    await this.setReadingListShelf(bookId, 'want_to_read');
    return true;
  }

  async saveBookReview(
    bookId: string,
    rating: number,
    reviewText: string,
    extras?: { moodTags?: string[]; pace?: 'Slow' | 'Medium' | 'Fast' | null; contentWarning?: string }
  ): Promise<BookReview> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to rate or review books.');
    const clampedRating = Math.max(1, Math.min(5, Math.round(rating)));
    const now = new Date().toISOString();
    const current = this.db.book_reviews ?? [];
    const existing = current.find(
      (r) => r.book_id === bookId && r.member_id === actor.id
    );
    const saved: BookReview = existing
      ? {
          ...existing,
          reviewer_name: actor.full_name,
          rating: clampedRating,
          review_text: reviewText.trim().slice(0, 2000),
          mood_tags: extras?.moodTags ?? existing.mood_tags ?? [],
          pace: extras?.pace !== undefined ? extras.pace : existing.pace ?? null,
          content_warning:
            extras?.contentWarning !== undefined
              ? extras.contentWarning.trim()
              : existing.content_warning ?? '',
          updated_at: now,
        }
      : {
          id: generateUuid(),
          book_id: bookId,
          member_id: actor.id,
          reviewer_name: actor.full_name,
          rating: clampedRating,
          review_text: reviewText.trim().slice(0, 2000),
          mood_tags: extras?.moodTags ?? [],
          pace: extras?.pace ?? null,
          content_warning: extras?.contentWarning?.trim() ?? '',
          created_at: now,
          updated_at: now,
        };

    this.writeDb({
      ...this.db,
      book_reviews: existing
        ? current.map((r) => (r.id === existing.id ? saved : r))
        : [saved, ...current],
    });
    return saved;
  }

  async deleteBookReview(reviewId: string): Promise<void> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const current = this.db.book_reviews ?? [];
    const target = current.find((r) => r.id === reviewId);
    if (!target) return;
    if (target.member_id !== actor.id && actor.role === 'patron') {
      throw new Error('RLS Denied: You can only remove your own review.');
    }
    this.writeDb({
      ...this.db,
      book_reviews: current.filter((r) => r.id !== reviewId),
    });
  }

  async submitBookSuggestion(input: {
    isbn: string;
    title: string;
    authors: string;
    notes: string;
  }): Promise<BookSuggestion> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to suggest a book for acquisition.');
    const title = input.title.trim();
    if (!title) throw new Error('Book title is required.');
    const now = new Date().toISOString();
    const suggestion: BookSuggestion = {
      id: generateUuid(),
      requested_by: actor.id,
      requester_name: actor.full_name,
      isbn: input.isbn.trim(),
      title,
      authors: input.authors.trim(),
      notes: input.notes.trim(),
      status: 'Pending',
      staff_notes: '',
      added_book_id: null,
      created_at: now,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      book_suggestions: [suggestion, ...(this.db.book_suggestions ?? [])],
    });
    return suggestion;
  }

  async toggleSuggestionUpvote(suggestionId: string): Promise<boolean> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to upvote suggestions.');
    const current = this.db.suggestion_upvotes ?? [];
    const exists = current.find(
      (u) => u.suggestion_id === suggestionId && u.member_id === actor.id
    );
    if (exists) {
      this.writeDb({
        ...this.db,
        suggestion_upvotes: current.filter((u) => u.id !== exists.id),
      });
      return false;
    }
    this.writeDb({
      ...this.db,
      suggestion_upvotes: [
        ...current,
        {
          id: generateUuid(),
          suggestion_id: suggestionId,
          member_id: actor.id,
          created_at: new Date().toISOString(),
        },
      ],
    });
    return true;
  }

  async updateSuggestionStatus(
    suggestionId: string,
    status: SuggestionStatus,
    staffNotes: string,
    addedBookId: string | null = null
  ): Promise<BookSuggestion> {
    this.requireStaff();
    const current = this.db.book_suggestions ?? [];
    const target = current.find((s) => s.id === suggestionId);
    if (!target) throw new Error('Book suggestion not found.');
    const updated: BookSuggestion = {
      ...target,
      status,
      staff_notes: staffNotes.trim(),
      added_book_id: addedBookId ?? target.added_book_id,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      book_suggestions: current.map((s) => (s.id === suggestionId ? updated : s)),
    });
    return updated;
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

  async updateOwnProfile(updates: {
    full_name: string;
    phone: string;
    notify_email: boolean;
    reading_goal_yearly?: number;
    auto_purge_loan_history?: boolean;
    public_profile_enabled?: boolean;
  }): Promise<Member> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const updated: Member = {
      ...actor,
      full_name: updates.full_name.trim(),
      phone: updates.phone.trim(),
      notify_email: updates.notify_email,
      reading_goal_yearly: updates.reading_goal_yearly ?? actor.reading_goal_yearly ?? 12,
      auto_purge_loan_history:
        updates.auto_purge_loan_history ?? actor.auto_purge_loan_history ?? false,
      public_profile_enabled:
        updates.public_profile_enabled ?? actor.public_profile_enabled ?? false,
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

  async searchCatalogPage(filters: CatalogFilterState): Promise<{
    items: EnrichedBook[];
    totalMatches: number;
    durationMs: number;
    serverBacked: boolean;
  }> {
    const engine = new CatalogSearchEngine(this.db);
    const res = engine.search(filters);
    return {
      items: res.items,
      totalMatches: res.totalMatches,
      durationMs: res.durationMs,
      serverBacked: false,
    };
  }

  async loadSpaceAvailability(bookingDate: string): Promise<SpaceSlotAvailability[]> {
    return (this.db.space_bookings ?? [])
      .filter(
        (b) =>
          b.booking_date === bookingDate &&
          (b.status === 'Confirmed' || b.status === 'CheckedIn' || b.status === 'Maintenance')
      )
      .map((b) => ({ space_id: b.space_id, slot: b.slot, status: b.status }));
  }

  async bookStudySpace(input: {
    spaceId: string;
    bookingDate: string;
    slot: StudySlot;
    purpose: string;
  }): Promise<SpaceBooking> {
    const actor = this.currentMemberSync();
    if (!actor || actor.status !== 'Active') {
      throw new Error('Sign in with an Active membership to book a study space.');
    }
    const existing = this.db.space_bookings ?? [];
    const clash = existing.find(
      (b) =>
        b.space_id === input.spaceId &&
        b.booking_date === input.bookingDate &&
        b.slot === input.slot &&
        (b.status === 'Confirmed' || b.status === 'CheckedIn' || b.status === 'Maintenance')
    );
    if (clash) {
      throw new Error('That space and time slot is already booked.');
    }
    const ownForDay = existing.filter(
      (b) =>
        b.member_id === actor.id &&
        b.booking_date === input.bookingDate &&
        (b.status === 'Confirmed' || b.status === 'CheckedIn')
    );
    if (ownForDay.length >= 2) {
      throw new Error('Patrons may hold at most 2 active study space bookings per day.');
    }

    const now = new Date().toISOString();
    const booking: SpaceBooking = {
      id: generateUuid(),
      space_id: input.spaceId,
      member_id: actor.id,
      member_name: actor.full_name,
      booking_date: input.bookingDate,
      slot: input.slot,
      status: 'Confirmed',
      purpose: input.purpose.trim(),
      checked_in_at: null,
      created_at: now,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      space_bookings: [booking, ...existing],
      audit_logs: appendAudit(this.db, actor.id, 'INSERT', 'space_bookings', booking.id, { new: booking }, now),
    });
    return booking;
  }

  async cancelStudyBooking(bookingId: string): Promise<void> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const isStaff = actor.role === 'librarian' || actor.role === 'admin';
    const existing = this.db.space_bookings ?? [];
    const target = existing.find((b) => b.id === bookingId);
    if (!target || (!isStaff && target.member_id !== actor.id)) {
      throw new Error('Booking not found or access denied.');
    }
    const now = new Date().toISOString();
    this.writeDb({
      ...this.db,
      space_bookings: existing.map((b) =>
        b.id === bookingId ? { ...b, status: 'Cancelled', updated_at: now } : b
      ),
    });
  }

  async checkInStudySpace(spaceCode: string, bookingId?: string): Promise<SpaceBooking> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const isStaff = actor.role === 'librarian' || actor.role === 'admin';
    const today = todayISODate();
    const space = (this.db.study_spaces ?? []).find(
      (s) => s.space_code.toUpperCase() === spaceCode.trim().toUpperCase()
    );
    const existing = this.db.space_bookings ?? [];
    const target = existing.find(
      (b) =>
        b.status === 'Confirmed' &&
        (isStaff || b.member_id === actor.id) &&
        ((bookingId && b.id === bookingId) ||
          (space && b.space_id === space.id && b.booking_date === today))
    );
    if (!target) {
      throw new Error(`No Confirmed booking found for today at ${spaceCode}.`);
    }
    const now = new Date().toISOString();
    const updated: SpaceBooking = {
      ...target,
      status: 'CheckedIn',
      checked_in_at: now,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      space_bookings: existing.map((b) => (b.id === updated.id ? updated : b)),
    });
    return updated;
  }

  async createLibraryEvent(input: {
    title: string;
    club_name: string;
    event_type: LibraryEventType;
    description: string;
    location: string;
    starts_at: string;
    duration_minutes: number;
    capacity: number;
    featured_book_id: string | null;
  }): Promise<LibraryEvent> {
    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const ev: LibraryEvent = {
      id: generateUuid(),
      title: input.title.trim(),
      club_name: input.club_name.trim() || 'Nalanda Readers Circle',
      event_type: input.event_type,
      description: input.description.trim(),
      location: input.location.trim() || 'Main Reading Hall',
      starts_at: input.starts_at,
      duration_minutes: input.duration_minutes,
      capacity: input.capacity,
      featured_book_id: input.featured_book_id,
      created_by: actor.id,
      is_cancelled: false,
      created_at: now,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      library_events: [...(this.db.library_events ?? []), ev],
      audit_logs: appendAudit(this.db, actor.id, 'INSERT', 'library_events', ev.id, { new: ev }, now),
    });
    return ev;
  }

  async rsvpLibraryEvent(eventId: string, cancel = false): Promise<EventRsvp> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to RSVP for events.');
    const ev = (this.db.library_events ?? []).find((e) => e.id === eventId);
    if (!ev) throw new Error('Event not found.');
    const existing = this.db.event_rsvps ?? [];
    const now = new Date().toISOString();

    if (cancel) {
      const current = existing.find((r) => r.event_id === eventId && r.member_id === actor.id);
      if (!current) throw new Error('RSVP not found.');
      const updatedRsvp: EventRsvp = { ...current, status: 'Cancelled', updated_at: now };
      let nextRsvps = existing.map((r) => (r.id === current.id ? updatedRsvp : r));
      const goingCount = nextRsvps.filter((r) => r.event_id === eventId && r.status === 'Going').length;
      if (goingCount < ev.capacity) {
        const promote = nextRsvps.find((r) => r.event_id === eventId && r.status === 'Waitlist');
        if (promote) {
          nextRsvps = nextRsvps.map((r) =>
            r.id === promote.id ? { ...r, status: 'Going', updated_at: now } : r
          );
        }
      }
      this.writeDb({ ...this.db, event_rsvps: nextRsvps });
      return updatedRsvp;
    }

    const activeGoingOthers = existing.filter(
      (r) => r.event_id === eventId && r.status === 'Going' && r.member_id !== actor.id
    ).length;
    const status = activeGoingOthers < ev.capacity ? 'Going' : 'Waitlist';
    const current = existing.find((r) => r.event_id === eventId && r.member_id === actor.id);
    const saved: EventRsvp = current
      ? { ...current, status, updated_at: now }
      : {
          id: generateUuid(),
          event_id: eventId,
          member_id: actor.id,
          member_name: actor.full_name,
          status,
          created_at: now,
          updated_at: now,
        };
    this.writeDb({
      ...this.db,
      event_rsvps: current
        ? existing.map((r) => (r.id === saved.id ? saved : r))
        : [...existing, saved],
    });
    return saved;
  }

  async postClubDiscussion(eventId: string, message: string): Promise<ClubDiscussion> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to join club discussions.');
    const trimmed = message.trim();
    if (!trimmed) throw new Error('Message cannot be empty.');
    const entry: ClubDiscussion = {
      id: generateUuid(),
      event_id: eventId,
      member_id: actor.id,
      author_name: actor.full_name,
      message: trimmed,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      club_discussions: [...(this.db.club_discussions ?? []), entry],
    });
    return entry;
  }

  async submitBookDonation(input: {
    isbn: string;
    title: string;
    authors: string;
    copy_condition: 'New' | 'Good' | 'Fair';
    condition_notes: string;
    dropoff_date: string | null;
  }): Promise<BookDonation> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to submit a book donation.');
    const now = new Date().toISOString();
    const donation: BookDonation = {
      id: generateUuid(),
      donor_id: actor.id,
      donor_name: actor.full_name,
      isbn: input.isbn.trim(),
      title: input.title.trim(),
      authors: input.authors.trim(),
      copy_condition: input.copy_condition,
      condition_notes: input.condition_notes.trim(),
      dropoff_date: input.dropoff_date,
      status: 'Submitted',
      staff_notes: '',
      cataloged_book_id: null,
      created_at: now,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      book_donations: [donation, ...(this.db.book_donations ?? [])],
      audit_logs: appendAudit(this.db, actor.id, 'INSERT', 'book_donations', donation.id, { new: donation }, now),
    });
    return donation;
  }

  async updateBookDonationStatus(
    donationId: string,
    status: DonationStatus,
    staffNotes: string,
    catalogedBookId: string | null = null
  ): Promise<BookDonation> {
    const actor = this.requireStaff();
    const existing = this.db.book_donations ?? [];
    const target = existing.find((d) => d.id === donationId);
    if (!target) throw new Error('Donation record not found.');
    const now = new Date().toISOString();
    const updated: BookDonation = {
      ...target,
      status,
      staff_notes: staffNotes.trim(),
      cataloged_book_id: catalogedBookId ?? target.cataloged_book_id,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      book_donations: existing.map((d) => (d.id === donationId ? updated : d)),
      audit_logs: appendAudit(this.db, actor.id, 'UPDATE', 'book_donations', donationId, { old: target, new: updated }, now),
    });
    return updated;
  }

  async savePatronBookNote(input: {
    bookId: string;
    currentPage: number;
    totalPages: number;
    quotesNotes: string;
    bookmarks?: number[];
  }): Promise<PatronBookNote> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in to save reading progress and personal notes.');
    const existing = this.db.patron_book_notes ?? [];
    const current = existing.find((n) => n.member_id === actor.id && n.book_id === input.bookId);
    const now = new Date().toISOString();
    const saved: PatronBookNote = {
      id: current?.id ?? generateUuid(),
      member_id: actor.id,
      book_id: input.bookId,
      current_page: Math.max(0, Math.round(input.currentPage)),
      total_pages: Math.max(0, Math.round(input.totalPages)),
      quotes_notes: input.quotesNotes,
      bookmarks: input.bookmarks ?? current?.bookmarks ?? [],
      last_read_at: now,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      patron_book_notes: current
        ? existing.map((n) => (n.id === saved.id ? saved : n))
        : [saved, ...existing],
    });
    return saved;
  }

  async saveStocktakeAudit(input: {
    wingFilter: string;
    totalExpected: number;
    scannedBarcodes: string[];
    missingBarcodes: string[];
    misplacedBarcodes: string[];
    notes: string;
  }): Promise<StocktakeAudit> {
    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const audit: StocktakeAudit = {
      id: generateUuid(),
      conducted_by: actor.id,
      conductor_name: actor.full_name,
      wing_filter: input.wingFilter,
      total_expected: input.totalExpected,
      scanned_count: input.scannedBarcodes.length,
      missing_count: input.missingBarcodes.length,
      misplaced_count: input.misplacedBarcodes.length,
      scanned_barcodes: input.scannedBarcodes,
      missing_barcodes: input.missingBarcodes,
      misplaced_barcodes: input.misplacedBarcodes,
      notes: input.notes.trim(),
      created_at: now,
    };
    this.writeDb({
      ...this.db,
      stocktake_audits: [audit, ...(this.db.stocktake_audits ?? [])],
      audit_logs: appendAudit(this.db, actor.id, 'INSERT', 'stocktake_audits', audit.id, { new: audit }, now),
    });
    return audit;
  }

  async bookStudySpaceSeries(input: {
    spaceId: string;
    startDate: string;
    weeks: number;
    slot: StudySlot;
    purpose: string;
  }): Promise<SpaceBooking[]> {
    const actor = this.currentMemberSync();
    if (!actor || actor.status !== 'Active') {
      throw new Error('Sign in with an Active membership to book recurring study spaces.');
    }
    const weeks = Math.max(1, Math.min(4, Math.floor(input.weeks)));
    const existing = this.db.space_bookings ?? [];
    const seriesId = weeks > 1 ? generateUuid() : null;
    const now = new Date().toISOString();
    const planned: SpaceBooking[] = [];

    for (let w = 0; w < weeks; w += 1) {
      const targetDate = addDays(input.startDate, w * 7);
      const clash = [...existing, ...planned].find(
        (b) =>
          b.space_id === input.spaceId &&
          b.booking_date === targetDate &&
          b.slot === input.slot &&
          (b.status === 'Confirmed' || b.status === 'CheckedIn' || b.status === 'Maintenance')
      );
      if (clash) {
        throw new Error(`Slot conflict on ${targetDate} (${input.slot}) — recurring series cancelled.`);
      }
      const dayCount = [...existing, ...planned].filter(
        (b) =>
          b.member_id === actor.id &&
          b.booking_date === targetDate &&
          (b.status === 'Confirmed' || b.status === 'CheckedIn')
      ).length;
      if (dayCount >= 2) {
        throw new Error(`Daily booking limit reached on ${targetDate}.`);
      }
      planned.push({
        id: generateUuid(),
        space_id: input.spaceId,
        member_id: actor.id,
        member_name: actor.full_name,
        booking_date: targetDate,
        slot: input.slot,
        status: 'Confirmed',
        purpose: input.purpose.trim(),
        series_id: seriesId,
        checked_in_at: null,
        created_at: now,
        updated_at: now,
      });
    }

    this.writeDb({
      ...this.db,
      space_bookings: [...planned, ...existing],
    });
    return planned;
  }

  async blockStudySpaceMaintenance(input: {
    spaceId: string;
    bookingDate: string;
    slot: StudySlot;
    reason: string;
  }): Promise<SpaceBooking> {
    const actor = this.requireStaff();
    const existing = this.db.space_bookings ?? [];
    const clash = existing.find(
      (b) =>
        b.space_id === input.spaceId &&
        b.booking_date === input.bookingDate &&
        b.slot === input.slot &&
        (b.status === 'Confirmed' || b.status === 'CheckedIn' || b.status === 'Maintenance')
    );
    if (clash) {
      throw new Error('That slot already has an active reservation or maintenance block.');
    }
    const now = new Date().toISOString();
    const block: SpaceBooking = {
      id: generateUuid(),
      space_id: input.spaceId,
      member_id: actor.id,
      member_name: actor.full_name,
      booking_date: input.bookingDate,
      slot: input.slot,
      status: 'Maintenance',
      purpose: input.reason.trim() || 'Maintenance window',
      is_maintenance: true,
      checked_in_at: null,
      created_at: now,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      space_bookings: [block, ...existing],
    });
    return block;
  }

  async recordCopyDamageClaim(input: {
    copyId: string;
    loanId?: string | null;
    eventType: CopyConditionEventType;
    condition: CopyCondition;
    severity: ConditionSeverity;
    damageFee: number;
    photoUrl: string;
    notes: string;
  }): Promise<CopyConditionLog> {
    const actor = this.requireStaff();
    const copy = this.db.copies.find((c) => c.id === input.copyId);
    if (!copy) throw new Error('Copy not found.');
    const loan = input.loanId
      ? this.db.loans.find((l) => l.id === input.loanId)
      : [...this.db.loans]
          .filter((l) => l.copy_id === input.copyId)
          .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0];
    const now = new Date().toISOString();

    const log: CopyConditionLog = {
      id: generateUuid(),
      copy_id: input.copyId,
      loan_id: loan?.id ?? null,
      recorded_by: actor.id,
      recorder_name: actor.full_name,
      event_type: input.eventType,
      condition: input.condition,
      severity: input.severity,
      photo_url: input.photoUrl.trim(),
      damage_fee: Math.max(0, Number(input.damageFee) || 0),
      notes: input.notes.trim(),
      created_at: now,
    };

    const nextCopies = this.db.copies.map((c) =>
      c.id === input.copyId
        ? {
            ...c,
            condition: input.condition,
            status:
              input.condition === 'Damaged' && c.status === 'Available'
                ? ('Maintenance' as const)
                : c.status,
          }
        : c
    );

    let nextFines = this.db.fines;
    let nextNotifs = this.db.notifications;
    if (log.damage_fee > 0 && loan && loan.member_id) {
      const existingFine = this.db.fines.find((f) => f.loan_id === loan.id);
      if (existingFine) {
        nextFines = this.db.fines.map((f) =>
          f.id === existingFine.id
            ? {
                ...f,
                amount: f.amount + log.damage_fee,
                status: 'Unpaid' as const,
                notes: `${f.notes} | Damage (+${log.damage_fee}): ${log.notes}`,
              }
            : f
        );
      } else {
        nextFines = [
          {
            id: generateUuid(),
            loan_id: loan.id,
            member_id: loan.member_id,
            amount: log.damage_fee,
            paid_amount: 0,
            currency: this.db.library_settings.currency,
            status: 'Unpaid',
            assessed_at: now,
            settled_at: null,
            settled_by: null,
            notes: `Copy damage assessment (${copy.copy_code}, ${log.severity}): ${log.notes}`,
            upi_reference: '',
            upi_submitted_at: null,
          },
          ...this.db.fines,
        ];
      }
      nextNotifs = [
        {
          id: generateUuid(),
          member_id: loan.member_id,
          type: 'request_update',
          title: 'Copy Condition / Damage Assessment',
          message: `Damage fee of ${this.db.library_settings.currency} ${log.damage_fee.toFixed(2)} assessed for ${copy.copy_code}.`,
          is_read: false,
          created_at: now,
        },
        ...this.db.notifications,
      ];
    }

    this.writeDb({
      ...this.db,
      copies: nextCopies,
      fines: nextFines,
      notifications: nextNotifs,
      copy_condition_logs: [log, ...(this.db.copy_condition_logs ?? [])],
      audit_logs: appendAudit(this.db, actor.id, 'INSERT', 'copy_condition_logs', log.id, { new: log }, now),
    });
    return log;
  }

  async submitFineUpiReference(fineId: string, upiReference: string): Promise<Fine> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const clean = upiReference.trim().toUpperCase();
    if (clean.length < 6 || clean.length > 40) {
      throw new Error('Enter a valid UPI UTR / transaction reference (6-40 characters).');
    }
    const target = this.db.fines.find((f) => f.id === fineId);
    if (!target) throw new Error('Fine record not found.');
    const isStaff = actor.role === 'librarian' || actor.role === 'admin';
    if (!isStaff && target.member_id !== actor.id) {
      throw new Error('Access denied.');
    }
    if (target.status !== 'Unpaid') {
      throw new Error('Only Unpaid fines accept UPI reference verification.');
    }
    const now = new Date().toISOString();
    const updated: Fine = {
      ...target,
      upi_reference: clean,
      upi_submitted_at: now,
    };
    this.writeDb({
      ...this.db,
      fines: this.db.fines.map((f) => (f.id === fineId ? updated : f)),
    });
    return updated;
  }

  async acquireCdlSeat(bookId: string): Promise<CdlLoan> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to borrow a Controlled Digital Lending seat.');
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const currentCdl = (this.db.cdl_loans ?? []).map((c) =>
      c.status === 'Active' && new Date(c.expires_at).getTime() <= nowMs
        ? { ...c, status: 'Expired' as const, returned_at: c.returned_at ?? nowIso }
        : c
    );

    const existing = currentCdl.find(
      (c) => c.book_id === bookId && c.member_id === actor.id && c.status === 'Active'
    );
    if (existing) return existing;

    const totalOwned = Math.max(
      1,
      this.db.copies.filter((c) => c.book_id === bookId && c.status !== 'Lost' && c.status !== 'Maintenance').length
    );
    const activeDigital = currentCdl.filter(
      (c) => c.book_id === bookId && c.status === 'Active'
    ).length;
    const activePhysical = this.db.loans.filter(
      (l) => l.book_id === bookId && (l.status === 'Active' || l.status === 'Overdue')
    ).length;

    if (activeDigital + activePhysical >= totalOwned) {
      throw new Error(
        `Controlled Digital Lending limit reached (${activeDigital + activePhysical}/${totalOwned} owned seats currently in use). Join the waitlist or try later.`
      );
    }

    const loan: CdlLoan = {
      id: generateUuid(),
      book_id: bookId,
      member_id: actor.id,
      status: 'Active',
      checked_out_at: nowIso,
      expires_at: new Date(nowMs + 24 * 3600_000).toISOString(),
      returned_at: null,
    };
    this.writeDb({
      ...this.db,
      cdl_loans: [loan, ...currentCdl],
    });
    return loan;
  }

  async releaseCdlSeat(bookId: string): Promise<void> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const nowIso = new Date().toISOString();
    this.writeDb({
      ...this.db,
      cdl_loans: (this.db.cdl_loans ?? []).map((c) =>
        c.book_id === bookId && c.status === 'Active' && (c.member_id === actor.id || actor.role !== 'patron')
          ? { ...c, status: 'Returned' as const, returned_at: nowIso }
          : c
      ),
    });
  }

  async toggleChallengeEntry(
    challengeId: string,
    promptId: string,
    bookId: string | null = null
  ): Promise<ChallengeEntry | null> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to track Reading Bingo progress.');
    const entries = this.db.challenge_entries ?? [];
    const existing = entries.find(
      (e) => e.challenge_id === challengeId && e.member_id === actor.id && e.prompt_id === promptId
    );
    if (existing) {
      this.writeDb({
        ...this.db,
        challenge_entries: entries.filter((e) => e.id !== existing.id),
      });
      return null;
    }
    const created: ChallengeEntry = {
      id: generateUuid(),
      challenge_id: challengeId,
      member_id: actor.id,
      prompt_id: promptId,
      book_id: bookId,
      completed_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      challenge_entries: [...entries, created],
    });
    return created;
  }

  async createLibraryExhibit(input: {
    slug: string;
    title: string;
    subtitle: string;
    description: string;
    accentColor: string;
    bookIds: string[];
  }): Promise<LibraryExhibit> {
    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const exhibit: LibraryExhibit = {
      id: generateUuid(),
      slug: input.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') || `exhibit-${Date.now()}`,
      title: input.title.trim(),
      subtitle: input.subtitle.trim(),
      curator_name: actor.full_name,
      description: input.description.trim(),
      accent_color: input.accentColor || '#0d3b2b',
      is_published: true,
      created_by: actor.id,
      created_at: now,
      updated_at: now,
    };
    const items: ExhibitItem[] = input.bookIds.map((bid, idx) => ({
      id: generateUuid(),
      exhibit_id: exhibit.id,
      book_id: bid,
      curator_note: `Curated highlight #${idx + 1}`,
      display_order: idx + 1,
      created_at: now,
    }));
    this.writeDb({
      ...this.db,
      library_exhibits: [exhibit, ...(this.db.library_exhibits ?? [])],
      exhibit_items: [...(this.db.exhibit_items ?? []), ...items],
    });
    return exhibit;
  }

  async saveBookRelation(input: {
    sourceBookId: string;
    targetBookId: string;
    relationType: BookRelationType;
    notes: string;
  }): Promise<BookRelation> {
    this.requireStaff();
    if (input.sourceBookId === input.targetBookId) {
      throw new Error('Cannot link a book to itself in the knowledge graph.');
    }
    const rel: BookRelation = {
      id: generateUuid(),
      source_book_id: input.sourceBookId,
      target_book_id: input.targetBookId,
      relation_type: input.relationType,
      weight: 0.9,
      notes: input.notes.trim(),
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      book_relations: [rel, ...(this.db.book_relations ?? [])],
    });
    return rel;
  }

  async saveAuthorityTerm(input: {
    termType: 'Author' | 'Subject' | 'Title';
    variantTerm: string;
    authorizedTerm: string;
    seeAlso: string[];
  }): Promise<AuthorityTerm> {
    this.requireStaff();
    const term: AuthorityTerm = {
      id: generateUuid(),
      term_type: input.termType,
      variant_term: input.variantTerm.trim(),
      authorized_term: input.authorizedTerm.trim(),
      see_also: input.seeAlso.map((v) => v.trim()).filter(Boolean),
      wikidata_id: '',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      authority_terms: [term, ...(this.db.authority_terms ?? [])],
    });
    return term;
  }

  async releaseStaleSpaceBookings(): Promise<number> {
    const now = new Date();
    const today = todayISODate();
    const hour = now.getHours();
    let count = 0;
    const next = (this.db.space_bookings ?? []).map((b) => {
      if (b.status !== 'Confirmed' || b.checked_in_at) return b;
      const staleDate = b.booking_date < today;
      const staleTodaySlot =
        b.booking_date === today &&
        ((b.slot === 'Morning' && hour >= 10) ||
          (b.slot === 'Afternoon' && hour >= 15) ||
          (b.slot === 'Evening' && hour >= 19));
      if (staleDate || staleTodaySlot) {
        count += 1;
        return { ...b, status: 'Cancelled' as const, updated_at: now.toISOString() };
      }
      return b;
    });
    if (count > 0) {
      this.writeDb({ ...this.db, space_bookings: next });
    }
    return count;
  }

  async kioskCheckout(memberCode: string, copyBarcode: string): Promise<Loan> {
    const cleanMember = memberCode.trim().toUpperCase();
    const cleanBarcode = copyBarcode.trim().toUpperCase();
    const member = this.db.members.find((m) => m.member_code.toUpperCase() === cleanMember);
    if (!member) throw new Error(`Member card "${memberCode}" not found.`);
    const copy = this.db.copies.find(
      (c) =>
        c.barcode.toUpperCase() === cleanBarcode || c.copy_code.toUpperCase() === cleanBarcode
    );
    if (!copy) throw new Error(`Copy barcode "${copyBarcode}" not found.`);
    const res = checkoutCopy(this.db, {
      copyId: copy.id,
      memberId: member.id,
      issuedBy: member.id,
    });
    this.writeDb(res.db);
    return res.loan;
  }

  async checkoutEquipment(equipmentId: string, memberId?: string): Promise<EquipmentLoan> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const targetMemberId = memberId ?? actor.id;
    if (targetMemberId !== actor.id && actor.role === 'patron') {
      throw new Error('Staff role required to issue equipment to another patron.');
    }
    const items = this.db.equipment_items ?? [];
    const item = items.find((e) => e.id === equipmentId);
    if (!item || item.status !== 'Available') {
      throw new Error('Selected equipment item is not available.');
    }
    if (item.requires_waiver && actor.role === 'patron') {
      const signed = (this.db.equipment_waivers ?? []).some(
        (w) => w.equipment_id === equipmentId && w.member_id === targetMemberId && w.accepted_terms
      );
      if (!signed) {
        throw new Error(`Signed digital liability waiver required before borrowing ${item.name}.`);
      }
    }
    if (item.is_makerspace_tool && item.required_cert && actor.role === 'patron') {
      const targetMember = this.db.members.find((m) => m.id === targetMemberId);
      if (!(targetMember?.makerspace_certifications ?? []).includes(item.required_cert)) {
        throw new Error(
          `Makerspace safety certification "${item.required_cert}" required before reserving ${item.name}.`
        );
      }
    }
    const now = new Date();
    const loan: EquipmentLoan = {
      id: generateUuid(),
      equipment_id: equipmentId,
      member_id: targetMemberId,
      checked_out_by: actor.id,
      checked_out_at: now.toISOString(),
      due_at: new Date(now.getTime() + item.max_loan_hours * 3600_000).toISOString(),
      returned_at: null,
      status: 'Active',
      notes: '',
    };
    this.writeDb({
      ...this.db,
      equipment_items: items.map((e) =>
        e.id === equipmentId ? { ...e, status: 'CheckedOut' as const } : e
      ),
      equipment_loans: [loan, ...(this.db.equipment_loans ?? [])],
    });
    return loan;
  }

  async returnEquipment(equipmentId: string): Promise<EquipmentLoan> {
    this.requireStaff();
    const loans = this.db.equipment_loans ?? [];
    const target = loans.find(
      (l) => (l.equipment_id === equipmentId || l.id === equipmentId) && l.status === 'Active'
    );
    if (!target) {
      throw new Error('Equipment loan already returned or missing.');
    }
    const returned: EquipmentLoan = {
      ...target,
      returned_at: new Date().toISOString(),
      status: 'Returned',
    };
    this.writeDb({
      ...this.db,
      equipment_loans: loans.map((l) => (l.id === target.id ? returned : l)),
      equipment_items: (this.db.equipment_items ?? []).map((e) =>
        e.id === target.equipment_id ? { ...e, status: 'Available' as const } : e
      ),
    });
    return returned;
  }

  async createCourseWithReserve(input: {
    courseCode: string;
    courseTitle: string;
    department: string;
    instructorName: string;
    term: string;
    bookId: string;
    loanWindowHours: number;
    priority: 'Required' | 'Recommended';
    notes: string;
  }): Promise<Course> {
    this.requireStaff();
    const now = new Date().toISOString();
    const courses = this.db.courses ?? [];
    let course = courses.find(
      (c) => c.course_code.toUpperCase() === input.courseCode.trim().toUpperCase()
    );
    let nextCourses = courses;
    if (!course) {
      course = {
        id: generateUuid(),
        course_code: input.courseCode.trim().toUpperCase(),
        course_title: input.courseTitle.trim(),
        instructor_name: input.instructorName.trim() || 'Faculty Instructor',
        department: input.department.trim() || 'General Studies',
        term: input.term.trim() || '2026-27 Monsoon',
        is_active: true,
        created_at: now,
      };
      nextCourses = [course, ...courses];
    }
    const reserve: CourseReserveItem = {
      id: generateUuid(),
      course_id: course.id,
      book_id: input.bookId,
      loan_window_hours: input.loanWindowHours,
      priority: input.priority,
      notes: input.notes.trim(),
      created_at: now,
    };
    this.writeDb({
      ...this.db,
      courses: nextCourses,
      course_reserve_items: [reserve, ...(this.db.course_reserve_items ?? [])],
    });
    return course;
  }

  async createPurchaseOrder(input: {
    vendorId: string;
    budgetId: string;
    title: string;
    quantity: number;
    unitPrice: number;
  }): Promise<PurchaseOrder> {
    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const qty = Math.max(1, Math.round(input.quantity));
    const total = qty * Math.max(0, input.unitPrice);
    const budgets = this.db.fiscal_budgets ?? [];
    const budget = budgets.find((b) => b.id === input.budgetId);
    if (!budget) throw new Error('Select a valid fiscal budget.');
    if (budget.allocated_amount - budget.encumbered_amount - budget.spent_amount < total) {
      throw new Error('Insufficient remaining funds in selected budget fund.');
    }
    const po: PurchaseOrder = {
      id: generateUuid(),
      po_number: `PO-${new Date().getFullYear()}-${String((this.db.purchase_orders?.length ?? 0) + 201)}`,
      vendor_id: input.vendorId,
      budget_id: input.budgetId,
      suggestion_id: null,
      title: input.title.trim(),
      isbn: '',
      quantity: qty,
      unit_price: input.unitPrice,
      total_cost: total,
      status: 'Ordered',
      ordered_by: actor.id,
      received_at: null,
      created_at: now,
    };
    this.writeDb({
      ...this.db,
      purchase_orders: [po, ...(this.db.purchase_orders ?? [])],
      fiscal_budgets: budgets.map((b) =>
        b.id === budget.id ? { ...b, encumbered_amount: b.encumbered_amount + total } : b
      ),
    });
    return po;
  }

  async receivePurchaseOrder(poId: string): Promise<PurchaseOrder> {
    this.requireStaff();
    const pos = this.db.purchase_orders ?? [];
    const po = pos.find((p) => p.id === poId);
    if (!po || po.status === 'Received') {
      throw new Error('Purchase order is missing or already received.');
    }
    const updated: PurchaseOrder = {
      ...po,
      status: 'Received',
      received_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      purchase_orders: pos.map((p) => (p.id === poId ? updated : p)),
      fiscal_budgets: (this.db.fiscal_budgets ?? []).map((b) =>
        b.id === po.budget_id
          ? {
              ...b,
              encumbered_amount: Math.max(0, b.encumbered_amount - po.total_cost),
              spent_amount: b.spent_amount + po.total_cost,
            }
          : b
      ),
    });
    return updated;
  }

  async createSerialSubscription(input: {
    issn: string;
    title: string;
    vendorId?: string | null;
    frequency: SerialFrequency;
    branch: string;
    volume: number;
    issueNumber: number;
  }): Promise<SerialSubscription> {
    this.requireStaff();
    const now = new Date().toISOString();
    const sub: SerialSubscription = {
      id: generateUuid(),
      issn: input.issn.trim(),
      title: input.title.trim(),
      vendor_id: input.vendorId ?? null,
      frequency: input.frequency,
      branch: input.branch.trim() || 'Main Granthalaya',
      volume: input.volume,
      issue_number: input.issueNumber,
      next_expected_date: todayISODate(),
      status: 'Active',
      created_at: now,
    };
    const issue: SerialIssue = {
      id: generateUuid(),
      subscription_id: sub.id,
      volume: input.volume,
      issue_number: input.issueNumber,
      expected_date: todayISODate(),
      received_date: null,
      status: 'Expected',
      notes: 'Periodicals Rack P-01',
      created_at: now,
    };
    this.writeDb({
      ...this.db,
      serial_subscriptions: [sub, ...(this.db.serial_subscriptions ?? [])],
      serial_issues: [issue, ...(this.db.serial_issues ?? [])],
    });
    return sub;
  }

  async receiveSerialIssue(issueId: string): Promise<SerialIssue> {
    this.requireStaff();
    const issues = this.db.serial_issues ?? [];
    const target = issues.find((i) => i.id === issueId);
    if (!target) throw new Error('Serial issue not found.');
    const updated: SerialIssue = {
      ...target,
      received_date: todayISODate(),
      status: 'Received',
    };
    this.writeDb({
      ...this.db,
      serial_issues: issues.map((i) => (i.id === issueId ? updated : i)),
    });
    return updated;
  }

  async submitRepositoryItem(input: {
    title: string;
    itemType: RepositoryDocType;
    authors: string[];
    orcidIds?: string[];
    department: string;
    publicationYear: number;
    abstract: string;
    doi?: string;
    license: string;
    fileUrl: string;
    rorId?: string;
    rorName?: string;
    creditRoles?: CreditRoleEntry[];
    supplements?: RepositorySupplement[];
    funderName?: string;
    grantNumber?: string;
    openAlexWorkId?: string;
  }): Promise<RepositoryItem> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to submit to the Institutional Repository.');
    const isStaff = actor.role === 'librarian' || actor.role === 'admin';
    const item: RepositoryItem = {
      id: generateUuid(),
      title: input.title.trim(),
      item_type: input.itemType,
      authors: input.authors.filter(Boolean),
      orcid_ids: (input.orcidIds ?? []).filter(Boolean),
      department: input.department.trim(),
      publication_year: input.publicationYear,
      abstract: input.abstract.trim(),
      doi: input.doi?.trim() ?? '',
      license: input.license || 'CC-BY-4.0',
      file_url: input.fileUrl.trim(),
      ror_id: input.rorId?.trim() ?? '',
      ror_name: input.rorName?.trim() ?? '',
      credit_roles: input.creditRoles ?? [],
      supplements: input.supplements ?? [],
      funder_name: input.funderName?.trim() ?? '',
      grant_number: input.grantNumber?.trim() ?? '',
      openalex_work_id: input.openAlexWorkId?.trim() ?? '',
      tombstone_status: 'Active',
      submitted_by: actor.id,
      status: isStaff ? 'Published' : 'PendingReview',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      repository_items: [item, ...(this.db.repository_items ?? [])],
    });
    return item;
  }

  async reviewRepositoryItem(
    itemId: string,
    status: 'Published' | 'Rejected'
  ): Promise<RepositoryItem> {
    this.requireStaff();
    const items = this.db.repository_items ?? [];
    const target = items.find((i) => i.id === itemId);
    if (!target) throw new Error('Repository item not found.');
    const updated: RepositoryItem = { ...target, status };
    this.writeDb({
      ...this.db,
      repository_items: items.map((i) => (i.id === itemId ? updated : i)),
    });
    return updated;
  }

  async submitIllRequest(input: {
    partnerLibrary: string;
    direction: 'IntraBranchTransit' | 'ExternalILL';
    title: string;
    author: string;
    isbnOrIssn: string;
    notes?: string;
  }): Promise<IllRequest> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to file an Interlibrary Loan request.');
    const now = new Date().toISOString();
    const req: IllRequest = {
      id: generateUuid(),
      member_id: actor.id,
      source_branch_or_library: input.partnerLibrary.trim() || 'DELNET Consortium Desk',
      direction: input.direction,
      book_title: input.title.trim(),
      author: input.author.trim(),
      isbn_issn: input.isbnOrIssn.trim(),
      status: 'Requested',
      staff_notes: input.notes?.trim() ?? '',
      created_at: now,
      updated_at: now,
    };
    this.writeDb({
      ...this.db,
      ill_requests: [req, ...(this.db.ill_requests ?? [])],
    });
    return req;
  }

  async updateIllStatus(
    illId: string,
    status: IllStatus,
    staffNotes = ''
  ): Promise<IllRequest> {
    this.requireStaff();
    const list = this.db.ill_requests ?? [];
    const target = list.find((i) => i.id === illId);
    if (!target) throw new Error('ILL request not found.');
    const updated: IllRequest = {
      ...target,
      status,
      staff_notes: staffNotes.trim() || target.staff_notes,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      ill_requests: list.map((i) => (i.id === illId ? updated : i)),
    });
    return updated;
  }

  async saveWebAnnotation(input: {
    bookId: string;
    motivation: WebAnnotation['motivation'];
    selector: WebAnnotation['target_selector'];
    bodyValue: string;
    visibility: 'Private' | 'Public';
  }): Promise<WebAnnotation> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to create Web Annotations.');
    const ann: WebAnnotation = {
      id: generateUuid(),
      book_id: input.bookId,
      member_id: actor.id,
      motivation: input.motivation,
      target_selector: input.selector,
      body_value: input.bodyValue.trim(),
      body_format: 'text/plain',
      visibility: input.visibility,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      web_annotations: [ann, ...(this.db.web_annotations ?? [])],
    });
    return ann;
  }

  async logReadingSession(input: {
    bookId?: string | null;
    minutesRead: number;
    pagesRead: number;
    notes?: string;
  }): Promise<ReadingLog> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to log reading activity.');
    const today = todayISODate();
    const log: ReadingLog = {
      id: generateUuid(),
      member_id: actor.id,
      book_id: input.bookId ?? null,
      log_date: today,
      minutes_read: Math.max(0, Math.round(input.minutesRead)),
      pages_read: Math.max(0, Math.round(input.pagesRead)),
      notes: input.notes?.trim() ?? '',
      created_at: new Date().toISOString(),
    };
    const nextStreak =
      actor.last_logged_read_date === today
        ? Math.max(1, actor.reading_streak_days ?? 1)
        : (actor.reading_streak_days ?? 0) + 1;
    this.writeDb({
      ...this.db,
      reading_logs: [log, ...(this.db.reading_logs ?? [])],
      members: this.db.members.map((m) =>
        m.id === actor.id
          ? { ...m, reading_streak_days: nextStreak, last_logged_read_date: today }
          : m
      ),
    });
    return log;
  }

  async signEquipmentWaiver(
    equipmentId: string,
    signerName: string,
    signatureDataUrl: string
  ): Promise<EquipmentWaiver> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to sign a digital waiver.');
    const waiver: EquipmentWaiver = {
      id: generateUuid(),
      member_id: actor.id,
      equipment_id: equipmentId,
      waiver_version: 'v1.0',
      signer_name: signerName.trim() || actor.full_name,
      signature_data_url: signatureDataUrl,
      accepted_terms: true,
      signed_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      equipment_waivers: [waiver, ...(this.db.equipment_waivers ?? [])],
    });
    return waiver;
  }

  async returnCopyWithBranch(
    copyId: string,
    returnBranch: string
  ): Promise<{ loan: Loan; assignedHold: Reservation | null; copy: Copy }> {
    const base = await this.returnCopy(copyId);
    const existingCopy = this.db.copies.find((c) => c.id === copyId);
    if (!existingCopy) throw new Error('Copy not found.');
    const homeBranch = existingCopy.branch || 'Main Granthalaya';
    let updatedCopy: Copy;
    if (existingCopy.is_floating) {
      updatedCopy = {
        ...existingCopy,
        branch: returnBranch,
        current_branch: returnBranch,
        transit_status: 'Floating',
        transit_to_branch: null,
        transit_slip_code: null,
      };
    } else if (returnBranch && returnBranch !== homeBranch) {
      updatedCopy = {
        ...existingCopy,
        current_branch: returnBranch,
        transit_status: 'InTransit',
        transit_to_branch: homeBranch,
        transit_slip_code: `TRN-${generateUuid().slice(0, 8).toUpperCase()}`,
        transit_started_at: new Date().toISOString(),
      };
    } else {
      updatedCopy = {
        ...existingCopy,
        current_branch: homeBranch,
        transit_status: 'Shelved',
        transit_to_branch: null,
        transit_slip_code: null,
      };
    }
    this.writeDb({
      ...this.db,
      copies: this.db.copies.map((c) => (c.id === copyId ? updatedCopy : c)),
    });
    return { loan: base.loan, assignedHold: base.assignedHold, copy: updatedCopy };
  }

  async recordPdaPreview(bookId: string): Promise<{
    pdaPreviewCount: number;
    pdaThreshold: number;
    autoPoTriggered: boolean;
  }> {
    const book = this.db.books.find((b) => b.id === bookId);
    if (!book) throw new Error('Book not found.');
    const nextCount = (book.pda_preview_count ?? 0) + 1;
    const threshold = book.pda_threshold ?? 3;
    let autoPoTriggered = false;
    let nextPos = this.db.purchase_orders ?? [];
    if (book.pda_model === 'PDA_Unowned' && nextCount >= threshold) {
      const vendor = (this.db.vendors ?? [])[0];
      const budget = (this.db.fiscal_budgets ?? [])[0];
      if (vendor && budget && !nextPos.some((p) => p.isbn === book.isbn_13)) {
        const unitPrice = book.replacement_cost ?? 950;
        const po: PurchaseOrder = {
          id: generateUuid(),
          po_number: `PDA-${book.id.slice(0, 6).toUpperCase()}`,
          vendor_id: vendor.id,
          budget_id: budget.id,
          title: `${book.title} [Auto-PDA Triggered]`,
          isbn: book.isbn_13,
          quantity: 1,
          unit_price: unitPrice,
          total_cost: unitPrice,
          status: 'Ordered',
          ordered_by: this.currentMemberSync()?.id ?? null,
          received_at: null,
          created_at: new Date().toISOString(),
        };
        nextPos = [po, ...nextPos];
        autoPoTriggered = true;
      }
    }
    this.writeDb({
      ...this.db,
      books: this.db.books.map((b) =>
        b.id === bookId ? { ...b, pda_preview_count: nextCount } : b
      ),
      purchase_orders: nextPos,
    });
    return { pdaPreviewCount: nextCount, pdaThreshold: threshold, autoPoTriggered };
  }

  async submitMakerspaceJob(input: {
    equipmentId: string;
    jobTitle: string;
    estimatedMinutes: number;
    materialGrams: number;
  }): Promise<MakerspaceJob> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to queue a makerspace print job.');
    const item = (this.db.equipment_items ?? []).find((e) => e.id === input.equipmentId);
    const feeRate = item?.filament_fee_per_hour ?? 45;
    const calculatedFee = Number(
      ((input.estimatedMinutes / 60) * feeRate + input.materialGrams * 0.8).toFixed(2)
    );
    const job: MakerspaceJob = {
      id: generateUuid(),
      equipment_id: input.equipmentId,
      member_id: actor.id,
      job_title: input.jobTitle.trim(),
      estimated_minutes: Math.max(5, Math.round(input.estimatedMinutes)),
      material_grams: Math.max(0, input.materialGrams),
      calculated_fee: calculatedFee,
      status: 'Queued',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      makerspace_jobs: [job, ...(this.db.makerspace_jobs ?? [])],
    });
    return job;
  }

  async updateMakerspaceJobStatus(
    jobId: string,
    status: MakerspaceJob['status']
  ): Promise<MakerspaceJob> {
    this.requireStaff();
    const list = this.db.makerspace_jobs ?? [];
    const target = list.find((j) => j.id === jobId);
    if (!target) throw new Error('Makerspace job not found.');
    const updated: MakerspaceJob = { ...target, status };
    this.writeDb({
      ...this.db,
      makerspace_jobs: list.map((j) => (j.id === jobId ? updated : j)),
    });
    return updated;
  }

  async requestHomeboundDelivery(input: {
    copyId?: string | null;
    bookTitle: string;
    routeName?: string;
    notes?: string;
  }): Promise<HomeboundDelivery> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required for homebound delivery.');
    const delivery: HomeboundDelivery = {
      id: generateUuid(),
      member_id: actor.id,
      copy_id: input.copyId ?? null,
      book_title: input.bookTitle.trim(),
      route_name: input.routeName?.trim() || actor.homebound_route || 'City North Route',
      tracking_number: `POST-${generateUuid().slice(0, 6).toUpperCase()}`,
      status: 'Queued',
      scheduled_for: addDays(todayISODate(), 2),
      notes: input.notes?.trim() ?? '',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      homebound_deliveries: [delivery, ...(this.db.homebound_deliveries ?? [])],
    });
    return delivery;
  }

  async updateHomeboundStatus(
    deliveryId: string,
    status: HomeboundDelivery['status']
  ): Promise<HomeboundDelivery> {
    this.requireStaff();
    const list = this.db.homebound_deliveries ?? [];
    const target = list.find((h) => h.id === deliveryId);
    if (!target) throw new Error('Delivery record not found.');
    const updated: HomeboundDelivery = { ...target, status };
    this.writeDb({
      ...this.db,
      homebound_deliveries: list.map((h) => (h.id === deliveryId ? updated : h)),
    });
    return updated;
  }

  async linkHouseholdMember(
    dependentMemberCode: string,
    role: 'Adult' | 'Youth' | 'Minor' = 'Youth'
  ): Promise<Member> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to link household cards.');
    const target = this.db.members.find(
      (m) => m.member_code.toUpperCase() === dependentMemberCode.trim().toUpperCase()
    );
    if (!target) throw new Error(`Member code ${dependentMemberCode} not found.`);
    const updated: Member = {
      ...target,
      household_id: actor.id,
      household_role: role,
    };
    this.writeDb({
      ...this.db,
      members: this.db.members.map((m) => (m.id === target.id ? updated : m)),
    });
    return updated;
  }

  async verifyMarrakeshMember(memberId: string, docNote: string): Promise<Member> {
    this.requireStaff();
    const target = this.db.members.find((m) => m.id === memberId);
    if (!target) throw new Error('Member not found.');
    const updated: Member = {
      ...target,
      marrakesh_verified: true,
      marrakesh_verified_at: new Date().toISOString(),
      marrakesh_doc_note: docNote.trim(),
    };
    this.writeDb({
      ...this.db,
      members: this.db.members.map((m) => (m.id === memberId ? updated : m)),
    });
    return updated;
  }

  async stageMarcRecords(
    sourceFilename: string,
    rawFormat: 'ISO2709' | 'MARCXML',
    records: Array<Record<string, unknown>>
  ): Promise<MarcStagingBatch> {
    const actor = this.requireStaff();
    const matchedCount = records.filter((r) => {
      const isbn = String(r.isbn13 ?? '').trim();
      return isbn && this.db.books.some((b) => b.isbn_13 === isbn);
    }).length;
    const batch: MarcStagingBatch = {
      id: generateUuid(),
      uploaded_by: actor.id,
      source_filename: sourceFilename,
      raw_format: rawFormat,
      records_json: records,
      matched_count: matchedCount,
      status: 'Staged',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      marc_staging_batches: [batch, ...(this.db.marc_staging_batches ?? [])],
    });
    return batch;
  }

  async saveErmLicense(input: {
    packageName: string;
    vendorName: string;
    startDate: string;
    endDate: string;
    annualCost: number;
    illElectronicPermitted: boolean;
    perpetualAccess: boolean;
    termsSummary: string;
  }): Promise<ErmLicense> {
    this.requireStaff();
    const license: ErmLicense = {
      id: generateUuid(),
      package_name: input.packageName.trim(),
      vendor_id: null,
      vendor_name: input.vendorName.trim(),
      start_date: input.startDate,
      end_date: input.endDate,
      annual_cost: input.annualCost,
      ill_electronic_permitted: input.illElectronicPermitted,
      perpetual_access: input.perpetualAccess,
      status: 'Active',
      terms_summary: input.termsSummary.trim(),
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      erm_licenses: [license, ...(this.db.erm_licenses ?? [])],
    });
    return license;
  }

  async importKbartHoldings(
    licenseId: string | null,
    rows: Array<{
      publication_title: string;
      print_identifier: string;
      online_identifier: string;
      date_first_issue_online: string;
      coverage_depth: string;
      embargo_info: string;
      access_type: 'Controlled' | 'OA_Gold' | 'Free_To_Read';
      ill_electronic_permitted: boolean;
    }>
  ): Promise<number> {
    this.requireStaff();
    const now = new Date().toISOString();
    const inserted: KbartHolding[] = rows.map((r) => ({
      id: generateUuid(),
      license_id: licenseId,
      publication_title: r.publication_title,
      print_identifier: r.print_identifier,
      online_identifier: r.online_identifier,
      date_first_issue_online: r.date_first_issue_online,
      coverage_depth: r.coverage_depth,
      embargo_info: r.embargo_info,
      access_type: r.access_type,
      ill_electronic_permitted: r.ill_electronic_permitted,
      created_at: now,
    }));
    this.writeDb({
      ...this.db,
      kbart_holdings: [...inserted, ...(this.db.kbart_holdings ?? [])],
    });
    return inserted.length;
  }

  async runPremisFixityAudit(): Promise<{ checkedObjects: number }> {
    this.requireStaff();
    const objs = this.db.preservation_objects ?? [];
    const now = new Date().toISOString();
    const newEvents: PremisEvent[] = [];
    const updatedObjs = objs.map((obj) => {
      const ok = obj.sha256_checksum.length === 64;
      newEvents.push({
        id: generateUuid(),
        preservation_object_id: obj.id,
        event_type: 'FixityCheck',
        outcome: ok ? 'Success' : 'ChecksumFormatWarning',
        agent: 'Nalanda-PREMIS-Auditor',
        detail: `Verified SHA-256 checksum ${obj.sha256_checksum.slice(0, 12)}...`,
        event_at: now,
      });
      return {
        ...obj,
        fixity_status: (ok ? 'Verified' : 'Warning') as PreservationObject['fixity_status'],
        last_fixity_check_at: now,
      };
    });
    this.writeDb({
      ...this.db,
      preservation_objects: updatedObjs,
      premis_events: [...newEvents, ...(this.db.premis_events ?? [])],
    });
    return { checkedObjects: objs.length };
  }

  async saveOralHistory(input: {
    title: string;
    interviewee: string;
    interviewer: string;
    mediaUrl: string;
    vttTranscript: string;
    entities: string[];
  }): Promise<OralHistory> {
    this.requireStaff();
    const item: OralHistory = {
      id: generateUuid(),
      title: input.title.trim(),
      interviewee: input.interviewee.trim(),
      interviewer: input.interviewer.trim(),
      recorded_date: todayISODate(),
      duration_seconds: 600,
      media_url: input.mediaUrl.trim(),
      vtt_transcript: input.vttTranscript,
      index_segments: [{ timeSec: 0, title: 'Opening Remarks', summary: 'Interview introduction' }],
      entities: input.entities.filter(Boolean),
      is_published: true,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      oral_histories: [item, ...(this.db.oral_histories ?? [])],
    });
    return item;
  }

  async saveArchivalEadNode(input: {
    collectionCode: string;
    parentId?: string | null;
    level: ArchivalEadNode['level'];
    unitTitle: string;
    unitDate: string;
    extent: string;
    scopeNote: string;
  }): Promise<ArchivalEadNode> {
    this.requireStaff();
    const node: ArchivalEadNode = {
      id: generateUuid(),
      collection_code: input.collectionCode.trim() || 'ARC-NAL-01',
      parent_id: input.parentId ?? null,
      level: input.level,
      unit_title: input.unitTitle.trim(),
      unit_date: input.unitDate.trim(),
      extent: input.extent.trim(),
      scope_note: input.scopeNote.trim(),
      iiif_manifest_url: '',
      sort_order: (this.db.archival_ead_nodes ?? []).length + 1,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      archival_ead_nodes: [...(this.db.archival_ead_nodes ?? []), node],
    });
    return node;
  }

  async registerWebAuthnCredential(
    credentialId: string,
    rpId: string,
    deviceLabel: string
  ): Promise<WebAuthnCredential> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to enroll a passkey.');
    const cred: WebAuthnCredential = {
      id: generateUuid(),
      member_id: actor.id,
      credential_id: credentialId,
      device_label: deviceLabel || 'Passkey Authenticator',
      rp_id: rpId,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      webauthn_credentials: [cred, ...(this.db.webauthn_credentials ?? [])],
    });
    return cred;
  }

  async toggleHoldFreeze(
    reservationId: string,
    freeze: boolean,
    frozenUntil: string | null = null
  ): Promise<Reservation> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to update hold status.');
    const existing = this.db.reservations.find((r) => r.id === reservationId);
    if (!existing) throw new Error('Reservation not found.');
    if (existing.member_id !== actor.id && actor.role === 'patron') {
      throw new Error('Only the hold owner or staff may freeze/thaw a hold.');
    }
    const updated: Reservation = {
      ...existing,
      is_frozen: freeze,
      frozen_until: freeze ? frozenUntil : null,
    };
    this.writeDb({
      ...this.db,
      reservations: this.db.reservations.map((r) => (r.id === reservationId ? updated : r)),
    });
    return updated;
  }

  async createReferenceTicket(input: {
    subject: string;
    question: string;
    memberName?: string;
  }): Promise<ReferenceTicket> {
    const actor = this.currentMemberSync();
    const engine = new CatalogSearchEngine(this.db);
    const triage = triageReferenceQuestion(input.subject, input.question, engine.getAll());
    const ticket: ReferenceTicket = {
      id: generateUuid(),
      member_id: actor?.id ?? null,
      member_name: input.memberName?.trim() || actor?.full_name || 'Guest Reader',
      subject: input.subject.trim(),
      question: input.question.trim(),
      category: triage.category,
      priority: triage.priority,
      status: 'Open',
      auto_triage_note: triage.autoTriageNote,
      suggested_book_ids: triage.suggestedBookIds,
      staff_reply: '',
      responded_at: null,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      reference_tickets: [ticket, ...(this.db.reference_tickets ?? [])],
    });
    return ticket;
  }

  async replyReferenceTicket(
    ticketId: string,
    staffReply: string,
    status: ReferenceTicket['status'] = 'Answered'
  ): Promise<ReferenceTicket> {
    this.requireStaff();
    const target = (this.db.reference_tickets ?? []).find((t) => t.id === ticketId);
    if (!target) throw new Error('Reference ticket not found.');
    const updated: ReferenceTicket = {
      ...target,
      staff_reply: staffReply.trim(),
      status,
      responded_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      reference_tickets: (this.db.reference_tickets ?? []).map((t) =>
        t.id === ticketId ? updated : t
      ),
    });
    return updated;
  }

  async saveSubjectGuide(input: {
    title: string;
    subjectArea: string;
    summary: string;
    featuredBookIds: string[];
    externalLinks: Array<{ label: string; url: string }>;
  }): Promise<SubjectGuide> {
    const actor = this.requireStaff();
    const slug = `${input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    const guide: SubjectGuide = {
      id: generateUuid(),
      slug,
      title: input.title.trim(),
      subject_area: input.subjectArea.trim() || 'General',
      curator_name: actor.full_name,
      summary: input.summary.trim(),
      featured_book_ids: input.featuredBookIds,
      external_links: input.externalLinks,
      is_published: true,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      subject_guides: [guide, ...(this.db.subject_guides ?? [])],
    });
    return guide;
  }

  async dispatchCoarNotifyOffer(input: {
    repositoryItemId: string;
    targetInbox: string;
    pattern?: string;
    payload: Record<string, unknown>;
  }): Promise<CoarNotification> {
    this.requireStaff();
    const note: CoarNotification = {
      id: generateUuid(),
      notification_id: String(input.payload.id ?? `urn:uuid:${generateUuid()}`),
      direction: 'Outbound',
      pattern: input.pattern ?? 'Offer / Peer Review Action',
      origin_inbox: 'https://aniket-pandey1.github.io/nalanda-granthalaya/coar-inbox',
      target_inbox: input.targetInbox.trim(),
      object_uri: String((input.payload.object as { id?: string } | undefined)?.id ?? input.repositoryItemId),
      repository_item_id: input.repositoryItemId,
      status: 'Dispatched',
      payload: input.payload,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      coar_notifications: [note, ...(this.db.coar_notifications ?? [])],
    });
    return note;
  }

  async saveSavedSearchAlert(input: {
    label: string;
    queryText: string;
    filtersJson: Record<string, unknown>;
    frequency?: 'Daily' | 'Weekly';
  }): Promise<SavedSearchAlert> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to save search alerts.');
    const alert: SavedSearchAlert = {
      id: generateUuid(),
      member_id: actor.id,
      label: input.label.trim() || input.queryText.trim() || 'Catalog Watch',
      query_text: input.queryText.trim(),
      filters_json: input.filtersJson,
      frequency: input.frequency ?? 'Weekly',
      last_notified_at: null,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      saved_searches: [alert, ...(this.db.saved_searches ?? [])],
    });
    return alert;
  }

  async deleteSavedSearchAlert(id: string): Promise<void> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required.');
    this.writeDb({
      ...this.db,
      saved_searches: (this.db.saved_searches ?? []).filter(
        (s) => !(s.id === id && (s.member_id === actor.id || actor.role !== 'patron'))
      ),
    });
  }

  async saveWebArchiveQa(input: {
    title: string;
    sourceUrl: string;
    mementoUrl: string;
    waczChecksum?: string;
    qaGrade: WebArchiveQaEntry['qa_grade'];
    linkHealth: WebArchiveQaEntry['link_health'];
    qaNotes: string;
  }): Promise<WebArchiveQaEntry> {
    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const entry: WebArchiveQaEntry = {
      id: generateUuid(),
      title: input.title.trim(),
      source_url: input.sourceUrl.trim(),
      memento_url: input.mementoUrl.trim(),
      wacz_checksum: input.waczChecksum?.trim() || 'sha256:pending',
      qa_grade: input.qaGrade,
      link_health: input.linkHealth,
      qa_notes: input.qaNotes.trim(),
      reviewer_name: actor.full_name,
      reviewed_at: now,
      created_at: now,
    };
    this.writeDb({
      ...this.db,
      web_archive_qa: [entry, ...(this.db.web_archive_qa ?? [])],
    });
    return entry;
  }

  async rolloverCourseReserve(
    courseId: string,
    newTerm: string,
    archiveSource = true
  ): Promise<Course> {
    this.requireStaff();
    const src = (this.db.courses ?? []).find((c) => c.id === courseId);
    if (!src) throw new Error('Course not found.');
    const now = new Date().toISOString();
    const rolled: Course = {
      ...src,
      id: generateUuid(),
      term: newTerm.trim(),
      is_active: true,
      is_archived: false,
      archived_at: null,
      created_at: now,
    };
    const srcReserves = (this.db.course_reserve_items ?? []).filter((r) => r.course_id === courseId);
    const copiedReserves: CourseReserveItem[] = srcReserves.map((r) => ({
      ...r,
      id: generateUuid(),
      course_id: rolled.id,
      created_at: now,
    }));
    const nextCourses = (this.db.courses ?? []).map((c) =>
      c.id === courseId && archiveSource
        ? { ...c, is_active: false, is_archived: true, archived_at: now }
        : c
    );
    this.writeDb({
      ...this.db,
      courses: [rolled, ...nextCourses],
      course_reserve_items: [...copiedReserves, ...(this.db.course_reserve_items ?? [])],
    });
    return rolled;
  }

  async incrementRepoMetric(repositoryItemId: string, metric: 'views' | 'downloads'): Promise<void> {
    this.writeDb({
      ...this.db,
      repository_items: (this.db.repository_items ?? []).map((item) =>
        item.id === repositoryItemId
          ? {
              ...item,
              views_count: (item.views_count ?? 0) + (metric === 'views' ? 1 : 0),
              downloads_count: (item.downloads_count ?? 0) + (metric === 'downloads' ? 1 : 0),
            }
          : item
      ),
    });
  }

  async batchUpdateMemberStatus(memberIds: string[], status: Member['status']): Promise<number> {
    this.requireStaff();
    const idSet = new Set(memberIds);
    let updated = 0;
    const nextMembers = this.db.members.map((m) => {
      if (idSet.has(m.id) && m.status !== status) {
        updated += 1;
        return { ...m, status };
      }
      return m;
    });
    this.writeDb({ ...this.db, members: nextMembers });
    return updated;
  }

  async saveLibraryHoliday(input: {
    holidayDate: string;
    title: string;
    branch?: string;
    isRecurringYearly?: boolean;
    closedWeekday?: number | null;
  }): Promise<LibraryHoliday> {
    this.requireStaff();
    const row: LibraryHoliday = {
      id: generateUuid(),
      holiday_date: input.holidayDate,
      title: input.title.trim(),
      branch: input.branch?.trim() || 'All',
      is_recurring_yearly: Boolean(input.isRecurringYearly),
      closed_weekday: input.closedWeekday ?? null,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      library_holidays: [row, ...(this.db.library_holidays ?? [])],
    });
    return row;
  }

  async deleteLibraryHoliday(id: string): Promise<void> {
    this.requireStaff();
    this.writeDb({
      ...this.db,
      library_holidays: (this.db.library_holidays ?? []).filter((h) => h.id !== id),
    });
  }

  async batchUpdateCopies(
    copyIds: string[],
    patch: {
      branch?: string;
      shelfLocation?: string;
      status?: Copy['status'];
      isFloating?: boolean;
    }
  ): Promise<number> {
    this.requireStaff();
    const idSet = new Set(copyIds);
    let updated = 0;
    const nextCopies = this.db.copies.map((c) => {
      if (!idSet.has(c.id)) return c;
      updated += 1;
      return {
        ...c,
        ...(patch.branch?.trim()
          ? { branch: patch.branch.trim(), current_branch: patch.branch.trim() }
          : {}),
        ...(patch.shelfLocation?.trim() ? { shelf_location: patch.shelfLocation.trim() } : {}),
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.isFloating !== undefined ? { is_floating: patch.isFloating } : {}),
      };
    });
    this.writeDb({ ...this.db, copies: nextCopies });
    return updated;
  }

  async logEquipmentMaintenance(input: {
    equipmentId: string;
    actionType: EquipmentMaintenanceLog['action_type'];
    notes: string;
    nextDueDate?: string | null;
  }): Promise<EquipmentMaintenanceLog> {
    const actor = this.requireStaff();
    const now = new Date().toISOString();
    const row: EquipmentMaintenanceLog = {
      id: generateUuid(),
      equipment_id: input.equipmentId,
      performed_by: actor.full_name,
      action_type: input.actionType,
      notes: input.notes.trim(),
      next_due_date: input.nextDueDate ?? null,
      performed_at: now,
    };
    this.writeDb({
      ...this.db,
      equipment_maintenance_logs: [row, ...(this.db.equipment_maintenance_logs ?? [])],
      equipment_items: (this.db.equipment_items ?? []).map((eq) =>
        eq.id === input.equipmentId && input.nextDueDate
          ? { ...eq, next_maintenance_due: input.nextDueDate }
          : eq
      ),
    });
    return row;
  }

  async bookLibrarianAppointment(input: {
    librarianName: string;
    topic: string;
    appointmentDate: string;
    slotTime: string;
    notes?: string;
  }): Promise<LibrarianAppointment> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to schedule a librarian appointment.');
    const row: LibrarianAppointment = {
      id: generateUuid(),
      member_id: actor.id,
      member_name: actor.full_name,
      librarian_name: input.librarianName.trim() || 'Reference Desk Staff',
      topic: input.topic.trim(),
      appointment_date: input.appointmentDate,
      slot_time: input.slotTime,
      status: 'Scheduled',
      notes: input.notes?.trim() ?? '',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      librarian_appointments: [row, ...(this.db.librarian_appointments ?? [])],
    });
    return row;
  }

  async updateAppointmentStatus(
    id: string,
    status: LibrarianAppointment['status']
  ): Promise<LibrarianAppointment> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const target = (this.db.librarian_appointments ?? []).find((a) => a.id === id);
    if (!target) throw new Error('Appointment not found.');
    if (target.member_id !== actor.id && actor.role === 'patron') {
      throw new Error('Only the booking patron or staff can update this appointment.');
    }
    const updated: LibrarianAppointment = { ...target, status };
    this.writeDb({
      ...this.db,
      librarian_appointments: (this.db.librarian_appointments ?? []).map((a) =>
        a.id === id ? updated : a
      ),
    });
    return updated;
  }

  async saveNoticeTemplate(input: {
    templateKey: string;
    subjectTemplate: string;
    bodyTemplate: string;
    channel?: NoticeTemplate['channel'];
    isActive?: boolean;
  }): Promise<NoticeTemplate> {
    this.requireStaff();
    const existing = (this.db.notice_templates ?? []).find(
      (t) => t.template_key === input.templateKey.trim()
    );
    const row: NoticeTemplate = {
      id: existing?.id ?? generateUuid(),
      template_key: input.templateKey.trim(),
      subject_template: input.subjectTemplate.trim(),
      body_template: input.bodyTemplate.trim(),
      channel: input.channel ?? 'Email',
      is_active: input.isActive ?? true,
      updated_at: new Date().toISOString(),
    };
    const next = existing
      ? (this.db.notice_templates ?? []).map((t) => (t.id === row.id ? row : t))
      : [row, ...(this.db.notice_templates ?? [])];
    this.writeDb({ ...this.db, notice_templates: next });
    return row;
  }

  async createAcquisitionClaim(input: {
    targetType: AcquisitionClaim['target_type'];
    targetId: string;
    vendorId?: string | null;
    claimNumber: string;
    edifactMessage: string;
  }): Promise<AcquisitionClaim> {
    this.requireStaff();
    const row: AcquisitionClaim = {
      id: generateUuid(),
      target_type: input.targetType,
      target_id: input.targetId,
      vendor_id: input.vendorId ?? null,
      claim_number: input.claimNumber.trim(),
      edifact_message: input.edifactMessage,
      status: 'Sent',
      claimed_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      acquisition_claims: [row, ...(this.db.acquisition_claims ?? [])],
    });
    return row;
  }

  async requestEmbargoedRepositoryAccess(input: {
    repositoryItemId: string;
    requesterName: string;
    requesterEmail: string;
    justification: string;
  }): Promise<RepositoryAccessRequest> {
    const actor = this.currentMemberSync();
    const row: RepositoryAccessRequest = {
      id: generateUuid(),
      repository_item_id: input.repositoryItemId,
      requester_id: actor?.id ?? null,
      requester_name: input.requesterName.trim() || actor?.full_name || 'Guest Researcher',
      requester_email: input.requesterEmail.trim() || actor?.email || 'researcher@example.edu',
      justification: input.justification.trim(),
      status: 'Pending',
      reviewer_notes: '',
      expires_at: null,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      repository_access_requests: [row, ...(this.db.repository_access_requests ?? [])],
    });
    return row;
  }

  async reviewRepositoryAccessRequest(
    id: string,
    status: RepositoryAccessRequest['status'],
    reviewerNotes: string,
    expiresAt: string | null = null
  ): Promise<RepositoryAccessRequest> {
    this.requireStaff();
    const target = (this.db.repository_access_requests ?? []).find((r) => r.id === id);
    if (!target) throw new Error('Access request not found.');
    const updated: RepositoryAccessRequest = {
      ...target,
      status,
      reviewer_notes: reviewerNotes.trim(),
      expires_at: expiresAt,
    };
    this.writeDb({
      ...this.db,
      repository_access_requests: (this.db.repository_access_requests ?? []).map((r) =>
        r.id === id ? updated : r
      ),
    });
    return updated;
  }

  async logAiProvenanceEvent(input: {
    eventType: AiProvenanceTelemetry['event_type'];
    bookId?: string | null;
    repositoryItemId?: string | null;
    queryTopic: string;
    verificationGrade?: string;
  }): Promise<void> {
    const row: AiProvenanceTelemetry = {
      id: generateUuid(),
      event_type: input.eventType,
      book_id: input.bookId ?? null,
      repository_item_id: input.repositoryItemId ?? null,
      query_topic: input.queryTopic.trim().slice(0, 140),
      verification_grade: input.verificationGrade ?? 'Verified',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      ai_provenance_telemetry: [row, ...(this.db.ai_provenance_telemetry ?? [])].slice(0, 100),
    });
  }

  async stageReservationFulfillment(
    reservationId: string,
    mode: FulfillmentMode,
    lockerCode?: string,
    curbsideBay?: string
  ): Promise<Reservation> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const target = this.db.reservations.find((r) => r.id === reservationId);
    if (!target) throw new Error('Reservation not found.');
    if (target.member_id !== actor.id && actor.role === 'patron') {
      throw new Error('Only the hold patron or staff can update fulfillment routing.');
    }
    const assignedPin =
      mode === 'SmartLocker'
        ? target.pickup_pin || String(100000 + Math.floor(Math.random() * 899999))
        : null;
    const assignedLocker =
      mode === 'SmartLocker' ? lockerCode?.trim() || target.locker_code || 'LKR-A04' : null;
    const updated: Reservation = {
      ...target,
      fulfillment_mode: mode,
      locker_code: assignedLocker,
      pickup_pin: assignedPin,
      curbside_bay: mode === 'Curbside' ? curbsideBay?.trim() || target.curbside_bay || 'Bay #1' : null,
    };
    this.writeDb({
      ...this.db,
      reservations: this.db.reservations.map((r) => (r.id === reservationId ? updated : r)),
    });
    return updated;
  }

  async markCurbsideArrived(reservationId: string, bay = 'Bay #1'): Promise<Reservation> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const target = this.db.reservations.find((r) => r.id === reservationId);
    if (!target) throw new Error('Reservation not found.');
    if (target.member_id !== actor.id && actor.role === 'patron') {
      throw new Error('Not authorized to signal curbside arrival for this hold.');
    }
    const updated: Reservation = {
      ...target,
      fulfillment_mode: 'Curbside',
      curbside_bay: bay.trim() || 'Bay #1',
      curbside_arrived_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      reservations: this.db.reservations.map((r) => (r.id === reservationId ? updated : r)),
    });
    return updated;
  }

  async issueItemRecall(loanId: string, reason: string): Promise<ItemRecall> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to issue a recall.');
    const loan = this.db.loans.find((l) => l.id === loanId);
    if (!loan || (loan.status !== 'Active' && loan.status !== 'Overdue')) {
      throw new Error('Only active or overdue loans can be recalled.');
    }
    const nowIso = new Date().toISOString();
    const copy = this.db.copies.find((c) => c.id === loan.copy_id);
    const shortenedDue = computeRecalledDueDate(
      loan.due_date ?? todayISODate(),
      todayISODate(),
      3,
      copy?.branch ?? 'Main Granthalaya',
      this.db.library_holidays ?? []
    );
    const recall: ItemRecall = {
      id: generateUuid(),
      book_id: loan.book_id,
      copy_id: loan.copy_id ?? '',
      loan_id: loan.id,
      requested_by: actor.id,
      status: 'Active',
      original_due_date: loan.due_date,
      shortened_due_date: shortenedDue,
      notes: reason.trim() || 'Academic demand recall requested.',
      created_at: nowIso,
    };
    const nextLoans = this.db.loans.map((l) =>
      l.id === loan.id
        ? { ...l, recalled_at: nowIso, recall_due_date: shortenedDue, due_date: shortenedDue }
        : l
    );
    this.writeDb({
      ...this.db,
      loans: nextLoans,
      item_recalls: [recall, ...(this.db.item_recalls ?? [])],
      audit_logs: appendAudit(this.db, actor.id, 'INSERT', 'item_recalls', recall.id, { new: recall }, nowIso),
    });
    return recall;
  }

  async createReadingRoomCall(input: {
    bookId?: string | null;
    archivalNodeId?: string | null;
    callNumber: string;
    purpose: string;
    scheduledDate: string;
  }): Promise<ReadingRoomCall> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to submit a Reading Room call slip.');
    const row: ReadingRoomCall = {
      id: generateUuid(),
      member_id: actor.id,
      member_name: actor.full_name,
      book_id: input.bookId ?? null,
      archival_node_id: input.archivalNodeId ?? null,
      call_number: input.callNumber.trim(),
      table_assignment: 'Pending Vault Pull',
      status: 'Requested',
      purpose: input.purpose.trim(),
      scheduled_date: input.scheduledDate,
      checked_in_at: null,
      returned_at: null,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      reading_room_calls: [row, ...(this.db.reading_room_calls ?? [])],
    });
    return row;
  }

  async updateReadingRoomCallStatus(
    id: string,
    status: ReadingRoomCall['status'],
    tableAssignment?: string
  ): Promise<ReadingRoomCall> {
    this.requireStaff();
    const target = (this.db.reading_room_calls ?? []).find((c) => c.id === id);
    if (!target) throw new Error('Reading room call slip not found.');
    const nowIso = new Date().toISOString();
    const updated: ReadingRoomCall = {
      ...target,
      status,
      table_assignment: tableAssignment?.trim() || target.table_assignment,
      checked_in_at: status === 'InReadingRoom' ? nowIso : target.checked_in_at,
      returned_at: status === 'ReturnedToVault' ? nowIso : target.returned_at,
    };
    this.writeDb({
      ...this.db,
      reading_room_calls: (this.db.reading_room_calls ?? []).map((c) => (c.id === id ? updated : c)),
    });
    return updated;
  }

  async recordCirculationOverride(input: {
    memberId?: string | null;
    bookId?: string | null;
    copyId?: string | null;
    overrideCode: CirculationOverride['override_code'];
    reason: string;
  }): Promise<CirculationOverride> {
    const staff = this.requireStaff();
    const check = validateOverrideReasonCode(input.overrideCode, input.reason);
    if (!check.valid) throw new Error(check.error);
    const nowIso = new Date().toISOString();
    const row: CirculationOverride = {
      id: generateUuid(),
      staff_id: staff.id,
      member_id: input.memberId ?? null,
      book_id: input.bookId ?? null,
      copy_id: input.copyId ?? null,
      override_code: input.overrideCode,
      reason: input.reason.trim(),
      metadata_json: { actor_code: staff.member_code },
      created_at: nowIso,
    };
    this.writeDb({
      ...this.db,
      circulation_overrides: [row, ...(this.db.circulation_overrides ?? [])],
      audit_logs: appendAudit(this.db, staff.id, 'INSERT', 'circulation_overrides', row.id, { new: row }, nowIso),
    });
    return row;
  }

  async publishRepositoryVersion(input: {
    parentItemId: string;
    newTitle?: string;
    abstract: string;
    versionNotes: string;
    doi?: string;
  }): Promise<RepositoryItem> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required to publish a repository version.');
    const parent = (this.db.repository_items ?? []).find((r) => r.id === input.parentItemId);
    if (!parent) throw new Error('Parent repository record not found.');
    const nextVersion = (parent.version_number ?? 1) + 1;
    const conceptDoi = parent.concept_doi || parent.doi;
    const row: RepositoryItem = {
      ...parent,
      id: generateUuid(),
      title: input.newTitle?.trim() || parent.title,
      abstract: input.abstract.trim() || parent.abstract,
      doi: input.doi?.trim() || `${conceptDoi}.v${nextVersion}`,
      concept_doi: conceptDoi,
      version_number: nextVersion,
      parent_item_id: parent.id,
      version_notes: input.versionNotes.trim() || `Published revision v${nextVersion}`,
      submitted_by: actor.id,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      repository_items: [row, ...(this.db.repository_items ?? [])],
    });
    return row;
  }

  async updateRepositoryRetractionStatus(
    id: string,
    status: NonNullable<RepositoryItem['retraction_status']>,
    noticeUrl: string
  ): Promise<RepositoryItem> {
    const target = (this.db.repository_items ?? []).find((r) => r.id === id);
    if (!target) throw new Error('Repository item not found.');
    const updated: RepositoryItem = {
      ...target,
      retraction_status: status,
      retraction_notice_url: noticeUrl.trim(),
    };
    this.writeDb({
      ...this.db,
      repository_items: (this.db.repository_items ?? []).map((r) => (r.id === id ? updated : r)),
    });
    return updated;
  }

  async savePatronConsent(
    purpose: PatronConsentRecord['purpose'],
    granted: boolean
  ): Promise<PatronConsentRecord> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to save consent preferences.');
    const nowIso = new Date().toISOString();
    const existing = (this.db.patron_consent_records ?? []).find(
      (c) => c.member_id === actor.id && c.purpose === purpose
    );
    const row: PatronConsentRecord = {
      id: existing?.id ?? generateUuid(),
      member_id: actor.id,
      purpose,
      granted,
      updated_at: nowIso,
    };
    const nextConsents = existing
      ? (this.db.patron_consent_records ?? []).map((c) => (c.id === row.id ? row : c))
      : [row, ...(this.db.patron_consent_records ?? [])];
    this.writeDb({
      ...this.db,
      patron_consent_records: nextConsents,
    });
    return row;
  }

  async executeDpdpErasure(): Promise<{ erasedLoans: number; erasedNotes: number }> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required for DPDP §8(7) / GDPR Art. 17 erasure.');
    let erasedLoans = 0;
    const nextLoans = this.db.loans.map((l) => {
      if (l.member_id === actor.id && l.status === 'Returned') {
        erasedLoans += 1;
        return { ...l, member_id: null, is_anonymized: true, request_notes: '' };
      }
      return l;
    });
    const beforeNotes = (this.db.patron_book_notes ?? []).length;
    const nextNotes = (this.db.patron_book_notes ?? []).filter((n) => n.member_id !== actor.id);
    const erasedNotes = beforeNotes - nextNotes.length;
    const nextMembers = this.db.members.map((m) =>
      m.id === actor.id ? { ...m, auto_purge_loan_history: true } : m
    );
    this.writeDb({
      ...this.db,
      loans: nextLoans,
      patron_book_notes: nextNotes,
      members: nextMembers,
      reading_logs: (this.db.reading_logs ?? []).filter((rl) => rl.member_id !== actor.id),
      saved_searches: (this.db.saved_searches ?? []).filter((ss) => ss.member_id !== actor.id),
    });
    return { erasedLoans, erasedNotes };
  }

  async updateLoanClaimStatus(
    loanId: string,
    action: 'ClaimsReturned' | 'DeclaredLost' | 'AgedToLost' | 'FoundInLibrary' | 'PaidReplacement',
    replacementFee?: number
  ): Promise<Loan> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Authentication required.');
    const loan = this.db.loans.find((l) => l.id === loanId);
    if (!loan) throw new Error('Loan not found.');
    const book = this.db.books.find((b) => b.id === loan.book_id);
    const billing = evaluateLostReplacementBilling(loan.due_date, book?.replacement_cost);
    const feeAmount =
      action === 'DeclaredLost' || action === 'AgedToLost'
        ? replacementFee ?? billing.totalCharge
        : 0;
    const nowIso = new Date().toISOString();

    const updatedLoan: Loan = {
      ...loan,
      claim_status: action === 'FoundInLibrary' || action === 'PaidReplacement' ? 'Resolved' : action,
      claimed_returned_at: action === 'ClaimsReturned' ? nowIso : loan.claimed_returned_at ?? null,
      replacement_fee_billed: feeAmount > 0 ? feeAmount : loan.replacement_fee_billed ?? 0,
      status: action === 'FoundInLibrary' || action === 'PaidReplacement' ? 'Returned' : loan.status,
      returned_date:
        action === 'FoundInLibrary' || action === 'PaidReplacement'
          ? nowIso.slice(0, 10)
          : loan.returned_date,
    };

    const nextCopies = loan.copy_id
      ? this.db.copies.map((c) => {
          if (c.id !== loan.copy_id) return c;
          if (action === 'DeclaredLost' || action === 'AgedToLost') return { ...c, status: 'Lost' as const };
          if (action === 'FoundInLibrary') return { ...c, status: 'Available' as const };
          return c;
        })
      : this.db.copies;

    const nextFines =
      feeAmount > 0 && loan.member_id
        ? [
            {
              id: generateUuid(),
              loan_id: loan.id,
              member_id: loan.member_id,
              amount: feeAmount,
              paid_amount: 0,
              currency: this.db.library_settings.currency,
              status: 'Unpaid' as const,
              assessed_at: nowIso,
              settled_at: null,
              settled_by: null,
              notes: `${action} replacement cost + processing charge`,
            },
            ...this.db.fines,
          ]
        : this.db.fines;

    this.writeDb({
      ...this.db,
      loans: this.db.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
      copies: nextCopies,
      fines: nextFines,
    });
    return updatedLoan;
  }

  async placeGroupHold(
    workGroupId: string,
    bookIds: string[]
  ): Promise<{ reservation: Reservation; queuePosition: number }> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to place a group hold.');
    const targetBookId = selectBestAvailableGroupBookId(
      bookIds.map((id) => ({ id })),
      this.db.copies
    );
    if (!targetBookId) throw new Error('No edition available in title group.');
    const res = placeHold(this.db, { bookId: targetBookId, memberId: actor.id });
    const tagged: Reservation = { ...res.reservation, work_group_id: workGroupId, is_group_hold: true };
    const nextDb: LibraryDatabase = {
      ...res.db,
      reservations: res.db.reservations.map((r) => (r.id === tagged.id ? tagged : r)),
    };
    this.writeDb(nextDb);
    return { reservation: tagged, queuePosition: res.queuePosition };
  }

  async moveHoldTarget(
    reservationId: string,
    targetBookId: string,
    targetCopyId?: string | null
  ): Promise<Reservation> {
    this.requireStaff();
    const res = this.db.reservations.find((r) => r.id === reservationId);
    if (!res) throw new Error('Reservation not found.');
    const updated: Reservation = {
      ...res,
      book_id: targetBookId,
      assigned_copy_id: targetCopyId ?? res.assigned_copy_id,
    };
    this.writeDb({
      ...this.db,
      reservations: this.db.reservations.map((r) => (r.id === reservationId ? updated : r)),
    });
    return updated;
  }

  async createProxyAuthorization(input: {
    proxyMemberId: string;
    proxyName: string;
    canCheckout: boolean;
    canPickupHolds: boolean;
    expiresAt: string;
  }): Promise<ProxyAuthorization> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to designate a proxy borrower.');
    const token = `PROXY-${Math.floor(1000 + Math.random() * 9000)}`;
    const row: ProxyAuthorization = {
      id: generateUuid(),
      patron_id: actor.id,
      proxy_member_id: input.proxyMemberId,
      proxy_name: input.proxyName.trim(),
      pickup_token: token,
      can_checkout: input.canCheckout,
      can_pickup_holds: input.canPickupHolds,
      expires_at: input.expiresAt,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      proxy_authorizations: [row, ...(this.db.proxy_authorizations ?? [])],
    });
    return row;
  }

  async revokeProxyAuthorization(id: string): Promise<ProxyAuthorization> {
    const existing = (this.db.proxy_authorizations ?? []).find((p) => p.id === id);
    if (!existing) throw new Error('Proxy authorization not found.');
    const updated: ProxyAuthorization = { ...existing, is_active: false };
    this.writeDb({
      ...this.db,
      proxy_authorizations: (this.db.proxy_authorizations ?? []).map((p) => (p.id === id ? updated : p)),
    });
    return updated;
  }

  async createArticleRequest(input: {
    bookId: string;
    chapterOrArticle: string;
    pageRange: string;
    purpose: string;
  }): Promise<ArticleRequest> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to submit a chapter scan request.');
    const row: ArticleRequest = {
      id: generateUuid(),
      book_id: input.bookId,
      member_id: actor.id,
      member_name: actor.full_name,
      chapter_or_article: input.chapterOrArticle.trim(),
      page_range: input.pageRange.trim(),
      purpose: input.purpose.trim(),
      status: 'Pending',
      scan_url: '',
      expires_at: addDays(todayISODate(), 7),
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      article_requests: [row, ...(this.db.article_requests ?? [])],
    });
    return row;
  }

  async updateArticleRequestStatus(
    id: string,
    status: ArticleRequest['status'],
    scanUrl?: string
  ): Promise<ArticleRequest> {
    this.requireStaff();
    const existing = (this.db.article_requests ?? []).find((a) => a.id === id);
    if (!existing) throw new Error('Article scan request not found.');
    const updated: ArticleRequest = {
      ...existing,
      status,
      scan_url: scanUrl?.trim() || existing.scan_url || (status === 'Ready' ? `https://aniket-pandey1.github.io/nalanda-granthalaya/#doc-delivery/${id.slice(0, 8)}` : ''),
      expires_at: status === 'Ready' ? addDays(todayISODate(), 7) : existing.expires_at,
    };
    this.writeDb({
      ...this.db,
      article_requests: (this.db.article_requests ?? []).map((a) => (a.id === id ? updated : a)),
    });
    return updated;
  }

  async openPosShift(input: { registerName: string; openingFloat: number; notes?: string }): Promise<PosShift> {
    const staff = this.requireStaff();
    const row: PosShift = {
      id: generateUuid(),
      register_name: input.registerName.trim() || 'Main Circulation Desk Till #1',
      staff_id: staff.id,
      staff_name: staff.full_name,
      opening_float: input.openingFloat,
      cash_collected: 0,
      upi_collected: 0,
      card_collected: 0,
      expected_closing_cash: input.openingFloat,
      actual_counted_cash: null,
      variance: 0,
      status: 'Open',
      opened_at: new Date().toISOString(),
      closed_at: null,
      notes: input.notes?.trim() ?? '',
    };
    this.writeDb({ ...this.db, pos_shifts: [row, ...(this.db.pos_shifts ?? [])] });
    return row;
  }

  async closePosShift(id: string, actualCountedCash: number, notes?: string): Promise<PosShift> {
    this.requireStaff();
    const existing = (this.db.pos_shifts ?? []).find((s) => s.id === id);
    if (!existing) throw new Error('POS shift not found.');
    const summary = summarizePosShift(
      existing.opening_float,
      existing.cash_collected,
      existing.upi_collected,
      existing.card_collected,
      actualCountedCash
    );
    const updated: PosShift = {
      ...existing,
      expected_closing_cash: summary.expectedClosingCash,
      actual_counted_cash: actualCountedCash,
      variance: summary.variance,
      status: 'Closed',
      closed_at: new Date().toISOString(),
      notes: notes?.trim() || existing.notes,
    };
    this.writeDb({
      ...this.db,
      pos_shifts: (this.db.pos_shifts ?? []).map((s) => (s.id === id ? updated : s)),
    });
    return updated;
  }

  async executeFiscalYearRollover(
    targetYear: string,
    rolloverEncumbrances: boolean,
    carryOverPct: number,
    inflationPct = 5
  ): Promise<FiscalBudget[]> {
    this.requireStaff();
    const lines = simulateFiscalYearRollover(
      this.db.fiscal_budgets ?? [],
      this.db.purchase_orders ?? [],
      {
        targetYear,
        rolloverEncumbrances,
        carryOverFreeBalancePct: carryOverPct,
        inflationBufferPct: inflationPct,
      }
    );
    const nowIso = new Date().toISOString();
    const created: FiscalBudget[] = lines.map((line) => ({
      id: generateUuid(),
      fiscal_year: targetYear.trim(),
      department: line.department,
      branch: line.branch,
      allocated_amount: line.nextYearAllocated,
      encumbered_amount: line.rolledEncumbrances,
      spent_amount: 0,
      currency: line.currency,
      created_at: nowIso,
    }));
    this.writeDb({
      ...this.db,
      fiscal_budgets: [...created, ...(this.db.fiscal_budgets ?? [])],
    });
    return created;
  }

  async softDeleteBook(bookId: string): Promise<Book> {
    const staff = this.requireStaff();
    const target = this.db.books.find((b) => b.id === bookId);
    if (!target) throw new Error('Book not found.');
    const nowIso = new Date().toISOString();
    const updated: Book = { ...target, is_archived: true, deleted_at: nowIso, deleted_by: staff.id, updated_at: nowIso };
    this.writeDb({ ...this.db, books: this.db.books.map((b) => (b.id === bookId ? updated : b)) });
    return updated;
  }

  async restoreDeletedBook(bookId: string): Promise<Book> {
    this.requireStaff();
    const target = this.db.books.find((b) => b.id === bookId);
    if (!target) throw new Error('Deleted record not found.');
    const updated: Book = {
      ...target,
      is_archived: false,
      deleted_at: null,
      deleted_by: null,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({ ...this.db, books: this.db.books.map((b) => (b.id === bookId ? updated : b)) });
    return updated;
  }

  async recordConservationTreatment(input: {
    bookId?: string | null;
    copyId?: string | null;
    archivalNodeId?: string | null;
    treatmentType: ConservationTreatment['treatment_type'];
    vaultTempC: number;
    vaultRhPct: number;
    conditionBefore: string;
    conditionAfter: string;
    notes: string;
  }): Promise<ConservationTreatment> {
    const staff = this.requireStaff();
    const row: ConservationTreatment = {
      id: generateUuid(),
      book_id: input.bookId ?? null,
      copy_id: input.copyId ?? null,
      archival_node_id: input.archivalNodeId ?? null,
      treatment_type: input.treatmentType,
      vault_temp_c: input.vaultTempC,
      vault_rh_pct: input.vaultRhPct,
      condition_before: input.conditionBefore.trim(),
      condition_after: input.conditionAfter.trim(),
      technician: staff.full_name,
      notes: input.notes.trim(),
      performed_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      conservation_treatments: [row, ...(this.db.conservation_treatments ?? [])],
    });
    return row;
  }

  async tombstoneRepositoryItem(id: string, reason: string): Promise<RepositoryItem> {
    this.requireStaff();
    const target = (this.db.repository_items ?? []).find((r) => r.id === id);
    if (!target) throw new Error('Repository item not found.');
    const updated: RepositoryItem = {
      ...target,
      tombstone_status: 'Tombstoned',
      tombstone_reason: reason.trim() || 'Withdrawn with persistent DOI tombstone.',
      tombstoned_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      repository_items: (this.db.repository_items ?? []).map((r) => (r.id === id ? updated : r)),
    });
    return updated;
  }

  async logLinkRotAudit(input: Omit<LinkRotAudit, 'id' | 'checked_at'>): Promise<LinkRotAudit> {
    const row: LinkRotAudit = {
      ...input,
      id: generateUuid(),
      checked_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      link_rot_audits: [row, ...(this.db.link_rot_audits ?? [])],
    });
    return row;
  }

  async issueVirtualLibraryCard(): Promise<Member> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to issue a virtual library card.');
    const updated: Member = {
      ...actor,
      virtual_card_code: actor.virtual_card_code ?? `NL-VC-${actor.id.slice(0, 6).toUpperCase()}`,
      virtual_card_expires_at: addDays(todayISODate(), 90),
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      members: this.db.members.map((m) => (m.id === actor.id ? updated : m)),
    });
    return updated;
  }

  async updatePatronNoticePreferences(prefs: Record<string, unknown>): Promise<Member> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required.');
    const updated: Member = {
      ...actor,
      notice_preferences: prefs,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      members: this.db.members.map((m) => (m.id === actor.id ? updated : m)),
    });
    return updated;
  }

  async placeBatchHoldGroup(bookIds: string[]): Promise<Reservation[]> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required.');
    const batchId = `BATCH-${generateUuid().slice(0, 8).toUpperCase()}`;
    const created: Reservation[] = [];
    let workingDb = this.db;
    for (const bookId of bookIds) {
      try {
        const res = placeHold(workingDb, { memberId: actor.id, bookId });
        const withBatch: Reservation = { ...res.reservation, hold_group_batch_id: batchId };
        workingDb = {
          ...res.db,
          reservations: res.db.reservations.map((r) => (r.id === withBatch.id ? withBatch : r)),
        };
        created.push(withBatch);
      } catch {
        // Skip duplicate active holds
      }
    }
    this.writeDb(workingDb);
    return created;
  }

  async fulfillBatchHoldWinner(reservationId: string): Promise<number> {
    this.requireStaff();
    const { winningId, siblingIdsToCancel } = resolveBatchGroupHoldCompletion(
      reservationId,
      this.db.reservations
    );
    const siblingSet = new Set(siblingIdsToCancel);
    this.writeDb({
      ...this.db,
      reservations: this.db.reservations.map((r) =>
        r.id === winningId
          ? { ...r, status: 'Fulfilled' }
          : siblingSet.has(r.id)
            ? { ...r, status: 'Cancelled' }
            : r
      ),
    });
    return siblingIdsToCancel.length;
  }

  async pseudonymizeClosedLoans(): Promise<number> {
    this.requireStaff();
    let count = 0;
    const loans = this.db.loans.map((l) => {
      if (l.status === 'Returned' && !l.is_anonymized && l.member_id) {
        count += 1;
        return {
          ...l,
          request_notes: computePseudonymizedLoanHash(l.member_id),
          is_anonymized: true,
          member_id: null,
        };
      }
      return l;
    });
    this.writeDb({ ...this.db, loans });
    return count;
  }

  async recordPatronIncident(
    input: Omit<PatronIncident, 'id' | 'reported_by' | 'created_at'>
  ): Promise<PatronIncident> {
    const staff = this.requireStaff();
    const row: PatronIncident = {
      ...input,
      id: generateUuid(),
      reported_by: staff.full_name,
      created_at: new Date().toISOString(),
    };
    this.writeDb({ ...this.db, patron_incidents: [row, ...(this.db.patron_incidents ?? [])] });
    return row;
  }

  async resolvePatronIncident(id: string, status: PatronIncident['status']): Promise<PatronIncident> {
    this.requireStaff();
    const existing = (this.db.patron_incidents ?? []).find((x) => x.id === id);
    if (!existing) throw new Error('Incident not found.');
    const updated: PatronIncident = { ...existing, status };
    this.writeDb({
      ...this.db,
      patron_incidents: (this.db.patron_incidents ?? []).map((x) => (x.id === id ? updated : x)),
    });
    return updated;
  }

  async saveShiftHandover(
    input: Omit<ShiftHandover, 'id' | 'staff_name' | 'created_at'>
  ): Promise<ShiftHandover> {
    const staff = this.requireStaff();
    const row: ShiftHandover = {
      ...input,
      id: generateUuid(),
      staff_name: staff.full_name,
      created_at: new Date().toISOString(),
    };
    this.writeDb({ ...this.db, shift_handovers: [row, ...(this.db.shift_handovers ?? [])] });
    return row;
  }

  async bookMemoryLabStation(
    input: Omit<DiyMemoryLabBooking, 'id' | 'member_id' | 'member_name' | 'status' | 'created_at'>
  ): Promise<DiyMemoryLabBooking> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to book the DIY Memory Lab.');
    const row: DiyMemoryLabBooking = {
      ...input,
      id: generateUuid(),
      member_id: actor.id,
      member_name: actor.full_name,
      status: 'Confirmed',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      diy_memory_lab_bookings: [row, ...(this.db.diy_memory_lab_bookings ?? [])],
    });
    return row;
  }

  async createSerialRoutingList(
    input: Omit<SerialRoutingList, 'id' | 'created_at'>
  ): Promise<SerialRoutingList> {
    this.requireStaff();
    const row: SerialRoutingList = {
      ...input,
      id: generateUuid(),
      created_at: new Date().toISOString(),
    };
    this.writeDb({ ...this.db, serial_routing_lists: [row, ...(this.db.serial_routing_lists ?? [])] });
    return row;
  }

  async advanceSerialRoutingHolder(id: string): Promise<SerialRoutingList> {
    this.requireStaff();
    const existing = (this.db.serial_routing_lists ?? []).find((x) => x.id === id);
    if (!existing) throw new Error('Routing list not found.');
    const nextIdx = (existing.current_holder_idx + 1) % Math.max(1, existing.subscribers.length);
    const updated: SerialRoutingList = { ...existing, current_holder_idx: nextIdx };
    this.writeDb({
      ...this.db,
      serial_routing_lists: (this.db.serial_routing_lists ?? []).map((x) => (x.id === id ? updated : x)),
    });
    return updated;
  }

  async requestAlternativeFormat(input: {
    bookId: string;
    requestedFormat: AlternativeFormatRequest['requested_format'];
  }): Promise<AlternativeFormatRequest> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required.');
    const row: AlternativeFormatRequest = {
      id: generateUuid(),
      book_id: input.bookId,
      member_id: actor.id,
      member_name: actor.full_name,
      requested_format: input.requestedFormat,
      sugamya_reference: `DFI-${Date.now().toString().slice(-6)}`,
      status: 'Pending',
      download_url: '',
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      alternative_format_requests: [row, ...(this.db.alternative_format_requests ?? [])],
    });
    return row;
  }

  async saveBulkEditProfile(
    input: Omit<BulkEditProfile, 'id' | 'last_run_at' | 'created_at'>
  ): Promise<BulkEditProfile> {
    this.requireStaff();
    const row: BulkEditProfile = {
      ...input,
      id: generateUuid(),
      last_run_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    this.writeDb({ ...this.db, bulk_edit_profiles: [row, ...(this.db.bulk_edit_profiles ?? [])] });
    return row;
  }

  async createPreservationTrain(input: {
    trainName: string;
    bookId?: string | null;
    notes: string;
  }): Promise<PreservationTrain> {
    const staff = this.requireStaff();
    const now = new Date().toISOString();
    const row: PreservationTrain = {
      id: generateUuid(),
      train_name: input.trainName.trim(),
      book_id: input.bookId ?? null,
      stage: 'Waitlist',
      technician: staff.full_name,
      notes: input.notes.trim(),
      updated_at: now,
      created_at: now,
    };
    this.writeDb({ ...this.db, preservation_trains: [row, ...(this.db.preservation_trains ?? [])] });
    return row;
  }

  async advancePreservationTrain(id: string): Promise<PreservationTrain> {
    this.requireStaff();
    const existing = (this.db.preservation_trains ?? []).find((t) => t.id === id);
    if (!existing) throw new Error('Preservation train not found.');
    const updated: PreservationTrain = {
      ...existing,
      stage: advancePreservationTrainStage(existing.stage),
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      preservation_trains: (this.db.preservation_trains ?? []).map((t) => (t.id === id ? updated : t)),
    });
    return updated;
  }

  async updateRepositoryReviewDecision(
    id: string,
    status: NonNullable<RepositoryItem['peer_review_status']>,
    reviewerName: string,
    reviewerNotes: string
  ): Promise<RepositoryItem> {
    this.requireStaff();
    const existing = (this.db.repository_items ?? []).find((r) => r.id === id);
    if (!existing) throw new Error('Repository item not found.');
    const updated: RepositoryItem = {
      ...existing,
      peer_review_status: status,
      assigned_reviewer_name: reviewerName.trim(),
      reviewer_notes: reviewerNotes.trim(),
    };
    this.writeDb({
      ...this.db,
      repository_items: (this.db.repository_items ?? []).map((r) => (r.id === id ? updated : r)),
    });
    return updated;
  }

  async trackEresourceOutboundClick(channel: string): Promise<void> {
    const clean = channel.trim() || 'catalog';
    const prev = this.db.library_settings.eresource_click_stats ?? {};
    this.writeDb({
      ...this.db,
      library_settings: {
        ...this.db.library_settings,
        eresource_click_stats: { ...prev, [clean]: (prev[clean] ?? 0) + 1 },
      },
    });
  }

  async selfRenewEcard(): Promise<Member> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required for self-service eCard renewal.');
    const unpaid = getMemberUnpaidFineTotal(actor.id, this.db.fines);
    const check = evaluateEcardSelfRenewalEligibility(actor, unpaid);
    if (!check.eligible) throw new Error(check.reason);
    const nextExpiry = addDays(todayISODate(), 365);
    const updated: Member = {
      ...actor,
      membership_expires_at: nextExpiry,
      virtual_card_code:
        actor.virtual_card_code || `NL-VC-${actor.id.slice(0, 6).toUpperCase()}`,
      virtual_card_expires_at: nextExpiry,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      members: this.db.members.map((m) => (m.id === actor.id ? updated : m)),
    });
    return updated;
  }

  async recordInHouseBookUse(bookId: string): Promise<number> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to record in-house reading room count.');
    let nextCount = 0;
    this.writeDb({
      ...this.db,
      books: this.db.books.map((b) => {
        if (b.id !== bookId) return b;
        nextCount = (b.in_house_use_count ?? 0) + 1;
        return { ...b, in_house_use_count: nextCount };
      }),
    });
    return nextCount;
  }

  async consumeAnalyticsDpBudget(epsilon: number): Promise<{
    dp_epsilon_consumed: number;
    dp_epsilon_budget_total: number;
  }> {
    this.requireStaff();
    const safeEps = Math.max(0.1, Math.min(2.0, epsilon));
    const total = this.db.library_settings.dp_epsilon_budget_total ?? 10;
    const nextConsumed = Number(
      ((this.db.library_settings.dp_epsilon_consumed ?? 0) + safeEps).toFixed(2)
    );
    if (nextConsumed > total) {
      throw new Error('Differential privacy epsilon budget exhausted.');
    }
    this.writeDb({
      ...this.db,
      library_settings: {
        ...this.db.library_settings,
        dp_epsilon_consumed: nextConsumed,
      },
    });
    return { dp_epsilon_consumed: nextConsumed, dp_epsilon_budget_total: total };
  }

  async setReservationPatronExpiry(
    reservationId: string,
    expiresAt: string | null
  ): Promise<Reservation> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required.');
    const existing = this.db.reservations.find((r) => r.id === reservationId);
    if (!existing) throw new Error('Hold reservation not found.');
    const updated: Reservation = { ...existing, patron_expires_at: expiresAt };
    this.writeDb({
      ...this.db,
      reservations: this.db.reservations.map((r) => (r.id === reservationId ? updated : r)),
    });
    return updated;
  }

  async updateRepositoryStmAndEndorsement(
    id: string,
    input: {
      stmPeerReviewTags?: string[];
      unSdgTags?: string[];
      overlayEndorsements?: Array<{ journal: string; summary: string; endorsedAt: string }>;
    }
  ): Promise<RepositoryItem> {
    const existing = (this.db.repository_items ?? []).find((r) => r.id === id);
    if (!existing) throw new Error('Repository item not found.');
    const updated: RepositoryItem = {
      ...existing,
      ...(input.stmPeerReviewTags !== undefined
        ? { stm_peer_review_tags: input.stmPeerReviewTags }
        : {}),
      ...(input.unSdgTags !== undefined ? { un_sdg_tags: input.unSdgTags } : {}),
      ...(input.overlayEndorsements !== undefined
        ? { overlay_endorsements: input.overlayEndorsements }
        : {}),
    };
    this.writeDb({
      ...this.db,
      repository_items: (this.db.repository_items ?? []).map((r) => (r.id === id ? updated : r)),
    });
    return updated;
  }

  async createPrismaCandidate(
    input: Omit<PrismaScreeningRecord, 'id' | 'screened_by' | 'created_at'>
  ): Promise<PrismaScreeningRecord> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required.');
    const row: PrismaScreeningRecord = {
      ...input,
      id: generateUuid(),
      screened_by: actor.full_name,
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      prisma_screening_records: [row, ...(this.db.prisma_screening_records ?? [])],
    });
    return row;
  }

  async updatePrismaStage(
    id: string,
    stage: PrismaScreeningRecord['stage'],
    exclusionReason = ''
  ): Promise<PrismaScreeningRecord> {
    this.requireStaff();
    const existing = (this.db.prisma_screening_records ?? []).find((r) => r.id === id);
    if (!existing) throw new Error('PRISMA candidate not found.');
    const updated: PrismaScreeningRecord = {
      ...existing,
      stage,
      exclusion_reason: exclusionReason,
    };
    this.writeDb({
      ...this.db,
      prisma_screening_records: (this.db.prisma_screening_records ?? []).map((r) =>
        r.id === id ? updated : r
      ),
    });
    return updated;
  }

  async saveConspectusEntry(
    input: Omit<CollectionConspectusEntry, 'id' | 'updated_at'>
  ): Promise<CollectionConspectusEntry> {
    this.requireStaff();
    const row: CollectionConspectusEntry = {
      ...input,
      id: generateUuid(),
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      collection_conspectus: [row, ...(this.db.collection_conspectus ?? [])],
    });
    return row;
  }

  async saveRiskRegisterEntry(
    input: Omit<RiskRegisterEntry, 'id' | 'updated_at'>
  ): Promise<RiskRegisterEntry> {
    this.requireStaff();
    const row: RiskRegisterEntry = {
      ...input,
      id: generateUuid(),
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      risk_register_entries: [row, ...(this.db.risk_register_entries ?? [])],
    });
    return row;
  }

  async resolveRiskEntry(
    id: string,
    status: RiskRegisterEntry['status']
  ): Promise<RiskRegisterEntry> {
    this.requireStaff();
    const existing = (this.db.risk_register_entries ?? []).find((r) => r.id === id);
    if (!existing) throw new Error('Risk register entry not found.');
    const updated: RiskRegisterEntry = {
      ...existing,
      status,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      risk_register_entries: (this.db.risk_register_entries ?? []).map((r) =>
        r.id === id ? updated : r
      ),
    });
    return updated;
  }

  async dispatchCirculationReceipt(input: {
    memberId: string;
    actionType: CirculationEmailReceipt['action_type'];
    bookTitle: string;
    dueDate: string | null;
  }): Promise<CirculationEmailReceipt> {
    this.requireStaff();
    const member = this.db.members.find((m) => m.id === input.memberId);
    const body = buildCirculationReceiptText(
      input.actionType,
      member?.full_name ?? 'Patron',
      input.bookTitle,
      input.dueDate
    );
    const row: CirculationEmailReceipt = {
      id: generateUuid(),
      member_id: input.memberId,
      action_type: input.actionType,
      book_title: input.bookTitle,
      due_date: input.dueDate,
      receipt_body: body,
      sent_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      circulation_email_receipts: [row, ...(this.db.circulation_email_receipts ?? [])],
    });
    return row;
  }

  async addToBookCart(bookId: string, notes = ''): Promise<BookCartItem> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to save books to your Research Bag.');
    const existing = (this.db.book_cart_items ?? []).find(
      (c) => c.member_id === actor.id && c.book_id === bookId
    );
    if (existing) return existing;
    const row: BookCartItem = {
      id: generateUuid(),
      member_id: actor.id,
      book_id: bookId,
      notes: notes.trim(),
      added_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      book_cart_items: [row, ...(this.db.book_cart_items ?? [])],
    });
    return row;
  }

  async removeFromBookCart(bookId: string): Promise<void> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required.');
    this.writeDb({
      ...this.db,
      book_cart_items: (this.db.book_cart_items ?? []).filter(
        (c) => !(c.member_id === actor.id && c.book_id === bookId)
      ),
    });
  }

  async toggleHidePatronNamePreference(hide: boolean): Promise<Member> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required.');
    const updated: Member = {
      ...actor,
      hide_patron_name_on_slips: hide,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      members: this.db.members.map((m) => (m.id === actor.id ? updated : m)),
    });
    return updated;
  }

  async updateRepositoryJavMetadata(
    id: string,
    input: {
      javStage?: RepositoryItem['jav_stage'];
      dataciteRrid?: string;
      dataciteCstr?: string;
      communitySlug?: string | null;
    }
  ): Promise<RepositoryItem> {
    const existing = (this.db.repository_items ?? []).find((r) => r.id === id);
    if (!existing) throw new Error('Repository item not found.');
    const updated: RepositoryItem = {
      ...existing,
      ...(input.javStage !== undefined ? { jav_stage: input.javStage } : {}),
      ...(input.dataciteRrid !== undefined ? { datacite_rrid: input.dataciteRrid } : {}),
      ...(input.dataciteCstr !== undefined ? { datacite_cstr: input.dataciteCstr } : {}),
      ...(input.communitySlug !== undefined ? { community_slug: input.communitySlug } : {}),
    };
    this.writeDb({
      ...this.db,
      repository_items: (this.db.repository_items ?? []).map((r) => (r.id === id ? updated : r)),
    });
    return updated;
  }

  async joinCollectionCommunity(slug: string): Promise<CollectionCommunity> {
    const actor = this.currentMemberSync();
    if (!actor) throw new Error('Sign in required to join a research community.');
    const existing = (this.db.collection_communities ?? []).find((c) => c.slug === slug);
    if (!existing) throw new Error('Community not found.');
    const updated: CollectionCommunity = {
      ...existing,
      member_count: existing.member_count + 1,
    };
    this.writeDb({
      ...this.db,
      collection_communities: (this.db.collection_communities ?? []).map((c) =>
        c.slug === slug ? updated : c
      ),
    });
    return updated;
  }

  async saveArmRemediationRecord(
    input: Omit<AccessibilityRemediationRecord, 'id' | 'created_at'>
  ): Promise<AccessibilityRemediationRecord> {
    this.requireStaff();
    const row: AccessibilityRemediationRecord = {
      ...input,
      id: generateUuid(),
      created_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      accessibility_remediation_records: [
        row,
        ...(this.db.accessibility_remediation_records ?? []),
      ],
    });
    return row;
  }

  async saveEbaAllocation(
    input: Omit<EbaSelectionAllocation, 'id' | 'updated_at'>
  ): Promise<EbaSelectionAllocation> {
    this.requireStaff();
    const row: EbaSelectionAllocation = {
      ...input,
      id: generateUuid(),
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      eba_selection_allocations: [row, ...(this.db.eba_selection_allocations ?? [])],
    });
    return row;
  }

  async selectEbaPermanentTitle(id: string): Promise<EbaSelectionAllocation> {
    this.requireStaff();
    const existing = (this.db.eba_selection_allocations ?? []).find((e) => e.id === id);
    if (!existing) throw new Error('EBA allocation not found.');
    const updated: EbaSelectionAllocation = {
      ...existing,
      selected_permanent: true,
      updated_at: new Date().toISOString(),
    };
    this.writeDb({
      ...this.db,
      eba_selection_allocations: (this.db.eba_selection_allocations ?? []).map((e) =>
        e.id === id ? updated : e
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

  async requestPasswordReset(email: string): Promise<void> {
    const sb = this.client();
    const redirectBase = this.getAuthRedirectUrl();
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: redirectBase ? `${redirectBase}#reset-password` : undefined,
    });
    if (error) throw new Error(error.message);
  }

  async updateAccountPassword(newPassword: string): Promise<void> {
    const sb = this.client();
    if (newPassword.trim().length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const { error } = await sb.auth.updateUser({ password: newPassword });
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
      reviewsRes,
      suggestionsRes,
      upvotesRes,
      spacesRes,
      spaceBookingsRes,
      spaceAvailRes,
      eventsRes,
      eventRsvpsRes,
      eventCountsRes,
      discussionsRes,
      donationsRes,
      notesRes,
      stocktakeRes,
      conditionLogsRes,
      notifRes,
      auditRes,
      authorityRes,
      relationsRes,
      exhibitsRes,
      exhibitItemsRes,
      challengesRes,
      challengeEntriesRes,
      cdlLoansRes,
      anonStatsRes,
      equipmentItemsRes,
      equipmentLoansRes,
      coursesRes,
      courseReservesRes,
      vendorsRes,
      budgetsRes,
      posRes,
      serialSubsRes,
      serialIssuesRes,
      repoRes,
      illRes,
      webAnnotationsRes,
      oralHistoriesRes,
      archivalEadRes,
      readingLogsRes,
      equipmentWaiversRes,
      homeboundRes,
      marcBatchesRes,
      ermLicensesRes,
      kbartRes,
      counterRes,
      preservationRes,
      premisRes,
      makerspaceJobsRes,
      webauthnRes,
      guidesRes,
      coarRes,
      ticketsRes,
      savedSearchRes,
      webArchiveQaRes,
      holidaysRes,
      equipMaintRes,
      appointmentsRes,
      noticeTemplatesRes,
      acqClaimsRes,
      repoAccessReqRes,
      aiTelemetryRes,
      itemRecallsRes,
      rrCallsRes,
      circOverridesRes,
      consentsRes,
      proxiesRes,
      articlesRes,
      posShiftsRes,
      conservationRes,
      linkRotRes,
      incidentsRes,
      handoversRes,
      memoryLabRes,
      routingListsRes,
      altFormatsRes,
      bulkProfilesRes,
      preservTrainsRes,
      equipmentBundlesRes,
      prismaRes,
      conspectusRes,
      riskRes,
      emailReceiptsRes,
      armRes,
      cartRes,
      communitiesRes,
      ebaRes,
    ] = await Promise.all([
      sb
        .from('books')
        .select(
          'id,isbn_13,isbn_10,title,authors,publisher,pub_year,edition,genres,tags,concept_tags,language,format,synopsis,cover_url,digital_url,call_number,replacement_cost,is_archived,work_group_id,mood_tags,pace,content_warnings,accessibility_features,iiif_manifest_url,doi,open_alex_id,exam_tracks,reading_level,is_cdl_restricted,translit_search,a11y_schema,page_list_count,print_page_map,media_overlay_smil,lrm_work_uri,lrm_expression_notes,lrm_relator_role,pda_model,pda_preview_count,pda_threshold,ocr_pages,georef_gcps,series_name,series_position,tk_labels,external_link_health,memento_url,cultural_protocol,shelving_hold_policy,hard_due_date,bookplate_donor,bookplate_endowment,is_challenged,challenge_context,openaire_grant_id,in_library_use_only,in_house_use_count,audio_duration_minutes,isbdm_statement,fast_add_profile,deleted_at,deleted_by,created_at,updated_at'
        )
        .order('created_at', { ascending: false }),
      sb.from('copies').select('*').order('copy_code', { ascending: true }),
      sb.from('library_settings').select('*').eq('id', 1).single(),
      (sb as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown[]; error: { message: string } | null }>;
      }).rpc('search_books', {
        p_query: filters?.query ?? '',
        p_genre: filters?.genre ?? 'all',
        p_availability: filters?.availability ?? 'all',
        p_language: filters?.language ?? 'all',
        p_format: filters?.format ?? 'all',
        p_year_min: filters?.yearMin ?? null,
        p_year_max: filters?.yearMax ?? null,
        p_include_archived: filters?.includeArchived ?? false,
        p_sort_by: filters?.sortBy ?? 'relevance',
        p_limit: filters?.pageSize ?? 200,
        p_offset: filters?.pageSize ? ((filters.page ?? 1) - 1) * filters.pageSize : 0,
      }),
      member ? sb.from('members').select('*').order('member_code', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('loans').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('reservations').select('*').order('requested_at', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('fines').select('*').order('assessed_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('reading_lists').select('*') : Promise.resolve({ data: [], error: null }),
      sb.from('book_reviews').select('*').order('created_at', { ascending: false }),
      member ? sb.from('book_suggestions').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('suggestion_upvotes').select('*') : Promise.resolve({ data: [], error: null }),
      sb.from('study_spaces').select('*').order('space_code', { ascending: true }),
      member ? sb.from('space_bookings').select('*').order('booking_date', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      (sb as unknown as {
        rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown[]; error: { message: string } | null }>;
      }).rpc('get_space_slot_availability', { p_date: todayISODate() }),
      sb.from('library_events').select('*').order('starts_at', { ascending: true }),
      member ? sb.from('event_rsvps').select('*') : Promise.resolve({ data: [], error: null }),
      (sb as unknown as {
        rpc: (fn: string) => Promise<{ data: unknown[]; error: { message: string } | null }>;
      }).rpc('get_event_rsvp_counts'),
      sb.from('club_discussions').select('*').order('created_at', { ascending: true }),
      member ? sb.from('book_donations').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('patron_book_notes').select('*').order('updated_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('stocktake_audits').select('*').order('created_at', { ascending: false }).limit(30) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('copy_condition_logs').select('*').order('created_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      isAdmin ? sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200) : Promise.resolve({ data: [], error: null }),
      sb.from('authority_terms').select('*').order('authorized_term', { ascending: true }),
      sb.from('book_relations').select('*'),
      sb.from('library_exhibits').select('*').order('created_at', { ascending: false }),
      sb.from('exhibit_items').select('*').order('display_order', { ascending: true }),
      sb.from('reading_challenges').select('*').order('year', { ascending: false }),
      member ? sb.from('challenge_entries').select('*') : Promise.resolve({ data: [], error: null }),
      member ? sb.from('cdl_loans').select('*').order('checked_out_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      sb.from('anonymous_circulation_stats').select('*').order('stat_month', { ascending: false }).limit(100),
      sb.from('equipment_items').select('*').order('asset_code', { ascending: true }),
      member ? sb.from('equipment_loans').select('*').order('checked_out_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      sb.from('courses').select('*').order('course_code', { ascending: true }),
      sb.from('course_reserve_items').select('*'),
      isStaff ? sb.from('vendors').select('*').order('name', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('fiscal_budgets').select('*').order('department', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('purchase_orders').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('serial_subscriptions').select('*').order('title', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('serial_issues').select('*').order('expected_date', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      sb.from('repository_items').select('*').order('created_at', { ascending: false }),
      member ? sb.from('ill_requests').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      sb.from('web_annotations').select('*').order('created_at', { ascending: false }),
      sb.from('oral_histories').select('*').order('created_at', { ascending: false }),
      sb.from('archival_ead_nodes').select('*').order('sort_order', { ascending: true }),
      member ? sb.from('reading_logs').select('*').order('log_date', { ascending: false }).limit(120) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('equipment_waivers').select('*').order('signed_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('homebound_deliveries').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('marc_staging_batches').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('erm_licenses').select('*').order('end_date', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      sb.from('kbart_holdings').select('*').order('publication_title', { ascending: true }),
      isStaff ? sb.from('counter_usage_reports').select('*').order('reporting_period', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('preservation_objects').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('premis_events').select('*').order('event_at', { ascending: false }).limit(150) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('makerspace_jobs').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('webauthn_credentials').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      sb.from('subject_guides').select('*').order('created_at', { ascending: false }),
      sb.from('coar_notifications').select('*').order('created_at', { ascending: false }).limit(50),
      member ? sb.from('reference_tickets').select('*').order('created_at', { ascending: false }).limit(80) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('saved_searches').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      sb.from('web_archive_qa').select('*').order('reviewed_at', { ascending: false }).limit(50),
      sb.from('library_holidays').select('*').order('holiday_date', { ascending: true }),
      member ? sb.from('equipment_maintenance_logs').select('*').order('performed_at', { ascending: false }).limit(60) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('librarian_appointments').select('*').order('appointment_date', { ascending: true }).limit(60) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('notice_templates').select('*').order('template_key', { ascending: true }) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('acquisition_claims').select('*').order('claimed_at', { ascending: false }).limit(60) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('repository_access_requests').select('*').order('created_at', { ascending: false }).limit(60) : Promise.resolve({ data: [], error: null }),
      sb.from('ai_provenance_telemetry').select('*').order('created_at', { ascending: false }).limit(80),
      member ? sb.from('item_recalls').select('*').order('created_at', { ascending: false }).limit(60) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('reading_room_calls').select('*').order('created_at', { ascending: false }).limit(80) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('circulation_overrides').select('*').order('created_at', { ascending: false }).limit(80) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('patron_consent_records').select('*') : Promise.resolve({ data: [], error: null }),
      member ? sb.from('proxy_authorizations').select('*').order('created_at', { ascending: false }).limit(40) : Promise.resolve({ data: [], error: null }),
      member ? sb.from('article_requests').select('*').order('created_at', { ascending: false }).limit(60) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('pos_shifts').select('*').order('opened_at', { ascending: false }).limit(30) : Promise.resolve({ data: [], error: null }),
      sb.from('conservation_treatments').select('*').order('performed_at', { ascending: false }).limit(60),
      sb.from('link_rot_audits').select('*').order('checked_at', { ascending: false }).limit(60),
      isStaff ? sb.from('patron_incidents').select('*').order('created_at', { ascending: false }).limit(60) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('shift_handovers').select('*').order('created_at', { ascending: false }).limit(40) : Promise.resolve({ data: [], error: null }),
      isStaff
        ? sb.from('diy_memory_lab_bookings').select('*').order('created_at', { ascending: false }).limit(60)
        : member
          ? sb.from('diy_memory_lab_bookings').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).limit(30)
          : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('serial_routing_lists').select('*').order('created_at', { ascending: false }).limit(40) : Promise.resolve({ data: [], error: null }),
      isStaff
        ? sb.from('alternative_format_requests').select('*').order('created_at', { ascending: false }).limit(60)
        : member
          ? sb.from('alternative_format_requests').select('*').eq('member_id', member.id).order('created_at', { ascending: false }).limit(30)
          : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('bulk_edit_profiles').select('*').order('created_at', { ascending: false }).limit(30) : Promise.resolve({ data: [], error: null }),
      isStaff ? sb.from('preservation_trains').select('*').order('updated_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
      sb.from('equipment_bundles').select('*').order('created_at', { ascending: false }).limit(30),
      sb.from('prisma_screening_records').select('*').order('created_at', { ascending: false }).limit(60),
      sb.from('collection_conspectus').select('*').order('updated_at', { ascending: false }).limit(60),
      isStaff ? sb.from('risk_register_entries').select('*').order('updated_at', { ascending: false }).limit(60) : Promise.resolve({ data: [], error: null }),
      isStaff
        ? sb.from('circulation_email_receipts').select('*').order('sent_at', { ascending: false }).limit(60)
        : member
          ? sb.from('circulation_email_receipts').select('*').eq('member_id', member.id).order('sent_at', { ascending: false }).limit(40)
          : Promise.resolve({ data: [], error: null }),
      sb.from('accessibility_remediation_records').select('*').order('created_at', { ascending: false }).limit(60),
      isStaff
        ? sb.from('book_cart_items').select('*').order('added_at', { ascending: false }).limit(80)
        : member
          ? sb.from('book_cart_items').select('*').eq('member_id', member.id).order('added_at', { ascending: false }).limit(50)
          : Promise.resolve({ data: [], error: null }),
      sb.from('collection_communities').select('*').order('member_count', { ascending: false }).limit(30),
      isStaff ? sb.from('eba_selection_allocations').select('*').order('updated_at', { ascending: false }).limit(50) : Promise.resolve({ data: [], error: null }),
    ]);

    if (booksRes.error) throw new Error(booksRes.error.message);
    if (copiesRes.error) throw new Error(copiesRes.error.message);
    if (settingsRes.error) throw new Error(settingsRes.error.message);

    const books = ((booksRes.data ?? []) as Book[]).map((b) => ({
      ...b,
      digital_url: b.digital_url ?? '',
      concept_tags: b.concept_tags ?? [],
    }));
    const copies = (copiesRes.data ?? []) as Copy[];
    const reviews = (reviewsRes.data ?? []) as BookReview[];
    const { copiesByBook, reviewStats } = buildCatalogLookupMaps(copies, reviews);
    const searchRows = (searchRes.data ?? []) as SearchBookRpcRow[];
    const enrichedCatalog = mapSearchRowsToEnriched(searchRows, copiesByBook, reviewStats);

    const totalCatalogMatches =
      searchRows.length > 0 && typeof searchRows[0]?.total_matches === 'number'
        ? Number(searchRows[0].total_matches)
        : enrichedCatalog.length;

    return {
      books,
      copies,
      library_settings: settingsRes.data as LibrarySettings,
      members: isStaff ? ((membersRes.data ?? []) as Member[]) : member ? [member] : [],
      loans: (loansRes.data ?? []) as Loan[],
      reservations: (reservationsRes.data ?? []) as Reservation[],
      fines: (finesRes.data ?? []) as Fine[],
      reading_lists: (readingRes.data ?? []) as ReadingListItem[],
      book_reviews: reviews,
      book_suggestions: (suggestionsRes.data ?? []) as BookSuggestion[],
      suggestion_upvotes: (upvotesRes.data ?? []) as SuggestionUpvote[],
      study_spaces: spacesRes.error ? [] : ((spacesRes.data ?? []) as StudySpace[]),
      space_bookings: spaceBookingsRes.error ? [] : ((spaceBookingsRes.data ?? []) as SpaceBooking[]),
      space_slot_availability: spaceAvailRes.error
        ? []
        : ((spaceAvailRes.data ?? []) as SpaceSlotAvailability[]),
      library_events: eventsRes.error ? [] : ((eventsRes.data ?? []) as LibraryEvent[]),
      event_rsvps: eventRsvpsRes.error ? [] : ((eventRsvpsRes.data ?? []) as EventRsvp[]),
      event_rsvp_counts: eventCountsRes.error
        ? []
        : ((eventCountsRes.data ?? []) as EventRsvpCount[]),
      club_discussions: discussionsRes.error ? [] : ((discussionsRes.data ?? []) as ClubDiscussion[]),
      book_donations: donationsRes.error ? [] : ((donationsRes.data ?? []) as BookDonation[]),
      patron_book_notes: notesRes.error ? [] : ((notesRes.data ?? []) as PatronBookNote[]),
      stocktake_audits: stocktakeRes.error ? [] : ((stocktakeRes.data ?? []) as StocktakeAudit[]),
      copy_condition_logs: conditionLogsRes.error
        ? []
        : ((conditionLogsRes.data ?? []) as CopyConditionLog[]),
      authority_terms: authorityRes.error ? [] : ((authorityRes.data ?? []) as AuthorityTerm[]),
      book_relations: relationsRes.error ? [] : ((relationsRes.data ?? []) as BookRelation[]),
      library_exhibits: exhibitsRes.error ? [] : ((exhibitsRes.data ?? []) as LibraryExhibit[]),
      exhibit_items: exhibitItemsRes.error ? [] : ((exhibitItemsRes.data ?? []) as ExhibitItem[]),
      reading_challenges: challengesRes.error ? [] : ((challengesRes.data ?? []) as ReadingChallenge[]),
      challenge_entries: challengeEntriesRes.error ? [] : ((challengeEntriesRes.data ?? []) as ChallengeEntry[]),
      cdl_loans: cdlLoansRes.error ? [] : ((cdlLoansRes.data ?? []) as CdlLoan[]),
      anonymous_circulation_stats: anonStatsRes.error
        ? []
        : ((anonStatsRes.data ?? []) as AnonymousCirculationStat[]),
      equipment_items: equipmentItemsRes.error ? [] : ((equipmentItemsRes.data ?? []) as EquipmentItem[]),
      equipment_loans: equipmentLoansRes.error ? [] : ((equipmentLoansRes.data ?? []) as EquipmentLoan[]),
      courses: coursesRes.error ? [] : ((coursesRes.data ?? []) as Course[]),
      course_reserve_items: courseReservesRes.error ? [] : ((courseReservesRes.data ?? []) as CourseReserveItem[]),
      vendors: vendorsRes.error ? [] : ((vendorsRes.data ?? []) as Vendor[]),
      fiscal_budgets: budgetsRes.error ? [] : ((budgetsRes.data ?? []) as FiscalBudget[]),
      purchase_orders: posRes.error ? [] : ((posRes.data ?? []) as PurchaseOrder[]),
      serial_subscriptions: serialSubsRes.error ? [] : ((serialSubsRes.data ?? []) as SerialSubscription[]),
      serial_issues: serialIssuesRes.error ? [] : ((serialIssuesRes.data ?? []) as SerialIssue[]),
      repository_items: repoRes.error ? [] : ((repoRes.data ?? []) as RepositoryItem[]),
      ill_requests: illRes.error ? [] : ((illRes.data ?? []) as IllRequest[]),
      web_annotations: webAnnotationsRes.error ? [] : ((webAnnotationsRes.data ?? []) as WebAnnotation[]),
      oral_histories: oralHistoriesRes.error ? [] : ((oralHistoriesRes.data ?? []) as OralHistory[]),
      archival_ead_nodes: archivalEadRes.error ? [] : ((archivalEadRes.data ?? []) as ArchivalEadNode[]),
      reading_logs: readingLogsRes.error ? [] : ((readingLogsRes.data ?? []) as ReadingLog[]),
      equipment_waivers: equipmentWaiversRes.error ? [] : ((equipmentWaiversRes.data ?? []) as EquipmentWaiver[]),
      homebound_deliveries: homeboundRes.error ? [] : ((homeboundRes.data ?? []) as HomeboundDelivery[]),
      marc_staging_batches: marcBatchesRes.error ? [] : ((marcBatchesRes.data ?? []) as MarcStagingBatch[]),
      erm_licenses: ermLicensesRes.error ? [] : ((ermLicensesRes.data ?? []) as ErmLicense[]),
      kbart_holdings: kbartRes.error ? [] : ((kbartRes.data ?? []) as KbartHolding[]),
      counter_usage_reports: counterRes.error ? [] : ((counterRes.data ?? []) as CounterUsageReport[]),
      preservation_objects: preservationRes.error ? [] : ((preservationRes.data ?? []) as PreservationObject[]),
      premis_events: premisRes.error ? [] : ((premisRes.data ?? []) as PremisEvent[]),
      makerspace_jobs: makerspaceJobsRes.error ? [] : ((makerspaceJobsRes.data ?? []) as MakerspaceJob[]),
      webauthn_credentials: webauthnRes.error ? [] : ((webauthnRes.data ?? []) as WebAuthnCredential[]),
      subject_guides: guidesRes.error ? [] : ((guidesRes.data ?? []) as SubjectGuide[]),
      coar_notifications: coarRes.error ? [] : ((coarRes.data ?? []) as CoarNotification[]),
      reference_tickets: ticketsRes.error ? [] : ((ticketsRes.data ?? []) as ReferenceTicket[]),
      saved_searches: savedSearchRes.error ? [] : ((savedSearchRes.data ?? []) as SavedSearchAlert[]),
      web_archive_qa: webArchiveQaRes.error ? [] : ((webArchiveQaRes.data ?? []) as WebArchiveQaEntry[]),
      library_holidays: holidaysRes.error ? [] : ((holidaysRes.data ?? []) as LibraryHoliday[]),
      equipment_maintenance_logs: equipMaintRes.error ? [] : ((equipMaintRes.data ?? []) as EquipmentMaintenanceLog[]),
      librarian_appointments: appointmentsRes.error ? [] : ((appointmentsRes.data ?? []) as LibrarianAppointment[]),
      notice_templates: noticeTemplatesRes.error ? [] : ((noticeTemplatesRes.data ?? []) as NoticeTemplate[]),
      acquisition_claims: acqClaimsRes.error ? [] : ((acqClaimsRes.data ?? []) as AcquisitionClaim[]),
      repository_access_requests: repoAccessReqRes.error ? [] : ((repoAccessReqRes.data ?? []) as RepositoryAccessRequest[]),
      ai_provenance_telemetry: aiTelemetryRes.error ? [] : ((aiTelemetryRes.data ?? []) as AiProvenanceTelemetry[]),
      item_recalls: itemRecallsRes.error ? [] : ((itemRecallsRes.data ?? []) as ItemRecall[]),
      reading_room_calls: rrCallsRes.error ? [] : ((rrCallsRes.data ?? []) as ReadingRoomCall[]),
      circulation_overrides: circOverridesRes.error ? [] : ((circOverridesRes.data ?? []) as CirculationOverride[]),
      patron_consent_records: consentsRes.error ? [] : ((consentsRes.data ?? []) as PatronConsentRecord[]),
      proxy_authorizations: proxiesRes.error ? [] : ((proxiesRes.data ?? []) as ProxyAuthorization[]),
      article_requests: articlesRes.error ? [] : ((articlesRes.data ?? []) as ArticleRequest[]),
      pos_shifts: posShiftsRes.error ? [] : ((posShiftsRes.data ?? []) as PosShift[]),
      conservation_treatments: conservationRes.error ? [] : ((conservationRes.data ?? []) as ConservationTreatment[]),
      link_rot_audits: linkRotRes.error ? [] : ((linkRotRes.data ?? []) as LinkRotAudit[]),
      patron_incidents: incidentsRes.error ? [] : ((incidentsRes.data ?? []) as PatronIncident[]),
      shift_handovers: handoversRes.error ? [] : ((handoversRes.data ?? []) as ShiftHandover[]),
      diy_memory_lab_bookings: memoryLabRes.error ? [] : ((memoryLabRes.data ?? []) as DiyMemoryLabBooking[]),
      serial_routing_lists: routingListsRes.error ? [] : ((routingListsRes.data ?? []) as SerialRoutingList[]),
      alternative_format_requests: altFormatsRes.error ? [] : ((altFormatsRes.data ?? []) as AlternativeFormatRequest[]),
      bulk_edit_profiles: bulkProfilesRes.error ? [] : ((bulkProfilesRes.data ?? []) as BulkEditProfile[]),
      preservation_trains: preservTrainsRes.error ? [] : ((preservTrainsRes.data ?? []) as PreservationTrain[]),
      equipment_bundles: equipmentBundlesRes.error ? [] : ((equipmentBundlesRes.data ?? []) as EquipmentBundle[]),
      prisma_screening_records: prismaRes.error ? [] : ((prismaRes.data ?? []) as PrismaScreeningRecord[]),
      collection_conspectus: conspectusRes.error ? [] : ((conspectusRes.data ?? []) as CollectionConspectusEntry[]),
      risk_register_entries: riskRes.error ? [] : ((riskRes.data ?? []) as RiskRegisterEntry[]),
      circulation_email_receipts: emailReceiptsRes.error ? [] : ((emailReceiptsRes.data ?? []) as CirculationEmailReceipt[]),
      accessibility_remediation_records: armRes.error
        ? []
        : ((armRes.data ?? []) as AccessibilityRemediationRecord[]),
      book_cart_items: cartRes.error ? [] : ((cartRes.data ?? []) as BookCartItem[]),
      collection_communities: communitiesRes.error
        ? []
        : ((communitiesRes.data ?? []) as CollectionCommunity[]),
      eba_selection_allocations: ebaRes.error
        ? []
        : ((ebaRes.data ?? []) as EbaSelectionAllocation[]),
      notifications: (notifRes.data ?? []) as PatronNotification[],
      audit_logs: (auditRes.data ?? []) as AuditLogEntry[],
      enrichedCatalog,
      totalCatalogMatches,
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
    // Fire best-effort background neural embedding computation (`gte-small` 384-dim)
    void sb.functions.invoke('embed-book', { body: { book_id: data.id } }).catch(() => undefined);
    return data;
  }

  async upsertBookWithCopies(
    bookInput: Omit<Book, 'id' | 'created_at' | 'updated_at'> & { id?: string },
    initialCopies?: InitialCopiesSpec
  ): Promise<{ book: Book; copiesCreated: number }> {
    const saved = await this.upsertBook(bookInput);
    const count = initialCopies?.count ?? 0;
    if (count <= 0) return { book: saved, copiesCreated: 0 };

    const sb = this.client();
    const [{ count: totalCopiesCount }, { count: bookCopyCount }] = await Promise.all([
      sb.from('copies').select('id', { count: 'exact', head: true }),
      sb.from('copies').select('id', { count: 'exact', head: true }).eq('book_id', saved.id),
    ]);

    const payloads = buildCopyPayloads(
      saved,
      initialCopies!,
      totalCopiesCount ?? 0,
      bookCopyCount ?? 0
    );
    const { error } = await (sb.from('copies') as unknown as {
      insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert(payloads);
    if (error) throw new Error(error.message);

    return { book: saved, copiesCreated: payloads.length };
  }

  async bulkImportBooks(entries: Array<Book | BulkBookImportItem>): Promise<number> {
    const sb = this.client();
    const normalized: BulkBookImportItem[] = entries.map((e) =>
      'book' in e ? e : { book: e, initialCopies: 0, shelfLocation: 'Floor 1 · General · A1' }
    );
    const withIsbn = normalized.filter((e) => e.book.isbn_13);
    const withoutIsbn = normalized.filter((e) => !e.book.isbn_13);
    const idByIncomingId = new Map<string, string>();
    let totalSaved = 0;

    if (withIsbn.length > 0) {
      const { data, error } = await (sb.from('books') as unknown as {
        upsert: (v: unknown, opts?: unknown) => {
          select: (cols: string) => Promise<{ data: Array<{ id: string; isbn_13: string }>; error: { message: string } | null }>;
        };
      })
        .upsert(
          withIsbn.map((e) => e.book),
          { onConflict: 'isbn_13' }
        )
        .select('id,isbn_13');
      if (error) throw new Error(error.message);
      totalSaved += data?.length ?? withIsbn.length;
      const byIsbn = new Map((data ?? []).map((d) => [d.isbn_13, d.id]));
      for (const item of withIsbn) {
        idByIncomingId.set(item.book.id, byIsbn.get(item.book.isbn_13) ?? item.book.id);
      }
    }

    if (withoutIsbn.length > 0) {
      const { data, error } = await (sb.from('books') as unknown as {
        upsert: (v: unknown) => {
          select: (cols: string) => Promise<{ data: Array<{ id: string }>; error: { message: string } | null }>;
        };
      })
        .upsert(withoutIsbn.map((e) => e.book))
        .select('id');
      if (error) throw new Error(error.message);
      totalSaved += data?.length ?? withoutIsbn.length;
      for (const item of withoutIsbn) {
        idByIncomingId.set(item.book.id, item.book.id);
      }
    }

    const needCopies = normalized.filter((e) => (e.initialCopies ?? 0) > 0);
    if (needCopies.length > 0) {
      const { count: existingTotal } = await sb
        .from('copies')
        .select('id', { count: 'exact', head: true });
      let offset = existingTotal ?? 0;
      const copyBatch: Array<Omit<Copy, 'id' | 'created_at'>> = [];
      for (const item of needCopies) {
        const savedBookId = idByIncomingId.get(item.book.id) ?? item.book.id;
        const payloads = buildCopyPayloads(
          { ...item.book, id: savedBookId },
          {
            count: item.initialCopies ?? 0,
            shelfLocation: item.shelfLocation || 'Floor 1 · General · A1',
            condition: 'New',
          },
          offset,
          0
        );
        offset += payloads.length;
        copyBatch.push(...payloads);
      }
      if (copyBatch.length > 0) {
        const { error: copyErr } = await (sb.from('copies') as unknown as {
          insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
        }).insert(copyBatch);
        if (copyErr) throw new Error(copyErr.message);
      }
    }

    return totalSaved;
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

  async setReadingListShelf(bookId: string, shelf: ReadingShelf | null): Promise<ReadingShelf | null> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required.');
    const { data: existing } = await sb
      .from('reading_lists')
      .select('id')
      .eq('member_id', member.id)
      .eq('book_id', bookId)
      .maybeSingle();

    if (shelf === null) {
      if (existing) {
        const { error } = await sb.from('reading_lists').delete().eq('id', (existing as { id: string }).id);
        if (error) throw new Error(error.message);
      }
      return null;
    }

    if (existing) {
      const { error } = await (sb.from('reading_lists') as unknown as {
        update: (v: unknown) => { eq: (c: string, val: string) => Promise<{ error: { message: string } | null }> };
      })
        .update({ shelf })
        .eq('id', (existing as { id: string }).id);
      if (error) throw new Error(error.message);
      return shelf;
    }

    const { error } = await (sb.from('reading_lists') as unknown as {
      insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert({ member_id: member.id, book_id: bookId, shelf });
    if (error) throw new Error(error.message);
    return shelf;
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
      await this.setReadingListShelf(bookId, null);
      return false;
    }
    await this.setReadingListShelf(bookId, 'want_to_read');
    return true;
  }

  async saveBookReview(
    bookId: string,
    rating: number,
    reviewText: string,
    extras?: { moodTags?: string[]; pace?: 'Slow' | 'Medium' | 'Fast' | null; contentWarning?: string }
  ): Promise<BookReview> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required to submit a review.');
    const clampedRating = Math.max(1, Math.min(5, Math.round(rating)));
    const { data, error } = await (sb.from('book_reviews') as unknown as {
      upsert: (v: unknown, opts?: unknown) => { select: () => { single: () => Promise<{ data: BookReview; error: { message: string } | null }> } };
    })
      .upsert(
        {
          book_id: bookId,
          member_id: member.id,
          rating: clampedRating,
          review_text: reviewText.trim().slice(0, 2000),
          ...(extras?.moodTags ? { mood_tags: extras.moodTags } : {}),
          ...(extras?.pace !== undefined ? { pace: extras.pace } : {}),
          ...(extras?.contentWarning !== undefined
            ? { content_warning: extras.contentWarning.trim() }
            : {}),
        },
        { onConflict: 'book_id,member_id' }
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async deleteBookReview(reviewId: string): Promise<void> {
    const sb = this.client();
    const { error } = await sb.from('book_reviews').delete().eq('id', reviewId);
    if (error) throw new Error(error.message);
  }

  async submitBookSuggestion(input: {
    isbn: string;
    title: string;
    authors: string;
    notes: string;
  }): Promise<BookSuggestion> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required to suggest a book.');
    const { data, error } = await (sb.from('book_suggestions') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: BookSuggestion; error: { message: string } | null }> } };
    })
      .insert({
        requested_by: member.id,
        isbn: input.isbn.trim(),
        title: input.title.trim(),
        authors: input.authors.trim(),
        notes: input.notes.trim(),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async toggleSuggestionUpvote(suggestionId: string): Promise<boolean> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required.');
    const { data: existing } = await sb
      .from('suggestion_upvotes')
      .select('id')
      .eq('suggestion_id', suggestionId)
      .eq('member_id', member.id)
      .maybeSingle();

    if (existing) {
      const { error } = await sb
        .from('suggestion_upvotes')
        .delete()
        .eq('id', (existing as { id: string }).id);
      if (error) throw new Error(error.message);
      return false;
    }

    const { error } = await (sb.from('suggestion_upvotes') as unknown as {
      insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert({ suggestion_id: suggestionId, member_id: member.id });
    if (error) throw new Error(error.message);
    return true;
  }

  async updateSuggestionStatus(
    suggestionId: string,
    status: SuggestionStatus,
    staffNotes: string,
    addedBookId: string | null = null
  ): Promise<BookSuggestion> {
    const sb = this.client();
    const payload: Record<string, unknown> = {
      status,
      staff_notes: staffNotes.trim(),
    };
    if (addedBookId !== null) {
      payload.added_book_id = addedBookId;
    }
    const { data, error } = await (sb.from('book_suggestions') as unknown as {
      update: (v: unknown) => { eq: (c: string, val: string) => { select: () => { single: () => Promise<{ data: BookSuggestion; error: { message: string } | null }> } } };
    })
      .update(payload)
      .eq('id', suggestionId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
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

  async updateOwnProfile(updates: {
    full_name: string;
    phone: string;
    notify_email: boolean;
    reading_goal_yearly?: number;
    auto_purge_loan_history?: boolean;
    public_profile_enabled?: boolean;
  }): Promise<Member> {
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

  async searchCatalogPage(filters: CatalogFilterState): Promise<{
    items: EnrichedBook[];
    totalMatches: number;
    durationMs: number;
    serverBacked: boolean;
  }> {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const sb = this.client();
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.max(1, Math.min(50, filters.pageSize ?? 6));
    const offset = (page - 1) * pageSize;

    // Fetch baseline copy/review counts cleanly
    const [copiesRes, reviewsRes] = await Promise.all([
      sb.from('copies').select('*'),
      sb.from('book_reviews').select('book_id,rating'),
    ]);
    const { copiesByBook, reviewStats } = buildCatalogLookupMaps(
      (copiesRes.data ?? []) as Copy[],
      (reviewsRes.data ?? []) as Array<{ book_id: string; rating: number }>
    );

    if ((filters.semanticMode || filters.hybridMode) && filters.query.trim()) {
      // Query Supabase gte-small Edge Function for 384-dim neural vector (falls back seamlessly to concept match + RRF)
      const neuralQueryVec = await sb.functions
        .invoke<{ embedding?: number[] }>('embed-book', {
          body: { input: filters.query.trim() },
        })
        .then((res) =>
          Array.isArray(res.data?.embedding) && res.data.embedding.length === 384
            ? `[${res.data.embedding.join(',')}]`
            : null
        )
        .catch(() => null);

      const [hybridRes, neuralRes, { data: semRows, error: semErr }, { data: allRows, error: allErr }] =
        await Promise.all([
          filters.hybridMode
            ? (sb as unknown as {
                rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Array<{ book_id: string; rrf_score: number }> | null; error: { message: string } | null }>;
              }).rpc('match_books_hybrid_rrf', {
                p_query: filters.query.trim(),
                p_query_embedding: neuralQueryVec,
                p_limit: 50,
              })
            : Promise.resolve({ data: null, error: null }),
          neuralQueryVec
            ? (sb as unknown as {
                rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Array<{ book_id: string; semantic_score: number }> | null; error: { message: string } | null }>;
              }).rpc('match_books_neural', { p_query_embedding: neuralQueryVec, p_limit: 50 })
            : Promise.resolve({ data: null, error: null }),
          (sb as unknown as {
            rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Array<{ book_id: string; semantic_score: number }> | null; error: { message: string } | null }>;
          }).rpc('match_books_semantic', { p_query: filters.query.trim(), p_limit: 50 }),
          (sb as unknown as {
            rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown[]; error: { message: string } | null }>;
          }).rpc('search_books', {
            p_query: '',
            p_genre: filters.genre,
            p_availability: filters.availability,
            p_language: filters.language,
            p_format: filters.format,
            p_year_min: filters.yearMin,
            p_year_max: filters.yearMax,
            p_include_archived: filters.includeArchived,
            p_sort_by: filters.sortBy,
            p_limit: 100,
            p_offset: 0,
          }),
        ]);

      if (!allErr && Array.isArray(allRows)) {
        let enrichedAll = mapSearchRowsToEnriched(
          allRows as SearchBookRpcRow[],
          copiesByBook,
          reviewStats
        );
        if (filters.branch && filters.branch !== 'all') {
          enrichedAll = enrichedAll.filter((item) =>
            item.copies.some((c) => (c.branch || 'Main Granthalaya') === filters.branch)
          );
        }
        if (filters.mood && filters.mood !== 'all') {
          enrichedAll = enrichedAll.filter((item) =>
            (item.book.mood_tags ?? []).includes(filters.mood!)
          );
        }
        if (filters.pace && filters.pace !== 'all') {
          enrichedAll = enrichedAll.filter((item) => item.book.pace === filters.pace);
        }
        if (filters.examTrack && filters.examTrack !== 'all') {
          enrichedAll = enrichedAll.filter((item) =>
            (item.book.exam_tracks ?? []).includes(filters.examTrack!)
          );
        }

        const rrfMap = new Map(
          (!hybridRes.error && Array.isArray(hybridRes.data) ? hybridRes.data : []).map((r) => [
            r.book_id,
            Number(r.rrf_score),
          ])
        );
        const semMap = new Map(
          (!semErr && Array.isArray(semRows) ? semRows : []).map((s) => [s.book_id, Number(s.semantic_score)])
        );
        const neuralMap = new Map(
          (!neuralRes.error && Array.isArray(neuralRes.data) ? neuralRes.data : []).map((s) => [
            s.book_id,
            Number(s.semantic_score),
          ])
        );
        const hits = rankCatalogSemantically(filters.query.trim(), enrichedAll, 50, 0.02);
        const clientRrf = fuseReciprocalRank(
          enrichedAll
            .filter((e) => e.book.title.toLowerCase().includes(filters.query.trim().toLowerCase()))
            .map((e) => e.book.id),
          hits.map((h) => h.summary.book.id)
        );
        const merged = hits
          .map((h) => {
            const rrfVal = rrfMap.get(h.summary.book.id) ?? clientRrf.get(h.summary.book.id);
            return {
              ...h.summary,
              rrfScore: rrfVal ? Math.round(rrfVal * 1000) / 1000 : undefined,
              semanticScore: Math.max(
                h.score,
                semMap.get(h.summary.book.id) ?? 0,
                (neuralMap.get(h.summary.book.id) ?? 0) * 1.15
              ),
              matchedConcepts: h.matchedConcepts,
            };
          })
          .sort((a, b) =>
            filters.hybridMode
              ? (b.rrfScore ?? b.semanticScore ?? 0) - (a.rrfScore ?? a.semanticScore ?? 0)
              : (b.semanticScore ?? 0) - (a.semanticScore ?? 0)
          );

        const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
        return {
          items: merged.slice(offset, offset + pageSize),
          totalMatches: merged.length,
          durationMs: Math.max(0.1, Math.round((end - start) * 10) / 10),
          serverBacked: !semErr || Boolean(neuralMap.size) || Boolean(rrfMap.size),
        };
      }
    }

    const branchFiltered = Boolean(filters.branch && filters.branch !== 'all');
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown[]; error: { message: string } | null }>;
    }).rpc('search_books', {
      p_query: filters.query,
      p_genre: filters.genre,
      p_availability: filters.availability,
      p_language: filters.language,
      p_format: filters.format,
      p_year_min: filters.yearMin,
      p_year_max: filters.yearMax,
      p_include_archived: filters.includeArchived,
      p_sort_by: filters.sortBy,
      p_limit: branchFiltered ? 100 : pageSize,
      p_offset: branchFiltered ? 0 : offset,
    });
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as SearchBookRpcRow[];
    let items = mapSearchRowsToEnriched(rows, copiesByBook, reviewStats);
    let totalMatches = rows.length > 0 ? Number(rows[0]!.total_matches ?? items.length) : 0;

    if (branchFiltered) {
      items = items.filter((item) =>
        item.copies.some((c) => (c.branch || 'Main Granthalaya') === filters.branch)
      );
      totalMatches = items.length;
      items = items.slice(offset, offset + pageSize);
    }

    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      items,
      totalMatches,
      durationMs: Math.max(0.1, Math.round((end - start) * 10) / 10),
      serverBacked: true,
    };
  }

  async loadSpaceAvailability(bookingDate: string): Promise<SpaceSlotAvailability[]> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: SpaceSlotAvailability[] | null; error: { message: string } | null }>;
    }).rpc('get_space_slot_availability', { p_date: bookingDate });
    if (error) return [];
    return data ?? [];
  }

  async bookStudySpace(input: {
    spaceId: string;
    bookingDate: string;
    slot: StudySlot;
    purpose: string;
  }): Promise<SpaceBooking> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: SpaceBooking; error: { message: string } | null }>;
    }).rpc('book_study_space', {
      p_space_id: input.spaceId,
      p_booking_date: input.bookingDate,
      p_slot: input.slot,
      p_purpose: input.purpose.trim(),
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async cancelStudyBooking(bookingId: string): Promise<void> {
    const sb = this.client();
    const { error } = await (sb.from('space_bookings') as unknown as {
      update: (v: unknown) => { eq: (c: string, val: string) => Promise<{ error: { message: string } | null }> };
    })
      .update({ status: 'Cancelled' })
      .eq('id', bookingId);
    if (error) throw new Error(error.message);
  }

  async checkInStudySpace(spaceCode: string, bookingId?: string): Promise<SpaceBooking> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: SpaceBooking; error: { message: string } | null }>;
    }).rpc('checkin_study_space', {
      p_space_code: spaceCode.trim(),
      p_booking_id: bookingId ?? null,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async createLibraryEvent(input: {
    title: string;
    club_name: string;
    event_type: LibraryEventType;
    description: string;
    location: string;
    starts_at: string;
    duration_minutes: number;
    capacity: number;
    featured_book_id: string | null;
  }): Promise<LibraryEvent> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required.');
    const { data, error } = await (sb.from('library_events') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: LibraryEvent; error: { message: string } | null }> } };
    })
      .insert({ ...input, created_by: member.id, is_cancelled: false })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async rsvpLibraryEvent(eventId: string, cancel = false): Promise<EventRsvp> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: EventRsvp; error: { message: string } | null }>;
    }).rpc('rsvp_library_event', {
      p_event_id: eventId,
      p_cancel: cancel,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async postClubDiscussion(eventId: string, message: string): Promise<ClubDiscussion> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in to post in discussions.');
    const { data, error } = await (sb.from('club_discussions') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: ClubDiscussion; error: { message: string } | null }> } };
    })
      .insert({ event_id: eventId, member_id: member.id, message: message.trim() })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async submitBookDonation(input: {
    isbn: string;
    title: string;
    authors: string;
    copy_condition: 'New' | 'Good' | 'Fair';
    condition_notes: string;
    dropoff_date: string | null;
  }): Promise<BookDonation> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in to donate a book.');
    const { data, error } = await (sb.from('book_donations') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: BookDonation; error: { message: string } | null }> } };
    })
      .insert({
        donor_id: member.id,
        isbn: input.isbn.trim(),
        title: input.title.trim(),
        authors: input.authors.trim(),
        copy_condition: input.copy_condition,
        condition_notes: input.condition_notes.trim(),
        dropoff_date: input.dropoff_date,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async updateBookDonationStatus(
    donationId: string,
    status: DonationStatus,
    staffNotes: string,
    catalogedBookId: string | null = null
  ): Promise<BookDonation> {
    const sb = this.client();
    const payload: Record<string, unknown> = { status, staff_notes: staffNotes.trim() };
    if (catalogedBookId !== null) payload.cataloged_book_id = catalogedBookId;
    const { data, error } = await (sb.from('book_donations') as unknown as {
      update: (v: unknown) => { eq: (c: string, val: string) => { select: () => { single: () => Promise<{ data: BookDonation; error: { message: string } | null }> } } };
    })
      .update(payload)
      .eq('id', donationId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async savePatronBookNote(input: {
    bookId: string;
    currentPage: number;
    totalPages: number;
    quotesNotes: string;
    bookmarks?: number[];
  }): Promise<PatronBookNote> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in to save personal reader notes.');
    const payload: Record<string, unknown> = {
      member_id: member.id,
      book_id: input.bookId,
      current_page: Math.max(0, Math.round(input.currentPage)),
      total_pages: Math.max(0, Math.round(input.totalPages)),
      quotes_notes: input.quotesNotes,
      last_read_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (input.bookmarks) payload.bookmarks = input.bookmarks;
    const { data, error } = await (sb.from('patron_book_notes') as unknown as {
      upsert: (v: unknown, opts?: unknown) => { select: () => { single: () => Promise<{ data: PatronBookNote; error: { message: string } | null }> } };
    })
      .upsert(payload, { onConflict: 'member_id,book_id' })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async saveStocktakeAudit(input: {
    wingFilter: string;
    totalExpected: number;
    scannedBarcodes: string[];
    missingBarcodes: string[];
    misplacedBarcodes: string[];
    notes: string;
  }): Promise<StocktakeAudit> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Staff sign in required.');
    const { data, error } = await (sb.from('stocktake_audits') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: StocktakeAudit; error: { message: string } | null }> } };
    })
      .insert({
        conducted_by: member.id,
        wing_filter: input.wingFilter,
        total_expected: input.totalExpected,
        scanned_count: input.scannedBarcodes.length,
        missing_count: input.missingBarcodes.length,
        misplaced_count: input.misplacedBarcodes.length,
        scanned_barcodes: input.scannedBarcodes,
        missing_barcodes: input.missingBarcodes,
        misplaced_barcodes: input.misplacedBarcodes,
        notes: input.notes.trim(),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async bookStudySpaceSeries(input: {
    spaceId: string;
    startDate: string;
    weeks: number;
    slot: StudySlot;
    purpose: string;
  }): Promise<SpaceBooking[]> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: SpaceBooking[]; error: { message: string } | null }>;
    }).rpc('book_study_space_series', {
      p_space_id: input.spaceId,
      p_start_date: input.startDate,
      p_weeks: input.weeks,
      p_slot: input.slot,
      p_purpose: input.purpose.trim(),
    });
    if (error) throw new Error(error.message);
    return data ?? [];
  }

  async blockStudySpaceMaintenance(input: {
    spaceId: string;
    bookingDate: string;
    slot: StudySlot;
    reason: string;
  }): Promise<SpaceBooking> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: SpaceBooking; error: { message: string } | null }>;
    }).rpc('block_study_space_maintenance', {
      p_space_id: input.spaceId,
      p_booking_date: input.bookingDate,
      p_slot: input.slot,
      p_reason: input.reason.trim(),
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async recordCopyDamageClaim(input: {
    copyId: string;
    loanId?: string | null;
    eventType: CopyConditionEventType;
    condition: CopyCondition;
    severity: ConditionSeverity;
    damageFee: number;
    photoUrl: string;
    notes: string;
  }): Promise<CopyConditionLog> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: CopyConditionLog; error: { message: string } | null }>;
    }).rpc('record_copy_damage_claim', {
      p_copy_id: input.copyId,
      p_loan_id: input.loanId ?? null,
      p_event_type: input.eventType,
      p_condition: input.condition,
      p_severity: input.severity,
      p_damage_fee: input.damageFee,
      p_photo_url: input.photoUrl.trim(),
      p_notes: input.notes.trim(),
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async submitFineUpiReference(fineId: string, upiReference: string): Promise<Fine> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Fine; error: { message: string } | null }>;
    }).rpc('submit_fine_upi_reference', {
      p_fine_id: fineId,
      p_upi_reference: upiReference.trim(),
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async acquireCdlSeat(bookId: string): Promise<CdlLoan> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: CdlLoan; error: { message: string } | null }>;
    }).rpc('acquire_cdl_seat', { p_book_id: bookId });
    if (error) throw new Error(error.message);
    return data;
  }

  async releaseCdlSeat(bookId: string): Promise<void> {
    const sb = this.client();
    const { error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    }).rpc('release_cdl_seat', { p_book_id: bookId });
    if (error) throw new Error(error.message);
  }

  async toggleChallengeEntry(
    challengeId: string,
    promptId: string,
    bookId: string | null = null
  ): Promise<ChallengeEntry | null> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required.');
    const { data: existing } = await sb
      .from('challenge_entries')
      .select('id')
      .eq('challenge_id', challengeId)
      .eq('member_id', member.id)
      .eq('prompt_id', promptId)
      .maybeSingle();

    if (existing) {
      const { error } = await sb
        .from('challenge_entries')
        .delete()
        .eq('id', (existing as { id: string }).id);
      if (error) throw new Error(error.message);
      return null;
    }

    const { data, error } = await (sb.from('challenge_entries') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: ChallengeEntry; error: { message: string } | null }> } };
    })
      .insert({
        challenge_id: challengeId,
        member_id: member.id,
        prompt_id: promptId,
        book_id: bookId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async createLibraryExhibit(input: {
    slug: string;
    title: string;
    subtitle: string;
    description: string;
    accentColor: string;
    bookIds: string[];
  }): Promise<LibraryExhibit> {
    const sb = this.client();
    const actor = await this.getCurrentMember();
    const { data, error } = await (sb.from('library_exhibits') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: LibraryExhibit; error: { message: string } | null }> } };
    })
      .insert({
        slug: input.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') || `exhibit-${Date.now()}`,
        title: input.title.trim(),
        subtitle: input.subtitle.trim(),
        curator_name: actor?.full_name ?? 'Nalanda Curator',
        description: input.description.trim(),
        accent_color: input.accentColor || '#0d3b2b',
        is_published: true,
        created_by: actor?.id ?? null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    if (input.bookIds.length > 0) {
      await (sb.from('exhibit_items') as unknown as {
        insert: (v: unknown[]) => Promise<{ error: { message: string } | null }>;
      }).insert(
        input.bookIds.map((bid, idx) => ({
          exhibit_id: data.id,
          book_id: bid,
          display_order: idx + 1,
          curator_note: `Curated highlight #${idx + 1}`,
        }))
      );
    }
    return data;
  }

  async saveBookRelation(input: {
    sourceBookId: string;
    targetBookId: string;
    relationType: BookRelationType;
    notes: string;
  }): Promise<BookRelation> {
    const sb = this.client();
    const { data, error } = await (sb.from('book_relations') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: BookRelation; error: { message: string } | null }> } };
    })
      .insert({
        source_book_id: input.sourceBookId,
        target_book_id: input.targetBookId,
        relation_type: input.relationType,
        weight: 0.9,
        notes: input.notes.trim(),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async saveAuthorityTerm(input: {
    termType: 'Author' | 'Subject' | 'Title';
    variantTerm: string;
    authorizedTerm: string;
    seeAlso: string[];
  }): Promise<AuthorityTerm> {
    const sb = this.client();
    const { data, error } = await (sb.from('authority_terms') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: AuthorityTerm; error: { message: string } | null }> } };
    })
      .insert({
        term_type: input.termType,
        variant_term: input.variantTerm.trim(),
        authorized_term: input.authorizedTerm.trim(),
        see_also: input.seeAlso.map((v) => v.trim()).filter(Boolean),
        wikidata_id: '',
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async releaseStaleSpaceBookings(): Promise<number> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string) => Promise<{ data: number; error: { message: string } | null }>;
    }).rpc('release_stale_space_bookings');
    if (error) throw new Error(error.message);
    return Number(data ?? 0);
  }

  async kioskCheckout(memberCode: string, copyBarcode: string): Promise<Loan> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Loan; error: { message: string } | null }>;
    }).rpc('kiosk_checkout_by_codes', {
      p_member_code: memberCode.trim(),
      p_barcode: copyBarcode.trim(),
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async checkoutEquipment(equipmentId: string, memberId?: string): Promise<EquipmentLoan> {
    const sb = this.client();
    const member = await this.getCurrentMember();
    if (!member) throw new Error('Sign in required.');
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: EquipmentLoan; error: { message: string } | null }>;
    }).rpc('checkout_equipment', {
      p_equipment_id: equipmentId,
      p_member_id: memberId ?? member.id,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async returnEquipment(equipmentId: string): Promise<EquipmentLoan> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: EquipmentLoan; error: { message: string } | null }>;
    }).rpc('return_equipment', { p_equipment_id: equipmentId });
    if (error) throw new Error(error.message);
    return data;
  }

  async createCourseWithReserve(input: {
    courseCode: string;
    courseTitle: string;
    department: string;
    instructorName: string;
    term: string;
    bookId: string;
    loanWindowHours: number;
    priority: 'Required' | 'Recommended';
    notes: string;
  }): Promise<Course> {
    const sb = this.client();
    const cleanCode = input.courseCode.trim().toUpperCase();
    const { data: existing } = await sb
      .from('courses')
      .select('*')
      .eq('course_code', cleanCode)
      .maybeSingle();

    let course = existing as Course | null;
    if (!course) {
      const { data, error } = await (sb.from('courses') as unknown as {
        insert: (v: unknown) => { select: () => { single: () => Promise<{ data: Course; error: { message: string } | null }> } };
      })
        .insert({
          course_code: cleanCode,
          course_title: input.courseTitle.trim(),
          instructor_name: input.instructorName.trim() || 'Faculty Instructor',
          department: input.department.trim() || 'General Studies',
          term: input.term.trim() || '2026-27 Monsoon',
          is_active: true,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      course = data;
    }

    const { error: resErr } = await (sb.from('course_reserve_items') as unknown as {
      insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert({
      course_id: course.id,
      book_id: input.bookId,
      loan_window_hours: input.loanWindowHours,
      priority: input.priority,
      notes: input.notes.trim(),
    });
    if (resErr) throw new Error(resErr.message);
    return course;
  }

  async createPurchaseOrder(input: {
    vendorId: string;
    budgetId: string;
    title: string;
    quantity: number;
    unitPrice: number;
  }): Promise<PurchaseOrder> {
    const sb = this.client();
    const actor = await this.getCurrentMember();
    const poNumber = `PO-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const { data, error } = await (sb.from('purchase_orders') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: PurchaseOrder; error: { message: string } | null }> } };
    })
      .insert({
        po_number: poNumber,
        vendor_id: input.vendorId,
        budget_id: input.budgetId,
        title: input.title.trim(),
        isbn: '',
        quantity: input.quantity,
        unit_price: input.unitPrice,
        status: 'Ordered',
        ordered_by: actor?.id ?? null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async receivePurchaseOrder(poId: string): Promise<PurchaseOrder> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: PurchaseOrder; error: { message: string } | null }>;
    }).rpc('receive_purchase_order', { p_po_id: poId });
    if (error) throw new Error(error.message);
    return data;
  }

  async createSerialSubscription(input: {
    issn: string;
    title: string;
    vendorId?: string | null;
    frequency: SerialFrequency;
    branch: string;
    volume: number;
    issueNumber: number;
  }): Promise<SerialSubscription> {
    const sb = this.client();
    const { data, error } = await (sb.from('serial_subscriptions') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: SerialSubscription; error: { message: string } | null }> } };
    })
      .insert({
        issn: input.issn.trim(),
        title: input.title.trim(),
        vendor_id: input.vendorId ?? null,
        frequency: input.frequency,
        branch: input.branch.trim() || 'Main Granthalaya',
        volume: input.volume,
        issue_number: input.issueNumber,
        next_expected_date: todayISODate(),
        status: 'Active',
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await (sb.from('serial_issues') as unknown as {
      insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert({
      subscription_id: data.id,
      volume: input.volume,
      issue_number: input.issueNumber,
      expected_date: todayISODate(),
      status: 'Expected',
      notes: 'Periodicals Display',
    });
    return data;
  }

  async receiveSerialIssue(issueId: string): Promise<SerialIssue> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: SerialIssue; error: { message: string } | null }>;
    }).rpc('receive_serial_issue', {
      p_issue_id: issueId,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async submitRepositoryItem(input: {
    title: string;
    itemType: RepositoryDocType;
    authors: string[];
    orcidIds?: string[];
    department: string;
    publicationYear: number;
    abstract: string;
    doi?: string;
    license: string;
    fileUrl: string;
    rorId?: string;
    rorName?: string;
    creditRoles?: CreditRoleEntry[];
    supplements?: RepositorySupplement[];
    funderName?: string;
    grantNumber?: string;
    openAlexWorkId?: string;
  }): Promise<RepositoryItem> {
    const sb = this.client();
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required.');
    const isStaff = actor.role === 'librarian' || actor.role === 'admin';
    const { data, error } = await (sb.from('repository_items') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: RepositoryItem; error: { message: string } | null }> } };
    })
      .insert({
        title: input.title.trim(),
        item_type: input.itemType,
        authors: input.authors.filter(Boolean),
        orcid_ids: (input.orcidIds ?? []).filter(Boolean),
        department: input.department.trim(),
        publication_year: input.publicationYear,
        abstract: input.abstract.trim(),
        doi: input.doi?.trim() ?? '',
        license: input.license || 'CC-BY-4.0',
        file_url: input.fileUrl.trim(),
        ror_id: input.rorId?.trim() ?? '',
        ror_name: input.rorName?.trim() ?? '',
        credit_roles: input.creditRoles ?? [],
        supplements: input.supplements ?? [],
        funder_name: input.funderName?.trim() ?? '',
        grant_number: input.grantNumber?.trim() ?? '',
        openalex_work_id: input.openAlexWorkId?.trim() ?? '',
        tombstone_status: 'Active',
        submitted_by: actor.id,
        status: isStaff ? 'Published' : 'PendingReview',
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async reviewRepositoryItem(
    itemId: string,
    status: 'Published' | 'Rejected'
  ): Promise<RepositoryItem> {
    const sb = this.client();
    const { data, error } = await (sb.from('repository_items') as unknown as {
      update: (v: unknown) => { eq: (c: string, val: string) => { select: () => { single: () => Promise<{ data: RepositoryItem; error: { message: string } | null }> } } };
    })
      .update({ status })
      .eq('id', itemId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async submitIllRequest(input: {
    partnerLibrary: string;
    direction: 'IntraBranchTransit' | 'ExternalILL';
    title: string;
    author: string;
    isbnOrIssn: string;
    notes?: string;
  }): Promise<IllRequest> {
    const sb = this.client();
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required.');
    const { data, error } = await (sb.from('ill_requests') as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: IllRequest; error: { message: string } | null }> } };
    })
      .insert({
        member_id: actor.id,
        source_branch_or_library: input.partnerLibrary.trim() || 'DELNET Consortium Desk',
        direction: input.direction,
        book_title: input.title.trim(),
        author: input.author.trim(),
        isbn_issn: input.isbnOrIssn.trim(),
        status: 'Requested',
        staff_notes: input.notes?.trim() ?? '',
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async updateIllStatus(
    illId: string,
    status: IllStatus,
    staffNotes = ''
  ): Promise<IllRequest> {
    const sb = this.client();
    const { data, error } = await (sb.from('ill_requests') as unknown as {
      update: (v: unknown) => { eq: (c: string, val: string) => { select: () => { single: () => Promise<{ data: IllRequest; error: { message: string } | null }> } } };
    })
      .update({
        status,
        ...(staffNotes.trim() ? { staff_notes: staffNotes.trim() } : {}),
      })
      .eq('id', illId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  private async insertRow<T>(table: string, row: Record<string, unknown>): Promise<T> {
    const sb = this.client();
    const { data, error } = await (sb.from(table as never) as unknown as {
      insert: (v: unknown) => { select: () => { single: () => Promise<{ data: T; error: { message: string } | null }> } };
    })
      .insert(row)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  private async updateRowById<T>(table: string, id: string, patch: Record<string, unknown>): Promise<T> {
    const sb = this.client();
    const { data, error } = await (sb.from(table as never) as unknown as {
      update: (v: unknown) => { eq: (c: string, val: string) => { select: () => { single: () => Promise<{ data: T; error: { message: string } | null }> } } };
    })
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  private async callRpc<T>(fnName: string, args: Record<string, unknown> = {}): Promise<T> {
    const sb = this.client();
    const { data, error } = await (sb as unknown as {
      rpc: (fn: string, params: Record<string, unknown>) => Promise<{ data: T; error: { message: string } | null }>;
    }).rpc(fnName, args);
    if (error) throw new Error(error.message);
    return data;
  }

  async saveWebAnnotation(input: {
    bookId: string;
    motivation: WebAnnotation['motivation'];
    selector: WebAnnotation['target_selector'];
    bodyValue: string;
    visibility: 'Private' | 'Public';
  }): Promise<WebAnnotation> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to save annotations.');
    return this.insertRow<WebAnnotation>('web_annotations', {
      book_id: input.bookId,
      member_id: actor.id,
      motivation: input.motivation,
      target_selector: input.selector,
      body_value: input.bodyValue.trim(),
      body_format: 'text/plain',
      visibility: input.visibility,
    });
  }

  async logReadingSession(input: {
    bookId?: string | null;
    minutesRead: number;
    pagesRead: number;
    notes?: string;
  }): Promise<ReadingLog> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to log reading activity.');
    return this.insertRow<ReadingLog>('reading_logs', {
      member_id: actor.id,
      book_id: input.bookId ?? null,
      log_date: todayISODate(),
      minutes_read: Math.max(0, Math.round(input.minutesRead)),
      pages_read: Math.max(0, Math.round(input.pagesRead)),
      notes: input.notes?.trim() ?? '',
    });
  }

  async signEquipmentWaiver(
    equipmentId: string,
    signerName: string,
    signatureDataUrl: string
  ): Promise<EquipmentWaiver> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to sign a waiver.');
    return this.insertRow<EquipmentWaiver>('equipment_waivers', {
      member_id: actor.id,
      equipment_id: equipmentId,
      waiver_version: 'v1.0',
      signer_name: signerName.trim() || actor.full_name,
      signature_data_url: signatureDataUrl,
      accepted_terms: true,
    });
  }

  async returnCopyWithBranch(
    copyId: string,
    returnBranch: string
  ): Promise<{ loan: Loan; assignedHold: Reservation | null; copy: Copy }> {
    const res = await this.callRpc<{ loan: Loan; assigned_hold: Reservation | null; copy: Copy }>(
      'return_copy_with_branch',
      { p_copy_id: copyId, p_return_branch: returnBranch }
    );
    return { loan: res.loan, assignedHold: res.assigned_hold, copy: res.copy };
  }

  async recordPdaPreview(bookId: string): Promise<{
    pdaPreviewCount: number;
    pdaThreshold: number;
    autoPoTriggered: boolean;
  }> {
    const res = await this.callRpc<{
      pda_preview_count: number;
      pda_threshold: number;
      auto_po_triggered: boolean;
    }>('record_pda_preview', { p_book_id: bookId });
    return {
      pdaPreviewCount: res.pda_preview_count,
      pdaThreshold: res.pda_threshold,
      autoPoTriggered: res.auto_po_triggered,
    };
  }

  async submitMakerspaceJob(input: {
    equipmentId: string;
    jobTitle: string;
    estimatedMinutes: number;
    materialGrams: number;
  }): Promise<MakerspaceJob> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to queue makerspace jobs.');
    const calculatedFee = Number(
      ((input.estimatedMinutes / 60) * 45 + input.materialGrams * 0.8).toFixed(2)
    );
    return this.insertRow<MakerspaceJob>('makerspace_jobs', {
      equipment_id: input.equipmentId,
      member_id: actor.id,
      job_title: input.jobTitle.trim(),
      estimated_minutes: Math.max(5, Math.round(input.estimatedMinutes)),
      material_grams: Math.max(0, input.materialGrams),
      calculated_fee: calculatedFee,
      status: 'Queued',
    });
  }

  async updateMakerspaceJobStatus(
    jobId: string,
    status: MakerspaceJob['status']
  ): Promise<MakerspaceJob> {
    return this.updateRowById<MakerspaceJob>('makerspace_jobs', jobId, { status });
  }

  async requestHomeboundDelivery(input: {
    copyId?: string | null;
    bookTitle: string;
    routeName?: string;
    notes?: string;
  }): Promise<HomeboundDelivery> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required for homebound delivery.');
    return this.insertRow<HomeboundDelivery>('homebound_deliveries', {
      member_id: actor.id,
      copy_id: input.copyId ?? null,
      book_title: input.bookTitle.trim(),
      route_name: input.routeName?.trim() || 'City North Route',
      tracking_number: `POST-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
      status: 'Queued',
      scheduled_for: addDays(todayISODate(), 2),
      notes: input.notes?.trim() ?? '',
    });
  }

  async updateHomeboundStatus(
    deliveryId: string,
    status: HomeboundDelivery['status']
  ): Promise<HomeboundDelivery> {
    return this.updateRowById<HomeboundDelivery>('homebound_deliveries', deliveryId, { status });
  }

  async linkHouseholdMember(
    dependentMemberCode: string,
    role: 'Adult' | 'Youth' | 'Minor' = 'Youth'
  ): Promise<Member> {
    const sb = this.client();
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to link household cards.');
    const { data, error } = await (sb.from('members') as unknown as {
      update: (v: unknown) => {
        eq: (c: string, val: string) => {
          select: () => { single: () => Promise<{ data: Member; error: { message: string } | null }> };
        };
      };
    })
      .update({ household_id: actor.id, household_role: role })
      .eq('member_code', dependentMemberCode.trim().toUpperCase())
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async verifyMarrakeshMember(memberId: string, docNote: string): Promise<Member> {
    return this.updateRowById<Member>('members', memberId, {
      marrakesh_verified: true,
      marrakesh_verified_at: new Date().toISOString(),
      marrakesh_doc_note: docNote.trim(),
    });
  }

  async stageMarcRecords(
    sourceFilename: string,
    rawFormat: 'ISO2709' | 'MARCXML',
    records: Array<Record<string, unknown>>
  ): Promise<MarcStagingBatch> {
    const actor = await this.getCurrentMember();
    return this.insertRow<MarcStagingBatch>('marc_staging_batches', {
      uploaded_by: actor?.id ?? null,
      source_filename: sourceFilename,
      raw_format: rawFormat,
      records_json: records,
      matched_count: 0,
      status: 'Staged',
    });
  }

  async saveErmLicense(input: {
    packageName: string;
    vendorName: string;
    startDate: string;
    endDate: string;
    annualCost: number;
    illElectronicPermitted: boolean;
    perpetualAccess: boolean;
    termsSummary: string;
  }): Promise<ErmLicense> {
    return this.insertRow<ErmLicense>('erm_licenses', {
      package_name: input.packageName.trim(),
      vendor_name: input.vendorName.trim(),
      start_date: input.startDate,
      end_date: input.endDate,
      annual_cost: input.annualCost,
      ill_electronic_permitted: input.illElectronicPermitted,
      perpetual_access: input.perpetualAccess,
      terms_summary: input.termsSummary.trim(),
      status: 'Active',
    });
  }

  async importKbartHoldings(
    licenseId: string | null,
    rows: Array<{
      publication_title: string;
      print_identifier: string;
      online_identifier: string;
      date_first_issue_online: string;
      coverage_depth: string;
      embargo_info: string;
      access_type: 'Controlled' | 'OA_Gold' | 'Free_To_Read';
      ill_electronic_permitted: boolean;
    }>
  ): Promise<number> {
    const sb = this.client();
    const payload = rows.map((r) => ({ ...r, license_id: licenseId }));
    const { error } = await (sb.from('kbart_holdings' as never) as unknown as {
      insert: (v: unknown) => Promise<{ error: { message: string } | null }>;
    }).insert(payload);
    if (error) throw new Error(error.message);
    return payload.length;
  }

  async runPremisFixityAudit(): Promise<{ checkedObjects: number }> {
    const res = await this.callRpc<{ checked_objects: number }>('run_premis_fixity_audit');
    return { checkedObjects: res.checked_objects ?? 0 };
  }

  async saveOralHistory(input: {
    title: string;
    interviewee: string;
    interviewer: string;
    mediaUrl: string;
    vttTranscript: string;
    entities: string[];
  }): Promise<OralHistory> {
    return this.insertRow<OralHistory>('oral_histories', {
      title: input.title.trim(),
      interviewee: input.interviewee.trim(),
      interviewer: input.interviewer.trim(),
      recorded_date: todayISODate(),
      duration_seconds: 600,
      media_url: input.mediaUrl.trim(),
      vtt_transcript: input.vttTranscript,
      entities: input.entities.filter(Boolean),
      is_published: true,
    });
  }

  async saveArchivalEadNode(input: {
    collectionCode: string;
    parentId?: string | null;
    level: ArchivalEadNode['level'];
    unitTitle: string;
    unitDate: string;
    extent: string;
    scopeNote: string;
  }): Promise<ArchivalEadNode> {
    return this.insertRow<ArchivalEadNode>('archival_ead_nodes', {
      collection_code: input.collectionCode.trim() || 'ARC-NAL-01',
      parent_id: input.parentId ?? null,
      level: input.level,
      unit_title: input.unitTitle.trim(),
      unit_date: input.unitDate.trim(),
      extent: input.extent.trim(),
      scope_note: input.scopeNote.trim(),
      sort_order: 10,
    });
  }

  async registerWebAuthnCredential(
    credentialId: string,
    rpId: string,
    deviceLabel: string
  ): Promise<WebAuthnCredential> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to enroll a passkey.');
    return this.insertRow<WebAuthnCredential>('webauthn_credentials', {
      member_id: actor.id,
      credential_id: credentialId,
      device_label: deviceLabel || 'Passkey Authenticator',
      rp_id: rpId,
    });
  }

  async toggleHoldFreeze(
    reservationId: string,
    freeze: boolean,
    frozenUntil: string | null = null
  ): Promise<Reservation> {
    return this.callRpc<Reservation>('toggle_hold_freeze', {
      p_reservation_id: reservationId,
      p_freeze: freeze,
      p_frozen_until: freeze ? frozenUntil : null,
    });
  }

  async createReferenceTicket(input: {
    subject: string;
    question: string;
    memberName?: string;
  }): Promise<ReferenceTicket> {
    const sb = this.client();
    const actor = await this.getCurrentMember();
    const { data: miniBooks } = await sb
      .from('books')
      .select('id,isbn_13,isbn_10,title,authors,publisher,pub_year,edition,genres,tags,language,format,synopsis,cover_url,digital_url,call_number,is_archived,created_at')
      .eq('is_archived', false)
      .limit(30);
    const pseudoCatalog = ((miniBooks ?? []) as Book[]).map((b) => ({
      book: b,
      copies: [],
      totalCopies: 0,
      availableCopies: 1,
      checkedOutCopies: 0,
      reservedCopies: 0,
      maintenanceOrLostCopies: 0,
      nextAvailableDate: null,
      waitlistCount: 0,
      totalBorrowCount: 0,
      averageRating: null,
      reviewCount: 0,
    }));
    const triage = triageReferenceQuestion(input.subject, input.question, pseudoCatalog);
    return this.insertRow<ReferenceTicket>('reference_tickets', {
      member_id: actor?.id ?? null,
      member_name: input.memberName?.trim() || actor?.full_name || 'Guest Reader',
      subject: input.subject.trim(),
      question: input.question.trim(),
      category: triage.category,
      priority: triage.priority,
      status: 'Open',
      auto_triage_note: triage.autoTriageNote,
      suggested_book_ids: triage.suggestedBookIds,
      staff_reply: '',
      responded_at: null,
    });
  }

  async replyReferenceTicket(
    ticketId: string,
    staffReply: string,
    status: ReferenceTicket['status'] = 'Answered'
  ): Promise<ReferenceTicket> {
    return this.updateRowById<ReferenceTicket>('reference_tickets', ticketId, {
      staff_reply: staffReply.trim(),
      status,
      responded_at: new Date().toISOString(),
    });
  }

  async saveSubjectGuide(input: {
    title: string;
    subjectArea: string;
    summary: string;
    featuredBookIds: string[];
    externalLinks: Array<{ label: string; url: string }>;
  }): Promise<SubjectGuide> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Staff authentication required.');
    const slug = `${input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    return this.insertRow<SubjectGuide>('subject_guides', {
      slug,
      title: input.title.trim(),
      subject_area: input.subjectArea.trim() || 'General',
      curator_name: actor.full_name,
      summary: input.summary.trim(),
      featured_book_ids: input.featuredBookIds,
      external_links: input.externalLinks,
      is_published: true,
    });
  }

  async dispatchCoarNotifyOffer(input: {
    repositoryItemId: string;
    targetInbox: string;
    pattern?: string;
    payload: Record<string, unknown>;
  }): Promise<CoarNotification> {
    return this.insertRow<CoarNotification>('coar_notifications', {
      notification_id: String(input.payload.id ?? `urn:uuid:${Date.now()}`),
      direction: 'Outbound',
      pattern: input.pattern ?? 'Offer / Peer Review Action',
      origin_inbox: 'https://aniket-pandey1.github.io/nalanda-granthalaya/coar-inbox',
      target_inbox: input.targetInbox.trim(),
      object_uri: String((input.payload.object as { id?: string } | undefined)?.id ?? input.repositoryItemId),
      repository_item_id: input.repositoryItemId,
      status: 'Dispatched',
      payload: input.payload,
    });
  }

  async saveSavedSearchAlert(input: {
    label: string;
    queryText: string;
    filtersJson: Record<string, unknown>;
    frequency?: 'Daily' | 'Weekly';
  }): Promise<SavedSearchAlert> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to save search alerts.');
    return this.insertRow<SavedSearchAlert>('saved_searches', {
      member_id: actor.id,
      label: input.label.trim() || input.queryText.trim() || 'Catalog Watch',
      query_text: input.queryText.trim(),
      filters_json: input.filtersJson,
      frequency: input.frequency ?? 'Weekly',
      last_notified_at: null,
    });
  }

  async deleteSavedSearchAlert(id: string): Promise<void> {
    const sb = this.client();
    const { error } = await sb.from('saved_searches').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async saveWebArchiveQa(input: {
    title: string;
    sourceUrl: string;
    mementoUrl: string;
    waczChecksum?: string;
    qaGrade: WebArchiveQaEntry['qa_grade'];
    linkHealth: WebArchiveQaEntry['link_health'];
    qaNotes: string;
  }): Promise<WebArchiveQaEntry> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Staff authentication required.');
    return this.insertRow<WebArchiveQaEntry>('web_archive_qa', {
      title: input.title.trim(),
      source_url: input.sourceUrl.trim(),
      memento_url: input.mementoUrl.trim(),
      wacz_checksum: input.waczChecksum?.trim() || 'sha256:pending',
      qa_grade: input.qaGrade,
      link_health: input.linkHealth,
      qa_notes: input.qaNotes.trim(),
      reviewer_name: actor.full_name,
      reviewed_at: new Date().toISOString(),
    });
  }

  async rolloverCourseReserve(
    courseId: string,
    newTerm: string,
    archiveSource = true
  ): Promise<Course> {
    return this.callRpc<Course>('rollover_course_reserve', {
      p_course_id: courseId,
      p_new_term: newTerm,
      p_archive_source: archiveSource,
    });
  }

  async incrementRepoMetric(repositoryItemId: string, metric: 'views' | 'downloads'): Promise<void> {
    const sb = this.client();
    await (sb as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    }).rpc('increment_repo_mdc_metric', {
      p_item_id: repositoryItemId,
      p_metric: metric,
    });
  }

  async batchUpdateMemberStatus(memberIds: string[], status: Member['status']): Promise<number> {
    const sb = this.client();
    const { data, error } = await sb
      .from('members')
      .update({ status } as never)
      .in('id', memberIds)
      .select('id');
    if (error) throw new Error(error.message);
    return (data ?? []).length;
  }

  async saveLibraryHoliday(input: {
    holidayDate: string;
    title: string;
    branch?: string;
    isRecurringYearly?: boolean;
    closedWeekday?: number | null;
  }): Promise<LibraryHoliday> {
    return this.insertRow<LibraryHoliday>('library_holidays', {
      holiday_date: input.holidayDate,
      title: input.title.trim(),
      branch: input.branch?.trim() || 'All',
      is_recurring_yearly: Boolean(input.isRecurringYearly),
      closed_weekday: input.closedWeekday ?? null,
    });
  }

  async deleteLibraryHoliday(id: string): Promise<void> {
    const sb = this.client();
    const { error } = await sb.from('library_holidays').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }

  async batchUpdateCopies(
    copyIds: string[],
    patch: {
      branch?: string;
      shelfLocation?: string;
      status?: Copy['status'];
      isFloating?: boolean;
    }
  ): Promise<number> {
    return this.callRpc<number>('batch_update_copies', {
      p_copy_ids: copyIds,
      p_branch: patch.branch?.trim() || null,
      p_shelf_location: patch.shelfLocation?.trim() || null,
      p_status: patch.status ?? null,
      p_is_floating: patch.isFloating ?? null,
    });
  }

  async logEquipmentMaintenance(input: {
    equipmentId: string;
    actionType: EquipmentMaintenanceLog['action_type'];
    notes: string;
    nextDueDate?: string | null;
  }): Promise<EquipmentMaintenanceLog> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Staff sign in required.');
    const row = await this.insertRow<EquipmentMaintenanceLog>('equipment_maintenance_logs', {
      equipment_id: input.equipmentId,
      performed_by: actor.full_name,
      action_type: input.actionType,
      notes: input.notes.trim(),
      next_due_date: input.nextDueDate ?? null,
    });
    if (input.nextDueDate) {
      await this.updateRowById<EquipmentItem>('equipment_items', input.equipmentId, {
        next_maintenance_due: input.nextDueDate,
      });
    }
    return row;
  }

  async bookLibrarianAppointment(input: {
    librarianName: string;
    topic: string;
    appointmentDate: string;
    slotTime: string;
    notes?: string;
  }): Promise<LibrarianAppointment> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to book a librarian appointment.');
    return this.insertRow<LibrarianAppointment>('librarian_appointments', {
      member_id: actor.id,
      member_name: actor.full_name,
      librarian_name: input.librarianName.trim() || 'Reference Desk Staff',
      topic: input.topic.trim(),
      appointment_date: input.appointmentDate,
      slot_time: input.slotTime,
      status: 'Scheduled',
      notes: input.notes?.trim() ?? '',
    });
  }

  async updateAppointmentStatus(
    id: string,
    status: LibrarianAppointment['status']
  ): Promise<LibrarianAppointment> {
    return this.updateRowById<LibrarianAppointment>('librarian_appointments', id, { status });
  }

  async saveNoticeTemplate(input: {
    templateKey: string;
    subjectTemplate: string;
    bodyTemplate: string;
    channel?: NoticeTemplate['channel'];
    isActive?: boolean;
  }): Promise<NoticeTemplate> {
    const sb = this.client();
    const { data, error } = await (sb.from('notice_templates') as unknown as {
      upsert: (v: unknown, opts: { onConflict: string }) => {
        select: () => { single: () => Promise<{ data: NoticeTemplate; error: { message: string } | null }> };
      };
    })
      .upsert(
        {
          template_key: input.templateKey.trim(),
          subject_template: input.subjectTemplate.trim(),
          body_template: input.bodyTemplate.trim(),
          channel: input.channel ?? 'Email',
          is_active: input.isActive ?? true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'template_key' }
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async createAcquisitionClaim(input: {
    targetType: AcquisitionClaim['target_type'];
    targetId: string;
    vendorId?: string | null;
    claimNumber: string;
    edifactMessage: string;
  }): Promise<AcquisitionClaim> {
    return this.insertRow<AcquisitionClaim>('acquisition_claims', {
      target_type: input.targetType,
      target_id: input.targetId,
      vendor_id: input.vendorId ?? null,
      claim_number: input.claimNumber.trim(),
      edifact_message: input.edifactMessage,
      status: 'Sent',
    });
  }

  async requestEmbargoedRepositoryAccess(input: {
    repositoryItemId: string;
    requesterName: string;
    requesterEmail: string;
    justification: string;
  }): Promise<RepositoryAccessRequest> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to request restricted repository access.');
    return this.insertRow<RepositoryAccessRequest>('repository_access_requests', {
      repository_item_id: input.repositoryItemId,
      requester_id: actor.id,
      requester_name: input.requesterName.trim() || actor.full_name,
      requester_email: input.requesterEmail.trim() || actor.email,
      justification: input.justification.trim(),
      status: 'Pending',
      reviewer_notes: '',
      expires_at: null,
    });
  }

  async reviewRepositoryAccessRequest(
    id: string,
    status: RepositoryAccessRequest['status'],
    reviewerNotes: string,
    expiresAt: string | null = null
  ): Promise<RepositoryAccessRequest> {
    return this.updateRowById<RepositoryAccessRequest>('repository_access_requests', id, {
      status,
      reviewer_notes: reviewerNotes.trim(),
      expires_at: expiresAt,
    });
  }

  async logAiProvenanceEvent(input: {
    eventType: AiProvenanceTelemetry['event_type'];
    bookId?: string | null;
    repositoryItemId?: string | null;
    queryTopic: string;
    verificationGrade?: string;
  }): Promise<void> {
    try {
      const actor = await this.getCurrentMember();
      if (!actor) return;
      const sb = this.client();
      await (sb.from('ai_provenance_telemetry') as unknown as {
        insert: (v: unknown) => Promise<unknown>;
      }).insert({
        event_type: input.eventType,
        book_id: input.bookId ?? null,
        repository_item_id: input.repositoryItemId ?? null,
        query_topic: input.queryTopic.trim().slice(0, 140),
        verification_grade: input.verificationGrade ?? 'Verified',
      });
    } catch {
      // Non-blocking provenance telemetry
    }
  }

  async stageReservationFulfillment(
    reservationId: string,
    mode: FulfillmentMode,
    lockerCode?: string,
    curbsideBay?: string
  ): Promise<Reservation> {
    return this.rpc<Reservation>('stage_reservation_fulfillment', {
      p_reservation_id: reservationId,
      p_mode: mode,
      p_locker_code: lockerCode?.trim() || null,
      p_curbside_bay: curbsideBay?.trim() || null,
    });
  }

  async markCurbsideArrived(reservationId: string, bay = 'Bay #1'): Promise<Reservation> {
    return this.rpc<Reservation>('mark_curbside_arrived', {
      p_reservation_id: reservationId,
      p_bay: bay.trim() || 'Bay #1',
    });
  }

  async issueItemRecall(loanId: string, reason: string): Promise<ItemRecall> {
    return this.rpc<ItemRecall>('issue_item_recall', {
      p_loan_id: loanId,
      p_reason: reason.trim(),
    });
  }

  async createReadingRoomCall(input: {
    bookId?: string | null;
    archivalNodeId?: string | null;
    callNumber: string;
    purpose: string;
    scheduledDate: string;
  }): Promise<ReadingRoomCall> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to submit a Reading Room call slip.');
    return this.insertRow<ReadingRoomCall>('reading_room_calls', {
      member_id: actor.id,
      member_name: actor.full_name,
      book_id: input.bookId ?? null,
      archival_node_id: input.archivalNodeId ?? null,
      call_number: input.callNumber.trim(),
      table_assignment: 'Pending Vault Pull',
      status: 'Requested',
      purpose: input.purpose.trim(),
      scheduled_date: input.scheduledDate,
    });
  }

  async updateReadingRoomCallStatus(
    id: string,
    status: ReadingRoomCall['status'],
    tableAssignment?: string
  ): Promise<ReadingRoomCall> {
    const nowIso = new Date().toISOString();
    const patch: Record<string, unknown> = { status };
    if (tableAssignment?.trim()) patch.table_assignment = tableAssignment.trim();
    if (status === 'InReadingRoom') patch.checked_in_at = nowIso;
    if (status === 'ReturnedToVault') patch.returned_at = nowIso;
    return this.updateRowById<ReadingRoomCall>('reading_room_calls', id, patch);
  }

  async recordCirculationOverride(input: {
    memberId?: string | null;
    bookId?: string | null;
    copyId?: string | null;
    overrideCode: CirculationOverride['override_code'];
    reason: string;
  }): Promise<CirculationOverride> {
    const staff = await this.getCurrentMember();
    if (!staff) throw new Error('Staff authentication required.');
    const check = validateOverrideReasonCode(input.overrideCode, input.reason);
    if (!check.valid) throw new Error(check.error);
    return this.insertRow<CirculationOverride>('circulation_overrides', {
      staff_id: staff.id,
      member_id: input.memberId ?? null,
      book_id: input.bookId ?? null,
      copy_id: input.copyId ?? null,
      override_code: input.overrideCode,
      reason: input.reason.trim(),
      metadata_json: { actor_code: staff.member_code },
    });
  }

  async publishRepositoryVersion(input: {
    parentItemId: string;
    newTitle?: string;
    abstract: string;
    versionNotes: string;
    doi?: string;
  }): Promise<RepositoryItem> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Authentication required to publish a repository version.');
    const sb = this.client();
    const { data: parent, error } = await sb
      .from('repository_items')
      .select('*')
      .eq('id', input.parentItemId)
      .single();
    if (error || !parent) throw new Error(error?.message || 'Parent repository item not found.');
    const prev = parent as RepositoryItem;
    const nextVersion = (prev.version_number ?? 1) + 1;
    const conceptDoi = prev.concept_doi || prev.doi;
    return this.insertRow<RepositoryItem>('repository_items', {
      title: input.newTitle?.trim() || prev.title,
      item_type: prev.item_type,
      authors: prev.authors,
      orcid_ids: prev.orcid_ids,
      department: prev.department,
      publication_year: prev.publication_year,
      abstract: input.abstract.trim() || prev.abstract,
      doi: input.doi?.trim() || `${conceptDoi}.v${nextVersion}`,
      concept_doi: conceptDoi,
      version_number: nextVersion,
      parent_item_id: prev.id,
      version_notes: input.versionNotes.trim() || `Published revision v${nextVersion}`,
      license: prev.license,
      file_url: prev.file_url,
      status: prev.status,
      submitted_by: actor.id,
    });
  }

  async updateRepositoryRetractionStatus(
    id: string,
    status: NonNullable<RepositoryItem['retraction_status']>,
    noticeUrl: string
  ): Promise<RepositoryItem> {
    return this.updateRowById<RepositoryItem>('repository_items', id, {
      retraction_status: status,
      retraction_notice_url: noticeUrl.trim(),
    });
  }

  async savePatronConsent(
    purpose: PatronConsentRecord['purpose'],
    granted: boolean
  ): Promise<PatronConsentRecord> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to save consent preferences.');
    const sb = this.client();
    const { data, error } = await (sb.from('patron_consent_records') as unknown as {
      upsert: (v: unknown, opts: { onConflict: string }) => {
        select: () => { single: () => Promise<{ data: PatronConsentRecord; error: { message: string } | null }> };
      };
    })
      .upsert(
        {
          member_id: actor.id,
          purpose,
          granted,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'member_id,purpose' }
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async executeDpdpErasure(): Promise<{ erasedLoans: number; erasedNotes: number }> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required for DPDP erasure.');
    const rpcResult = await this.rpc<{ erasedLoans: number; erasedNotes: number }>('execute_dpdp_erasure', {});

    const sb = this.client();
    const { data: deletedNotes, error: notesErr } = await sb
      .from('patron_book_notes')
      .delete()
      .eq('member_id', actor.id)
      .select('id');
    if (notesErr) throw new Error(notesErr.message);

    await sb.from('reading_logs').delete().eq('member_id', actor.id);
    await sb.from('saved_searches').delete().eq('member_id', actor.id);

    return {
      erasedLoans: rpcResult.erasedLoans ?? 0,
      erasedNotes: (rpcResult.erasedNotes ?? 0) + (deletedNotes?.length ?? 0),
    };
  }

  async updateLoanClaimStatus(
    loanId: string,
    action: 'ClaimsReturned' | 'DeclaredLost' | 'AgedToLost' | 'FoundInLibrary' | 'PaidReplacement',
    replacementFee?: number
  ): Promise<Loan> {
    return this.rpc<Loan>('update_loan_claim_status', {
      p_loan_id: loanId,
      p_action: action,
      p_replacement_fee: replacementFee ?? null,
    });
  }

  async placeGroupHold(
    workGroupId: string,
    bookIds: string[]
  ): Promise<{ reservation: Reservation; queuePosition: number }> {
    const sb = this.client();
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to place a group hold.');
    const { data: copiesData } = await sb.from('copies').select('book_id,status').in('book_id', bookIds);
    const targetBookId = selectBestAvailableGroupBookId(
      bookIds.map((id) => ({ id })),
      (copiesData ?? []) as Array<Pick<Copy, 'book_id' | 'status'>>
    );
    if (!targetBookId) throw new Error('No edition available in title group.');
    const placed = await this.placeHold(targetBookId, actor.id);
    const patched = await this.updateRowById<Reservation>('reservations', placed.reservation.id, {
      work_group_id: workGroupId,
      is_group_hold: true,
    });
    return { reservation: patched, queuePosition: placed.queuePosition };
  }

  async moveHoldTarget(
    reservationId: string,
    targetBookId: string,
    targetCopyId?: string | null
  ): Promise<Reservation> {
    return this.rpc<Reservation>('move_hold_target', {
      p_reservation_id: reservationId,
      p_target_book_id: targetBookId,
      p_target_copy_id: targetCopyId ?? null,
    });
  }

  async createProxyAuthorization(input: {
    proxyMemberId: string;
    proxyName: string;
    canCheckout: boolean;
    canPickupHolds: boolean;
    expiresAt: string;
  }): Promise<ProxyAuthorization> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to designate a proxy borrower.');
    return this.insertRow<ProxyAuthorization>('proxy_authorizations', {
      patron_id: actor.id,
      proxy_member_id: input.proxyMemberId.trim(),
      proxy_name: input.proxyName.trim(),
      pickup_token: `PROXY-${Math.floor(1000 + Math.random() * 9000)}`,
      can_checkout: input.canCheckout,
      can_pickup_holds: input.canPickupHolds,
      expires_at: input.expiresAt,
      is_active: true,
    });
  }

  async revokeProxyAuthorization(id: string): Promise<ProxyAuthorization> {
    return this.updateRowById<ProxyAuthorization>('proxy_authorizations', id, { is_active: false });
  }

  async createArticleRequest(input: {
    bookId: string;
    chapterOrArticle: string;
    pageRange: string;
    purpose: string;
  }): Promise<ArticleRequest> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to submit a chapter scan request.');
    return this.insertRow<ArticleRequest>('article_requests', {
      book_id: input.bookId,
      member_id: actor.id,
      member_name: actor.full_name,
      chapter_or_article: input.chapterOrArticle.trim(),
      page_range: input.pageRange.trim(),
      purpose: input.purpose.trim(),
      status: 'Pending',
      scan_url: '',
      expires_at: addDays(todayISODate(), 7),
    });
  }

  async updateArticleRequestStatus(
    id: string,
    status: ArticleRequest['status'],
    scanUrl?: string
  ): Promise<ArticleRequest> {
    const patch: Record<string, unknown> = { status };
    if (scanUrl?.trim()) patch.scan_url = scanUrl.trim();
    if (status === 'Ready') patch.expires_at = addDays(todayISODate(), 7);
    return this.updateRowById<ArticleRequest>('article_requests', id, patch);
  }

  async openPosShift(input: { registerName: string; openingFloat: number; notes?: string }): Promise<PosShift> {
    const staff = await this.getCurrentMember();
    if (!staff) throw new Error('Staff authentication required.');
    return this.insertRow<PosShift>('pos_shifts', {
      register_name: input.registerName.trim() || 'Main Circulation Desk Till #1',
      staff_id: staff.id,
      staff_name: staff.full_name,
      opening_float: input.openingFloat,
      cash_collected: 0,
      upi_collected: 0,
      card_collected: 0,
      expected_closing_cash: input.openingFloat,
      actual_counted_cash: null,
      variance: 0,
      status: 'Open',
      closed_at: null,
      notes: input.notes?.trim() ?? '',
    });
  }

  async closePosShift(id: string, actualCountedCash: number, notes?: string): Promise<PosShift> {
    const sb = this.client();
    const { data: current } = await sb.from('pos_shifts').select('*').eq('id', id).single();
    const row = (current ?? {}) as PosShift;
    const summary = summarizePosShift(
      Number(row.opening_float ?? 0),
      Number(row.cash_collected ?? 0),
      Number(row.upi_collected ?? 0),
      Number(row.card_collected ?? 0),
      actualCountedCash
    );
    return this.updateRowById<PosShift>('pos_shifts', id, {
      expected_closing_cash: summary.expectedClosingCash,
      actual_counted_cash: actualCountedCash,
      variance: summary.variance,
      status: 'Closed',
      closed_at: new Date().toISOString(),
      ...(notes?.trim() ? { notes: notes.trim() } : {}),
    });
  }

  async executeFiscalYearRollover(
    targetYear: string,
    rolloverEncumbrances: boolean,
    carryOverPct: number,
    inflationPct = 5
  ): Promise<FiscalBudget[]> {
    return this.rpc<FiscalBudget[]>('execute_fiscal_year_rollover', {
      p_new_year: targetYear.trim(),
      p_rollover_encumbrances: rolloverEncumbrances,
      p_carryover_pct: carryOverPct,
      p_inflation_pct: inflationPct,
    });
  }

  async softDeleteBook(bookId: string): Promise<Book> {
    return this.rpc<Book>('soft_delete_book', { p_book_id: bookId });
  }

  async restoreDeletedBook(bookId: string): Promise<Book> {
    return this.rpc<Book>('restore_deleted_book', { p_book_id: bookId });
  }

  async recordConservationTreatment(input: {
    bookId?: string | null;
    copyId?: string | null;
    archivalNodeId?: string | null;
    treatmentType: ConservationTreatment['treatment_type'];
    vaultTempC: number;
    vaultRhPct: number;
    conditionBefore: string;
    conditionAfter: string;
    notes: string;
  }): Promise<ConservationTreatment> {
    const staff = await this.getCurrentMember();
    return this.insertRow<ConservationTreatment>('conservation_treatments', {
      book_id: input.bookId ?? null,
      copy_id: input.copyId ?? null,
      archival_node_id: input.archivalNodeId ?? null,
      treatment_type: input.treatmentType,
      vault_temp_c: input.vaultTempC,
      vault_rh_pct: input.vaultRhPct,
      condition_before: input.conditionBefore.trim(),
      condition_after: input.conditionAfter.trim(),
      technician: staff?.full_name ?? 'Conservator',
      notes: input.notes.trim(),
    });
  }

  async tombstoneRepositoryItem(id: string, reason: string): Promise<RepositoryItem> {
    return this.updateRowById<RepositoryItem>('repository_items', id, {
      tombstone_status: 'Tombstoned',
      tombstone_reason: reason.trim() || 'Withdrawn with persistent DOI tombstone.',
      tombstoned_at: new Date().toISOString(),
    });
  }

  async logLinkRotAudit(input: Omit<LinkRotAudit, 'id' | 'checked_at'>): Promise<LinkRotAudit> {
    return this.insertRow<LinkRotAudit>('link_rot_audits', input);
  }

  async issueVirtualLibraryCard(): Promise<Member> {
    return this.rpc<Member>('issue_virtual_library_card', {});
  }

  async updatePatronNoticePreferences(prefs: Record<string, unknown>): Promise<Member> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required.');
    return this.updateRowById<Member>('members', actor.id, {
      notice_preferences: prefs,
      updated_at: new Date().toISOString(),
    });
  }

  async placeBatchHoldGroup(bookIds: string[]): Promise<Reservation[]> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required.');
    const batchId = `BATCH-${generateUuid().slice(0, 8).toUpperCase()}`;
    const created: Reservation[] = [];
    for (const bookId of bookIds) {
      try {
        const res = await this.placeHold(bookId, actor.id);
        const updated = await this.updateRowById<Reservation>('reservations', res.reservation.id, {
          hold_group_batch_id: batchId,
        });
        created.push(updated);
      } catch {
        // Skip books with duplicate active holds
      }
    }
    return created;
  }

  async fulfillBatchHoldWinner(reservationId: string): Promise<number> {
    return this.rpc<number>('fulfill_batch_group_hold', {
      p_winning_reservation_id: reservationId,
    });
  }

  async pseudonymizeClosedLoans(): Promise<number> {
    return this.rpc<number>('pseudonymize_closed_loans', {});
  }

  async recordPatronIncident(
    input: Omit<PatronIncident, 'id' | 'reported_by' | 'created_at'>
  ): Promise<PatronIncident> {
    const staff = await this.getCurrentMember();
    return this.insertRow<PatronIncident>('patron_incidents', {
      ...input,
      reported_by: staff?.full_name ?? 'Desk Staff',
    });
  }

  async resolvePatronIncident(
    id: string,
    status: PatronIncident['status']
  ): Promise<PatronIncident> {
    return this.updateRowById<PatronIncident>('patron_incidents', id, { status });
  }

  async saveShiftHandover(
    input: Omit<ShiftHandover, 'id' | 'staff_name' | 'created_at'>
  ): Promise<ShiftHandover> {
    const staff = await this.getCurrentMember();
    return this.insertRow<ShiftHandover>('shift_handovers', {
      ...input,
      staff_name: staff?.full_name ?? 'Desk Staff',
    });
  }

  async bookMemoryLabStation(
    input: Omit<DiyMemoryLabBooking, 'id' | 'member_id' | 'member_name' | 'status' | 'created_at'>
  ): Promise<DiyMemoryLabBooking> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to book the DIY Memory Lab.');
    return this.insertRow<DiyMemoryLabBooking>('diy_memory_lab_bookings', {
      ...input,
      member_id: actor.id,
      member_name: actor.full_name,
      status: 'Confirmed',
    });
  }

  async createSerialRoutingList(
    input: Omit<SerialRoutingList, 'id' | 'created_at'>
  ): Promise<SerialRoutingList> {
    return this.insertRow<SerialRoutingList>('serial_routing_lists', input);
  }

  async advanceSerialRoutingHolder(id: string): Promise<SerialRoutingList> {
    const sb = this.client();
    const { data, error } = await (sb.from('serial_routing_lists' as never) as unknown as {
      select: (c: string) => { eq: (col: string, val: string) => { single: () => Promise<{ data: SerialRoutingList; error: { message: string } | null }> } };
    })
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    const nextIdx = (data.current_holder_idx + 1) % Math.max(1, data.subscribers.length);
    return this.updateRowById<SerialRoutingList>('serial_routing_lists', id, {
      current_holder_idx: nextIdx,
    });
  }

  async requestAlternativeFormat(input: {
    bookId: string;
    requestedFormat: AlternativeFormatRequest['requested_format'];
  }): Promise<AlternativeFormatRequest> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required.');
    return this.insertRow<AlternativeFormatRequest>('alternative_format_requests', {
      book_id: input.bookId,
      member_id: actor.id,
      member_name: actor.full_name,
      requested_format: input.requestedFormat,
      sugamya_reference: `DFI-${Date.now().toString().slice(-6)}`,
      status: 'Pending',
      download_url: '',
    });
  }

  async saveBulkEditProfile(
    input: Omit<BulkEditProfile, 'id' | 'last_run_at' | 'created_at'>
  ): Promise<BulkEditProfile> {
    return this.insertRow<BulkEditProfile>('bulk_edit_profiles', {
      ...input,
      last_run_at: new Date().toISOString(),
    });
  }

  async createPreservationTrain(input: {
    trainName: string;
    bookId?: string | null;
    notes: string;
  }): Promise<PreservationTrain> {
    const staff = await this.getCurrentMember();
    return this.insertRow<PreservationTrain>('preservation_trains', {
      train_name: input.trainName.trim(),
      book_id: input.bookId ?? null,
      stage: 'Waitlist',
      technician: staff?.full_name ?? 'Conservator',
      notes: input.notes.trim(),
    });
  }

  async advancePreservationTrain(id: string): Promise<PreservationTrain> {
    const sb = this.client();
    const { data, error } = await (sb.from('preservation_trains' as never) as unknown as {
      select: (c: string) => { eq: (col: string, val: string) => { single: () => Promise<{ data: PreservationTrain; error: { message: string } | null }> } };
    })
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return this.updateRowById<PreservationTrain>('preservation_trains', id, {
      stage: advancePreservationTrainStage(data.stage),
      updated_at: new Date().toISOString(),
    });
  }

  async updateRepositoryReviewDecision(
    id: string,
    status: NonNullable<RepositoryItem['peer_review_status']>,
    reviewerName: string,
    reviewerNotes: string
  ): Promise<RepositoryItem> {
    return this.updateRowById<RepositoryItem>('repository_items', id, {
      peer_review_status: status,
      assigned_reviewer_name: reviewerName.trim(),
      reviewer_notes: reviewerNotes.trim(),
    });
  }

  async trackEresourceOutboundClick(channel: string): Promise<void> {
    try {
      await this.rpc<null>('track_eresource_click', { p_channel: channel });
    } catch {
      // Best-effort counter for guest traffic
    }
  }

  async selfRenewEcard(): Promise<Member> {
    return this.rpc<Member>('self_renew_ecard', {});
  }

  async recordInHouseBookUse(bookId: string): Promise<number> {
    return this.rpc<number>('record_in_house_book_use', { p_book_id: bookId });
  }

  async consumeAnalyticsDpBudget(epsilon: number): Promise<{
    dp_epsilon_consumed: number;
    dp_epsilon_budget_total: number;
  }> {
    return this.rpc<{
      dp_epsilon_consumed: number;
      dp_epsilon_budget_total: number;
    }>('consume_analytics_dp_budget', { p_epsilon: epsilon });
  }

  async setReservationPatronExpiry(
    reservationId: string,
    expiresAt: string | null
  ): Promise<Reservation> {
    return this.updateRowById<Reservation>('reservations', reservationId, {
      patron_expires_at: expiresAt,
    });
  }

  async updateRepositoryStmAndEndorsement(
    id: string,
    input: {
      stmPeerReviewTags?: string[];
      unSdgTags?: string[];
      overlayEndorsements?: Array<{ journal: string; summary: string; endorsedAt: string }>;
    }
  ): Promise<RepositoryItem> {
    const patch: Record<string, unknown> = {};
    if (input.stmPeerReviewTags !== undefined) {
      patch.stm_peer_review_tags = input.stmPeerReviewTags;
    }
    if (input.unSdgTags !== undefined) {
      patch.un_sdg_tags = input.unSdgTags;
    }
    if (input.overlayEndorsements !== undefined) {
      patch.overlay_endorsements = input.overlayEndorsements;
    }
    return this.updateRowById<RepositoryItem>('repository_items', id, patch);
  }

  async createPrismaCandidate(
    input: Omit<PrismaScreeningRecord, 'id' | 'screened_by' | 'created_at'>
  ): Promise<PrismaScreeningRecord> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required.');
    return this.insertRow<PrismaScreeningRecord>('prisma_screening_records', {
      ...input,
      screened_by: actor.full_name,
    });
  }

  async updatePrismaStage(
    id: string,
    stage: PrismaScreeningRecord['stage'],
    exclusionReason = ''
  ): Promise<PrismaScreeningRecord> {
    return this.updateRowById<PrismaScreeningRecord>('prisma_screening_records', id, {
      stage,
      exclusion_reason: exclusionReason,
    });
  }

  async saveConspectusEntry(
    input: Omit<CollectionConspectusEntry, 'id' | 'updated_at'>
  ): Promise<CollectionConspectusEntry> {
    return this.insertRow<CollectionConspectusEntry>('collection_conspectus', {
      ...input,
      updated_at: new Date().toISOString(),
    });
  }

  async saveRiskRegisterEntry(
    input: Omit<RiskRegisterEntry, 'id' | 'updated_at'>
  ): Promise<RiskRegisterEntry> {
    return this.insertRow<RiskRegisterEntry>('risk_register_entries', {
      ...input,
      updated_at: new Date().toISOString(),
    });
  }

  async resolveRiskEntry(
    id: string,
    status: RiskRegisterEntry['status']
  ): Promise<RiskRegisterEntry> {
    return this.updateRowById<RiskRegisterEntry>('risk_register_entries', id, {
      status,
      updated_at: new Date().toISOString(),
    });
  }

  async dispatchCirculationReceipt(input: {
    memberId: string;
    actionType: CirculationEmailReceipt['action_type'];
    bookTitle: string;
    dueDate: string | null;
  }): Promise<CirculationEmailReceipt> {
    const sb = this.client();
    const { data: mRow } = await (sb.from('members') as unknown as {
      select: (c: string) => {
        eq: (col: string, val: string) => {
          maybeSingle: () => Promise<{ data: { full_name: string } | null }>;
        };
      };
    })
      .select('full_name')
      .eq('id', input.memberId)
      .maybeSingle();
    const body = buildCirculationReceiptText(
      input.actionType,
      mRow?.full_name ?? 'Patron',
      input.bookTitle,
      input.dueDate
    );
    return this.insertRow<CirculationEmailReceipt>('circulation_email_receipts', {
      member_id: input.memberId,
      action_type: input.actionType,
      book_title: input.bookTitle,
      due_date: input.dueDate,
      receipt_body: body,
    });
  }

  async addToBookCart(bookId: string, notes = ''): Promise<BookCartItem> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required to save books to your Research Bag.');
    const sb = this.client();
    const { data: existing } = await (sb.from('book_cart_items' as never) as unknown as {
      select: (c: string) => {
        eq: (a: string, v1: string) => {
          eq: (b: string, v2: string) => {
            maybeSingle: () => Promise<{ data: BookCartItem | null }>;
          };
        };
      };
    })
      .select('*')
      .eq('member_id', actor.id)
      .eq('book_id', bookId)
      .maybeSingle();
    if (existing) return existing;
    return this.insertRow<BookCartItem>('book_cart_items', {
      member_id: actor.id,
      book_id: bookId,
      notes: notes.trim(),
    });
  }

  async removeFromBookCart(bookId: string): Promise<void> {
    const actor = await this.getCurrentMember();
    if (!actor) throw new Error('Sign in required.');
    const sb = this.client();
    const { error } = await (sb.from('book_cart_items' as never) as unknown as {
      delete: () => {
        eq: (a: string, v1: string) => {
          eq: (b: string, v2: string) => Promise<{ error: { message: string } | null }>;
        };
      };
    })
      .delete()
      .eq('member_id', actor.id)
      .eq('book_id', bookId);
    if (error) throw new Error(error.message);
  }

  async toggleHidePatronNamePreference(hide: boolean): Promise<Member> {
    return this.rpc<Member>('toggle_hide_patron_name_preference', { p_hide: hide });
  }

  async updateRepositoryJavMetadata(
    id: string,
    input: {
      javStage?: RepositoryItem['jav_stage'];
      dataciteRrid?: string;
      dataciteCstr?: string;
      communitySlug?: string | null;
    }
  ): Promise<RepositoryItem> {
    const patch: Record<string, unknown> = {};
    if (input.javStage !== undefined) patch.jav_stage = input.javStage;
    if (input.dataciteRrid !== undefined) patch.datacite_rrid = input.dataciteRrid;
    if (input.dataciteCstr !== undefined) patch.datacite_cstr = input.dataciteCstr;
    if (input.communitySlug !== undefined) patch.community_slug = input.communitySlug;
    return this.updateRowById<RepositoryItem>('repository_items', id, patch);
  }

  async joinCollectionCommunity(slug: string): Promise<CollectionCommunity> {
    return this.rpc<CollectionCommunity>('join_collection_community', { p_slug: slug });
  }

  async saveArmRemediationRecord(
    input: Omit<AccessibilityRemediationRecord, 'id' | 'created_at'>
  ): Promise<AccessibilityRemediationRecord> {
    return this.insertRow<AccessibilityRemediationRecord>('accessibility_remediation_records', input);
  }

  async saveEbaAllocation(
    input: Omit<EbaSelectionAllocation, 'id' | 'updated_at'>
  ): Promise<EbaSelectionAllocation> {
    return this.insertRow<EbaSelectionAllocation>('eba_selection_allocations', {
      ...input,
      updated_at: new Date().toISOString(),
    });
  }

  async selectEbaPermanentTitle(id: string): Promise<EbaSelectionAllocation> {
    return this.rpc<EbaSelectionAllocation>('select_eba_permanent_title', { p_allocation_id: id });
  }
}
