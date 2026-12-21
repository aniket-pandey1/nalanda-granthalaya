import { lazy, Suspense, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  ExternalLink,
  GraduationCap,
  Library,
  PlusCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type {
  CreditRoleEntry,
  IllStatus,
  Member,
  RepositoryDocType,
  RepositorySupplement,
} from '../schemas/index.ts';
import {
  buildConsortiaLookupLinks,
  searchDoabBooks,
  searchDoajArticles,
  searchOpenAlexWorks,
  type OpenWorkRecord,
} from '../services/scholarlyEnrichment.ts';
import {
  fetchOpenCitationsAndCrossref,
  searchRorOrganizations,
  type CitationGraphSummary,
  type RorOrgHit,
} from '../services/openApisExtended.ts';
import { formatTimeMMSS, parseWebVttCues } from '../services/ocrAndMedia.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import {
  LOCAL_CONTEXTS_LABELS,
  buildCoarNotifyOfferPayload,
  buildFairSignpostingLinkset,
  buildRoCrate13JsonLd,
} from '../services/fairAndArchiveApis.ts';
import { evaluateFairMaturityScore } from '../domain/phase8Governance.ts';

const Phase11ScholarlyToolsPanel = lazy(() =>
  import('../components/Phase11ScholarlyToolsPanel.tsx').then((m) => ({
    default: m.Phase11ScholarlyToolsPanel,
  }))
);

const Phase12ScholarlySuite = lazy(() =>
  import('../components/Phase12ScholarlySuite.tsx').then((m) => ({
    default: m.Phase12ScholarlySuite,
  }))
);

const Phase13ScholarlyLab = lazy(() =>
  import('../components/Phase13ScholarlyLab.tsx').then((m) => ({
    default: m.Phase13ScholarlyLab,
  }))
);
import { diffRepositoryRevisions } from '../domain/phase9Governance.ts';
import {
  buildDataCite45Xml,
  buildMetsXmlPackage,
  verifyExternalCitationByDoiOrTitle,
} from '../services/phase8StandardsApis.ts';
import {
  checkOpenPolicyFinderByIssnOrTitle,
  checkRetractionAndUpdatesByDoi,
  type OpenPolicyFinderResult,
} from '../services/phase9StandardsApis.ts';
import {
  buildPersistentDoiTombstone,
  checkOnosJournalEligibility,
  isWithinPostPublishModificationWindow,
  type OnosEligibilityResult,
} from '../domain/phase10Governance.ts';
import {
  fetchOpenAlexWorksForClaim,
  type OpenAlexAuthorWorkDraft,
} from '../services/phase10StandardsApis.ts';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useI18n } from '../i18n/translations.ts';

const CREDIT_ROLE_OPTIONS = [
  'Conceptualization',
  'Methodology',
  'Software',
  'Data Curation',
  'Writing - Original Draft',
  'Writing - Review & Editing',
  'Supervision',
] as const;

interface AcademicCommonsPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  oaiPmhEndpointUrl?: string;
  iso18626EndpointUrl?: string;
  signpostingEndpointUrl?: string;
  coarNotifyEndpointUrl?: string;
  onSelectBook: (bookId: string) => void;
  onCreateCourseReserve: (input: {
    courseCode: string;
    courseTitle: string;
    department: string;
    instructorName: string;
    term: string;
    bookId: string;
    loanWindowHours: number;
    priority: 'Required' | 'Recommended';
    notes: string;
  }) => Promise<void>;
  onRolloverCourse?: (
    courseId: string,
    newTerm: string,
    archiveSource?: boolean
  ) => Promise<void>;
  onIncrementRepoMetric?: (
    repositoryItemId: string,
    metric: 'views' | 'downloads'
  ) => Promise<void>;
  onDispatchCoarNotify?: (input: {
    repositoryItemId: string;
    targetInbox: string;
    pattern?: string;
    payload: Record<string, unknown>;
  }) => Promise<unknown>;
  onRequestEmbargoAccess?: (input: {
    repositoryItemId: string;
    requesterName: string;
    requesterEmail: string;
    justification: string;
  }) => Promise<unknown>;
  onPublishRepositoryVersion?: (input: {
    parentItemId: string;
    newTitle?: string;
    abstract: string;
    versionNotes: string;
    doi?: string;
  }) => Promise<unknown>;
  onUpdateRepositoryRetraction?: (
    id: string,
    status: 'Clear' | 'Retracted' | 'Correction' | 'ExpressionOfConcern',
    noticeUrl: string
  ) => Promise<unknown>;
  onTombstoneRepositoryItem?: (id: string, reason: string) => Promise<unknown>;
  onSubmitRepositoryItem: (input: {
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
  }) => Promise<void>;
  onReviewRepositoryItem: (itemId: string, status: 'Published' | 'Rejected') => Promise<void>;
  onUpdateRepositoryReviewDecision?: (
    id: string,
    status: NonNullable<import('../schemas/index.ts').RepositoryItem['peer_review_status']>,
    reviewerName: string,
    reviewerNotes: string
  ) => Promise<void>;
  onSubmitIllRequest: (input: {
    partnerLibrary: string;
    direction: 'IntraBranchTransit' | 'ExternalILL';
    title: string;
    author: string;
    isbnOrIssn: string;
    notes?: string;
  }) => Promise<void>;
  onUpdateIllStatus: (illId: string, status: IllStatus) => Promise<void>;
  onUpdateRepositoryStmEndorsement?: (
    id: string,
    input: {
      stmPeerReviewTags?: string[];
      unSdgTags?: string[];
      overlayEndorsements?: Array<{ journal: string; summary: string; endorsedAt: string }>;
    }
  ) => Promise<void>;
  onCreatePrismaCandidate?: (
    input: Omit<import('../schemas/index.ts').PrismaScreeningRecord, 'id' | 'screened_by' | 'created_at'>
  ) => Promise<void>;
  onUpdatePrismaStage?: (
    id: string,
    stage: import('../schemas/index.ts').PrismaScreeningRecord['stage'],
    exclusionReason?: string
  ) => Promise<void>;
  onUpdateRepositoryJavMetadata?: (
    id: string,
    input: {
      javStage?: import('../schemas/index.ts').RepositoryItem['jav_stage'];
      dataciteRrid?: string;
      dataciteCstr?: string;
      communitySlug?: string | null;
    }
  ) => Promise<void>;
  onJoinCommunity?: (slug: string) => Promise<void>;
  onOpenAuth: () => void;
}

