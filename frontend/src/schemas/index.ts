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
  mood_tags?: string[];
  pace?: 'Slow' | 'Medium' | 'Fast' | null;
  content_warning?: string;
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

export interface AuthorityTerm {
  id: string;
  term_type: 'Author' | 'Subject' | 'Title';
  variant_term: string;
  authorized_term: string;
  see_also: string[];
  wikidata_id: string;
  created_at: string;
}

export type BookRelationType =
  | 'prerequisite'
  | 'sequel'
  | 'cites'
  | 'thematic_companion'
  | 'translation_of';

export interface BookRelation {
  id: string;
  source_book_id: string;
  target_book_id: string;
  relation_type: BookRelationType;
  weight: number;
  notes: string;
  created_at: string;
}

export interface LibraryExhibit {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  curator_name: string;
  description: string;
  accent_color: string;
  is_published: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExhibitItem {
  id: string;
  exhibit_id: string;
  book_id: string;
  curator_note: string;
  display_order: number;
  created_at: string;
}

export interface ChallengePromptSlot {
  id: string;
  label: string;
}

export interface ReadingChallenge {
  id: string;
  title: string;
  description: string;
  year: number;
  prompts: ChallengePromptSlot[];
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
}

export interface ChallengeEntry {
  id: string;
  challenge_id: string;
  member_id: string;
  prompt_id: string;
  book_id: string | null;
  completed_at: string;
}

export type CdlLoanStatus = 'Active' | 'Returned' | 'Expired';

export interface CdlLoan {
  id: string;
  book_id: string;
  member_id: string;
  status: CdlLoanStatus;
  checked_out_at: string;
  expires_at: string;
  returned_at: string | null;
}

export interface HybridSearchResult {
  book_id: string;
  rrf_score: number;
  lexical_rank: number;
  semantic_rank: number;
}

export interface AnonymousCirculationStat {
  id: string;
  stat_month: string;
  genre: string;
  format: string;
  branch: string;
  borrow_count: number;
  updated_at: string;
}

export interface KAnonymousCohort {
  cohort_label: string;
  borrow_total: number;
  suppressed: boolean;
}

export type EquipmentCategory = string;
export type EquipmentStatus = 'Available' | 'CheckedOut' | 'Maintenance' | 'Lost';

export interface EquipmentItem {
  id: string;
  asset_code: string;
  name: string;
  category: EquipmentCategory;
  branch: string;
  condition: Copy['condition'];
  status: EquipmentStatus;
  max_loan_hours: number;
  requires_waiver?: boolean;
  waiver_template?: string;
  is_makerspace_tool?: boolean;
  required_cert?: string;
  filament_fee_per_hour?: number;
  kind?: 'Hardware' | 'BookClubKit' | 'MuseumPass' | 'Makerspace';
  kit_contents?: string[];
  next_maintenance_due?: string | null;
  notes: string;
  created_at: string;
}

export interface EquipmentLoan {
  id: string;
  equipment_id: string;
  member_id: string;
  checked_out_by: string | null;
  checked_out_at: string;
  due_at: string;
  returned_at: string | null;
  status: 'Active' | 'Returned';
  notes: string;
}

export interface Course {
  id: string;
  course_code: string;
  course_title: string;
  instructor_name: string;
  department: string;
  term: string;
  enrolled_students?: number;
  commercial_textbook_price?: number;
  is_active: boolean;
  is_archived?: boolean;
  archived_at?: string | null;
  created_at: string;
}

export interface CourseReserveItem {
  id: string;
  course_id: string;
  book_id: string;
  priority: 'Required' | 'Recommended';
  loan_window_hours: number;
  notes: string;
  created_at: string;
}

export interface Vendor {
  id: string;
  name: string;
  contact_email: string;
  currency: string;
  discount_percent: number;
  avg_lead_days?: number;
  fulfillment_rate?: number;
  price_variance_pct?: number;
  notes: string;
  created_at: string;
}

export interface FiscalBudget {
  id: string;
  fiscal_year: string;
  department: string;
  branch: string;
  allocated_amount: number;
  encumbered_amount: number;
  spent_amount: number;
  currency: string;
  created_at: string;
}

export type PurchaseOrderStatus = 'Draft' | 'Ordered' | 'Received' | 'Cancelled';

export interface PurchaseOrder {
  id: string;
  po_number: string;
  vendor_id: string;
  budget_id: string;
  suggestion_id?: string | null;
  title: string;
  isbn: string;
  quantity: number;
  unit_price: number;
  total_cost: number;
  status: PurchaseOrderStatus;
  ordered_by?: string | null;
  received_at: string | null;
  created_at: string;
}

export type SerialFrequency = 'Weekly' | 'Monthly' | 'Quarterly' | 'Annual';

export interface SerialSubscription {
  id: string;
  title: string;
  issn: string;
  vendor_id?: string | null;
  branch: string;
  frequency: SerialFrequency;
  volume: number;
  issue_number: number;
  next_expected_date: string;
  status: 'Active' | 'Paused' | 'Cancelled';
  created_at: string;
}

export interface SerialIssue {
  id: string;
  subscription_id: string;
  volume: number;
  issue_number: number;
  expected_date: string;
  received_date: string | null;
  status: 'Expected' | 'Received' | 'ClaimedMissing';
  notes: string;
  created_at: string;
}

export type RepositoryDocType = 'Thesis' | 'Preprint' | 'Dataset' | 'ExamPaper' | 'Report';

export interface CreditRoleEntry {
  name: string;
  orcid?: string;
  roles: string[];
}

export interface RepositorySupplement {
  name: string;
  kind: 'csv' | 'markdown' | 'geojson';
  previewText: string;
  url?: string;
}

export interface RepositoryItem {
  id: string;
  title: string;
  authors: string[];
  orcid_ids: string[];
  item_type: RepositoryDocType;
  department: string;
  publication_year: number;
  abstract: string;
  doi: string;
  license: string;
  file_url: string;
  embargo_until?: string | null;
  status: 'PendingReview' | 'Published' | 'Rejected';
  submitted_by?: string | null;
  credit_roles?: CreditRoleEntry[];
  ror_id?: string;
  ror_name?: string;
  citation_count?: number;
  referenced_dois?: string[];
  supplements?: RepositorySupplement[];
  views_count?: number;
  downloads_count?: number;
  scholix_links?: Array<{
    targetIdentifier: string;
    relationshipType: string;
    dataOrigin: 'primary_data' | 'secondary_data';
  }>;
  tk_labels?: string[];
  swhid?: string;
  concept_doi?: string;
  version_number?: number;
  parent_item_id?: string | null;
  version_notes?: string;
  retraction_status?: 'Clear' | 'Retracted' | 'Correction' | 'ExpressionOfConcern';
  retraction_notice_url?: string;
  tombstone_status?: 'Active' | 'Tombstoned';
  tombstone_reason?: string;
  tombstoned_at?: string | null;
  funder_name?: string;
  grant_number?: string;
  openalex_work_id?: string;
  peer_review_status?: 'Submitted' | 'ReviewerAssigned' | 'ChangesRequested' | 'Approved';
  assigned_reviewer_name?: string;
  reviewer_notes?: string;
  pps_risk_score?: number;
  imrad_score?: number;
  takedown_status?: 'None' | 'NoticeReceived' | 'UnderReview' | 'Embargoed';
  takedown_reason?: string;
  codemeta_json?: string;
  stm_peer_review_tags?: string[];
  un_sdg_tags?: string[];
  overlay_endorsements?: Array<{ journal: string; summary: string; endorsedAt: string }>;
  jav_stage?: 'AO' | 'SMUR' | 'AM' | 'P' | 'VoR' | 'CVoR' | 'EVoR';
  datacite_rrid?: string;
  datacite_cstr?: string;
  community_slug?: string | null;
  created_at: string;
}

export interface PrismaScreeningRecord {
  id: string;
  topic: string;
  candidate_title: string;
  source_db: string;
  abstract_snippet: string;
  stage: 'Identification' | 'Screening' | 'Eligibility' | 'Included' | 'Excluded';
  exclusion_reason: string;
  screened_by: string;
  created_at: string;
}

export interface CollectionConspectusEntry {
  id: string;
  subject_division: string;
  call_range: string;
  existing_strength: number;
  current_intensity: number;
  desired_level: number;
  acq_unit: string;
  updated_at: string;
}

export interface RiskRegisterEntry {
  id: string;
  asset_or_zone: string;
  hazard_type: 'Flood' | 'Fire' | 'Mold' | 'Cyber' | 'Pests';
  priority_tier: 'Tier1_Immediate' | 'Tier2_High' | 'Tier3_Monitor';
  salvage_playbook: string;
  ashrae_threshold_note: string;
  status: 'Active' | 'Mitigated';
  updated_at: string;
}

export interface CirculationEmailReceipt {
  id: string;
  member_id: string;
  action_type: 'Checkout' | 'Renew' | 'CheckIn';
  book_title: string;
  due_date: string | null;
  receipt_body: string;
  sent_at: string;
}

export interface AccessibilityRemediationRecord {
  id: string;
  book_id: string;
  book_title: string;
  remediation_type: 'MathML' | 'TactileGraphics' | 'AltTextLongDesc' | 'ScreenReaderPDF' | 'DaisyAudio';
  conformance_wcag: string;
  remediation_source: string;
  notes: string;
  verified_by: string;
  created_at: string;
}

export interface BookCartItem {
  id: string;
  member_id: string;
  book_id: string;
  notes: string;
  added_at: string;
}

export interface CollectionCommunity {
  id: string;
  slug: string;
  name: string;
  theme_accent: string;
  curation_query: string;
  description: string;
  member_count: number;
  is_open_join: boolean;
  created_at: string;
}

export interface EbaSelectionAllocation {
  id: string;
  book_id: string;
  book_title: string;
  pool_name: string;
  deposit_inr: number;
  usage_clicks: number;
  selected_permanent: boolean;
  fiscal_year: string;
  updated_at: string;
}

export type IllStatus =
  | 'Requested'
  | 'InTransit'
  | 'ReadyForPickup'
  | 'Returned'
  | 'Cancelled';

export interface IllRequest {
  id: string;
  member_id: string;
  book_title: string;
  author: string;
  isbn_issn: string;
  source_branch_or_library: string;
  direction: 'IntraBranchTransit' | 'ExternalILL';
  status: IllStatus;
  staff_notes: string;
  iso18626_message_id?: string;
  iso18626_payload?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface WebAnnotation {
  id: string;
  book_id: string;
  member_id: string;
  motivation: 'highlighting' | 'commenting' | 'tagging' | 'describing';
  target_selector: {
    type: 'FragmentSelector' | 'TextQuoteSelector' | 'EpubCfiSelector';
    value?: string;
    exact?: string;
    page?: number;
  };
  body_value: string;
  body_format: string;
  visibility: 'Private' | 'Public';
  created_at: string;
}

export interface OralHistory {
  id: string;
  title: string;
  interviewee: string;
  interviewer: string;
  recorded_date: string | null;
  duration_seconds: number;
  media_url: string;
  vtt_transcript: string;
  index_segments: Array<{ timeSec: number; title: string; summary: string }>;
  entities: string[];
  tk_labels?: string[];
  is_published: boolean;
  created_at: string;
}

export interface ArchivalEadNode {
  id: string;
  collection_code: string;
  parent_id: string | null;
  level: 'collection' | 'series' | 'box' | 'folder' | 'item';
  unit_title: string;
  unit_date: string;
  extent: string;
  scope_note: string;
  iiif_manifest_url: string;
  tk_labels?: string[];
  sort_order: number;
  created_at: string;
}

export interface ReadingLog {
  id: string;
  member_id: string;
  book_id: string | null;
  log_date: string;
  minutes_read: number;
  pages_read: number;
  notes: string;
  created_at: string;
}

export interface EquipmentWaiver {
  id: string;
  member_id: string;
  equipment_id: string;
  waiver_version: string;
  signer_name: string;
  signature_data_url: string;
  accepted_terms: boolean;
  signed_at: string;
}

export interface HomeboundDelivery {
  id: string;
  member_id: string;
  copy_id: string | null;
  book_title: string;
  route_name: string;
  tracking_number: string;
  status: 'Queued' | 'Packed' | 'Dispatched' | 'Delivered' | 'ReturnRequested';
  scheduled_for: string;
  notes: string;
  created_at: string;
}

export interface MarcStagingBatch {
  id: string;
  uploaded_by: string | null;
  source_filename: string;
  raw_format: 'ISO2709' | 'MARCXML';
  records_json: Array<Record<string, unknown>>;
  matched_count: number;
  status: 'Staged' | 'Committed' | 'Discarded';
  created_at: string;
}

export interface ErmLicense {
  id: string;
  package_name: string;
  vendor_id: string | null;
  vendor_name: string;
  start_date: string;
  end_date: string;
  annual_cost: number;
  ill_electronic_permitted: boolean;
  perpetual_access: boolean;
  status: 'Active' | 'RenewalDue' | 'Expired';
  terms_summary: string;
  created_at: string;
}

export interface KbartHolding {
  id: string;
  license_id: string | null;
  publication_title: string;
  print_identifier: string;
  online_identifier: string;
  date_first_issue_online: string;
  coverage_depth: string;
  embargo_info: string;
  access_type: 'Controlled' | 'OA_Gold' | 'Free_To_Read';
  ill_electronic_permitted: boolean;
  created_at: string;
}

export interface CounterUsageReport {
  id: string;
  report_id: 'TR_B1' | 'TR_J1' | 'IR';
  package_name: string;
  title: string;
  access_type: 'Controlled' | 'OA_Gold' | 'Free_To_Read';
  metric_type: string;
  reporting_period: string;
  request_count: number;
  cost_per_use: number | null;
  harvested_at: string;
}

export interface PreservationObject {
  id: string;
  book_id: string | null;
  repository_item_id: string | null;
  object_label: string;
  storage_path: string;
  sha256_checksum: string;
  mime_type: string;
  byte_size: number;
  fixity_status: 'Verified' | 'Warning' | 'Failed';
  last_fixity_check_at: string;
  pronom_puid?: string;
  format_risk?: 'Low' | 'Watch' | 'At-Risk';
  normalization_target?: string;
  created_at: string;
}

export interface PremisEvent {
  id: string;
  preservation_object_id: string;
  event_type: 'Ingest' | 'FixityCheck' | 'Migration' | 'BagItExport';
  outcome: string;
  agent: string;
  detail: string;
  event_at: string;
}

export interface MakerspaceJob {
  id: string;
  equipment_id: string;
  member_id: string;
  job_title: string;
  estimated_minutes: number;
  material_grams: number;
  calculated_fee: number;
  status: 'Queued' | 'Printing' | 'ReadyForPickup' | 'Completed' | 'Cancelled';
  created_at: string;
}

export interface WebAuthnCredential {
  id: string;
  member_id: string;
  credential_id: string;
  device_label: string;
  rp_id: string;
  created_at: string;
}

export type ReferenceTicketCategory =
  | 'Research Help'
  | 'Directional'
  | 'Technical Access'
  | 'Acquisitions / ILL';

export interface ReferenceTicket {
  id: string;
  member_id: string | null;
  member_name: string;
  subject: string;
  question: string;
  category: ReferenceTicketCategory;
  priority: 'Normal' | 'Urgent';
  status: 'Open' | 'Answered' | 'Closed';
  auto_triage_note: string;
  suggested_book_ids: string[];
  staff_reply: string;
  responded_at: string | null;
  created_at: string;
}

export interface SubjectGuide {
  id: string;
  slug: string;
  title: string;
  subject_area: string;
  curator_name: string;
  summary: string;
  featured_book_ids: string[];
  external_links: Array<{ label: string; url: string }>;
  is_published: boolean;
  created_at: string;
}

export interface CoarNotification {
  id: string;
  notification_id: string;
  direction: 'Inbound' | 'Outbound';
  pattern: string;
  origin_inbox: string;
  target_inbox: string;
  object_uri: string;
  repository_item_id: string | null;
  status: 'Received' | 'Dispatched' | 'Accepted' | 'Rejected';
  payload: Record<string, unknown>;
  created_at: string;
}

export interface SavedSearchAlert {
  id: string;
  member_id: string;
  label: string;
  query_text: string;
  filters_json: Record<string, unknown>;
  frequency: 'Daily' | 'Weekly';
  last_notified_at: string | null;
  created_at: string;
}

export interface WebArchiveQaEntry {
  id: string;
  title: string;
  source_url: string;
  memento_url: string;
  wacz_checksum: string;
  qa_grade: 'Excellent' | 'Fair' | 'NeedsFix';
  link_health: 'Healthy' | 'Redirected' | 'Broken';
  qa_notes: string;
  reviewer_name: string;
  reviewed_at: string;
  created_at: string;
}

export interface LibraryHoliday {
  id: string;
  holiday_date: string;
  title: string;
  branch: string;
  is_recurring_yearly: boolean;
  closed_weekday: number | null;
  created_at: string;
}

export interface EquipmentMaintenanceLog {
  id: string;
  equipment_id: string;
  performed_by: string;
  action_type: 'Calibration' | 'Repair' | 'Cleaning' | 'SafetyCheck';
  notes: string;
  next_due_date: string | null;
  performed_at: string;
}

export interface LibrarianAppointment {
  id: string;
  member_id: string;
  member_name: string;
  librarian_name: string;
  topic: string;
  appointment_date: string;
  slot_time: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  notes: string;
  created_at: string;
}

export interface NoticeTemplate {
  id: string;
  template_key: string;
  subject_template: string;
  body_template: string;
  channel: 'Email' | 'SMS' | 'InApp';
  is_active: boolean;
  updated_at: string;
}

export interface AcquisitionClaim {
  id: string;
  target_type: 'PurchaseOrder' | 'SerialIssue';
  target_id: string;
  vendor_id: string | null;
  claim_number: string;
  edifact_message: string;
  status: 'Sent' | 'Acknowledged' | 'Resolved';
  claimed_at: string;
}

export interface RepositoryAccessRequest {
  id: string;
  repository_item_id: string;
  requester_id: string | null;
  requester_name: string;
  requester_email: string;
  justification: string;
  status: 'Pending' | 'Approved' | 'Declined';
  reviewer_notes: string;
  expires_at: string | null;
  created_at: string;
}

export interface AiProvenanceTelemetry {
  id: string;
  event_type: 'Retrieved' | 'Grounded' | 'Cited' | 'Engaged' | 'CrawlerBlocked';
  book_id: string | null;
  repository_item_id: string | null;
  query_topic: string;
  verification_grade: string;
  created_at: string;
}

export interface ItemRecall {
  id: string;
  book_id: string;
  copy_id: string;
  loan_id: string;
  requested_by: string | null;
  status: 'Active' | 'Fulfilled' | 'Cancelled';
  original_due_date: string | null;
  shortened_due_date: string | null;
  notes: string;
  created_at: string;
}

export interface ReadingRoomCall {
  id: string;
  member_id: string;
  member_name: string;
  book_id: string | null;
  archival_node_id: string | null;
  call_number: string;
  table_assignment: string;
  status: 'Requested' | 'Paged' | 'InReadingRoom' | 'ReturnedToVault' | 'Cancelled';
  purpose: string;
  scheduled_date: string;
  checked_in_at: string | null;
  returned_at: string | null;
  created_at: string;
}

export interface CirculationOverride {
  id: string;
  staff_id: string | null;
  member_id: string | null;
  book_id: string | null;
  copy_id: string | null;
  override_code:
    | 'DEBT_WAIVER_PENDING'
    | 'FACULTY_COURTESY'
    | 'COURSE_RESERVE_EXCEPTION'
    | 'GUARDIAN_CONSENT'
    | 'MANUAL_DESK_DISCRETION';
  reason: string;
  metadata_json?: Record<string, unknown>;
  created_at: string;
}

export interface PatronConsentRecord {
  id: string;
  member_id: string;
  purpose: 'email_alerts' | 'reading_history' | 'personalized_recs' | 'community_directory';
  granted: boolean;
  updated_at: string;
}

export interface ProxyAuthorization {
  id: string;
  patron_id: string;
  proxy_member_id: string;
  proxy_name: string;
  pickup_token: string;
  can_checkout: boolean;
  can_pickup_holds: boolean;
  expires_at: string;
  is_active: boolean;
  created_at: string;
}

export interface ArticleRequest {
  id: string;
  book_id: string;
  member_id: string;
  member_name: string;
  chapter_or_article: string;
  page_range: string;
  purpose: string;
  status: 'Pending' | 'Scanning' | 'Ready' | 'Declined';
  scan_url: string;
  expires_at: string | null;
  created_at: string;
}

export interface PosShift {
  id: string;
  register_name: string;
  staff_id: string | null;
  staff_name: string;
  opening_float: number;
  cash_collected: number;
  upi_collected: number;
  card_collected: number;
  expected_closing_cash: number;
  actual_counted_cash: number | null;
  variance: number;
  status: 'Open' | 'Closed';
  opened_at: string;
  closed_at: string | null;
  notes: string;
}

export interface ConservationTreatment {
  id: string;
  book_id: string | null;
  copy_id: string | null;
  archival_node_id: string | null;
  treatment_type: 'Deacidification' | 'Rebinding' | 'MylarEncapsulation' | 'MoldRemediation' | 'BinderyBatch';
  vault_temp_c: number;
  vault_rh_pct: number;
  condition_before: string;
  condition_after: string;
  technician: string;
  notes: string;
  performed_at: string;
}

export interface LinkRotAudit {
  id: string;
  source_type: 'Book' | 'Repository' | 'Archival';
  source_id: string | null;
  url: string;
  http_status: number;
  wayback_snapshot_url: string | null;
  wayback_timestamp: string | null;
  status: 'Healthy' | 'ArchivedOnly' | 'Broken';
  checked_at: string;
}

export interface PatronIncident {
  id: string;
  member_id: string | null;
  patron_label: string;
  category: 'Conduct' | 'Safety' | 'Facility' | 'Medical' | 'Trespass';
  severity: 'Low' | 'Medium' | 'High';
  description: string;
  suspension_until: string | null;
  status: 'Open' | 'UnderReview' | 'Resolved';
  reported_by: string;
  created_at: string;
}

export interface ShiftHandover {
  id: string;
  shift_label: string;
  staff_name: string;
  bookdrop_swept: boolean;
  lockers_audited: boolean;
  unreturned_keys_count: number;
  pinned_note: string;
  created_at: string;
}

export interface DiyMemoryLabBooking {
  id: string;
  member_id: string;
  member_name: string;
  station_name: string;
  media_format: 'VHS-to-MP4' | 'AudioCassette-to-WAV' | 'SlideFilm-Scan' | '8mm-Reel';
  booking_date: string;
  slot: StudySlot;
  usb_checklist_confirmed: boolean;
  status: 'Confirmed' | 'Completed' | 'Cancelled';
  created_at: string;
}

export interface SerialRoutingList {
  id: string;
  subscription_id: string;
  journal_title: string;
  issue_label: string;
  subscribers: string[];
  current_holder_idx: number;
  created_at: string;
}

export interface AlternativeFormatRequest {
  id: string;
  book_id: string;
  member_id: string;
  member_name: string;
  requested_format: 'DAISY_Audio' | 'BRF_Braille' | 'LargePrint_EPUB' | 'Tagged_PDF_UA2';
  sugamya_reference: string;
  status: 'Pending' | 'InRemediation' | 'Ready';
  download_url: string;
  created_at: string;
}

export interface BulkEditProfile {
  id: string;
  profile_name: string;
  target_type: 'Books' | 'Copies' | 'PurchaseOrders';
  query_filter: string;
  target_field: string;
  new_value: string;
  last_run_at: string | null;
  created_at: string;
}

export interface PreservationTrain {
  id: string;
  train_name: string;
  book_id: string | null;
  stage: 'Waitlist' | 'InTrain' | 'Bindery' | 'QualityCheck' | 'Shelved';
  technician: string;
  notes: string;
  updated_at: string;
  created_at: string;
}

export interface EquipmentBundle {
  id: string;
  bundle_name: string;
  equipment_ids: string[];
  notes: string;
  created_at: string;
}

export interface CrewWeedingCandidate {
  book_id: string;
  title: string;
  genre: string;
  pub_year: number;
  total_copies: number;
  total_borrows: number;
  last_checkout_date: string | null;
  damaged_copies: number;
  mustie_flags: string[];
  turnover_ratio: number;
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
  reference_tickets?: ReferenceTicket[];
  subject_guides?: SubjectGuide[];
  coar_notifications?: CoarNotification[];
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
  library_settings: LibrarySettings;
  audit_logs: AuditLogEntry[];
}
