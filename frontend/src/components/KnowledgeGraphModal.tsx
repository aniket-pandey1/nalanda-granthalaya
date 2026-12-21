import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, GitBranch, MessageSquareText, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { EnrichedBook } from '../domain/catalogQuery.ts';
import {
  answerQuestionFromCollectionGraph,
  buildBookNeighborhood,
  formatRelationLabel,
} from '../domain/knowledgeGraph.ts';
import {
  buildExplainableRecommendations,
  buildMetadataFusedQueryText,
  decomposeAndAnswerRag,
} from '../domain/scholarlyIR.ts';
import {
  buildColdStartGraphPicks,
  redactSensitiveQueryPii,
} from '../domain/phase7Discovery.ts';
import {
  verifyCitationClaimAgainstCatalog,
  verifyRagGroundedCitations,
} from '../domain/phase8Governance.ts';
import { routeAgenticHybridRagQuery } from '../domain/phase9Governance.ts';
import {
  decomposeRagQueryAndSelectContext,
  type RagContextStrategy,
} from '../domain/phase10Governance.ts';
import { runCitationGraphHybridRag } from '../domain/phase11DiscoveryAiDomain.ts';
import {
  auditGroupQueryFairness,
  auditRagFormBiasAndAlignment,
  exportKnowledgeGraphToObsidianCanvas,
  runWarcGptArchiveRag,
} from '../domain/index.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import type { AuthorityTerm, BookRelation, Loan, WebArchiveQaEntry } from '../schemas/index.ts';

interface KnowledgeGraphModalProps {
  initialBook?: EnrichedBook | null;
  catalog: EnrichedBook[];
  loans?: Loan[];
  relations: BookRelation[];
  authorityTerms: AuthorityTerm[];
  webArchiveQa?: WebArchiveQaEntry[];
  onSelectBook: (item: EnrichedBook) => void;
  onClose: () => void;
}

