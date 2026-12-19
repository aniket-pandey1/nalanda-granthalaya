import { useState } from 'react';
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
  IllStatus,
  Member,
  RepositoryDocType,
} from '../schemas/index.ts';
import {
  buildConsortiaLookupLinks,
  searchDoabBooks,
  searchDoajArticles,
  searchOpenAlexWorks,
  type OpenWorkRecord,
} from '../services/scholarlyEnrichment.ts';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useI18n } from '../i18n/translations.ts';

interface AcademicCommonsPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  oaiPmhEndpointUrl?: string;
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
  }) => Promise<void>;
  onReviewRepositoryItem: (itemId: string, status: 'Published' | 'Rejected') => Promise<void>;
  onSubmitIllRequest: (input: {
    partnerLibrary: string;
    direction: 'IntraBranchTransit' | 'ExternalILL';
    title: string;
    author: string;
    isbnOrIssn: string;
    notes?: string;
  }) => Promise<void>;
  onUpdateIllStatus: (illId: string, status: IllStatus) => Promise<void>;
  onOpenAuth: () => void;
}

export function AcademicCommonsPage({
  snapshot,
  currentMember,
  oaiPmhEndpointUrl,
  onSelectBook,
  onCreateCourseReserve,
  onSubmitRepositoryItem,
  onReviewRepositoryItem,
  onSubmitIllRequest,
  onUpdateIllStatus,
  onOpenAuth,
}: AcademicCommonsPageProps) {
  const { t } = useI18n();
  const isStaff = currentMember?.role === 'librarian' || currentMember?.role === 'admin';
  const [tab, setTab] = useState<'reserves' | 'repository' | 'open_science' | 'ill'>('reserves');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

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
                    <StatusBadge tone="emerald">{items.length} Reserved Reading(s)</StatusBadge>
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
                    <span className="font-mono text-stone-500">{item.license}</span>
                  </div>
                  <span className="font-mono text-stone-500">{item.publication_year}</span>
                </div>
                <h2 className="mt-2 text-base font-bold text-stone-900">{item.title}</h2>
                <p className="mt-0.5 text-stone-600">
                  {item.authors.join(', ')}
                  {item.orcid_ids.length > 0 ? ` · ORCID ${item.orcid_ids.join(', ')}` : ''} · {item.department}
                </p>
                <p className="mt-2 leading-relaxed text-stone-700">{item.abstract}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
                  <div className="flex flex-wrap gap-2">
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
              </article>
            ))}
          </div>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs lg:col-span-5">
            <h2 className="text-base font-bold text-stone-900">
              Deposit Thesis, Preprint, or Exam Archive
            </h2>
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
          </section>
        </div>
      )}
    </div>
  );
}
