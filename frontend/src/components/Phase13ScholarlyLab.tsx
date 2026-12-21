import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  FileCode2,
  FileJson,
  Globe2,
  Scale,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  CollectionCommunity,
  Member,
  RepositoryItem,
} from '../schemas/index.ts';
import {
  NISO_RP8_2026_JAV_STAGES,
  buildDataCite46Xml,
  buildFairDigitalObjectRecord,
  buildFrictionlessDataPackageJson,
  buildGeoJsonSpatialPreview,
  buildJatsArticleVersionXml,
  buildLibStaticArchivalHtml,
  evaluateCourseExcerptCompliance,
  formatJavBadgeLabel,
  parsePlainCitationsToBibtex,
  type NisoJavStage,
} from '../domain/index.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';

interface Phase13ScholarlyLabProps {
  currentMember: Member | null;
  repositoryItems: RepositoryItem[];
  communities: CollectionCommunity[];
  onUpdateRepoJavMetadata?: (
    id: string,
    input: {
      javStage?: NisoJavStage;
      dataciteRrid?: string;
      dataciteCstr?: string;
      communitySlug?: string | null;
    }
  ) => Promise<void>;
  onJoinCommunity?: (slug: string) => Promise<void>;
}

export const Phase13ScholarlyLab: React.FC<Phase13ScholarlyLabProps> = ({
  currentMember,
  repositoryItems,
  communities,
  onUpdateRepoJavMetadata,
  onJoinCommunity,
}) => {
  const isStaff = currentMember?.role === 'librarian' || currentMember?.role === 'admin';
  const [selectedId, setSelectedId] = useState(repositoryItems[0]?.id ?? '');
  const selectedRepo =
    repositoryItems.find((r) => r.id === selectedId) ?? repositoryItems[0] ?? null;

  const [javStage, setJavStage] = useState<NisoJavStage>(selectedRepo?.jav_stage ?? 'EVoR');
  const [rridDraft, setRridDraft] = useState(selectedRepo?.datacite_rrid ?? 'SCR_025812');
  const [cstrDraft, setCstrDraft] = useState(
    selectedRepo?.datacite_cstr ?? 'CSTR:31253.11.nalanda.2026.01'
  );
  const [translationDoiDraft, setTranslationDoiDraft] = useState('');
  const [translatorDraft, setTranslatorDraft] = useState('');

  const [rawCitations, setRawCitations] = useState(
    'Sharma, A. (2025). "Cross-Script Retrieval with Vector Stores". Journal of Digital Libraries. 10.5281/zenodo.1492026\nKleppmann, M. (2017). "Designing Data-Intensive Applications". OReilly Press.'
  );
  const [geoInput, setGeoInput] = useState(
    '{"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"Polygon","coordinates":[[[77.1,28.5],[85.4,25.1],[88.3,22.5],[72.8,19.0],[77.1,28.5]]]}}]}'
  );
  const [claTotalPages, setClaTotalPages] = useState(320);
  const [claExcerptPages, setClaExcerptPages] = useState(28);
  const [claChapters, setClaChapters] = useState(1);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const bibtexResult = useMemo(
    () => parsePlainCitationsToBibtex(rawCitations),
    [rawCitations]
  );
  const geoPreview = useMemo(() => buildGeoJsonSpatialPreview(geoInput), [geoInput]);
  const claCheck = useMemo(
    () => evaluateCourseExcerptCompliance(claTotalPages, claExcerptPages, claChapters),
    [claTotalPages, claExcerptPages, claChapters]
  );

  return (
    <section
      aria-label="Phase 13 NISO JAV, DataCite 4.6, FDO, Lib-Static, Communities & CLA Compliance"
      className="mt-6 space-y-5 rounded-3xl border border-emerald-200/80 bg-white p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-3">
        <div>
          <h2 className="font-serif-display text-lg font-bold text-emerald-950">
            Scholarly Architecture Lab · NISO JAV 2026, DataCite 4.6, FDO, Lib-Static &amp; Communities
          </h2>
          <p className="text-xs text-stone-600">
            NISO RP-8-2026 Journal Article Versions · DataCite 4.6 (RRID / CSTR / Translation) · Frictionless datapackage.json &amp; FAIR Digital Objects · Code4Lib Lib-Static &amp; BibTeX Parser · InvenioRDM Communities · CLA Fair-Dealing Check
          </p>
        </div>
        {toast && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
          </span>
        )}
      </div>

      {/* Row 1: NISO JAV 2026 + DataCite 4.6 + Frictionless / FDO / Lib-Static */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <FileJson className="h-4 w-4 text-emerald-800" /> NISO RP-8-2026 JAV · DataCite 4.6 · FDO
            </span>
            <select
              aria-label="Repository artifact for Phase 13 exporters"
              value={selectedRepo?.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="max-w-56 rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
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
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2">
                <span className="font-semibold text-emerald-950">
                  {formatJavBadgeLabel(selectedRepo.jav_stage)}
                </span>
                <select
                  aria-label="NISO JAV Article Version Stage"
                  value={javStage}
                  onChange={(e) => setJavStage(e.target.value as NisoJavStage)}
                  className="ml-auto rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px]"
                >
                  {Object.values(NISO_RP8_2026_JAV_STAGES).map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} — {st.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-1.5 sm:grid-cols-2">
                <input
                  value={rridDraft}
                  onChange={(e) => setRridDraft(e.target.value)}
                  placeholder="DataCite 4.6 RRID (e.g. SCR_025812)"
                  className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px] font-mono"
                />
                <input
                  value={cstrDraft}
                  onChange={(e) => setCstrDraft(e.target.value)}
                  placeholder="DataCite 4.6 CSTR ID"
                  className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px] font-mono"
                />
                <input
                  value={translationDoiDraft}
                  onChange={(e) => setTranslationDoiDraft(e.target.value)}
                  placeholder="IsTranslationOf DOI (optional)"
                  className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
                />
                <input
                  value={translatorDraft}
                  onChange={(e) => setTranslatorDraft(e.target.value)}
                  placeholder="Translator Name (optional)"
                  className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(
                      buildDataCite46Xml(selectedRepo, {
                        rrid: rridDraft,
                        cstr: cstrDraft,
                        translationOfDoi: translationDoiDraft,
                        translatorName: translatorDraft,
                      }),
                      `datacite-4.6-${selectedRepo.id.slice(0, 8)}.xml`,
                      'application/xml'
                    );
                    notify('Exported DataCite Schema 4.6 XML.');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                >
                  <Download className="h-3 w-3" /> DataCite 4.6 XML
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(
                      buildJatsArticleVersionXml({ ...selectedRepo, jav_stage: javStage }),
                      `jats-jav-${selectedRepo.id.slice(0, 8)}.xml`,
                      'application/xml'
                    );
                    notify('Exported NISO RP-8-2026 JATS XML.');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
                >
                  <FileCode2 className="h-3 w-3" /> NISO JAV JATS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(
                      buildFrictionlessDataPackageJson(selectedRepo),
                      'datapackage.json',
                      'application/json'
                    );
                    notify('Exported Frictionless datapackage.json.');
                  }}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
                >
                  datapackage.json
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(
                      buildFairDigitalObjectRecord(selectedRepo),
                      `fdo-${selectedRepo.id.slice(0, 8)}.json`,
                      'application/json'
                    );
                    notify('Exported FAIR Digital Object (FDO) PID Kernel Record.');
                  }}
                  className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
                >
                  FDO Kernel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerFileDownload(
                      buildLibStaticArchivalHtml({
                        title: selectedRepo.title,
                        authors: selectedRepo.authors,
                        year: selectedRepo.publication_year,
                        identifier: selectedRepo.doi || selectedRepo.id,
                        summary: selectedRepo.abstract,
                        citationLine: `${selectedRepo.authors.join(', ')} (${selectedRepo.publication_year}). ${selectedRepo.title}.`,
                      }),
                      `${selectedRepo.id.slice(0, 8)}-libstatic.html`,
                      'text/html'
                    );
                    notify('Generated standalone Lib-Static archival HTML edition.');
                  }}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                >
                  Lib-Static HTML
                </button>
                {isStaff && onUpdateRepoJavMetadata && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onUpdateRepoJavMetadata(selectedRepo.id, {
                        javStage,
                        dataciteRrid: rridDraft,
                        dataciteCstr: cstrDraft,
                      });
                      notify(`Saved NISO JAV (${javStage}) & DataCite 4.6 identifiers.`);
                    }}
                    className="rounded-lg bg-indigo-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-800"
                  >
                    Save Metadata
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Code4Lib Issue 60: Plain Citation -> BibTeX Extractor + CLA Compliance Check */}
        <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <Sparkles className="h-4 w-4 text-indigo-700" /> Code4Lib-60 Citation-to-BibTeX Parser
            </span>
            <button
              type="button"
              onClick={() => {
                triggerFileDownload(bibtexResult.bibtex, 'extracted-citations.bib', 'text/plain');
                notify(`Downloaded ${bibtexResult.entriesCount} structured BibTeX entries.`);
              }}
              className="rounded-lg bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-stone-800"
            >
              Download .bib ({bibtexResult.entriesCount})
            </button>
          </div>
          <textarea
            rows={2}
            aria-label="Plain citations for BibTeX conversion"
            value={rawCitations}
            onChange={(e) => setRawCitations(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px]"
          />
          <pre className="max-h-24 overflow-auto rounded-lg border border-stone-200 bg-stone-900 p-2 text-[10px] text-emerald-300">
            {bibtexResult.bibtex}
          </pre>

          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 font-bold text-indigo-950">
                <Scale className="h-3.5 w-3.5" /> Course Reading List CLA / Fair-Dealing Auditor
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  claCheck.compliant ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'
                }`}
              >
                {claCheck.compliant ? 'Permitted' : 'License Required'} · {claCheck.extentPct}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <label className="block">
                <span className="text-[10px] text-stone-600">Total Pages</span>
                <input
                  type="number"
                  min={1}
                  value={claTotalPages}
                  onChange={(e) => setClaTotalPages(Number(e.target.value) || 1)}
                  className="mt-0.5 w-full rounded border border-stone-300 bg-white px-2 py-0.5"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-stone-600">Excerpt Pages</span>
                <input
                  type="number"
                  min={1}
                  value={claExcerptPages}
                  onChange={(e) => setClaExcerptPages(Number(e.target.value) || 1)}
                  className="mt-0.5 w-full rounded border border-stone-300 bg-white px-2 py-0.5"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-stone-600">Chapters</span>
                <input
                  type="number"
                  min={1}
                  value={claChapters}
                  onChange={(e) => setClaChapters(Number(e.target.value) || 1)}
                  className="mt-0.5 w-full rounded border border-stone-300 bg-white px-2 py-0.5"
                />
              </label>
            </div>
            <p className="text-[10px] text-indigo-900">{claCheck.determination}</p>
          </div>
        </div>
      </div>

      {/* Row 2: InvenioRDM v14 Themed Communities + GeoJSON Gazetteer Previewer */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <Users className="h-4 w-4 text-emerald-800" /> InvenioRDM v14 Themed Research Communities
            </span>
            <span className="text-[11px] text-stone-500">{communities.length} active theme(s)</span>
          </div>
          <div className="space-y-2">
            {communities.map((comm) => (
              <div
                key={comm.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-stone-900">{comm.name}</p>
                  <p className="text-[11px] text-stone-600">{comm.description}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-emerald-800">
                    slug: {comm.slug} · query: &ldquo;{comm.curation_query}&rdquo; · {comm.member_count} members
                  </p>
                </div>
                {onJoinCommunity && currentMember && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onJoinCommunity(comm.slug);
                      notify(`Joined ${comm.name}!`);
                    }}
                    className="shrink-0 rounded-lg bg-emerald-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                  >
                    Join Community
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-stone-50/70 p-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <Globe2 className="h-4 w-4 text-sky-800" /> GeoJSON Spatial Gazetteer Previewer
            </span>
            <span className="rounded bg-sky-100 px-2 py-0.5 font-mono text-[10px] text-sky-900">
              {geoPreview.valid ? geoPreview.bboxLabel : 'Invalid'}
            </span>
          </div>
          <textarea
            rows={2}
            aria-label="GeoJSON dataset footprint"
            value={geoInput}
            onChange={(e) => setGeoInput(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-mono text-[10px]"
          />
          {geoPreview.valid && (
            <div className="flex items-center gap-4 rounded-xl border border-stone-200 bg-white p-2.5">
              <svg viewBox="0 0 200 100" className="h-20 w-40 shrink-0 rounded bg-sky-50 border border-sky-200">
                <polyline
                  fill="rgba(14, 116, 144, 0.2)"
                  stroke="#0369a1"
                  strokeWidth="2"
                  points={geoPreview.normalizedPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                />
                {geoPreview.normalizedPoints.map((p, idx) => (
                  <circle key={idx} cx={p.x} cy={p.y} r="3" fill="#0f766e" />
                ))}
              </svg>
              <div className="space-y-1 text-[11px] text-stone-700">
                <p>
                  <Compass className="mr-1 inline h-3.5 w-3.5 text-sky-700" />
                  <strong>Centroid:</strong> {geoPreview.centroid?.[0]}° E, {geoPreview.centroid?.[1]}° N
                </p>
                <p>
                  <strong>Features Parsed:</strong> {geoPreview.featureCount} · Ready for InvenioRDM map deposit
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
