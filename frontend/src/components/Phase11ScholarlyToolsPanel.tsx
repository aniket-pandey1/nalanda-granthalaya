import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Code2,
  Download,
  FileCheck2,
  FileText,
  GraduationCap,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { Course, CourseReserveItem, Member, RepositoryItem } from '../schemas/index.ts';
import {
  buildCitationCffYaml,
  buildCodeMetaJsonLd,
  buildLti13DeepLinkingConfig,
  buildRdaMadmpJson,
  computeOerAffordabilityReport,
  evaluateImradAndAbstractCoverage,
  extractScientificTableToOrkgClaims,
  issueW3cVerifiableBadgeJsonLd,
  rankWithScoliaBibliometrics,
  screenProblematicPaperSubmission,
} from '../domain/index.ts';
import {
  fetchOpenAireGrantLinks,
  fetchScholexplorerLinks,
  fetchZoteroWebCollection,
} from '../services/phase11StandardsApis.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';

interface Phase11ScholarlyToolsPanelProps {
  currentMember: Member | null;
  repositoryItems: RepositoryItem[];
  courses: Course[];
  reserveItems: CourseReserveItem[];
  onReviewDecision: (
    id: string,
    status: NonNullable<RepositoryItem['peer_review_status']>,
    reviewerName: string,
    reviewerNotes: string
  ) => Promise<void>;
}

