import React, { useMemo, useState } from 'react';
import { BookOpen, MessageSquare, Sparkles, X } from 'lucide-react';
import type { EnrichedBook } from '../domain/catalogQuery.ts';
import {
  runConversationalCritiqueTurn,
  type ConversationalCritiqueState,
} from '../domain/phase8Governance.ts';

interface ConversationalAdvisorModalProps {
  isOpen: boolean;
  catalog: EnrichedBook[];
  onSelectBook: (item: EnrichedBook) => void;
  onLogTelemetry?: (input: {
    eventType: 'Retrieved' | 'Grounded' | 'Cited' | 'Engaged' | 'CrawlerBlocked';
    bookId?: string | null;
    queryTopic: string;
    verificationGrade?: string;
  }) => void;
  onClose: () => void;
}

const QUICK_CRITIQUES = [
  'Faster pace & engaging narrative',
  'Concise weekend read (< 320 pages)',
  'Indian heritage & classical traditions',
  'Technical / GATE & UPSC non-fiction',
  'Less technical, more storytelling',
] as const;

export const ConversationalAdvisorModal: React.FC<ConversationalAdvisorModalProps> = ({
  isOpen,
  catalog,
  onSelectBook,
  onLogTelemetry,
  onClose,
}) => {
  const [state, setState] = useState<ConversationalCritiqueState>({
    turnCount: 0,
    seedGenres: [],
    excludedGenres: [],
    freeTextCritique: '',
  });
  const [draftInput, setDraftInput] = useState('');
  const [history, setHistory] = useState<
    Array<{ turn: number; userCritique: string; applied: string[]; assistantPrompt: string }>
  >([]);

  const turnResult = useMemo(
    () => runConversationalCritiqueTurn(state, catalog),
    [state, catalog]
  );

  if (!isOpen) return null;

  const submitCritique = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const nextTurn = state.turnCount + 1;
    const nextState: ConversationalCritiqueState = {
      ...state,
      turnCount: nextTurn,
      freeTextCritique: `${state.freeTextCritique} ${clean}`.trim(),
    };
    const nextResult = runConversationalCritiqueTurn(nextState, catalog);
    setState(nextState);
    setHistory((prev) => [
      ...prev,
      {
        turn: nextTurn,
        userCritique: clean,
        applied: nextResult.critiquesApplied,
        assistantPrompt: nextResult.promptQuestion,
      },
    ]);
    setDraftInput('');
    if (onLogTelemetry && nextResult.recommendations[0]) {
      onLogTelemetry({
        eventType: 'Engaged',
        bookId: nextResult.recommendations[0].item.book.id,
        queryTopic: `Advisor critique: ${clean.slice(0, 80)}`,
        verificationGrade: 'FairDiverse',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Conversational Multi-Turn Book Advisor"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 bg-emerald-950 px-5 py-4 text-white">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="font-serif-display text-lg font-bold">
                Conversational Book Advisor (Multi-Turn Critiquing · FairDiverse)
              </h2>
              <p className="text-[11px] text-emerald-100/85">
                Steer pacing, length, Indian heritage weight, and genre fairness across turns.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Book Advisor"
            className="rounded-lg p-1.5 text-emerald-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <p className="flex items-center gap-1.5 font-bold text-emerald-950">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              Advisor Turn #{state.turnCount + 1}: {turnResult.promptQuestion}
            </p>
            {history.length > 0 && (
              <div className="mt-2 space-y-1 border-t border-emerald-200/70 pt-2">
                {history.slice(-3).map((h) => (
                  <p key={h.turn} className="text-[11px] text-stone-700">
                    <strong>Turn {h.turn}:</strong> &ldquo;{h.userCritique}&rdquo;
                    {h.applied.length > 0 && ` -> ${h.applied.join(', ')}`}
                  </p>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_CRITIQUES.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => submitCritique(chip)}
                className="rounded-full border border-stone-300 bg-stone-50 px-3 py-1 text-[11px] font-semibold text-stone-800 hover:border-emerald-700 hover:bg-emerald-50"
              >
                + {chip}
              </button>
            ))}
            {state.turnCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setState({ turnCount: 0, seedGenres: [], excludedGenres: [], freeTextCritique: '' });
                  setHistory([]);
                }}
                className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-800"
              >
                Reset Dialogue
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitCritique(draftInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={draftInput}
              onChange={(e) => setDraftInput(e.target.value)}
              placeholder="Refine with critique (e.g., 'faster pace, shorter weekend book, Indian heritage')..."
              className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2 text-xs text-stone-900"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Refine Picks
            </button>
          </form>

          <div className="space-y-2">
            <h3 className="font-bold text-stone-900">
              Fairness-Diversified Picks ({turnResult.recommendations.length})
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {turnResult.recommendations.map(({ item, score, rationale }) => (
                <button
                  key={item.book.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectBook(item);
                  }}
                  className="rounded-2xl border border-stone-200 bg-stone-50 p-3 text-left transition hover:border-emerald-700 hover:bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-bold text-stone-900">
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-emerald-800" />
                      {item.book.title}
                    </span>
                    <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                      {score}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-stone-600">
                    {item.book.authors.join(', ')} · {item.book.genres[0]}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-emerald-900">{rationale}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
