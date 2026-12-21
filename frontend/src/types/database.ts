import type {
  AcquisitionClaim,
  AiProvenanceTelemetry,
  AlternativeFormatRequest,
  AnonymousCirculationStat,
  ArticleRequest,
  AuditLogEntry,
  AuthorityTerm,
  ArchivalEadNode,
  Book,
  BookDonation,
  BookRelation,
  BookReview,
  BookSuggestion,
  BulkEditProfile,
  CdlLoan,
  ChallengeEntry,
  CirculationEmailReceipt,
  CirculationOverride,
  ClubDiscussion,
  CoarNotification,
  CollectionConspectusEntry,
  ConservationTreatment,
  Copy,
  CopyConditionLog,
  CounterUsageReport,
  Course,
  CourseReserveItem,
  DiyMemoryLabBooking,
  EquipmentBundle,
  EquipmentItem,
  EquipmentLoan,
  EquipmentMaintenanceLog,
  EquipmentWaiver,
  ErmLicense,
  EventRsvp,
  ExhibitItem,
  Fine,
  FiscalBudget,
  HomeboundDelivery,
  IllRequest,
  ItemRecall,
  KbartHolding,
  LibrarianAppointment,
  LibraryEvent,
  LibraryExhibit,
  LibraryHoliday,
  LibrarySettings,
  LinkRotAudit,
  Loan,
  MakerspaceJob,
  MarcStagingBatch,
  Member,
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
  PrismaScreeningRecord,
  ProxyAuthorization,
  PurchaseOrder,
  ReadingChallenge,
  ReadingListItem,
  ReadingLog,
  ReadingRoomCall,
  ReferenceTicket,
  RepositoryAccessRequest,
  RepositoryItem,
  Reservation,
  RiskRegisterEntry,
  SavedSearchAlert,
  SerialIssue,
  SerialRoutingList,
  SerialSubscription,
  ShiftHandover,
  SpaceBooking,
  StocktakeAudit,
  StudySpace,
  SubjectGuide,
  SuggestionUpvote,
  Vendor,
  AccessibilityRemediationRecord,
  BookCartItem,
  CollectionCommunity,
  EbaSelectionAllocation,
  WebAnnotation,
  WebArchiveQaEntry,
  WebAuthnCredential,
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
      authority_terms: {
        Row: AuthorityTerm;
        Insert: Omit<AuthorityTerm, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<AuthorityTerm, 'id' | 'created_at'>>;
      };
      book_relations: {
        Row: BookRelation;
        Insert: Omit<BookRelation, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<BookRelation, 'id' | 'created_at'>>;
      };
      library_exhibits: {
        Row: LibraryExhibit;
        Insert: Omit<LibraryExhibit, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<LibraryExhibit, 'id' | 'created_at'>>;
      };
      exhibit_items: {
        Row: ExhibitItem;
        Insert: Omit<ExhibitItem, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ExhibitItem, 'id' | 'created_at'>>;
      };
      reading_challenges: {
        Row: ReadingChallenge;
        Insert: Omit<ReadingChallenge, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ReadingChallenge, 'id' | 'created_at'>>;
      };
      challenge_entries: {
        Row: ChallengeEntry;
        Insert: Omit<ChallengeEntry, 'id' | 'completed_at'> & { id?: string };
        Update: Partial<Pick<ChallengeEntry, 'book_id'>>;
      };
      cdl_loans: {
        Row: CdlLoan;
        Insert: Omit<CdlLoan, 'id' | 'checked_out_at'> & { id?: string };
        Update: Partial<Pick<CdlLoan, 'status' | 'expires_at' | 'returned_at'>>;
      };
      anonymous_circulation_stats: {
        Row: AnonymousCirculationStat;
        Insert: never;
        Update: never;
      };
      equipment_items: {
        Row: EquipmentItem;
        Insert: Omit<EquipmentItem, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<EquipmentItem, 'id' | 'created_at'>>;
      };
      equipment_loans: {
        Row: EquipmentLoan;
        Insert: Omit<EquipmentLoan, 'id' | 'checked_out_at'> & { id?: string };
        Update: Partial<Pick<EquipmentLoan, 'returned_at' | 'status'>>;
      };
      courses: {
        Row: Course;
        Insert: Omit<Course, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Course, 'id' | 'created_at'>>;
      };
      course_reserve_items: {
        Row: CourseReserveItem;
        Insert: Omit<CourseReserveItem, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<CourseReserveItem, 'id' | 'created_at'>>;
      };
      vendors: {
        Row: Vendor;
        Insert: Omit<Vendor, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Vendor, 'id' | 'created_at'>>;
      };
      fiscal_budgets: {
        Row: FiscalBudget;
        Insert: Omit<FiscalBudget, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<FiscalBudget, 'id' | 'created_at'>>;
      };
      purchase_orders: {
        Row: PurchaseOrder;
        Insert: Omit<PurchaseOrder, 'id' | 'total_cost' | 'created_at'> & { id?: string };
        Update: Partial<Omit<PurchaseOrder, 'id' | 'total_cost' | 'created_at'>>;
      };
      serial_subscriptions: {
        Row: SerialSubscription;
        Insert: Omit<SerialSubscription, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<SerialSubscription, 'id' | 'created_at'>>;
      };
      serial_issues: {
        Row: SerialIssue;
        Insert: Omit<SerialIssue, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<SerialIssue, 'id' | 'created_at'>>;
      };
      repository_items: {
        Row: RepositoryItem;
        Insert: Omit<RepositoryItem, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<RepositoryItem, 'id' | 'created_at'>>;
      };
      ill_requests: {
        Row: IllRequest;
        Insert: Omit<IllRequest, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<IllRequest, 'id' | 'created_at'>>;
      };
      web_annotations: {
        Row: WebAnnotation;
        Insert: Omit<WebAnnotation, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<WebAnnotation, 'id' | 'created_at'>>;
      };
      oral_histories: {
        Row: OralHistory;
        Insert: Omit<OralHistory, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<OralHistory, 'id' | 'created_at'>>;
      };
      archival_ead_nodes: {
        Row: ArchivalEadNode;
        Insert: Omit<ArchivalEadNode, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ArchivalEadNode, 'id' | 'created_at'>>;
      };
      reading_logs: {
        Row: ReadingLog;
        Insert: Omit<ReadingLog, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ReadingLog, 'id' | 'created_at'>>;
      };
      equipment_waivers: {
        Row: EquipmentWaiver;
        Insert: Omit<EquipmentWaiver, 'id' | 'signed_at'> & { id?: string };
        Update: never;
      };
      homebound_deliveries: {
        Row: HomeboundDelivery;
        Insert: Omit<HomeboundDelivery, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<HomeboundDelivery, 'id' | 'created_at'>>;
      };
      marc_staging_batches: {
        Row: MarcStagingBatch;
        Insert: Omit<MarcStagingBatch, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<MarcStagingBatch, 'id' | 'created_at'>>;
      };
      erm_licenses: {
        Row: ErmLicense;
        Insert: Omit<ErmLicense, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ErmLicense, 'id' | 'created_at'>>;
      };
      kbart_holdings: {
        Row: KbartHolding;
        Insert: Omit<KbartHolding, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<KbartHolding, 'id' | 'created_at'>>;
      };
      counter_usage_reports: {
        Row: CounterUsageReport;
        Insert: Omit<CounterUsageReport, 'id' | 'harvested_at'> & { id?: string };
        Update: never;
      };
      preservation_objects: {
        Row: PreservationObject;
        Insert: Omit<PreservationObject, 'id' | 'created_at' | 'last_fixity_check_at'> & { id?: string };
        Update: Partial<Omit<PreservationObject, 'id' | 'created_at'>>;
      };
      premis_events: {
        Row: PremisEvent;
        Insert: Omit<PremisEvent, 'id' | 'event_at'> & { id?: string };
        Update: never;
      };
      makerspace_jobs: {
        Row: MakerspaceJob;
        Insert: Omit<MakerspaceJob, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<MakerspaceJob, 'id' | 'created_at'>>;
      };
      webauthn_credentials: {
        Row: WebAuthnCredential;
        Insert: Omit<WebAuthnCredential, 'id' | 'created_at'> & { id?: string };
        Update: never;
      };
      subject_guides: {
        Row: SubjectGuide;
        Insert: Omit<SubjectGuide, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<SubjectGuide, 'id' | 'created_at'>>;
      };
      coar_notifications: {
        Row: CoarNotification;
        Insert: Omit<CoarNotification, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<CoarNotification, 'id' | 'created_at'>>;
      };
      reference_tickets: {
        Row: ReferenceTicket;
        Insert: Omit<ReferenceTicket, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ReferenceTicket, 'id' | 'created_at'>>;
      };
      saved_searches: {
        Row: SavedSearchAlert;
        Insert: Omit<SavedSearchAlert, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<SavedSearchAlert, 'id' | 'created_at'>>;
      };
      web_archive_qa: {
        Row: WebArchiveQaEntry;
        Insert: Omit<WebArchiveQaEntry, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<WebArchiveQaEntry, 'id' | 'created_at'>>;
      };
      library_holidays: {
        Row: LibraryHoliday;
        Insert: Omit<LibraryHoliday, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<LibraryHoliday, 'id' | 'created_at'>>;
      };
      equipment_maintenance_logs: {
        Row: EquipmentMaintenanceLog;
        Insert: Omit<EquipmentMaintenanceLog, 'id' | 'performed_at'> & { id?: string };
        Update: Partial<Omit<EquipmentMaintenanceLog, 'id' | 'performed_at'>>;
      };
      librarian_appointments: {
        Row: LibrarianAppointment;
        Insert: Omit<LibrarianAppointment, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<LibrarianAppointment, 'id' | 'created_at'>>;
      };
      notice_templates: {
        Row: NoticeTemplate;
        Insert: Omit<NoticeTemplate, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<NoticeTemplate, 'id' | 'updated_at'>>;
      };
      acquisition_claims: {
        Row: AcquisitionClaim;
        Insert: Omit<AcquisitionClaim, 'id' | 'claimed_at'> & { id?: string };
        Update: Partial<Omit<AcquisitionClaim, 'id' | 'claimed_at'>>;
      };
      repository_access_requests: {
        Row: RepositoryAccessRequest;
        Insert: Omit<RepositoryAccessRequest, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<RepositoryAccessRequest, 'id' | 'created_at'>>;
      };
      ai_provenance_telemetry: {
        Row: AiProvenanceTelemetry;
        Insert: Omit<AiProvenanceTelemetry, 'id' | 'created_at'> & { id?: string };
        Update: never;
      };
      item_recalls: {
        Row: ItemRecall;
        Insert: Omit<ItemRecall, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ItemRecall, 'id' | 'created_at'>>;
      };
      reading_room_calls: {
        Row: ReadingRoomCall;
        Insert: Omit<ReadingRoomCall, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ReadingRoomCall, 'id' | 'created_at'>>;
      };
      circulation_overrides: {
        Row: CirculationOverride;
        Insert: Omit<CirculationOverride, 'id' | 'created_at'> & { id?: string };
        Update: never;
      };
      patron_consent_records: {
        Row: PatronConsentRecord;
        Insert: Omit<PatronConsentRecord, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<PatronConsentRecord, 'id'>>;
      };
      proxy_authorizations: {
        Row: ProxyAuthorization;
        Insert: Omit<ProxyAuthorization, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ProxyAuthorization, 'id' | 'created_at'>>;
      };
      article_requests: {
        Row: ArticleRequest;
        Insert: Omit<ArticleRequest, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ArticleRequest, 'id' | 'created_at'>>;
      };
      pos_shifts: {
        Row: PosShift;
        Insert: Omit<PosShift, 'id' | 'opened_at'> & { id?: string };
        Update: Partial<Omit<PosShift, 'id' | 'opened_at'>>;
      };
      conservation_treatments: {
        Row: ConservationTreatment;
        Insert: Omit<ConservationTreatment, 'id' | 'performed_at'> & { id?: string };
        Update: Partial<Omit<ConservationTreatment, 'id' | 'performed_at'>>;
      };
      link_rot_audits: {
        Row: LinkRotAudit;
        Insert: Omit<LinkRotAudit, 'id' | 'checked_at'> & { id?: string };
        Update: Partial<Omit<LinkRotAudit, 'id' | 'checked_at'>>;
      };
      patron_incidents: {
        Row: PatronIncident;
        Insert: Omit<PatronIncident, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<PatronIncident, 'id' | 'created_at'>>;
      };
      shift_handovers: {
        Row: ShiftHandover;
        Insert: Omit<ShiftHandover, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ShiftHandover, 'id' | 'created_at'>>;
      };
      diy_memory_lab_bookings: {
        Row: DiyMemoryLabBooking;
        Insert: Omit<DiyMemoryLabBooking, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<DiyMemoryLabBooking, 'id' | 'created_at'>>;
      };
      serial_routing_lists: {
        Row: SerialRoutingList;
        Insert: Omit<SerialRoutingList, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<SerialRoutingList, 'id' | 'created_at'>>;
      };
      alternative_format_requests: {
        Row: AlternativeFormatRequest;
        Insert: Omit<AlternativeFormatRequest, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<AlternativeFormatRequest, 'id' | 'created_at'>>;
      };
      bulk_edit_profiles: {
        Row: BulkEditProfile;
        Insert: Omit<BulkEditProfile, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<BulkEditProfile, 'id' | 'created_at'>>;
      };
      preservation_trains: {
        Row: PreservationTrain;
        Insert: Omit<PreservationTrain, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<PreservationTrain, 'id' | 'created_at'>>;
      };
      equipment_bundles: {
        Row: EquipmentBundle;
        Insert: Omit<EquipmentBundle, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<EquipmentBundle, 'id' | 'created_at'>>;
      };
      prisma_screening_records: {
        Row: PrismaScreeningRecord;
        Insert: Omit<PrismaScreeningRecord, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<PrismaScreeningRecord, 'id' | 'created_at'>>;
      };
      collection_conspectus: {
        Row: CollectionConspectusEntry;
        Insert: Omit<CollectionConspectusEntry, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<CollectionConspectusEntry, 'id'>>;
      };
      risk_register_entries: {
        Row: RiskRegisterEntry;
        Insert: Omit<RiskRegisterEntry, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<RiskRegisterEntry, 'id'>>;
      };
      circulation_email_receipts: {
        Row: CirculationEmailReceipt;
        Insert: Omit<CirculationEmailReceipt, 'id' | 'sent_at'> & { id?: string };
        Update: never;
      };
      accessibility_remediation_records: {
        Row: AccessibilityRemediationRecord;
        Insert: Omit<AccessibilityRemediationRecord, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<AccessibilityRemediationRecord, 'id' | 'created_at'>>;
      };
      book_cart_items: {
        Row: BookCartItem;
        Insert: Omit<BookCartItem, 'id' | 'added_at'> & { id?: string };
        Update: Partial<Omit<BookCartItem, 'id' | 'added_at'>>;
      };
      collection_communities: {
        Row: CollectionCommunity;
        Insert: Omit<CollectionCommunity, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<CollectionCommunity, 'id' | 'created_at'>>;
      };
      eba_selection_allocations: {
        Row: EbaSelectionAllocation;
        Insert: Omit<EbaSelectionAllocation, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<EbaSelectionAllocation, 'id'>>;
      };
    };
  };
}
