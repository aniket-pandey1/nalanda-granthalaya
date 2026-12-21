import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  FileJson,
  Filter,
  Globe,
  MessageSquareQuote,
  Sparkles,
} from 'lucide-react';
import type {
  Book,
  Course,
  Member,
  PrismaScreeningRecord,
  RepositoryItem,
} from '../schemas/index.ts';
import {
  STM_PEER_REVIEW_PRESETS,
  analyzeCitationContextSentiment,
  buildDoraNarrativeCvMarkdown,
  buildMlCommonsCroissantJsonLd,
  buildOverlayEndorsementReceipt,
  classifyUnSdgGoals,
  computePrisma2020FlowStats,
  formatStmPeerReviewTags,
  suggestPrismaInclusionDecision,
  summarizeInstitutionalSdgs,
} from '../domain/index.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';

interface Phase12ScholarlySuiteProps {
  currentMember: Member | null;
  repositoryItems: RepositoryItem[];
  courses: Course[];
  books: Book[];
  prismaRecords: PrismaScreeningRecord[];
  onUpdateRepoStmEndorsement: (
    id: string,
    input: {
      stmPeerReviewTags?: string[];
      unSdgTags?: string[];
      overlayEndorsements?: Array<{ journal: string; summary: string; endorsedAt: string }>;
    }
  ) => Promise<void>;
  onCreatePrismaCandidate: (
    input: Omit<PrismaScreeningRecord, 'id' | 'screened_by' | 'created_at'>
  ) => Promise<void>;
  onUpdatePrismaStage: (
    id: string,
    stage: PrismaScreeningRecord['stage'],
    exclusionReason?: string
  ) => Promise<void>;
}