export function AcademicCommonsPage({
  snapshot,
  currentMember,
  oaiPmhEndpointUrl,
  iso18626EndpointUrl,
  signpostingEndpointUrl,
  coarNotifyEndpointUrl,
  onSelectBook,
  onCreateCourseReserve,
  onRolloverCourse,
  onIncrementRepoMetric,
  onDispatchCoarNotify,
  onRequestEmbargoAccess,
  onPublishRepositoryVersion,
  onUpdateRepositoryRetraction,
  onTombstoneRepositoryItem,
  onSubmitRepositoryItem,
  onReviewRepositoryItem,
  onUpdateRepositoryReviewDecision,
  onSubmitIllRequest,
  onUpdateIllStatus,
  onUpdateRepositoryStmEndorsement,
  onCreatePrismaCandidate,
  onUpdatePrismaStage,
  onUpdateRepositoryJavMetadata,
  onJoinCommunity,
  onOpenAuth,
}: AcademicCommonsPageProps) {
  const { t } = useI18n();
  const isStaff = currentMember?.role === 'librarian' || currentMember?.role === 'admin';
  const [tab, setTab] = useState<
    'reserves' | 'repository' | 'open_science' | 'ill' | 'oral_history' | 'archival' | 'citations_irins'
  >('reserves');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Extended Repository (CRediT + ROR #29), Citation Graph (#5), OHMS (#10) & Supplements (#39)
  const [rorQuery, setRorQuery] = useState('');
  const [rorHits, setRorHits] = useState<RorOrgHit[]>([]);
  const [selectedRor, setSelectedRor] = useState<RorOrgHit | null>(null);
  const [selectedCreditRoles, setSelectedCreditRoles] = useState<string[]>(['Conceptualization', 'Software']);
  const [activeSupplement, setActiveSupplement] = useState<RepositorySupplement | null>(null);
  const [citationDoi, setCitationDoi] = useState('10.1145/3539618.3591642');
  const [citationResult, setCitationResult] = useState<CitationGraphSummary | null>(null);
  const [citationBusy, setCitationBusy] = useState(false);
  const [expandedFairId, setExpandedFairId] = useState<string | null>(null);
  const [citeVerifyStatus, setCiteVerifyStatus] = useState<Record<string, string>>({});
  const [embargoTargetId, setEmbargoTargetId] = useState<string | null>(null);
  const [embargoJustif, setEmbargoJustif] = useState('');
  const [versionTargetId, setVersionTargetId] = useState<string | null>(null);
  const [versionNotesDraft, setVersionNotesDraft] = useState('');
  const [diffPairIds, setDiffPairIds] = useState<{ prevId: string; currId: string } | null>(null);
  const [retractionNotes, setRetractionNotes] = useState<Record<string, string>>({});
  const [policyQuery, setPolicyQuery] = useState('0011-3891');
  const [policyResult, setPolicyResult] = useState<OpenPolicyFinderResult | null>(null);
  const [onosQuery, setOnosQuery] = useState('Elsevier');
  const [onosResult, setOnosResult] = useState<OnosEligibilityResult | null>(() =>
    checkOnosJournalEligibility('Elsevier')
  );
  const [claimQuery, setClaimQuery] = useState('distributed systems libraries');
  const [claimDrafts, setClaimDrafts] = useState<OpenAlexAuthorWorkDraft[]>([]);
  const [funderName, setFunderName] = useState('');
  const [openAlexWorkId, setOpenAlexWorkId] = useState('');
  const ohAudioRef = useRef<HTMLAudioElement | null>(null);
  const [ohCurrentSec, setOhCurrentSec] = useState(0);
  const [ohEntityFilter, setOhEntityFilter] = useState('all');

  // Course Reserves state
  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [instructorName, setInstructorName] = useState('');
  const [reserveBookId, setReserveBookId] = useState(snapshot.books[0]?.id ?? '');
  const [loanWindowHours, setLoanWindowHours] = useState<number>(24);
  const [priority, setPriority] = useState<'Required' | 'Recommended'>('Required');
  const [reserveNotes, setReserveNotes] = useState('');

  // Institutional Repository submission state
  const [repTitle, setRepTitle] = useState('');
  const [repType, setRepType] = useState<RepositoryDocType>('Thesis');
  const [repAuthor, setRepAuthor] = useState(currentMember?.full_name ?? '');
  const [repOrcid, setRepOrcid] = useState('');
  const [repDept, setRepDept] = useState('Computer Science');
  const [repDoi, setRepDoi] = useState('');
  const [repUrl, setRepUrl] = useState('');
  const [repAbstract, setRepAbstract] = useState('');

  // OpenAlex / DOAB / DOAJ federated search state
  const [oaQuery, setOaQuery] = useState('distributed systems Indian digital libraries');
  const [oaSource, setOaSource] = useState<'OpenAlex' | 'DOAB' | 'DOAJ'>('OpenAlex');
  const [oaResults, setOaResults] = useState<OpenWorkRecord[]>([]);
  const [oaBusy, setOaBusy] = useState(false);

  // ILL submission state
  const [illPartner, setIllPartner] = useState('DELNET Consortium · IIT Delhi Central Library');
  const [illTitle, setIllTitle] = useState('');
  const [illAuthor, setIllAuthor] = useState('');
  const [illIsbn, setIllIsbn] = useState('');
  const [illNotes, setIllNotes] = useState('');

  const runOpenScienceSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!oaQuery.trim()) return;
    setOaBusy(true);
    setFeedback(null);
    try {
      const hits =
        oaSource === 'OpenAlex'
          ? await searchOpenAlexWorks(oaQuery, 6)
          : oaSource === 'DOAB'
            ? await searchDoabBooks(oaQuery, 6)
            : await searchDoajArticles(oaQuery, 6);
      setOaResults(hits);
    } catch (err) {
      setFeedback({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Scholarly lookup failed.',
      });
    } finally {
      setOaBusy(false);
    }
  };

  const courses = snapshot.courses ?? [];
  const reserves = snapshot.course_reserve_items ?? [];
  const repoItems = snapshot.repository_items ?? [];
  const illList = snapshot.ill_requests ?? [];
  const consortia = buildConsortiaLookupLinks(oaQuery);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-emerald-950 px-6 py-7 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-300">
              <GraduationCap className="h-4 w-4" /> Academic, Research &amp; Open Consortia Commons
            </p>
            <h1 className="mt-1 font-serif-display text-3xl font-bold">{t('academicCommonsHeading')}</h1>
            <p className="mt-1 text-sm text-indigo-100/90">
              Syllabus reading lists, institutional theses &amp; exam banks, OpenAlex / DOAB / DOAJ discovery, and DELNET Interlibrary Loans.
            </p>
          </div>
          {oaiPmhEndpointUrl && (
            <a
              href={`${oaiPmhEndpointUrl}?verb=ListRecords&metadataPrefix=oai_dc`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              <Library className="h-3.5 w-3.5 text-amber-300" />
              {t('oaiPmhLabel')}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {[
            { id: 'reserves', label: `Course Reserves (${courses.length})` },
            { id: 'repository', label: `Theses & Exam Bank (${repoItems.length})` },
            { id: 'oral_history', label: `Oral History OHMS (${(snapshot.oral_histories ?? []).length})` },
            { id: 'archival', label: `Archival EAD3 (${(snapshot.archival_ead_nodes ?? []).length})` },
            { id: 'citations_irins', label: 'OpenCitations · IRINS Profiles' },
            { id: 'open_science', label: 'OpenAlex · DOAB · DOAJ · INFLIBNET' },
            { id: 'ill', label: `Interlibrary Loan (${illList.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? 'bg-amber-400 text-stone-950 shadow'
                  : 'border border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: Course Reserves */}
      {tab === 'reserves' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {courses.map((course) => {
              const items = reserves.filter((r) => r.course_id === course.id);
              return (
                <section
                  key={course.id}
                  className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                    <div>
                      <span className="font-mono text-xs font-bold text-indigo-800">
                        {course.course_code} · {course.term}
                      </span>
                      <h2 className="text-lg font-bold text-stone-900">{course.course_title}</h2>
                      <p className="text-xs text-stone-600">
                        {course.department} · {course.instructor_name}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {course.is_archived && <StatusBadge tone="slate">Archived Term</StatusBadge>}
                      <StatusBadge tone="emerald">{items.length} Reserved Reading(s)</StatusBadge>
                      {isStaff && onRolloverCourse && !course.is_archived && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void (async () => {
                              setBusy(true);
                              try {
                                await onRolloverCourse(course.id, '2027-28 Monsoon', true);
                                setFeedback({
                                  tone: 'ok',
                                  text: `Rolled over ${course.course_code} to 2027-28 Monsoon and archived ${course.term}.`,
                                });
                              } finally {
                                setBusy(false);
                              }
                            })()
                          }
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-900 hover:bg-indigo-100 disabled:opacity-50"
                        >
                          Rollover → 2027-28
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {items.map((resItem) => {
                      const b = snapshot.books.find((x) => x.id === resItem.book_id);
                      if (!b) return null;
                      return (
                        <div
                          key={resItem.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs"
                        >
                          <div>
                            <button
                              type="button"
                              onClick={() => onSelectBook(b.id)}
                              className="font-bold text-emerald-900 hover:underline"
                            >
                              {b.title}
                            </button>
                            <p className="text-stone-600">{resItem.notes}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge tone={resItem.priority === 'Required' ? 'rose' : 'slate'}>
                              {resItem.priority}
                            </StatusBadge>
                            <StatusBadge tone="amber">{resItem.loan_window_hours}h Desk Loan</StatusBadge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs lg:col-span-4">
            <h2 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
              <PlusCircle className="h-4 w-4 text-emerald-800" />
              Add Faculty Course Reserve
            </h2>
            {!isStaff ? (
              <p className="mt-2 text-xs text-stone-600">
                Faculty librarians and administrators can attach reading-list holds to active courses.
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void (async () => {
                    setBusy(true);
                    try {
                      await onCreateCourseReserve({
                        courseCode,
                        courseTitle,
                        department,
                        instructorName,
                        term: '2026-27 Monsoon',
                        bookId: reserveBookId,
                        loanWindowHours,
                        priority,
                        notes: reserveNotes,
                      });
                      setCourseCode('');
                      setCourseTitle('');
                      setReserveNotes('');
                      setFeedback({ tone: 'ok', text: 'Course syllabus reserve added!' });
                    } catch (err) {
                      setFeedback({
                        tone: 'err',
                        text: err instanceof Error ? err.message : 'Unable to save reserve.',
                      });
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
                className="mt-3 space-y-2.5 text-xs"
              >
                <input
                  required
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="Course Code (e.g. CS-402)"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <input
                  required
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  placeholder="Course Title"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Department"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <input
                  value={instructorName}
                  onChange={(e) => setInstructorName(e.target.value)}
                  placeholder="Instructor Name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <select
                  value={reserveBookId}
                  onChange={(e) => setReserveBookId(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                >
                  {snapshot.books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={loanWindowHours}
                    onChange={(e) => setLoanWindowHours(Number(e.target.value))}
                    className="rounded-lg border border-stone-300 px-2 py-1.5"
                  >
                    <option value={2}>2-Hour Reserve</option>
                    <option value={24}>24-Hour Reserve</option>
                    <option value={72}>72-Hour Reserve</option>
                  </select>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'Required' | 'Recommended')}
                    className="rounded-lg border border-stone-300 px-2 py-1.5"
                  >
                    <option value="Required">Required</option>
                    <option value="Recommended">Recommended</option>
                  </select>
                </div>
                <input
                  value={reserveNotes}
                  onChange={(e) => setReserveNotes(e.target.value)}
                  placeholder="Chapter or syllabus note"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-emerald-900 px-3 py-2 font-semibold text-white hover:bg-emerald-800"
                >
                  Attach Reserve Item
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Institutional Theses & Exam Papers Repository */}
      {tab === 'repository' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            {repoItems.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge tone="sky">{item.item_type}</StatusBadge>
                    <StatusBadge
                      tone={
                        item.status === 'Published'
                          ? 'emerald'
                          : item.status === 'Rejected'
                            ? 'rose'
                            : 'amber'
                      }
                    >
                      {item.status}
                    </StatusBadge>
                    <StatusBadge tone="indigo">v{item.version_number ?? 1}</StatusBadge>
                    {item.retraction_status && item.retraction_status !== 'Clear' && (
                      <StatusBadge tone="rose">{item.retraction_status}</StatusBadge>
                    )}
                    <span className="font-mono text-stone-500">{item.license}</span>
                    {item.concept_doi && (
                      <span className="font-mono text-[10px] text-emerald-800">
                        Concept DOI: {item.concept_doi}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-stone-500">{item.publication_year}</span>
                </div>
                <h2 className="mt-2 text-base font-bold text-stone-900">{item.title}</h2>
                <p className="mt-0.5 text-stone-600">
                  {item.authors.join(', ')}
                  {item.orcid_ids.length > 0 ? ` · ORCID ${item.orcid_ids.join(', ')}` : ''} · {item.department}
                  {item.ror_name ? ` · ${item.ror_name}` : ''}
                </p>
                {item.credit_roles && item.credit_roles.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {item.credit_roles.map((cr) => (
                      <span
                        key={cr.name}
                        className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-900"
                      >
                        CRediT ({cr.name}): {cr.roles.join(', ')}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-2 leading-relaxed text-stone-700">{item.abstract}</p>
                {(item.tk_labels ?? []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(item.tk_labels ?? []).map((code) => {
                      const labelMeta = LOCAL_CONTEXTS_LABELS[code];
                      return (
                        <span
                          key={code}
                          title={labelMeta?.summary ?? code}
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            labelMeta?.badgeColor ?? 'bg-amber-900 text-amber-50'
                          }`}
                        >
                          {code} · {labelMeta?.name ?? 'Community Protocol'}
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-stone-50/80 px-2.5 py-1.5 text-[11px] text-stone-700">
                  <span className="font-semibold text-stone-900">Make Data Count:</span>
                  <span>{item.views_count ?? 0} view(s)</span>
                  <span>·</span>
                  <span>{item.downloads_count ?? 0} download(s)</span>
                  {onIncrementRepoMetric && (
                    <>
                      <button
                        type="button"
                        onClick={() => void onIncrementRepoMetric(item.id, 'views')}
                        className="rounded border border-stone-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold hover:bg-stone-100"
                      >
                        +1 View
                      </button>
                      <button
                        type="button"
                        onClick={() => void onIncrementRepoMetric(item.id, 'downloads')}
                        className="rounded border border-stone-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold hover:bg-stone-100"
                      >
                        +1 Download
                      </button>
                    </>
                  )}
                  {(item.scholix_links ?? []).map((sl, idx) => (
                    <span
                      key={idx}
                      className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-900"
                    >
                      SCHOLIX {sl.relationshipType}: {sl.targetIdentifier}
                    </span>
                  ))}
                  {item.swhid && (
                    <span className="rounded-full bg-stone-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                      {item.swhid.slice(0, 26)}…
                    </span>
                  )}
                  {(() => {
                    const fair = evaluateFairMaturityScore(item);
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedFairId(expandedFairId === item.id ? null : item.id)
                        }
                        className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-950 hover:bg-emerald-100"
                      >
                        F-UJI FAIR: {fair.scorePct}% (Grade {fair.grade})
                      </button>
                    );
                  })()}
                </div>
                {expandedFairId === item.id && (() => {
                  const fair = evaluateFairMaturityScore(item);
                  return (
                    <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 text-[11px] space-y-1.5">
                      <p className="font-bold text-emerald-950">
                        RDA / F-UJI 16-Metric FAIR Breakdown — F: {fair.breakdown.F}% · A: {fair.breakdown.A}% · I: {fair.breakdown.I}% · R: {fair.breakdown.R}%
                      </p>
                      <div className="grid gap-1 sm:grid-cols-2">
                        {fair.checks.map((chk) => (
                          <div key={chk.code} className="flex items-start gap-1.5">
                            <span className={chk.passed ? 'font-bold text-emerald-800' : 'font-bold text-rose-700'}>
                              {chk.passed ? '✓' : '○'} {chk.code}
                            </span>
                            <span className="text-stone-700">{chk.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                {item.supplements && item.supplements.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-stone-600">Data/Code Supplements:</span>
                    {item.supplements.map((sup) => (
                      <button
                        key={sup.name}
                        type="button"
                        onClick={() => setActiveSupplement(activeSupplement?.name === sup.name ? null : sup)}
                        className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        Preview {sup.name} ({sup.kind})
                      </button>
                    ))}
                  </div>
                )}
                {activeSupplement &&
                  item.supplements?.some((s) => s.name === activeSupplement.name) && (
                    <pre className="mt-2 overflow-x-auto rounded-lg border border-stone-200 bg-stone-50 p-2.5 font-mono text-[10px] text-stone-800">
                      {activeSupplement.previewText}
                    </pre>
                  )}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.file_url && (
                      <a
                        href={item.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Read Full Deposit
                      </a>
                    )}
                    {item.doi && (
                      <span className="font-mono text-stone-500">DOI: {item.doi}</span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          `${item.id.slice(0, 8)}-ro-crate-metadata.json`,
                          JSON.stringify(buildRoCrate13JsonLd(item), null, 2),
                          'application/ld+json'
                        )
                      }
                      className="rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-50"
                    >
                      RO-Crate 1.3
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          `${item.id.slice(0, 8)}.linkset.json`,
                          JSON.stringify(buildFairSignpostingLinkset(item), null, 2),
                          'application/linkset+json'
                        )
                      }
                      className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
                    >
                      FAIR Linkset JSON
                    </button>
                    {signpostingEndpointUrl && (
                      <a
                        href={`${signpostingEndpointUrl}?id=${encodeURIComponent(item.id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md border border-sky-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-sky-800 hover:underline"
                      >
                        RFC 9264 Live
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          `${item.id.slice(0, 8)}-datacite45.xml`,
                          buildDataCite45Xml(item),
                          'application/xml'
                        )
                      }
                      className="rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-50"
                    >
                      DataCite 4.5 XML
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerFileDownload(
                          `${item.id.slice(0, 8)}-mets.xml`,
                          buildMetsXmlPackage(item, snapshot.preservation_objects ?? []),
                          'application/xml'
                        )
                      }
                      className="rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-50"
                    >
                      METS XML
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void verifyExternalCitationByDoiOrTitle({
                          doi: item.doi,
                          title: item.title,
                        }).then((res) =>
                          setCiteVerifyStatus((prev) => ({
                            ...prev,
                            [item.id]: `${res.source}: ${res.detail}`,
                          }))
                        )
                      }
                      className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-900 hover:bg-indigo-100"
                    >
                      CiteCheck DOI
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void checkRetractionAndUpdatesByDoi(item.doi).then(async (rep) => {
                          setRetractionNotes((prev) => ({
                            ...prev,
                            [item.id]: `${rep.status} (${rep.source}): ${rep.summary}`,
                          }));
                          if (onUpdateRepositoryRetraction) {
                            await onUpdateRepositoryRetraction(item.id, rep.status, rep.noticeUrl);
                          }
                        })
                      }
                      className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
                    >
                      Retraction Watch
                    </button>
                    {onPublishRepositoryVersion && currentMember && (
                      <button
                        type="button"
                        onClick={() =>
                          setVersionTargetId(versionTargetId === item.id ? null : item.id)
                        }
                        className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        Publish New Version
                      </button>
                    )}
                    {(() => {
                      const win = isWithinPostPublishModificationWindow(item.created_at, 30);
                      return (
                        <StatusBadge tone={win.allowed ? 'sky' : 'slate'}>
                          {win.allowed ? `30d File Edit Window (${win.daysRemaining}d left)` : 'File Edit Locked'}
                        </StatusBadge>
                      );
                    })()}
                    {isStaff && onTombstoneRepositoryItem && item.tombstone_status !== 'Tombstoned' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onTombstoneRepositoryItem(item.id, 'Retracted / file withdrawn with persistent DOI stub.').then(() =>
                            setFeedback({ tone: 'ok', text: `Tombstoned DOI ${item.doi || item.id} (metadata preserved).` })
                          )
                        }
                        className="rounded-md border border-stone-300 bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-200"
                      >
                        Tombstone DOI
                      </button>
                    )}
                    {item.tombstone_status === 'Tombstoned' && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerFileDownload(
                            `${item.id.slice(0, 8)}-tombstone.json`,
                            buildPersistentDoiTombstone(item, item.tombstone_reason ?? 'Withdrawn'),
                            'application/json'
                          )
                        }
                        className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-900"
                      >
                        TOMBSTONED · Notice JSON
                      </button>
                    )}
                    {item.parent_item_id && (
                      <button
                        type="button"
                        onClick={() =>
                          setDiffPairIds(
                            diffPairIds?.currId === item.id
                              ? null
                              : { prevId: item.parent_item_id!, currId: item.id }
                          )
                        }
                        className="rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-900 hover:bg-purple-100"
                      >
                        Compare Revisions
                      </button>
                    )}
                    {onRequestEmbargoAccess && (
                      <button
                        type="button"
                        onClick={() =>
                          setEmbargoTargetId(embargoTargetId === item.id ? null : item.id)
                        }
                        className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                      >
                        Request Access / Copy
                      </button>
                    )}
                    {onDispatchCoarNotify && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void (async () => {
                            setBusy(true);
                            try {
                              const targetInbox =
                                coarNotifyEndpointUrl ?? 'https://coar-notify.net/inbox/demo';
                              const payload = buildCoarNotifyOfferPayload(
                                item,
                                targetInbox,
                                item.ror_name || 'Nalanda Institutional Repository'
                              );
                              await onDispatchCoarNotify({
                                repositoryItemId: item.id,
                                targetInbox,
                                pattern: 'ReviewActionOffer',
                                payload,
                              });
                              setFeedback({
                                tone: 'ok',
                                text: `COAR Notify LDN Offer dispatched for "${item.title}".`,
                              });
                            } finally {
                              setBusy(false);
                            }
                          })()
                        }
                        className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        COAR Notify Offer
                      </button>
                    )}
                  </div>
                  {isStaff && item.status === 'PendingReview' && (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onReviewRepositoryItem(item.id, 'Published')}
                        className="rounded-md bg-emerald-800 px-2.5 py-1 font-semibold text-white"
                      >
                        Publish
                      </button>
                      <button
                        type="button"
                        onClick={() => void onReviewRepositoryItem(item.id, 'Rejected')}
                        className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-800"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
                {citeVerifyStatus[item.id] && (
                  <p className="mt-1.5 text-[11px] font-medium text-indigo-900">
                    CheckIfExist Verification: {citeVerifyStatus[item.id]}
                  </p>
                )}
                {retractionNotes[item.id] && (
                  <p className="mt-1 text-[11px] font-medium text-rose-900">
                    Retraction Watch Scan: {retractionNotes[item.id]}
                  </p>
                )}
                {versionTargetId === item.id && onPublishRepositoryVersion && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!versionNotesDraft.trim()) return;
                      void onPublishRepositoryVersion({
                        parentItemId: item.id,
                        abstract: item.abstract,
                        versionNotes: versionNotesDraft.trim(),
                      }).then(() => {
                        setVersionNotesDraft('');
                        setVersionTargetId(null);
                        setFeedback({
                          tone: 'ok',
                          text: 'Published new repository version under parent Concept DOI!',
                        });
                      });
                    }}
                    className="mt-2 flex flex-wrap gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2 text-[11px]"
                  >
                    <input
                      required
                      value={versionNotesDraft}
                      onChange={(e) => setVersionNotesDraft(e.target.value)}
                      placeholder="Changelog note for v+1 (e.g. Updated benchmark dataset)..."
                      className="flex-1 rounded border border-emerald-300 bg-white px-2.5 py-1"
                    />
                    <button
                      type="submit"
                      className="rounded bg-emerald-900 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
                    >
                      Mint Version
                    </button>
                  </form>
                )}
                {diffPairIds?.currId === item.id && (() => {
                  const prevItem = repoItems.find((x) => x.id === diffPairIds.prevId);
                  if (!prevItem) return null;
                  const rows = diffRepositoryRevisions(prevItem, item);
                  return (
                    <div className="mt-2 rounded-xl border border-purple-200 bg-purple-50/50 p-2.5 text-[11px] space-y-1">
                      <p className="font-bold text-purple-950">
                        InvenioRDM v13 Compare Revisions (v{prevItem.version_number ?? 1} ↔ v{item.version_number ?? 1})
                      </p>
                      {rows.filter((r) => r.status !== 'Unchanged').map((r) => (
                        <p key={r.field} className="text-stone-700">
                          <strong>{r.label} ({r.status}):</strong>{' '}
                          <span className="line-through text-rose-700">{r.previousValue.slice(0, 48)}</span> →{' '}
                          <span className="text-emerald-900">{r.currentValue.slice(0, 48)}</span>
                        </p>
                      ))}
                    </div>
                  );
                })()}
                {embargoTargetId === item.id && onRequestEmbargoAccess && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!currentMember) {
                        onOpenAuth();
                        return;
                      }
                      if (!embargoJustif.trim()) return;
                      void onRequestEmbargoAccess({
                        repositoryItemId: item.id,
                        requesterName: currentMember.full_name,
                        requesterEmail: currentMember.email,
                        justification: embargoJustif.trim(),
                      }).then(() => {
                        setEmbargoJustif('');
                        setEmbargoTargetId(null);
                        setFeedback({
                          tone: 'ok',
                          text: 'Submitted embargo/restricted repository access request to curators.',
                        });
                      });
                    }}
                    className="mt-2 flex flex-wrap gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-2 text-[11px]"
                  >
                    <input
                      value={embargoJustif}
                      onChange={(e) => setEmbargoJustif(e.target.value)}
                      placeholder="Research justification for Request-a-Copy..."
                      className="flex-1 rounded border border-amber-300 bg-white px-2.5 py-1"
                    />
                    <button
                      type="submit"
                      className="rounded bg-amber-800 px-3 py-1 font-semibold text-white hover:bg-amber-900"
                    >
                      Submit Request
                    </button>
                  </form>
                )}
              </article>
            ))}
          </div>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs lg:col-span-5">
            <h2 className="text-base font-bold text-stone-900">
              Deposit Thesis, Preprint, or Exam Archive
            </h2>
            <div className="mt-2.5 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs space-y-2">
              <p className="font-bold text-sky-950">
                Jisc Open Policy Finder (ex-Sherpa Romeo) OA Self-Archiving Checker
              </p>
              <div className="flex gap-2">
                <input
                  value={policyQuery}
                  onChange={(e) => setPolicyQuery(e.target.value)}
                  placeholder="ISSN (e.g. 0011-3891) or journal name"
                  className="flex-1 rounded border border-sky-200 bg-white px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    void checkOpenPolicyFinderByIssnOrTitle(policyQuery).then(setPolicyResult)
                  }
                  className="rounded bg-sky-900 px-3 py-1 font-semibold text-white hover:bg-sky-800"
                >
                  Check Policy
                </button>
              </div>
              {policyResult && (
                <div className="rounded-lg border border-sky-200 bg-white p-2 text-[11px] space-y-0.5">
                  <p className="font-bold text-stone-900">
                    {policyResult.journalTitle} · {policyResult.openAccessModel}
                  </p>
                  <p className="text-stone-700">
                    Embargo: {policyResult.aamEmbargoMonths} mo · License: {policyResult.requiredLicense} ·{' '}
                    {policyResult.planSCompliant ? 'Plan S / ANRF Compliant' : 'Green AAM Eligible'}
                  </p>
                  <p className="text-[10px] text-stone-500">{policyResult.summary}</p>
                </div>
              )}
            </div>

            {/* Phase 10: India ONOS Coverage & OpenAlex CERIF Claim Importer */}
            <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs space-y-2">
              <p className="font-bold text-emerald-950">
                India ONOS (One Nation One Subscription) &amp; APC Fund Checker
              </p>
              <div className="flex gap-2">
                <input
                  value={onosQuery}
                  onChange={(e) => {
                    setOnosQuery(e.target.value);
                    setOnosResult(checkOnosJournalEligibility(e.target.value));
                  }}
                  placeholder="Publisher / Consortium (Elsevier, IEEE, Springer, Wiley...)"
                  className="flex-1 rounded border border-emerald-200 bg-white px-2.5 py-1 text-xs"
                />
              </div>
              {onosResult && (
                <p className="text-[11px] text-emerald-900">
                  <strong>{onosResult.publisherGroup}</strong> ·{' '}
                  {onosResult.coveredByOnos
                    ? `ONOS Covered · Max APC INR ${onosResult.apcMaxCapInr.toLocaleString()}`
                    : 'Not in ONOS Phase-I core pool'}
                </p>
              )}
              <div className="border-t border-emerald-200/70 pt-2 space-y-1.5">
                <p className="font-bold text-stone-900">
                  DSpace 9 / IRINS 1-Click OpenAlex Claim Importer
                </p>
                <div className="flex gap-2">
                  <input
                    value={claimQuery}
                    onChange={(e) => setClaimQuery(e.target.value)}
                    placeholder="ORCID (0000-...) or paper title"
                    className="flex-1 rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void fetchOpenAlexWorksForClaim(claimQuery)
                        .then(setClaimDrafts)
                        .catch((err) =>
                          setFeedback({
                            tone: 'err',
                            text: err instanceof Error ? err.message : 'OpenAlex claim lookup failed.',
                          })
                        )
                    }
                    className="rounded bg-emerald-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Claim OpenAlex
                  </button>
                </div>
                {claimDrafts.slice(0, 3).map((d) => (
                  <div key={d.openAlexId} className="flex items-center justify-between gap-2 rounded border border-emerald-200 bg-white p-1.5 text-[10px]">
                    <span className="truncate font-semibold text-stone-800">{d.title} ({d.publicationYear})</span>
                    <button
                      type="button"
                      onClick={() => {
                        setRepTitle(d.title);
                        setRepType(d.itemType);
                        setRepAuthor(d.authors.join(', '));
                        setRepDoi(d.doi);
                        setRepUrl(d.doi ? `https://doi.org/${d.doi}` : d.openAlexId);
                        setRepAbstract(d.abstract);
                        setFunderName(d.funderName);
                        setOpenAlexWorkId(d.openAlexId);
                        if (d.rorId) {
                          setSelectedRor({
                            rorId: d.rorId,
                            name: d.rorName || 'Affiliated Organization',
                            country: 'Global',
                            types: ['education'],
                          });
                        }
                        setFeedback({ tone: 'ok', text: `Auto-filled OpenAlex/CERIF draft from "${d.title}".` });
                      }}
                      className="shrink-0 rounded bg-indigo-900 px-2 py-0.5 font-semibold text-white"
                    >
                      Auto-Fill Form
                    </button>
                  </div>
                ))}
              </div>
            </div>
            {!currentMember ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="mt-3 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Sign In to Submit Work
              </button>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void (async () => {
                    setBusy(true);
                    try {
                      await onSubmitRepositoryItem({
                        title: repTitle,
                        itemType: repType,
                        authors: [repAuthor || currentMember.full_name],
                        orcidIds: repOrcid.trim() ? [repOrcid.trim()] : [],
                        department: repDept,
                        publicationYear: new Date().getFullYear(),
                        abstract: repAbstract,
                        doi: repDoi.trim(),
                        license: 'CC-BY-4.0',
                        fileUrl: repUrl,
                        rorId: selectedRor?.rorId,
                        rorName: selectedRor?.name,
                        funderName,
                        openAlexWorkId,
                        creditRoles: [
                          {
                            name: repAuthor || currentMember.full_name,
                            orcid: repOrcid.trim() || undefined,
                            roles: selectedCreditRoles,
                          },
                        ],
                      });
                      setRepTitle('');
                      setRepAbstract('');
                      setFeedback({ tone: 'ok', text: 'Repository work submitted!' });
                    } catch (err) {
                      setFeedback({
                        tone: 'err',
                        text: err instanceof Error ? err.message : 'Submission failed.',
                      });
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
                className="mt-3 space-y-2.5 text-xs"
              >
                <input
                  required
                  value={repTitle}
                  onChange={(e) => setRepTitle(e.target.value)}
                  placeholder="Work / Thesis Title"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={repType}
                    onChange={(e) => setRepType(e.target.value as RepositoryDocType)}
                    className="rounded-lg border border-stone-300 px-2 py-1.5"
                  >
                    <option value="Thesis">Thesis</option>
                    <option value="Preprint">Preprint</option>
                    <option value="Dataset">Dataset</option>
                    <option value="ExamPaper">Exam Question Bank</option>
                    <option value="Report">Report</option>
                  </select>
                  <input
                    value={repOrcid}
                    onChange={(e) => setRepOrcid(e.target.value)}
                    placeholder="ORCID (e.g. 0000-0002-...)"
                    className="rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <input
                  value={repAuthor}
                  onChange={(e) => setRepAuthor(e.target.value)}
                  placeholder="Author Name"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <input
                  value={repDept}
                  onChange={(e) => setRepDept(e.target.value)}
                  placeholder="Department"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <input
                  value={repDoi}
                  onChange={(e) => setRepDoi(e.target.value)}
                  placeholder="DOI (optional, e.g. 10.5281/zenodo.xxx)"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 font-mono"
                />
                <input
                  value={repUrl}
                  onChange={(e) => setRepUrl(e.target.value)}
                  placeholder="Open-Access URL (https://...)"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <div className="space-y-1.5 rounded-lg border border-stone-200 bg-stone-50 p-2">
                  <div className="flex gap-1.5">
                    <input
                      value={rorQuery}
                      onChange={(e) => setRorQuery(e.target.value)}
                      placeholder="Lookup Institution ROR ID (e.g. IIT Bombay)"
                      className="flex-1 rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void searchRorOrganizations(rorQuery)
                          .then(setRorHits)
                          .catch((err) =>
                            setFeedback({
                              tone: 'err',
                              text: err instanceof Error ? err.message : 'ROR lookup failed.',
                            })
                          )
                      }
                      className="rounded bg-stone-800 px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      ROR Lookup
                    </button>
                  </div>
                  {selectedRor && (
                    <p className="font-mono text-[10px] text-emerald-900">
                      Selected: {selectedRor.name} ({selectedRor.rorId})
                    </p>
                  )}
                  {rorHits.length > 0 && !selectedRor && (
                    <div className="flex flex-wrap gap-1">
                      {rorHits.slice(0, 4).map((r) => (
                        <button
                          key={r.rorId}
                          type="button"
                          onClick={() => {
                            setSelectedRor(r);
                            setRorHits([]);
                          }}
                          className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[10px] hover:border-emerald-700"
                        >
                          {r.name} ({r.country})
                        </button>
                      ))}
                    </div>
                  )}
                  <div>
                    <span className="text-[10px] font-semibold text-stone-600">
                      CRediT Contributor Roles (ANSI/NISO Z39.104):
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {CREDIT_ROLE_OPTIONS.map((role) => {
                        const checked = selectedCreditRoles.includes(role);
                        return (
                          <button
                            key={role}
                            type="button"
                            onClick={() =>
                              setSelectedCreditRoles((prev) =>
                                checked ? prev.filter((x) => x !== role) : [...prev, role]
                              )
                            }
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              checked
                                ? 'bg-indigo-800 text-white'
                                : 'border border-stone-300 bg-white text-stone-700'
                            }`}
                          >
                            {role}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <textarea
                  rows={3}
                  required
                  value={repAbstract}
                  onChange={(e) => setRepAbstract(e.target.value)}
                  placeholder="Abstract..."
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-emerald-900 px-3 py-2 font-semibold text-white hover:bg-emerald-800"
                >
                  Deposit to Repository
                </button>
              </form>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: OpenAlex / DOAB / DOAJ / INFLIBNET */}
      {tab === 'open_science' && (
        <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
                <Sparkles className="h-4 w-4 text-purple-700" />
                Live Open Scholarly API Discovery (Free-Tier Federated Search)
              </h2>
              <p className="text-xs text-stone-600">
                Query OpenAlex (250M+ works), DOAB (open-access peer-reviewed monographs), DOAJ journals, or launch INFLIBNET / NDLI / Shodhganga searches.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <a href={consortia.ndliUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 font-semibold text-emerald-800">
                NDLI Portal ↗
              </a>
              <a href={consortia.indcatUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 font-semibold text-emerald-800">
                INFLIBNET IndCat ↗
              </a>
              <a href={consortia.shodhgangaUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 font-semibold text-emerald-800">
                Shodhganga ↗
              </a>
            </div>
          </div>

          <form onSubmit={(e) => void runOpenScienceSearch(e)} className="flex flex-wrap gap-2">
            <select
              value={oaSource}
              onChange={(e) => setOaSource(e.target.value as 'OpenAlex' | 'DOAB' | 'DOAJ')}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="OpenAlex">OpenAlex Works API</option>
              <option value="DOAB">DOAB Open Books API</option>
              <option value="DOAJ">DOAJ Open Articles API</option>
            </select>
            <input
              value={oaQuery}
              onChange={(e) => setOaQuery(e.target.value)}
              placeholder="Search topic, author, or DOI..."
              className="min-w-64 flex-1 rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={oaBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-900 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" /> {oaBusy ? 'Querying…' : 'Search Open Science API'}
            </button>
          </form>

          {oaResults.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {oaResults.map((hit) => (
                <div key={hit.id} className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge tone="sky">{hit.source}</StatusBadge>
                    <span className="font-mono text-stone-500">{hit.year ?? '—'}</span>
                  </div>
                  <h3 className="mt-1.5 font-bold text-stone-900">{hit.title}</h3>
                  <p className="mt-0.5 text-stone-600">
                    {hit.authors.slice(0, 3).join(', ')} · {hit.venueOrPublisher}
                  </p>
                  {hit.abstractText && (
                    <p className="mt-2 line-clamp-3 text-stone-700">{hit.abstractText}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {hit.openAccessUrl && (
                      <a
                        href={hit.openAccessUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1 font-semibold text-white"
                      >
                        Open Access <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {currentMember && (
                      <button
                        type="button"
                        onClick={() => {
                          setIllTitle(hit.title);
                          setIllAuthor(hit.authors[0] ?? '');
                          setIllIsbn(hit.isbn ?? hit.doi ?? '');
                          setTab('ill');
                        }}
                        className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-semibold text-stone-700 hover:bg-stone-100"
                      >
                        Request via ILL
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Interlibrary Loan (ILL) */}
      {tab === 'ill' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            {illList.map((ill) => (
              <div
                key={ill.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-stone-800">{ill.id.slice(0, 8)}</span>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge tone="slate">{ill.direction}</StatusBadge>
                    <StatusBadge tone={ill.status === 'ReadyForPickup' ? 'emerald' : 'amber'}>
                      {ill.status}
                    </StatusBadge>
                  </div>
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-stone-900">{ill.book_title}</h3>
                <p className="text-stone-600">
                  {ill.author} · Partner/Branch: {ill.source_branch_or_library}
                </p>
                {ill.staff_notes && <p className="mt-1 text-stone-500">{ill.staff_notes}</p>}
                {isStaff && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-stone-100 pt-2">
                    {(['InTransit', 'ReadyForPickup', 'Returned', 'Cancelled'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void onUpdateIllStatus(ill.id, st)}
                        className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5 font-semibold text-stone-700 hover:bg-emerald-50"
                      >
                        Mark {st}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs lg:col-span-5">
            <h2 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
              <ArrowLeftRight className="h-4 w-4 text-emerald-800" />
              Request Interlibrary Loan (DELNET / Partner)
            </h2>
            {!currentMember ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="mt-3 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white"
              >
                Sign In to Submit ILL Request
              </button>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void (async () => {
                    setBusy(true);
                    try {
                      await onSubmitIllRequest({
                        partnerLibrary: illPartner,
                        direction: 'ExternalILL',
                        title: illTitle,
                        author: illAuthor,
                        isbnOrIssn: illIsbn,
                        notes: illNotes,
                      });
                      setIllTitle('');
                      setIllAuthor('');
                      setIllNotes('');
                      setFeedback({ tone: 'ok', text: 'Interlibrary loan request filed!' });
                    } catch (err) {
                      setFeedback({
                        tone: 'err',
                        text: err instanceof Error ? err.message : 'Unable to file ILL request.',
                      });
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
                className="mt-3 space-y-2.5 text-xs"
              >
                <input
                  required
                  value={illTitle}
                  onChange={(e) => setIllTitle(e.target.value)}
                  placeholder="Requested Book or Article Title"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <input
                  value={illAuthor}
                  onChange={(e) => setIllAuthor(e.target.value)}
                  placeholder="Author(s)"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <input
                  value={illPartner}
                  onChange={(e) => setIllPartner(e.target.value)}
                  placeholder="Partner Library / Network"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <input
                  value={illIsbn}
                  onChange={(e) => setIllIsbn(e.target.value)}
                  placeholder="ISBN / ISSN / DOI"
                  className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono"
                />
                <textarea
                  rows={2}
                  value={illNotes}
                  onChange={(e) => setIllNotes(e.target.value)}
                  placeholder="Urgency or research note..."
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-emerald-900 px-3 py-2 font-semibold text-white hover:bg-emerald-800"
                >
                  Submit ILL Borrowing Request
                </button>
              </form>
            )}
            {iso18626EndpointUrl && (
              <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3 text-[11px] text-stone-700">
                <p className="font-bold text-stone-900">ISO 18626:2021 Machine-to-Machine ILL Webhook</p>
                <p className="mt-0.5 break-all font-mono text-[10px] text-emerald-900">{iso18626EndpointUrl}</p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: OHMS Oral History & Lecture WebVTT Synchronizer (#10) */}
      {tab === 'oral_history' && (
        <div className="space-y-4">
          {(snapshot.oral_histories ?? []).map((oh) => {
            const cues = parseWebVttCues(oh.vtt_transcript || '');
            const filteredCues =
              ohEntityFilter === 'all'
                ? cues
                : cues.filter((c) => c.text.toLowerCase().includes(ohEntityFilter.toLowerCase()));
            return (
              <div key={oh.id} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-stone-900">{oh.title}</h2>
                    <p className="text-xs text-stone-600">
                      Interviewee: <strong>{oh.interviewee}</strong> · Interviewer: {oh.interviewer} · Recorded {oh.recorded_date ?? '2025'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOhEntityFilter('all')}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        ohEntityFilter === 'all' ? 'bg-emerald-900 text-white' : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      All Cues
                    </button>
                    {oh.entities.map((ent) => (
                      <button
                        key={ent}
                        type="button"
                        onClick={() => setOhEntityFilter(ent)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          ohEntityFilter === ent ? 'bg-emerald-900 text-white' : 'bg-emerald-50 text-emerald-900'
                        }`}
                      >
                        {ent}
                      </button>
                    ))}
                  </div>
                </div>
                <audio
                  ref={ohAudioRef}
                  controls
                  src={oh.media_url}
                  onTimeUpdate={(e) => setOhCurrentSec(e.currentTarget.currentTime)}
                  className="w-full"
                />
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="space-y-2 lg:col-span-5">
                    <p className="text-xs font-bold uppercase tracking-wide text-stone-600">
                      OHMS Bidirectional Index Chapters
                    </p>
                    {oh.index_segments.map((seg) => (
                      <button
                        key={seg.title}
                        type="button"
                        onClick={() => {
                          if (ohAudioRef.current) {
                            ohAudioRef.current.currentTime = seg.timeSec;
                            void ohAudioRef.current.play().catch(() => {});
                          }
                          setOhCurrentSec(seg.timeSec);
                        }}
                        className="block w-full rounded-xl border border-stone-200 bg-stone-50 p-3 text-left text-xs hover:border-emerald-700"
                      >
                        <p className="font-bold text-emerald-900">
                          [{formatTimeMMSS(seg.timeSec)}] {seg.title}
                        </p>
                        <p className="mt-0.5 text-stone-600">{seg.summary}</p>
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2 lg:col-span-7">
                    <p className="text-xs font-bold uppercase tracking-wide text-stone-600">
                      Synchronized WebVTT Transcript ({filteredCues.length} cues)
                    </p>
                    <div className="max-h-60 space-y-1.5 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                      {filteredCues.map((cue) => {
                        const active = ohCurrentSec >= cue.startSec && ohCurrentSec <= cue.endSec;
                        return (
                          <button
                            key={cue.id}
                            type="button"
                            onClick={() => {
                              if (ohAudioRef.current) ohAudioRef.current.currentTime = cue.startSec;
                              setOhCurrentSec(cue.startSec);
                            }}
                            className={`block w-full rounded-lg p-2 text-left transition ${
                              active ? 'bg-amber-100 ring-1 ring-amber-400' : 'bg-white hover:bg-stone-100'
                            }`}
                          >
                            <span className="font-mono text-[10px] font-bold text-emerald-800">
                              {formatTimeMMSS(cue.startSec)}
                            </span>{' '}
                            {cue.speaker && <strong className="text-stone-900">{cue.speaker}: </strong>}
                            <span className="text-stone-800">{cue.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 6: Archival EAD3 Finding Aids Explorer (#13) */}
      {tab === 'archival' && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Archival EAD3 Hierarchical Finding Aids
              </h2>
              <p className="text-xs text-stone-600">
                Encoded Archival Description hierarchy linking Collection, Series, Box, and IIIF-digitized Folder units.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const nodes = snapshot.archival_ead_nodes ?? [];
                const xml =
                  `<?xml version="1.0" encoding="UTF-8"?>\n<ead xmlns="http://ead3.archivists.org/schema/">\n` +
                  nodes
                    .map(
                      (n) =>
                        `  <c level="${n.level}" id="${n.id}"><did><unittitle>${n.unit_title}</unittitle><unitdate>${n.unit_date}</unitdate></did><scopecontent><p>${n.scope_note}</p></scopecontent></c>`
                    )
                    .join('\n') +
                  '\n</ead>';
                triggerFileDownload(xml, 'nalanda-archival-ead3.xml', 'application/xml');
              }}
              className="rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
            >
              Export EAD3 XML
            </button>
          </div>
          <div className="space-y-2">
            {(snapshot.archival_ead_nodes ?? []).map((node) => (
              <div
                key={node.id}
                style={{ marginLeft: node.level === 'collection' ? 0 : node.level === 'series' ? 20 : 40 }}
                className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge tone="sky">{node.level.toUpperCase()}</StatusBadge>
                    <strong className="text-sm text-stone-900">{node.unit_title}</strong>
                  </div>
                  <span className="font-mono text-stone-500">
                    {node.collection_code} · {node.unit_date} ({node.extent})
                  </span>
                </div>
                {node.scope_note && <p className="mt-1 text-stone-700">{node.scope_note}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: OpenCitations COCI & INFLIBNET IRINS/VIDWAN Researcher Portal (#5, #38) */}
      {tab === 'citations_irins' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-4 lg:col-span-6">
            <h2 className="text-base font-bold text-stone-900">
              OpenCitations (COCI) &amp; Crossref Scholarly Citation Graph
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setCitationBusy(true);
                void fetchOpenCitationsAndCrossref(citationDoi)
                  .then(setCitationResult)
                  .catch((err) =>
                    setFeedback({
                      tone: 'err',
                      text: err instanceof Error ? err.message : 'Citation graph query failed.',
                    })
                  )
                  .finally(() => setCitationBusy(false));
              }}
              className="flex gap-2 text-xs"
            >
              <input
                value={citationDoi}
                onChange={(e) => setCitationDoi(e.target.value)}
                placeholder="Enter DOI (e.g. 10.1145/3539618.3591642)"
                className="flex-1 rounded-lg border border-stone-300 px-3 py-2 font-mono"
              />
              <button
                type="submit"
                disabled={citationBusy}
                className="rounded-lg bg-emerald-900 px-4 py-2 font-semibold text-white hover:bg-emerald-800"
              >
                {citationBusy ? 'Tracing…' : 'Trace Citations'}
              </button>
            </form>
            {citationResult && (
              <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs">
                <p className="font-bold text-stone-900">{citationResult.title}</p>
                <p className="text-emerald-900">
                  Total Open Citations: <strong>{citationResult.citationCount}</strong> · Outgoing References:{' '}
                  <strong>{citationResult.outgoingReferences.length}</strong>
                </p>
                {citationResult.incomingCitations.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-stone-700">Recent Citing Works (COCI):</p>
                    {citationResult.incomingCitations.slice(0, 5).map((ic) => (
                      <p key={ic.citingDoi} className="font-mono text-[11px] text-indigo-800">
                        ← doi:{ic.citingDoi} ({ic.creationDate || 'date n/a'})
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs space-y-3 lg:col-span-6">
            <h2 className="text-base font-bold text-stone-900">
              INFLIBNET IRINS / VIDWAN Department Research Footprint
            </h2>
            <p className="text-xs text-stone-600">
              Aggregates researcher outputs, ORCID IDs, ROR institutional affiliations, CRediT roles, and open citation metrics.
            </p>
            {Array.from(
              repoItems.reduce<Map<string, { works: number; citations: number; orcids: Set<string> }>>(
                (acc, item) => {
                  const dept = item.department || 'General Research';
                  const cur = acc.get(dept) ?? { works: 0, citations: 0, orcids: new Set<string>() };
                  cur.works += 1;
                  cur.citations += item.citation_count ?? 0;
                  item.orcid_ids.forEach((o) => cur.orcids.add(o));
                  acc.set(dept, cur);
                  return acc;
                },
                new Map()
              ).entries()
            ).map(([dept, stats]) => (
              <div key={dept} className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-stone-900">{dept}</p>
                  <p className="text-[11px] text-stone-500">
                    ORCID Profiles Linked: {stats.orcids.size}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-emerald-900">{stats.works} Deposit(s)</p>
                  <p className="text-[11px] text-indigo-800">{stats.citations} Citations</p>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      <Suspense fallback={<div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white" />}>
        <Phase11ScholarlyToolsPanel
          currentMember={currentMember}
          repositoryItems={snapshot.repository_items ?? []}
          courses={snapshot.courses ?? []}
          reserveItems={snapshot.course_reserve_items ?? []}
          onReviewDecision={async (id, status, reviewerName, reviewerNotes) => {
            if (onUpdateRepositoryReviewDecision) {
              await onUpdateRepositoryReviewDecision(id, status, reviewerName, reviewerNotes);
            }
          }}
        />
        <Phase12ScholarlySuite
          currentMember={currentMember}
          repositoryItems={snapshot.repository_items ?? []}
          courses={snapshot.courses ?? []}
          books={snapshot.books}
          prismaRecords={snapshot.prisma_screening_records ?? []}
          onUpdateRepoStmEndorsement={async (id, input) => {
            if (onUpdateRepositoryStmEndorsement) {
              await onUpdateRepositoryStmEndorsement(id, input);
            }
          }}
          onCreatePrismaCandidate={async (input) => {
            if (onCreatePrismaCandidate) {
              await onCreatePrismaCandidate(input);
            }
          }}
          onUpdatePrismaStage={async (id, stage, exclusionReason) => {
            if (onUpdatePrismaStage) {
              await onUpdatePrismaStage(id, stage, exclusionReason);
            }
          }}
        />
        <Phase13ScholarlyLab
          currentMember={currentMember}
          repositoryItems={snapshot.repository_items ?? []}
          communities={snapshot.collection_communities ?? []}
          onUpdateRepoJavMetadata={async (id, input) => {
            if (onUpdateRepositoryJavMetadata) {
              await onUpdateRepositoryJavMetadata(id, input);
            }
          }}
          onJoinCommunity={async (slug) => {
            if (onJoinCommunity) {
              await onJoinCommunity(slug);
            }
          }}
        />
      </Suspense>
    </div>
  );
}