export const KnowledgeGraphModal: React.FC<KnowledgeGraphModalProps> = ({
  initialBook = null,
  catalog,
  loans = [],
  relations,
  authorityTerms,
  webArchiveQa = [],
  onSelectBook,
  onClose,
}) => {
  const [selectedBookId, setSelectedBookId] = useState<string>(
    initialBook?.book.id ?? catalog[0]?.book.id ?? ''
  );
  const [question, setQuestion] = useState<string>(
    initialBook
      ? `What relates to ${initialBook.book.title}?`
      : 'Which books help with UPSC or GATE CS distributed systems?'
  );
  const [submittedQuery, setSubmittedQuery] = useState<string>('');
  const [showMetadataPrefix, setShowMetadataPrefix] = useState<boolean>(false);
  const [contextStrategy, setContextStrategy] = useState<RagContextStrategy>('balanced');
  const [selectedAuthorityId, setSelectedAuthorityId] = useState<string>('');

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const neighborhood = useMemo(
    () =>
      selectedBookId
        ? buildBookNeighborhood(selectedBookId, catalog, relations, authorityTerms)
        : null,
    [selectedBookId, catalog, relations, authorityTerms]
  );

  const privacyShield = useMemo(
    () => (submittedQuery.trim() ? redactSensitiveQueryPii(submittedQuery) : null),
    [submittedQuery]
  );

  const ragMcpPlan = useMemo(
    () => (submittedQuery.trim() ? routeAgenticHybridRagQuery(submittedQuery) : null),
    [submittedQuery]
  );

  const ragResult = useMemo(() => {
    const cleanQuery = privacyShield?.redactedQuery.trim() ?? '';
    return cleanQuery
      ? answerQuestionFromCollectionGraph(cleanQuery, catalog, relations, authorityTerms)
      : null;
  }, [privacyShield, catalog, relations, authorityTerms]);

  const decomposedRag = useMemo(() => {
    const cleanQuery = privacyShield?.redactedQuery.trim() ?? '';
    return cleanQuery
      ? decomposeAndAnswerRag(cleanQuery, catalog, relations, authorityTerms)
      : null;
  }, [privacyShield, catalog, relations, authorityTerms]);

  const coldStartPicks = useMemo(
    () => buildColdStartGraphPicks(catalog, loans, relations, 3),
    [catalog, loans, relations]
  );

  const activeBookEntry = useMemo(
    () => catalog.find((c) => c.book.id === selectedBookId) ?? initialBook ?? null,
    [catalog, selectedBookId, initialBook]
  );

  const explainableRecs = useMemo(
    () => (activeBookEntry ? buildExplainableRecommendations(activeBookEntry, catalog, relations, 4) : []),
    [activeBookEntry, catalog, relations]
  );

  const radialLayout = useMemo(() => {
    if (!neighborhood) return [];
    const neighbors = neighborhood.nodes.filter((n) => n.id !== neighborhood.center.id).slice(0, 12);
    const total = Math.max(1, neighbors.length);
    return neighbors.map((node, i) => {
      const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
      return {
        node,
        x: 240 + Math.cos(angle) * 155,
        y: 165 + Math.sin(angle) * 115,
      };
    });
  }, [neighborhood]);

  const kindColor = (kind: string) => {
    switch (kind) {
      case 'book':
        return { fill: '#ecfdf5', stroke: '#065f46', text: '#064e3b' };
      case 'author':
        return { fill: '#fef3c7', stroke: '#92400e', text: '#78350f' };
      case 'authority':
        return { fill: '#f3e8ff', stroke: '#6b21a8', text: '#581c87' };
      case 'exam':
        return { fill: '#e0f2fe', stroke: '#075985', text: '#0c4a6e' };
      default:
        return { fill: '#f5f5f4', stroke: '#57534e', text: '#292524' };
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Catalog Knowledge Graph & Grounded Q&A"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50 px-5 py-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
              <GitBranch className="h-3.5 w-3.5" /> Catalog Knowledge Graph &amp; Grounded Q&amp;A
            </p>
            <h2 className="text-lg font-bold text-stone-900">
              Explore Editions, Authority Aliases &amp; Subject Connections
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close knowledge graph"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Interactive SVG Graph Explorer */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-stone-700">
                Center Title:
                <select
                  value={selectedBookId}
                  onChange={(e) => setSelectedBookId(e.target.value)}
                  className="ml-2 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-900"
                >
                  {catalog
                    .filter((e) => !e.book.is_archived)
                    .map((item) => (
                      <option key={item.book.id} value={item.book.id}>
                        {item.book.title} ({item.book.format})
                      </option>
                    ))}
                </select>
              </label>
              <span className="text-[11px] text-stone-500">
                {neighborhood ? `${neighborhood.nodes.length} nodes · ${neighborhood.edges.length} edges` : ''}
              </span>
            </div>

            {neighborhood && (
              <div className="overflow-hidden rounded-xl border border-stone-200 bg-[#faf8f5] p-2">
                <svg viewBox="0 0 480 330" className="w-full" role="img" aria-label={`Knowledge graph for ${neighborhood.center.label}`}>
                  {radialLayout.map(({ node, x, y }) => (
                    <line
                      key={`edge-${node.id}`}
                      x1={240}
                      y1={165}
                      x2={x}
                      y2={y}
                      stroke="#a8a29e"
                      strokeWidth={1.4}
                      strokeDasharray={node.kind === 'authority' ? '4 3' : undefined}
                    />
                  ))}
                  {radialLayout.map(({ node, x, y }) => {
                    const colors = kindColor(node.kind);
                    const shortLabel = node.label.length > 20 ? `${node.label.slice(0, 18)}…` : node.label;
                    return (
                      <g
                        key={node.id}
                        transform={`translate(${x},${y})`}
                        onClick={() => {
                          if (node.book) setSelectedBookId(node.book.book.id);
                        }}
                        className={node.book ? 'cursor-pointer' : ''}
                      >
                        <rect
                          x={-58}
                          y={-18}
                          width={116}
                          height={36}
                          rx={9}
                          fill={colors.fill}
                          stroke={colors.stroke}
                          strokeWidth={1.5}
                        />
                        <text
                          textAnchor="middle"
                          y={-3}
                          fontSize={8}
                          fontWeight="700"
                          fill={colors.stroke}
                        >
                          {node.kind.toUpperCase()}
                        </text>
                        <text textAnchor="middle" y={9} fontSize={9.5} fontWeight="600" fill={colors.text}>
                          {shortLabel}
                        </text>
                      </g>
                    );
                  })}
                  <g transform="translate(240,165)">
                    <rect
                      x={-72}
                      y={-26}
                      width={144}
                      height={52}
                      rx={12}
                      fill="#064e3b"
                      stroke="#f59e0b"
                      strokeWidth={2}
                    />
                    <text textAnchor="middle" y={-6} fontSize={8.5} fontWeight="700" fill="#fde68a">
                      SELECTED WORK
                    </text>
                    <text textAnchor="middle" y={10} fontSize={10.5} fontWeight="700" fill="#ffffff">
                      {neighborhood.center.label.length > 22
                        ? `${neighborhood.center.label.slice(0, 20)}…`
                        : neighborhood.center.label}
                    </text>
                  </g>
                </svg>
              </div>
            )}

            {neighborhood && neighborhood.edges.length > 0 && (
              <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-stone-200 bg-white p-3 text-xs">
                {neighborhood.edges.slice(0, 8).map((edge, idx) => {
                  const targetNode = neighborhood.nodes.find((n) => n.id === edge.to);
                  const srcNode = neighborhood.nodes.find((n) => n.id === edge.from);
                  return (
                    <div key={`${edge.from}-${edge.to}-${idx}`} className="flex items-center justify-between gap-2 border-b border-stone-100 pb-1 last:border-b-0">
                      <span>
                        <strong className="text-stone-800">{srcNode?.label}</strong>{' '}
                        <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                          {formatRelationLabel(edge.relation)}
                        </span>{' '}
                        <strong className="text-stone-800">{targetNode?.label}</strong>
                      </span>
                      <span className="shrink-0 text-[11px] text-stone-500">{edge.note}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {explainableRecs.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-emerald-950">
                    XGPRec Explainable Graph Recommendations
                  </p>
                  {activeBookEntry && (
                    <button
                      type="button"
                      onClick={() => setShowMetadataPrefix((v) => !v)}
                      className="text-[11px] font-semibold text-emerald-800 underline"
                    >
                      {showMetadataPrefix ? 'Hide Prefix Prompt' : 'Show arXiv:2601 Metadata Prefix'}
                    </button>
                  )}
                </div>
                {showMetadataPrefix && activeBookEntry && (
                  <pre className="overflow-x-auto rounded-lg border border-emerald-200 bg-white p-2 font-mono text-[10px] text-stone-700">
                    {buildMetadataFusedQueryText(activeBookEntry.book)}
                  </pre>
                )}
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {explainableRecs.map((rec) => (
                    <button
                      key={rec.item.book.id}
                      type="button"
                      onClick={() => setSelectedBookId(rec.item.book.id)}
                      className="rounded-lg border border-emerald-200 bg-white p-2 text-left hover:border-emerald-700"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-semibold text-stone-900">{rec.item.book.title}</span>
                        <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                          {rec.score}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-stone-600">
                        Why: {rec.pathRationale.join(' · ')}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Phase 10: VuFind 10 Controlled Authority Cross-Navigation Browser */}
            {authorityTerms.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-xs">
                <p className="font-bold text-amber-950">
                  Authority Cross-Navigation (LCNAF / VIAF / Wikidata · {authorityTerms.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {authorityTerms.slice(0, 6).map((term) => (
                    <button
                      key={term.id}
                      type="button"
                      onClick={() =>
                        setSelectedAuthorityId((prev) => (prev === term.id ? '' : term.id))
                      }
                      className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
                        selectedAuthorityId === term.id
                          ? 'border-amber-700 bg-amber-800 text-white'
                          : 'border-amber-300 bg-white text-amber-950 hover:bg-amber-50'
                      }`}
                    >
                      {term.authorized_term} ({term.term_type})
                    </button>
                  ))}
                </div>
                {(() => {
                  const chosen = authorityTerms.find((t) => t.id === selectedAuthorityId);
                  if (!chosen) return null;
                  return (
                    <div className="rounded-lg border border-amber-200 bg-white p-2 text-[10px] text-stone-700 space-y-0.5">
                      <p>
                        <strong>Use For (Variant):</strong> {chosen.variant_term} →{' '}
                        <strong>{chosen.authorized_term}</strong>
                      </p>
                      {(chosen.see_also ?? []).length > 0 && (
                        <p>
                          <strong>See Also:</strong> {chosen.see_also.join(' · ')}
                        </p>
                      )}
                      {chosen.wikidata_id && (
                        <p className="font-mono text-indigo-800">Wikidata: {chosen.wikidata_id}</p>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Grounded KG-RAG "Ask the Collection" */}
          <div className="flex flex-col justify-between space-y-3 rounded-xl border border-purple-200 bg-purple-50/40 p-4 lg:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-purple-900">
                <MessageSquareText className="h-4 w-4" /> Ask the Collection (KG-Grounded)
              </div>
              <p className="text-xs text-stone-600">
                Answers strictly using verified holdings, controlled aliases (e.g. Kautilya/Chanakya), exam tracks, and graph citations.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSubmittedQuery(question);
                }}
                className="space-y-2"
              >
                <textarea
                  rows={2}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask about topics, exam prep (UPSC/GATE), or author connections..."
                  className="w-full rounded-lg border border-purple-200 bg-white p-2.5 text-xs text-stone-900"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Kautilya governance ethics',
                    'GATE CS distributed algorithms',
                    'UPSC Indian history partition',
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setQuestion(q);
                        setSubmittedQuery(q);
                      }}
                      className="rounded-full border border-purple-200 bg-white px-2.5 py-0.5 text-[11px] text-purple-900 hover:bg-purple-100"
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-purple-800 px-3 py-2 text-xs font-semibold text-white hover:bg-purple-700"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Query Collection Graph
                </button>
              </form>

              {ragResult && (
                <div className="space-y-2.5 rounded-xl border border-purple-200 bg-white p-3 text-xs">
                  {privacyShield && (
                    <div className="flex flex-wrap items-center justify-between gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-950">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                        ARoG / Ask Safely Privacy Shield: {privacyShield.redactionsCount === 0 ? '0 PII detected' : `${privacyShield.redactionsCount} PII token(s) scrubbed`}
                      </span>
                      {privacyShield.redactionsCount > 0 && (
                        <span className="font-mono text-[10px] text-emerald-800">
                          [{privacyShield.redactedKinds.join(', ')}]
                        </span>
                      )}
                    </div>
                  )}
                  {ragMcpPlan && (
                    <div className="space-y-1 rounded-lg border border-indigo-200 bg-indigo-50/70 p-2 text-[11px] text-indigo-950">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                        <span>Agentic Hybrid RAG · {ragMcpPlan.strategy}</span>
                        <span className="rounded-full bg-indigo-900 px-2 py-0.5 text-[10px] text-white">
                          RAG-MCP Prompt Reduction: -{ragMcpPlan.estimatedTokenReductionPct}%
                        </span>
                      </div>
                      <p className="text-[10px] text-indigo-800">
                        Active Tools ({ragMcpPlan.selectedMcpTools.length}/{ragMcpPlan.totalCatalogTools}):{' '}
                        <code className="font-mono">{ragMcpPlan.selectedMcpTools.join(', ')}</code> — {ragMcpPlan.reasoning}
                      </p>
                    </div>
                  )}
                  {/* Phase 10: Metadata-Aware RAG Context Packing & Query Decomposer (arXiv 2026 / JCDL 2026) */}
                  {(() => {
                    const matchedBooks = ragResult.citations
                      .map((c) => catalog.find((it) => it.book.id === c.bookId)?.book)
                      .filter((b): b is NonNullable<typeof b> => Boolean(b));
                    const plan = decomposeRagQueryAndSelectContext(
                      submittedQuery,
                      contextStrategy,
                      matchedBooks
                    );
                    return (
                      <div className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 text-[10px] text-emerald-950">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-bold">
                            Metadata Context Strategy (arXiv 2026) · SNR {plan.signalToNoisePct}%
                          </span>
                          <div className="flex gap-1">
                            {(['compact', 'balanced', 'full_metadata'] as RagContextStrategy[]).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setContextStrategy(s)}
                                className={`rounded px-1.5 py-0.5 font-semibold capitalize ${
                                  contextStrategy === s
                                    ? 'bg-emerald-900 text-white'
                                    : 'border border-emerald-300 bg-white text-emerald-900'
                                }`}
                              >
                                {s.replace('_', ' ')}
                              </button>
                            ))}
                          </div>
                        </div>
                        <p>
                          <strong>Sub-Queries ({plan.subQueries.length}):</strong> {plan.subQueries.join(' | ')}
                        </p>
                        <p className="text-stone-700">
                          <strong>Kept:</strong> {plan.includedFields.join(', ')}
                          {plan.prunedFields.length > 0 ? ` · Pruned Noise: ${plan.prunedFields.join(', ')}` : ''}
                        </p>
                      </div>
                    );
                  })()}
                  {decomposedRag && (
                    <div className="space-y-1 rounded-lg border border-purple-100 bg-purple-50/50 p-2">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-purple-900">
                        Decomposed Multi-Hop RAG Trace (arXiv:2606.29645)
                      </p>
                      {decomposedRag.steps.map((st) => (
                        <p key={st.stepNumber} className="text-[11px] text-stone-700">
                          <strong>{st.stepNumber}. {st.label}:</strong> {st.detail}
                        </p>
                      ))}
                    </div>
                  )}
                  <p className="leading-relaxed text-stone-800">
                    {decomposedRag?.answerSummary || ragResult.answer}
                  </p>
                  {ragResult.citations.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {(() => {
                        const guard = verifyRagGroundedCitations(
                          ragResult.citations.map((c) => c.bookId),
                          catalog
                        );
                        return (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-stone-700">Verified Source Citations:</p>
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                              CiteGuard Grounded: {guard.faithfulnessScore}% ({guard.validIds.length}/{ragResult.citations.length})
                            </span>
                          </div>
                        );
                      })()}
                      {ragResult.citations.map((cit) => {
                        const found = catalog.find((c) => c.book.id === cit.bookId);
                        const claimCheck = verifyCitationClaimAgainstCatalog(
                          {
                            title: cit.title,
                            author: cit.authors[0],
                            isbn: found?.book.isbn_13,
                          },
                          catalog
                        );
                        return (
                          <button
                            key={cit.bookId}
                            type="button"
                            onClick={() => {
                              if (found) {
                                onClose();
                                onSelectBook(found);
                              }
                            }}
                            className="flex w-full items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-left hover:border-emerald-700"
                          >
                            <span className="min-w-0 truncate">
                              <strong className="text-stone-900">{cit.title}</strong> ·{' '}
                              <span className="text-stone-500">{cit.callNumber}</span>
                            </span>
                            <span className="ml-2 flex shrink-0 items-center gap-1.5">
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                                CiteCheck: {claimCheck.status}
                              </span>
                              <BookOpen className="h-3.5 w-3.5 text-emerald-800" />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {(() => {
                    const cgrag = runCitationGraphHybridRag(
                      submittedQuery,
                      catalog.map((c) => c.book),
                      relations,
                      []
                    );
                    if (cgrag.seedBookTitles.length === 0 && cgrag.coCitedNeighbors.length === 0) return null;
                    return (
                      <div className="mt-2 rounded-lg border border-violet-200 bg-violet-50/70 p-2 text-[10px] text-violet-950 space-y-1">
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span>CG-RAG Citation-Graph Multi-Hop Traversal (SIGIR 2025)</span>
                          <span className="rounded-full bg-violet-900 px-2 py-0.5 text-[9px] text-white">
                            {cgrag.seedBookTitles.length} Seeds · {cgrag.coCitedNeighbors.length} Co-Cited Neighbors
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {cgrag.seedBookTitles.map((title) => (
                            <span
                              key={`seed-${title}`}
                              className="rounded border border-violet-200 bg-white px-2 py-0.5 font-medium"
                            >
                              Seed: {title}
                            </span>
                          ))}
                          {cgrag.coCitedNeighbors.map((title) => (
                            <span
                              key={`nbr-${title}`}
                              className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-950"
                            >
                              Co-Cited Neighbor: {title}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {coldStartPicks.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-xs">
                  <p className="font-bold text-amber-950">
                    ColdRAG Zero-History Inference (arXiv:2505)
                  </p>
                  {coldStartPicks.map((pick) => (
                    <button
                      key={pick.item.book.id}
                      type="button"
                      onClick={() => setSelectedBookId(pick.item.book.id)}
                      className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-left hover:border-amber-600"
                    >
                      <p className="truncate font-semibold text-stone-900">{pick.item.book.title}</p>
                      <p className="text-[10px] text-amber-900">{pick.coldStartReason}</p>
                    </button>
                  ))}
                </div>
              )}

              {/* Phase 12 & 13: Obsidian .canvas, WARC-GPT, SIGIR Group Fairness & ECIR Form Bias Auditor */}
              {(() => {
                const fairness = auditGroupQueryFairness(catalog.map((c) => c.book));
                const warcRag = runWarcGptArchiveRag(submittedQuery || question, webArchiveQa);
                const formBias = auditRagFormBiasAndAlignment(
                  submittedQuery || question,
                  catalog.slice(0, 6).map((c) => c.book)
                );
                const relatedItems = catalog.filter(
                  (c) =>
                    c.book.id !== selectedBookId &&
                    (neighborhood?.nodes.some((n) => n.book?.book.id === c.book.id) ?? false)
                );
                return (
                  <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-indigo-950">
                        WARC-GPT · Group Fairness · JSON Canvas 1.0
                      </span>
                      {neighborhood?.center.book && (
                        <button
                          type="button"
                          onClick={() => {
                            const canvasJson = exportKnowledgeGraphToObsidianCanvas(
                              neighborhood.center.book!.book,
                              relatedItems,
                              relations,
                              authorityTerms
                            );
                            triggerFileDownload(
                              `nalanda-graph-${neighborhood.center.book!.book.id.slice(0, 8)}.canvas`,
                              canvasJson,
                              'application/json'
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-800"
                        >
                          <Download className="h-3 w-3" /> Export Obsidian .canvas
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-indigo-900">{warcRag.answerSummary}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[10px]">
                      <span className="font-semibold text-stone-800">
                        SIGIR Group Query Fairness Parity: <strong>{fairness.overallParityScorePct}%</strong>
                      </span>
                      <span className="text-stone-600">{fairness.auditNote}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-1.5 text-[10px] text-sky-950">
                      <span>
                        <strong>ECIR Form Bias &amp; Model Alignment:</strong> {formBias.formBiasRisk} Risk · Strategy: <code>{formBias.alignmentStyle}</code>
                      </span>
                      <span className="text-sky-800">{formBias.rationale}</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