export const Phase12ScholarlySuite: React.FC<Phase12ScholarlySuiteProps> = ({
  currentMember,
  repositoryItems,
  courses,
  books,
  prismaRecords,
  onUpdateRepoStmEndorsement,
  onCreatePrismaCandidate,
  onUpdatePrismaStage,
}) => {
  const isStaff = currentMember?.role === 'librarian' || currentMember?.role === 'admin';
  const [selectedRepoId, setSelectedRepoId] = useState<string>(repositoryItems[0]?.id ?? '');
  const selectedRepo =
    repositoryItems.find((r) => r.id === selectedRepoId) ?? repositoryItems[0] ?? null;

  const [stmPreset, setStmPreset] = useState<keyof typeof STM_PEER_REVIEW_PRESETS>('OpenTransparent');
  const [overlayJournal, setOverlayJournal] = useState('Peer Community In Digital Libraries');
  const [overlayNote, setOverlayNote] = useState('Reproducibility & FAIR compliance independently endorsed.');
  const [citationSnippet, setCitationSnippet] = useState(
    'We adopted the hybrid pgvector pipeline built upon Kumar et al. (2025) and replicated their MRR@10 benchmarks.'
  );
  const [prismaTopic, setPrismaTopic] = useState('AI Discovery & Multilingual RAG in Academic Libraries');
  const [prismaTitle, setPrismaTitle] = useState('');
  const [prismaAbstract, setPrismaAbstract] = useState('');
  const [prismaKeywords, setPrismaKeywords] = useState('library, retrieval, fairness');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const sdgSummary = useMemo(
    () => summarizeInstitutionalSdgs(repositoryItems, books),
    [repositoryItems, books]
  );

  const selectedSdgMatches = useMemo(
    () =>
      selectedRepo
        ? classifyUnSdgGoals(selectedRepo.title, selectedRepo.abstract, [selectedRepo.department])
        : [],
    [selectedRepo]
  );

  const citationAnalysis = useMemo(
    () => analyzeCitationContextSentiment(citationSnippet),
    [citationSnippet]
  );

  const prismaStats = useMemo(
    () => computePrisma2020FlowStats(prismaRecords),
    [prismaRecords]
  );

  return (
    <section
      aria-label="Croissant 1.1, STM Peer Review, Overlay Journals, UN SDGs, DORA & PRISMA 2020"
      className="mt-6 space-y-5 rounded-3xl border border-indigo-200/80 bg-white p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 pb-3">
        <div>
          <h2 className="font-serif-display text-lg font-bold text-indigo-950">
            Open Science Suite · Croissant 1.1, STM Z39.106, Overlay Journals, DORA &amp; PRISMA 2020
          </h2>
          <p className="text-xs text-stone-600">
            MLCommons Croissant + DUO/ODRL · ANSI/NISO Z39.106 Peer Review · COAR Overlay Endorsements · OSDG SDG Mapping · CC30k Citation Intent · Systematic Review Screening
          </p>
        </div>
        {toast && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
          </span>
        )}
      </div>

      {/* Row 1: Croissant 1.1 + STM Peer Review Terminology + COAR Overlay Endorsement + DORA CV */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <FileJson className="h-4 w-4 text-indigo-700" /> MLCommons Croissant 1.1 · STM Z39.106 · COAR Overlay
            </span>
            <select
              aria-label="Target repository artifact for Croissant and STM"
              value={selectedRepo?.id ?? ''}
              onChange={(e) => setSelectedRepoId(e.target.value)}
              className="max-w-52 rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
            >
              {repositoryItems.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>

          {selectedRepo && (
            <>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(
                      buildMlCommonsCroissantJsonLd(selectedRepo),
                      `${selectedRepo.id.slice(0, 8)}-croissant.jsonld`,
                      'application/ld+json'
                    );
                    notify('Exported MLCommons Croissant 1.1 JSON-LD with DUO/ODRL policy.');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-800"
                >
                  <Download className="h-3.5 w-3.5" /> Croissant 1.1 + ODRL
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const md = buildDoraNarrativeCvMarkdown(
                      currentMember,
                      currentMember?.orcid_id ?? '',
                      repositoryItems,
                      courses
                    );
                    triggerFileDownload(md, 'dora-narrative-cv.md', 'text/markdown');
                    notify('Downloaded CoARA / DORA Qualitative Narrative CV (.md).');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-indigo-950 hover:bg-indigo-50"
                >
                  <Award className="h-3.5 w-3.5" /> DORA Narrative CV
                </button>
              </div>

              <div className="rounded-xl border border-stone-200 bg-white p-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-stone-800">ANSI/NISO Z39.106 STM Taxonomy:</span>
                  <select
                    aria-label="STM Peer Review Terminology Preset"
                    value={stmPreset}
                    onChange={(e) => setStmPreset(e.target.value as keyof typeof STM_PEER_REVIEW_PRESETS)}
                    className="rounded border border-stone-300 px-2 py-0.5 text-[11px]"
                  >
                    <option value="OpenTransparent">Open Transparent Review</option>
                    <option value="DoubleAnonymous">Double Anonymous Review</option>
                    <option value="OverlayCommunity">Overlay / Peer Community In</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-1">
                  {formatStmPeerReviewTags(selectedRepo.stm_peer_review_tags ?? [], stmPreset).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-900"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid gap-1.5 sm:grid-cols-2">
                <input
                  value={overlayJournal}
                  onChange={(e) => setOverlayJournal(e.target.value)}
                  placeholder="Endorsing Overlay Journal / PCI"
                  className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
                />
                <input
                  value={overlayNote}
                  onChange={(e) => setOverlayNote(e.target.value)}
                  placeholder="Endorsement note"
                  className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const receipt = buildOverlayEndorsementReceipt(selectedRepo, overlayJournal, overlayNote);
                    triggerFileDownload(
                      receipt.ldnPayloadJson,
                      `coar-endorsement-${selectedRepo.id.slice(0, 8)}.jsonld`,
                      'application/ld+json'
                    );
                    if (isStaff) {
                      const nextTags = formatStmPeerReviewTags([], stmPreset);
                      const nextSdgs = selectedSdgMatches.map((m) => m.sdgCode);
                      const nextEndorsements = [
                        ...(selectedRepo.overlay_endorsements ?? []),
                        {
                          journal: receipt.journal,
                          summary: receipt.summary,
                          endorsedAt: receipt.endorsedAt,
                        },
                      ];
                      await onUpdateRepoStmEndorsement(selectedRepo.id, {
                        stmPeerReviewTags: nextTags,
                        unSdgTags: nextSdgs,
                        overlayEndorsements: nextEndorsements,
                      });
                    }
                    notify('COAR Notify Overlay Endorsement stamped & LDN receipt generated.');
                  }}
                  className="rounded-lg bg-emerald-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                >
                  Stamp STM + Overlay Endorsement
                </button>
                {(selectedRepo.overlay_endorsements ?? []).length > 0 && (
                  <span className="text-[10px] font-semibold text-emerald-900">
                    Endorsed by {(selectedRepo.overlay_endorsements ?? [])[0]?.journal}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right: UN SDG 1-17 Semantic Mapper + CC30k Citation-Context Sentiment & Intent */}
        <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-950">
              <Globe className="h-4 w-4 text-emerald-800" /> UN SDG (1–17) Repository Classification
            </span>
            <span className="font-mono text-[10px] text-emerald-900">
              {sdgSummary.length} Active Goals
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sdgSummary.slice(0, 6).map((s) => (
              <span
                key={s.sdgCode}
                className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-emerald-950"
              >
                {s.sdgCode}: {s.sdgTitle} ({s.outputCount})
              </span>
            ))}
          </div>
          {selectedSdgMatches.length > 0 && (
            <p className="text-[11px] text-emerald-900">
              <strong>Selected Artifact Matches:</strong>{' '}
              {selectedSdgMatches.map((m) => `${m.sdgCode} (${m.confidencePct}%)`).join(' · ')}
            </p>
          )}

          <div className="mt-2 border-t border-emerald-200 pt-2.5 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <MessageSquareQuote className="h-4 w-4 text-indigo-700" /> CC30k Citation-Context Intent &amp; Sentiment
            </span>
            <textarea
              rows={2}
              value={citationSnippet}
              onChange={(e) => setCitationSnippet(e.target.value)}
              aria-label="Citation snippet for intent classification"
              className="w-full rounded-lg border border-stone-300 bg-white p-2 text-[11px]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px]">
              <span>
                Intent: <strong className="text-indigo-900">{citationAnalysis.intent}</strong> · Sentiment:{' '}
                <strong>{citationAnalysis.sentiment}</strong>
              </span>
              <span className="font-mono text-[10px] font-bold text-emerald-800">
                Credit Weight {citationAnalysis.contributionWeight}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: PRISMA 2020 Living Systematic Review Screening Workbench */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-amber-950">
            <Filter className="h-4 w-4 text-amber-800" /> PRISMA 2020 Living Systematic Review Screening
          </span>
          <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
            <span className="rounded bg-white px-2 py-0.5 border border-amber-300">
              Identified: {prismaStats.identified}
            </span>
            <span className="rounded bg-white px-2 py-0.5 border border-amber-300">
              Screened: {prismaStats.screened}
            </span>
            <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-900 font-bold">
              Included: {prismaStats.included}
            </span>
            <span className="rounded bg-rose-100 px-2 py-0.5 text-rose-900">
              Excluded: {prismaStats.excluded}
            </span>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-4">
          <input
            value={prismaTopic}
            onChange={(e) => setPrismaTopic(e.target.value)}
            placeholder="Review protocol topic"
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px]"
          />
          <input
            value={prismaTitle}
            onChange={(e) => setPrismaTitle(e.target.value)}
            placeholder="Candidate study title"
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px]"
          />
          <input
            value={prismaKeywords}
            onChange={(e) => setPrismaKeywords(e.target.value)}
            placeholder="Inclusion keywords (comma-sep)"
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px]"
          />
          <button
            type="button"
            disabled={!currentMember || !prismaTitle.trim()}
            onClick={async () => {
              const suggestion = suggestPrismaInclusionDecision(
                `${prismaTitle} ${prismaAbstract}`,
                prismaKeywords.split(',')
              );
              await onCreatePrismaCandidate({
                topic: prismaTopic.trim() || 'Library Discovery Review',
                candidate_title: prismaTitle.trim(),
                source_db: 'OpenAlex',
                abstract_snippet:
                  prismaAbstract.trim() || 'Screened via Nalanda Academic Commons PRISMA queue.',
                stage: suggestion.recommendedStage,
                exclusion_reason:
                  suggestion.recommendedStage === 'Excluded' ? 'Low keyword relevance' : '',
              });
              setPrismaTitle('');
              setPrismaAbstract('');
              notify(`Added PRISMA study -> AI suggested stage: ${suggestion.recommendedStage}`);
            }}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" /> Screen Candidate
          </button>
        </div>

        {prismaRecords.length > 0 && (
          <div className="space-y-1.5">
            {prismaRecords.slice(0, 4).map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-stone-900">{rec.candidate_title}</p>
                  <p className="truncate text-[10px] text-stone-500">
                    {rec.topic} · Source: {rec.source_db} · Stage: <strong>{rec.stage}</strong>
                  </p>
                </div>
                {isStaff && (
                  <div className="flex gap-1">
                    {(['Included', 'Excluded'] as const).map((nextStage) => (
                      <button
                        key={nextStage}
                        type="button"
                        onClick={async () => {
                          await onUpdatePrismaStage(
                            rec.id,
                            nextStage,
                            nextStage === 'Excluded' ? 'Out of scope during full-text review' : ''
                          );
                          notify(`Updated PRISMA study stage to ${nextStage}.`);
                        }}
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                          rec.stage === nextStage
                            ? 'border-emerald-700 bg-emerald-800 text-white'
                            : 'border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        {nextStage}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