export const Phase11ScholarlyToolsPanel: React.FC<Phase11ScholarlyToolsPanelProps> = ({
  currentMember,
  repositoryItems,
  courses,
  reserveItems,
  onReviewDecision,
}) => {
  const isStaff = currentMember?.role === 'librarian' || currentMember?.role === 'admin';
  const [selectedItemId, setSelectedItemId] = useState<string>(repositoryItems[0]?.id ?? '');
  const selectedItem =
    repositoryItems.find((r) => r.id === selectedItemId) ?? repositoryItems[0] ?? null;

  const [scoliaQuery, setScoliaQuery] = useState<string>('');
  const [hasGraphicAbstract, setHasGraphicAbstract] = useState<boolean>(true);
  const [orkgInput, setOrkgInput] = useState<string>(
    'MRR@10 | 0.89 | ratio\nRetrieval Latency | 45.2 ms | ms\nCarbon Cost | 0.18 Wh | Wh'
  );
  const [zoteroGroupId, setZoteroGroupId] = useState<string>('2134901');
  const [zoteroStatus, setZoteroStatus] = useState<string>('');
  const [openAireOutput, setOpenAireOutput] = useState<string>('');
  const [scholixOutput, setScholixOutput] = useState<string>('');
  const [reviewerName, setReviewerName] = useState<string>(
    currentMember?.full_name ?? 'Dr. Kavita Iyer'
  );
  const [reviewerNotes, setReviewerNotes] = useState<string>(
    'Methodology & dataset FAIR metadata verified.'
  );
  const [reviewToast, setReviewToast] = useState<string | null>(null);

  const ppsResult = useMemo(() => {
    if (!selectedItem) return null;
    return screenProblematicPaperSubmission({
      title: selectedItem.title,
      abstract: selectedItem.abstract,
      authors: selectedItem.authors,
      editorNames: ['Prof. S. Verma'],
      retractedDoisFound: selectedItem.retraction_status === 'Retracted' ? 1 : 0,
    });
  }, [selectedItem]);

  const imradResult = useMemo(
    () =>
      selectedItem
        ? evaluateImradAndAbstractCoverage(selectedItem.abstract, hasGraphicAbstract)
        : null,
    [selectedItem, hasGraphicAbstract]
  );

  const orkgClaims = useMemo(
    () => extractScientificTableToOrkgClaims(orkgInput, selectedItem?.title ?? 'Study'),
    [orkgInput, selectedItem]
  );

  const scoliaRanked = useMemo(
    () => rankWithScoliaBibliometrics(repositoryItems, scoliaQuery).slice(0, 4),
    [repositoryItems, scoliaQuery]
  );

  const oerReport = useMemo(
    () => computeOerAffordabilityReport(courses, reserveItems),
    [courses, reserveItems]
  );

  return (
    <section className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900">
            Scholarly Integrity, RDA maDMP, OpenAIRE/Scholix, LTI 1.3 &amp; OER Commons
          </h3>
          <p className="text-xs text-slate-600">
            JCDL Problematic Paper Screener · GA-Bench IMRaD · ORKG Table Extractor · SCOLIA Bibliometric Rank · Zotero v3 · CodeMeta/CFF · LTI 1.3 &amp; OER Economics
          </p>
        </div>
        {repositoryItems.length > 0 && (
          <select
            aria-label="Inspect repository submission"
            value={selectedItem?.id ?? ''}
            onChange={(e) => setSelectedItemId(e.target.value)}
            className="max-w-xs rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
          >
            {repositoryItems.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {reviewToast && (
        <p className="rounded-lg bg-indigo-900 px-3 py-1.5 text-xs font-semibold text-white">
          {reviewToast}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {/* 1. PPS + EditorCheck + GA-Bench IMRaD + InvenioRDM Reviewer Workflow */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <ShieldAlert className="h-4 w-4 text-rose-600" /> PPS Screener &amp; GA-Bench IMRaD
            </span>
            {ppsResult && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  ppsResult.riskTier === 'Clean'
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-rose-100 text-rose-900'
                }`}
              >
                PPS: {ppsResult.riskTier} ({ppsResult.riskScore}/100)
              </span>
            )}
          </div>
          {imradResult && (
            <div className="rounded bg-slate-50 p-2 text-[11px] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">IMRaD + Abstract Score: {imradResult.scorePct}%</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasGraphicAbstract}
                    onChange={(e) => setHasGraphicAbstract(e.target.checked)}
                  />
                  Graphical Abstract
                </label>
              </div>
              <p className="text-slate-600">
                Covered: {imradResult.coveredSections.join(', ') || 'None'}
              </p>
            </div>
          )}
          {selectedItem && isStaff && (
            <div className="space-y-1.5 border-t border-slate-100 pt-2 text-[11px]">
              <p className="font-semibold text-slate-800">
                InvenioRDM Request Reviewers (Status: {selectedItem.peer_review_status || 'Submitted'})
              </p>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  aria-label="Reviewer name"
                  className="w-36 rounded border border-slate-300 px-2 py-0.5"
                />
                <input
                  type="text"
                  value={reviewerNotes}
                  onChange={(e) => setReviewerNotes(e.target.value)}
                  aria-label="Reviewer note"
                  className="flex-1 rounded border border-slate-300 px-2 py-0.5"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['ReviewerAssigned', 'ChangesRequested', 'Approved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      void onReviewDecision(selectedItem.id, st, reviewerName, reviewerNotes).then(
                        () => setReviewToast(`Updated peer review status -> ${st}`)
                      )
                    }
                    className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-900 hover:bg-indigo-100"
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 2. RDA maDMP, CodeMeta / CITATION.cff & Verifiable Thesis Credential */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Code2 className="h-4 w-4 text-emerald-700" /> RDA maDMP v1.3, Software Citation &amp; W3C VCDM
          </span>
          {selectedItem && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    buildRdaMadmpJson({
                      dmpId: `nalanda-dmp-${selectedItem.id.slice(0, 8)}`,
                      title: `DMP: ${selectedItem.title}`,
                      contactName: selectedItem.authors[0] ?? 'Researcher',
                      contactOrcid: selectedItem.orcid_ids[0],
                      funderName: selectedItem.funder_name || 'DST-SERB India',
                      grantId: selectedItem.grant_number || 'SRG/2026/0014',
                      datasetTitle: selectedItem.title,
                      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
                      repositoryDoi: selectedItem.doi,
                    }),
                    `${selectedItem.id.slice(0, 8)}.madmp.json`,
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900"
              >
                <FileText className="h-3 w-3" /> RDA maDMP JSON
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    buildCitationCffYaml(selectedItem),
                    'CITATION.cff',
                    'text/yaml'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-800"
              >
                <Download className="h-3 w-3" /> CITATION.cff
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    buildCodeMetaJsonLd(selectedItem),
                    'codemeta.json',
                    'application/ld+json'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-900"
              >
                codemeta.json
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    issueW3cVerifiableBadgeJsonLd({
                      recipientName: selectedItem.authors[0] ?? 'Scholar',
                      recipientId: selectedItem.id,
                      achievementTitle: `Verified Deposit: ${selectedItem.title}`,
                      description: `${selectedItem.item_type} deposited with DOI ${selectedItem.doi}`,
                      criteriaSummary: 'Open-access scholarly artifact audited by Nalanda Commons.',
                    }),
                    `${selectedItem.id.slice(0, 8)}.thesis-vc.jsonld`,
                    'application/ld+json'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-purple-50 px-2.5 py-1 text-[11px] font-semibold text-purple-900"
              >
                <Award className="h-3 w-3" /> Thesis W3C VC
              </button>
            </div>
          )}

          {/* OpenAIRE Grant & Scholexplorer + Zotero v3 */}
          <div className="space-y-1.5 border-t border-slate-100 pt-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void fetchOpenAireGrantLinks(selectedItem?.department || 'library')
                    .then((hits) => setOpenAireOutput(JSON.stringify(hits, null, 2).slice(0, 220)))
                    .catch((e) => setOpenAireOutput(e instanceof Error ? e.message : 'OpenAIRE offline'))
                }
                className="rounded border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900"
              >
                OpenAIRE Grant DOIs
              </button>
              <button
                type="button"
                onClick={() =>
                  void fetchScholexplorerLinks(selectedItem?.doi || '10.5281/zenodo.100001')
                    .then((hits) => setScholixOutput(JSON.stringify(hits, null, 2).slice(0, 220)))
                    .catch((e) => setScholixOutput(e instanceof Error ? e.message : 'Scholix offline'))
                }
                className="rounded border border-teal-300 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-900"
              >
                Live Scholexplorer
              </button>
              <input
                type="text"
                value={zoteroGroupId}
                onChange={(e) => setZoteroGroupId(e.target.value)}
                aria-label="Zotero Group ID"
                className="w-24 rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
              />
              <button
                type="button"
                onClick={() =>
                  void fetchZoteroWebCollection('groups', zoteroGroupId)
                    .then((items) => setZoteroStatus(`Synced ${items.length} Zotero Web v3 citations.`))
                    .catch((e) => setZoteroStatus(e instanceof Error ? e.message : 'Zotero sync unavailable'))
                }
                className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
              >
                Sync Zotero v3
              </button>
            </div>
            {(openAireOutput || scholixOutput || zoteroStatus) && (
              <p className="rounded bg-slate-900 p-2 font-mono text-[10px] text-emerald-200">
                {zoteroStatus || openAireOutput || scholixOutput}
              </p>
            )}
          </div>
        </div>

        {/* 3. ORKG Table Claim Extractor & SCOLIA Bibliometric Search */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Activity className="h-4 w-4 text-purple-700" /> ORKG Table Extractor &amp; SCOLIA (`ECIR`) Ranker
          </span>
          <textarea
            rows={3}
            value={orkgInput}
            onChange={(e) => setOrkgInput(e.target.value)}
            aria-label="Scientific table text for ORKG extraction"
            className="w-full rounded-lg border border-slate-300 p-2 font-mono text-[11px]"
          />
          <div className="flex flex-wrap gap-1">
            {orkgClaims.map((cl, idx) => (
              <span key={`${cl.predicate}-${idx}`} className="rounded border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] text-purple-950">
                {cl.predicate}: <strong>{cl.objectValue}</strong> ({cl.unit})
              </span>
            ))}
          </div>
          <div className="border-t border-slate-100 pt-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700">SCOLIA Citation-Velocity Top Works</span>
              <input
                type="search"
                value={scoliaQuery}
                onChange={(e) => setScoliaQuery(e.target.value)}
                placeholder="Filter scholarly topic..."
                className="w-40 rounded border border-slate-300 px-2 py-0.5 text-[11px]"
              />
            </div>
            {scoliaRanked.map((it) => (
              <div key={it.id} className="flex items-center justify-between text-[11px] text-slate-700">
                <span className="truncate">{it.title}</span>
                <span className="ml-2 shrink-0 font-mono text-indigo-800">
                  FWCI {it.scoliaScore}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 4. OER Textbook Savings Calculator & LTI 1.3 Canvas/Moodle Exporter */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <GraduationCap className="h-4 w-4 text-emerald-700" /> OER Student Savings &amp; LTI 1.3 Reserves
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
              ₹{oerReport.totalStudentSavingsInr.toLocaleString('en-IN')} saved
            </span>
          </div>
          <div className="space-y-1.5 text-[11px]">
            {courses.slice(0, 3).map((c) => {
              const row = oerReport.rows.find((r) => r.courseCode === c.course_code);
              const { ltiJson, imsccXml } = buildLti13DeepLinkingConfig(c);
              return (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      <BookOpen className="mr-1 inline h-3 w-3 text-emerald-700" />
                      {c.course_code}: {c.course_title}
                    </p>
                    <p className="text-[10px] text-slate-600">
                      {row?.students ?? 45} students · Estimated Savings ₹{(row?.savingsInr ?? 0).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => triggerFileDownload(ltiJson, `${c.course_code}-lti13.json`, 'application/json')}
                      className="rounded border border-indigo-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-900"
                    >
                      <FileCheck2 className="mr-0.5 inline h-3 w-3" /> LTI 1.3 JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerFileDownload(imsccXml, `${c.course_code}-imsmanifest.xml`, 'application/xml')}
                      className="rounded border border-emerald-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-900"
                    >
                      <Sparkles className="mr-0.5 inline h-3 w-3" /> .imscc
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
