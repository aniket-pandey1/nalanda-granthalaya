import { useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  History,
  Settings,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type { LibraryKPIs } from '../domain/catalogQuery.ts';
import {
  buildKAnonymousCohorts,
  computeCrewWeedingCandidates,
  computeTurnoverDemandForecast,
} from '../domain/collectionAnalytics.ts';
import {
  evaluateGreenLibraryMetrics,
  evaluatePortfolioAccessibilityCompliance,
} from '../domain/phase9Governance.ts';
import {
  buildPrivacyFirstAnalyticsSummary,
  calculateInstitutionalSroi,
} from '../domain/index.ts';
import {
  LibrarySettingsSchema,
  type LibrarySettings,
  type Member,
} from '../schemas/index.ts';
import {
  exportCatalogToCsv,
  getSampleCatalogCsv,
  parseBulkCatalogFile,
  triggerFileDownload,
  type BulkBookImportItem,
  type ParsedImportRow,
} from '../services/bulkTransfer.ts';
import { StatusBadge } from '../components/StatusBadge.tsx';

interface AnalyticsDashboardPageProps {
  snapshot: LibrarySnapshot;
  kpis: LibraryKPIs | null;
  currentMember: Member | null;
  onBulkImportBooks: (entries: BulkBookImportItem[]) => Promise<number>;
  onUpdateSettings: (next: Partial<LibrarySettings>) => Promise<void>;
  onOpenAdminLogin?: () => void;
}

export function AnalyticsDashboardPage({
  snapshot,
  kpis,
  currentMember,
  onBulkImportBooks,
  onUpdateSettings,
  onOpenAdminLogin,
}: AnalyticsDashboardPageProps) {
  const [subTab, setSubTab] = useState<'kpis' | 'audit' | 'bulk' | 'settings'>('kpis');

  // Audit filter states
  const [entityFilter, setEntityFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [expandedAuditId, setExpandedAuditId] = useState<number | null>(null);

  // Bulk import states
  const [importRows, setImportRows] = useState<ParsedImportRow[] | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  // Settings form states
  const [settingsForm, setSettingsForm] = useState<LibrarySettings>(
    snapshot.library_settings
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setSettingsForm(snapshot.library_settings);
  }, [snapshot.library_settings]);

  if (
    !currentMember ||
    (currentMember.role !== 'librarian' && currentMember.role !== 'admin')
  ) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-700" aria-hidden="true" />
        <h1 className="mt-3 font-serif-display text-2xl font-bold text-stone-900">
          Staff Access Required
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Operational KPIs, audit logs, bulk imports, and library policy settings require Librarian or Admin privileges.
        </p>
        {onOpenAdminLogin && (
          <button
            type="button"
            onClick={onOpenAdminLogin}
            className="mt-5 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800"
          >
            Go to Admin Login
          </button>
        )}
      </div>
    );
  }

  const isAdmin = currentMember.role === 'admin';
  const filteredAudits = snapshot.audit_logs.filter((entry) => {
    if (entityFilter !== 'all' && entry.entity_type !== entityFilter) return false;
    if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
    if (auditSearch.trim()) {
      const q = auditSearch.trim().toLowerCase();
      return (
        entry.entity_id.toLowerCase().includes(q) ||
        entry.entity_type.toLowerCase().includes(q) ||
        JSON.stringify(entry.payload).toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBanner(null);
    try {
      const parsed = await parseBulkCatalogFile(file);
      setImportRows(parsed);
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse file.',
      });
    }
  };

  const handleCommitImport = async () => {
    if (!importRows) return;
    const validItems: BulkBookImportItem[] = importRows
      .filter((r) => r.valid && r.book)
      .map((r) => ({
        book: r.book!,
        initialCopies: r.initialCopies ?? 0,
        shelfLocation: r.shelfLocation ?? 'Floor 1 · General · A1',
      }));
    if (validItems.length === 0) return;

    setImportBusy(true);
    setBanner(null);
    try {
      const count = await onBulkImportBooks(validItems);
      const copyTotal = validItems.reduce((sum, i) => sum + (i.initialCopies ?? 0), 0);
      setBanner({
        tone: 'ok',
        text: `Successfully imported ${count} validated book record(s)${copyTotal > 0 ? ` and generated ${copyTotal} copy record(s)` : ''} in PostgreSQL.`,
      });
      setImportRows(null);
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Bulk import failed.',
      });
    } finally {
      setImportBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const parsed = LibrarySettingsSchema.safeParse(settingsForm);
    if (!parsed.success) {
      setBanner({
        tone: 'err',
        text: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' · '),
      });
      return;
    }
    setSavingSettings(true);
    try {
      await onUpdateSettings(parsed.data);
      setBanner({ tone: 'ok', text: 'Library policy settings saved.' });
    } catch (err) {
      setBanner({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to update settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const maxGenreCount = Math.max(
    1,
    ...(kpis?.top_genres.map((g) => g.count) ?? [1])
  );
  const maxMonthVal = Math.max(
    1,
    ...(kpis?.monthly_circulation.flatMap((m) => [m.checkouts, m.returns]) ?? [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
        <div>
          <h1 className="font-serif-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
            Analytics, Audit &amp; System Policies
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            SQL-aggregated KPIs, tamper-evident PostgreSQL audit trail, bulk import/export, and 384-dim semantic AI search policies.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-stone-200/80 bg-stone-100/90 p-1">
          {(
            [
              ['kpis', 'Operational KPIs', BarChart3],
              ['audit', 'Audit Trail', History],
              ['bulk', 'Bulk Import / Export', FileSpreadsheet],
              ['settings', 'Library Policies', Settings],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                subTab === id
                  ? 'bg-emerald-900 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-white/80 hover:text-stone-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border p-3.5 text-sm font-medium ${
            banner.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {banner.text}
        </div>
      )}

      {subTab === 'kpis' && kpis && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-emerald-700 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-stone-500">Active Titles / Copies</p>
              <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">
                {kpis.active_titles}{' '}
                <span className="font-sans text-sm font-normal text-stone-500">/ {kpis.total_copies}</span>
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-amber-500 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-stone-500">Active Loans &amp; Overdue %</p>
              <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">
                {kpis.active_loans}{' '}
                <span className="font-sans text-sm font-normal text-rose-700">
                  ({kpis.overdue_rate_percent}% overdue)
                </span>
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-rose-500 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-stone-500">Unpaid / Collected Fines</p>
              <p className="mt-1.5 font-serif-display text-xl font-bold tabular-nums text-stone-900">
                {snapshot.library_settings.currency} {kpis.unpaid_fine_balance.toFixed(2)}{' '}
                <span className="font-sans text-xs font-normal text-emerald-800">
                  ({kpis.collected_fine_total.toFixed(2)} paid)
                </span>
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200/90 border-t-4 border-t-sky-600 bg-white p-4 shadow-2xs">
              <p className="text-xs font-medium text-stone-500">Active Members / Holds</p>
              <p className="mt-1.5 font-serif-display text-2xl font-bold tabular-nums text-stone-900">
                {kpis.active_members}{' '}
                <span className="font-sans text-sm font-normal text-amber-800">
                  ({kpis.pending_holds} holds)
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Monthly Circulation SVG Chart */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-stone-900">
                  Monthly Circulation Trends
                </h2>
                <div className="flex items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-800" />
                    Checkouts
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-600" />
                    Returns
                  </span>
                </div>
              </div>
              {kpis.monthly_circulation.length === 0 ? (
                <p className="mt-4 text-xs text-stone-500">No circulation records yet.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <svg
                    viewBox="0 0 420 180"
                    className="h-44 w-full"
                    role="img"
                    aria-label="Monthly checkouts and returns bar chart"
                  >
                    {kpis.monthly_circulation.map((m, idx) => {
                      const groupX = 24 + idx * 65;
                      const coH = (m.checkouts / maxMonthVal) * 115;
                      const retH = (m.returns / maxMonthVal) * 115;
                      return (
                        <g key={m.month}>
                          <rect
                            x={groupX}
                            y={135 - coH}
                            width={20}
                            height={Math.max(2, coH)}
                            rx={3}
                            fill="#065f46"
                          />
                          <rect
                            x={groupX + 24}
                            y={135 - retH}
                            width={20}
                            height={Math.max(2, retH)}
                            rx={3}
                            fill="#d97706"
                          />
                          <text
                            x={groupX + 10}
                            y={128 - coH}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#1c1917"
                          >
                            {m.checkouts}
                          </text>
                          <text
                            x={groupX + 34}
                            y={128 - retH}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#1c1917"
                          >
                            {m.returns}
                          </text>
                          <text
                            x={groupX + 22}
                            y={158}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#57534e"
                          >
                            {m.month}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}
            </section>

            {/* Top Borrowed Genres */}
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-stone-900">
                Top Borrowed Genres
              </h2>
              <div className="mt-4 space-y-3">
                {kpis.top_genres.map((g) => (
                  <div key={g.genre}>
                    <div className="flex justify-between text-xs font-medium text-stone-800">
                      <span>{g.genre}</span>
                      <span className="font-mono">
                        {g.count} {g.count === 1 ? 'loan' : 'loans'}
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-emerald-800"
                        style={{ width: `${(g.count / maxGenreCount) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Copy Status & Top Titles */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-stone-900">
                Inventory Status Distribution ({kpis.total_copies} copies)
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-xl bg-emerald-50 p-3">
                  <p className="text-emerald-900">Available</p>
                  <p className="mt-1 text-xl font-bold text-emerald-950">{kpis.available_copies}</p>
                </div>
                <div className="rounded-xl bg-sky-50 p-3">
                  <p className="text-sky-900">Checked Out</p>
                  <p className="mt-1 text-xl font-bold text-sky-950">{kpis.checked_out_copies}</p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <p className="text-amber-900">Reserved</p>
                  <p className="mt-1 text-xl font-bold text-amber-950">{kpis.reserved_copies}</p>
                </div>
                <div className="rounded-xl bg-rose-50 p-3">
                  <p className="text-rose-900">Maint. / Lost</p>
                  <p className="mt-1 text-xl font-bold text-rose-950">{kpis.maintenance_or_lost_copies}</p>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-stone-900">
                Most Borrowed Titles
              </h2>
              <ul className="mt-3 divide-y divide-stone-100 text-xs">
                {kpis.top_books.map((tb) => (
                  <li key={tb.book_id} className="flex items-center justify-between py-2">
                    <span className="font-medium text-stone-900">{tb.title}</span>
                    <StatusBadge tone="emerald">
                      {tb.loans} {tb.loans === 1 ? 'loan' : 'loans'}
                    </StatusBadge>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Collection Weeding (CREW/MUSTIE), Demand Forecasting & k-Anonymous Subject Privacy Cohorts (#22, #23, #25) */}
          {(() => {
            const crewCandidates = computeCrewWeedingCandidates(
              snapshot.books,
              snapshot.copies,
              snapshot.loans
            );
            const demandRows = computeTurnoverDemandForecast(
              snapshot.books,
              snapshot.copies,
              snapshot.loans,
              snapshot.reservations
            );
            const privacyCohorts = buildKAnonymousCohorts(
              snapshot.anonymous_circulation_stats ?? [],
              5
            );
            return (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                    <h2 className="text-base font-semibold text-stone-900">
                      CREW / MUSTIE Weeding &amp; Withdrawal Advisor
                    </h2>
                    <p className="mt-0.5 text-xs text-stone-500">
                      Identifies low-circulation aged print stock and redundant holdings with open digital alternatives.
                    </p>
                    <div className="mt-3 max-h-60 overflow-y-auto">
                      <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                        <thead className="bg-stone-50 font-semibold text-stone-700">
                          <tr>
                            <th className="px-2.5 py-1.5">Title</th>
                            <th className="px-2.5 py-1.5">Age / Loans</th>
                            <th className="px-2.5 py-1.5">Signal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {crewCandidates.slice(0, 8).map((c) => (
                            <tr key={c.book_id}>
                              <td className="px-2.5 py-1.5 font-medium text-stone-900">
                                {c.title}
                              </td>
                              <td className="px-2.5 py-1.5 font-mono text-stone-600">
                                {new Date().getFullYear() - c.pub_year}y · {c.total_borrows}
                              </td>
                              <td className="px-2.5 py-1.5">
                                <StatusBadge
                                  tone={
                                    c.mustie_flags.length >= 2
                                      ? 'rose'
                                      : c.mustie_flags.length === 1
                                        ? 'amber'
                                        : 'emerald'
                                  }
                                >
                                  {c.mustie_flags[0] ?? 'Retain'}
                                </StatusBadge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                    <h2 className="text-base font-semibold text-stone-900">
                      Acquisition Demand &amp; Copy Turnover Forecast
                    </h2>
                    <p className="mt-0.5 text-xs text-stone-500">
                      Ranks titles by Waitlist Hold-to-Copy Ratio and physical copy turnover rate.
                    </p>
                    <div className="mt-3 max-h-60 overflow-y-auto">
                      <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                        <thead className="bg-stone-50 font-semibold text-stone-700">
                          <tr>
                            <th className="px-2.5 py-1.5">Title</th>
                            <th className="px-2.5 py-1.5">Turnover / Hold Ratio</th>
                            <th className="px-2.5 py-1.5">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {demandRows.slice(0, 8).map((d) => (
                            <tr key={d.bookId}>
                              <td className="px-2.5 py-1.5 font-medium text-stone-900">{d.title}</td>
                              <td className="px-2.5 py-1.5 font-mono text-stone-600">
                                {d.turnoverRatio}× / {d.holdToCopyRatio} holds/copy
                              </td>
                              <td className="px-2.5 py-1.5">
                                <StatusBadge
                                  tone={
                                    d.recommendation === 'AcquireMoreCopies'
                                      ? 'amber'
                                      : d.recommendation === 'PromoteOrWeed'
                                        ? 'slate'
                                        : 'emerald'
                                  }
                                >
                                  {d.recommendation === 'AcquireMoreCopies'
                                    ? 'Buy Copy'
                                    : d.recommendation === 'PromoteOrWeed'
                                      ? 'Promote'
                                      : 'Optimal'}
                                </StatusBadge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>

                <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <h2 className="text-base font-semibold text-stone-900">
                    Privacy-Preserving Subject Demand Trends (k-Anonymity &ge; 5)
                  </h2>
                  <p className="mt-0.5 text-xs text-stone-500">
                    Aggregated monthly circulation cohorts without patron IDs; cells with fewer than 5 checkouts are suppressed to prevent inference attacks.
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {privacyCohorts.map((coh, idx) => (
                      <div key={`${coh.cohort_label}-${idx}`} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2 font-bold text-stone-900">
                          <span>{coh.cohort_label}</span>
                          <StatusBadge tone={coh.suppressed ? 'slate' : 'emerald'}>
                            {coh.suppressed ? 'Suppressed (<5)' : `${coh.borrow_total} loans`}
                          </StatusBadge>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Phase 9: IFLA ENSULIB Green Library Scorecard & EPUB A11y 1.1 Portfolio Audit */}
                {(() => {
                  const green = evaluateGreenLibraryMetrics(snapshot);
                  const a11yAudit = evaluatePortfolioAccessibilityCompliance(snapshot.books);
                  return (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-base font-semibold text-emerald-950">
                            IFLA ENSULIB Green Library Sustainability Scorecard
                          </h2>
                          <StatusBadge tone="emerald">Grade {green.greenGrade}</StatusBadge>
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          <div className="rounded-xl border border-emerald-200 bg-white p-3">
                            <p className="text-stone-500">CO₂e Avoided</p>
                            <p className="mt-0.5 text-lg font-bold text-emerald-900">
                              {green.co2KgAvoided} kg
                            </p>
                          </div>
                          <div className="rounded-xl border border-emerald-200 bg-white p-3">
                            <p className="text-stone-500">Paper Conserved</p>
                            <p className="mt-0.5 text-lg font-bold text-stone-900">
                              {green.paperSheetsConserved} sheets
                            </p>
                          </div>
                          <div className="rounded-xl border border-emerald-200 bg-white p-3">
                            <p className="text-stone-500">Shared Reuses</p>
                            <p className="mt-0.5 text-lg font-bold text-stone-900">
                              {green.physicalSharedCheckouts + green.digitalAndCdlReads}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[10px]">
                          {green.sdgAlignment.map((sdg) => (
                            <span key={sdg} className="rounded-full bg-white px-2 py-0.5 font-semibold text-emerald-900 border border-emerald-200">
                              {sdg}
                            </span>
                          ))}
                        </div>
                      </section>

                      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-base font-semibold text-stone-900">
                            EPUB Accessibility 1.1 · EAA 2025 &amp; ADA Title II Audit
                          </h2>
                          <StatusBadge tone={a11yAudit.eaaDeadlineReady ? 'emerald' : 'amber'}>
                            {a11yAudit.readinessPct}% Ready ({a11yAudit.compliantCount}/{a11yAudit.totalTitles})
                          </StatusBadge>
                        </div>
                        <div className="max-h-40 space-y-1.5 overflow-y-auto text-xs">
                          {a11yAudit.rows.slice(0, 6).map((row) => (
                            <div key={row.bookId} className="flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-2.5 py-1.5">
                              <span className="truncate font-medium text-stone-800">{row.title}</span>
                              <StatusBadge tone={row.severity === 'Compliant' ? 'emerald' : row.severity === 'Warning' ? 'amber' : 'rose'}>
                                {row.score}% · {row.severity}
                              </StatusBadge>
                            </div>
                          ))}
                        </div>
                      </section>
                    </div>
                  );
                })()}

                {/* Phase 11: Electronic Resource Outbound Click Analytics & Consortial Fill Summary */}
                <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-indigo-950">
                        Electronic Resource Outbound Analytics &amp; OpenURL Traffic
                      </h2>
                      <p className="text-xs text-stone-600">
                        Tracks patron &ldquo;Get This&rdquo;, OpenURL Z39.88, OPDS 2.0, and OA e-book launch channels.
                      </p>
                    </div>
                    <StatusBadge tone="emerald">
                      ILLs Active: {(snapshot.ill_requests ?? []).length}
                    </StatusBadge>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-4 text-xs">
                    {Object.entries(snapshot.library_settings.eresource_click_stats ?? {
                      catalog: 18,
                      openurl: 6,
                      nlweb: 9,
                      opds_v2: 5,
                    }).map(([channel, count]) => (
                      <div key={channel} className="rounded-xl border border-indigo-200 bg-white p-3">
                        <p className="font-mono text-[11px] text-indigo-700">{channel}</p>
                        <p className="mt-0.5 text-lg font-bold text-stone-900">{count} clicks</p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Phase 12: Institutional SROI & OpenDP Epsilon Privacy Budget Summary */}
                {(() => {
                  const sroi = calculateInstitutionalSroi(
                    snapshot.loans.length,
                    snapshot.event_rsvps?.length ?? 0
                  );
                  const epsUsed = snapshot.library_settings.dp_epsilon_consumed ?? 0;
                  const epsTotal = snapshot.library_settings.dp_epsilon_budget_total ?? 10;
                  const telemetry = buildPrivacyFirstAnalyticsSummary(snapshot);
                  return (
                    <section className="grid gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4 text-xs">
                      <div className="rounded-xl border border-emerald-200 bg-white p-3">
                        <p className="text-stone-500">Institutional SROI Multiplier</p>
                        <p className="mt-0.5 text-lg font-bold text-emerald-900">{sroi.sroiRatio}x ROI</p>
                        <p className="text-[11px] text-emerald-800">{sroi.netReturnHeadline}</p>
                      </div>
                      <div className="rounded-xl border border-sky-200 bg-white p-3">
                        <p className="text-stone-500">OpenDP ε-Privacy Query Budget</p>
                        <p className="mt-0.5 text-lg font-bold text-sky-900">ε {epsUsed} / {epsTotal}</p>
                        <p className="text-[11px] text-sky-800">Laplace mechanism protects patron release rows</p>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-white p-3">
                        <p className="text-stone-500">Conspectus &amp; Safeguarding Plans</p>
                        <p className="mt-0.5 text-lg font-bold text-amber-950">
                          {(snapshot.collection_conspectus ?? []).length} Subject Divisions
                        </p>
                        <p className="text-[11px] text-amber-900">
                          {(snapshot.risk_register_entries ?? []).length} active CSP risk controls logged
                        </p>
                      </div>
                      <div className="rounded-xl border border-indigo-200 bg-white p-3">
                        <p className="text-stone-500">Cookieless Matomo Telemetry &amp; EBA</p>
                        <p className="mt-0.5 text-lg font-bold text-indigo-950">
                          {telemetry.totalCatalogEvents} Events
                        </p>
                        <p className="text-[11px] text-indigo-800">
                          {(snapshot.eba_selection_allocations ?? []).length} EBA pool picks · Zero cookies
                        </p>
                      </div>
                    </section>
                  );
                })()}
              </div>
            );
          })()}
        </div>
      )}

      {subTab === 'audit' && (
        <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          {!isAdmin ? (
            <p className="text-sm text-stone-600">
              Audit trail inspection is restricted to <code className="font-mono">admin</code> users via PostgreSQL RLS.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-stone-900">
                  Append-Only PostgreSQL Audit Trail ({filteredAudits.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Filter audit logs by table"
                    value={entityFilter}
                    onChange={(e) => setEntityFilter(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">All Tables</option>
                    <option value="books">books</option>
                    <option value="copies">copies</option>
                    <option value="loans">loans</option>
                    <option value="reservations">reservations</option>
                    <option value="fines">fines</option>
                    <option value="members">members</option>
                    <option value="library_settings">library_settings</option>
                  </select>
                  <select
                    aria-label="Filter audit logs by action"
                    value={actionFilter}
                    onChange={(e) => setActionFilter(e.target.value)}
                    className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">All Actions</option>
                    <option value="INSERT">INSERT</option>
                    <option value="UPDATE">UPDATE</option>
                    <option value="DELETE">DELETE</option>
                    <option value="BULK_IMPORT">BULK_IMPORT</option>
                  </select>
                  <input
                    type="search"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Search entity ID or payload..."
                    className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                  <thead className="bg-stone-50 font-semibold text-stone-700">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Timestamp</th>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Entity</th>
                      <th className="px-3 py-2">Entity ID</th>
                      <th className="px-3 py-2 text-right">Diff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredAudits.map((log) => (
                      <>
                        <tr key={log.id}>
                          <td className="px-3 py-2 font-mono text-stone-500">{log.id}</td>
                          <td className="px-3 py-2 font-mono text-stone-700">
                            {log.created_at.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="px-3 py-2">
                            <StatusBadge
                              tone={
                                log.action === 'DELETE'
                                  ? 'rose'
                                  : log.action === 'INSERT'
                                    ? 'emerald'
                                    : 'sky'
                              }
                            >
                              {log.action}
                            </StatusBadge>
                          </td>
                          <td className="px-3 py-2 font-mono">{log.entity_type}</td>
                          <td className="px-3 py-2 font-mono text-stone-600">
                            {log.entity_id.slice(0, 14)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedAuditId(
                                  expandedAuditId === log.id ? null : log.id
                                )
                              }
                              className="rounded border border-stone-300 px-2 py-0.5 text-[11px] hover:bg-stone-50"
                            >
                              {expandedAuditId === log.id ? 'Hide' : 'Inspect'}
                            </button>
                          </td>
                        </tr>
                        {expandedAuditId === log.id && (
                          <tr key={`${log.id}-payload`} className="bg-stone-50">
                            <td colSpan={6} className="p-3">
                              <pre className="max-h-56 overflow-auto rounded-lg bg-stone-900 p-3 font-mono text-[11px] text-emerald-100">
                                {JSON.stringify(log.payload, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {subTab === 'bulk' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-stone-900">
              Export Catalog & Inventory Snapshot
            </h2>
            <p className="mt-1 text-xs text-stone-600">
              Download the complete catalog and availability counts as CSV or structured JSON.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  const csv = exportCatalogToCsv(snapshot.books, snapshot.copies);
                  triggerFileDownload('library-catalog.csv', csv, 'text/csv;charset=utf-8');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export Catalog CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    'library-inventory-snapshot.json',
                    JSON.stringify(
                      { books: snapshot.books, copies: snapshot.copies },
                      null,
                      2
                    ),
                    'application/json'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export JSON Snapshot
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-stone-900">
              Bulk Import Catalog (CSV / JSON with Zod Validation)
            </h2>
            {!isAdmin ? (
              <p className="mt-2 text-xs text-stone-600">
                Bulk import is restricted to Administrators.
              </p>
            ) : (
              <>
                <p className="mt-1 text-xs text-stone-600">
                  Columns: <code className="font-mono">title, authors, pub_year, genres, call_number, isbn_13, format, language, initial_copies, shelf_location, digital_url</code>.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-3 text-xs font-medium text-stone-800 hover:bg-stone-100">
                    <Upload className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                    Select CSV or JSON File to Preview
                    <input
                      type="file"
                      accept=".csv,.json"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        'nalanda-sample-import.csv',
                        getSampleCatalogCsv(),
                        'text/csv;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Sample CSV Template
                  </button>
                </div>

                {importRows && (
                  <div className="mt-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span>
                        Valid: <strong>{importRows.filter((r) => r.valid).length}</strong> · Invalid:{' '}
                        <strong className="text-rose-700">
                          {importRows.filter((r) => !r.valid).length}
                        </strong>
                      </span>
                      <button
                        type="button"
                        disabled={
                          importBusy ||
                          importRows.filter((r) => r.valid).length === 0
                        }
                        onClick={handleCommitImport}
                        className="rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        {importBusy ? 'Importing...' : 'Commit Valid Rows'}
                      </button>
                    </div>
                    <div className="max-h-56 overflow-auto rounded-xl border border-stone-200">
                      <table className="min-w-full divide-y divide-stone-200 text-left text-[11px]">
                        <thead className="bg-stone-50 font-semibold">
                          <tr>
                            <th className="px-2.5 py-1.5">Row</th>
                            <th className="px-2.5 py-1.5">Title</th>
                            <th className="px-2.5 py-1.5">Copies</th>
                            <th className="px-2.5 py-1.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {importRows.map((row) => (
                            <tr key={row.rowNumber}>
                              <td className="px-2.5 py-1.5 font-mono">{row.rowNumber}</td>
                              <td className="px-2.5 py-1.5 font-medium">{row.title}</td>
                              <td className="px-2.5 py-1.5 font-mono">{row.initialCopies ?? 0}</td>
                              <td className="px-2.5 py-1.5">
                                {row.valid ? (
                                  <StatusBadge tone="emerald">Valid</StatusBadge>
                                ) : (
                                  <span className="text-rose-700">{row.errors.join('; ')}</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {subTab === 'settings' && (
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-stone-900">
            Configurable Library Policies (<code className="font-mono text-xs">library_settings</code>)
          </h2>
          {!isAdmin ? (
            <p className="mt-2 text-sm text-stone-600">
              Only Administrators can modify library circulation and fine policies.
            </p>
          ) : (
            <form onSubmit={handleSaveSettings} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="set-name" className="block text-xs font-medium text-stone-700">
                  Library Name
                </label>
                <input
                  id="set-name"
                  required
                  value={settingsForm.library_name}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, library_name: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="set-currency" className="block text-xs font-medium text-stone-700">
                  Currency
                </label>
                <input
                  id="set-currency"
                  required
                  maxLength={5}
                  value={settingsForm.currency}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, currency: e.target.value.toUpperCase() })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="set-tagline" className="block text-xs font-medium text-stone-700">
                  Tagline
                </label>
                <input
                  id="set-tagline"
                  value={settingsForm.library_tagline}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, library_tagline: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="set-upi" className="block text-xs font-medium text-stone-700">
                  Fine Collection UPI ID (optional)
                </label>
                <input
                  id="set-upi"
                  value={settingsForm.upi_id ?? ''}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, upi_id: e.target.value })
                  }
                  placeholder="nalanda.library@upi"
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                />
              </div>

              {(
                [
                  ['loan_period_days', 'Loan Duration (days)', '1'],
                  ['max_active_loans', 'Max Active Loans / Patron', '1'],
                  ['max_renewals', 'Max Renewals', '1'],
                  ['grace_period_days', 'Grace Period (days)', '1'],
                  ['daily_fine_rate', 'Daily Fine Rate', '0.05'],
                  ['max_fine_cap', 'Max Fine Cap / Loan', '0.5'],
                  ['max_unpaid_fine_threshold', 'Unpaid Fine Block Threshold', '0.5'],
                  ['hold_expiry_hours', 'Hold Pickup Window (hours)', '1'],
                  ['reminder_days_before_due', 'Due Reminder Lead (days)', '1'],
                ] as const
              ).map(([field, label, step]) => (
                <div key={field}>
                  <label htmlFor={`set-${field}`} className="block text-xs font-medium text-stone-700">
                    {label}
                  </label>
                  <input
                    id={`set-${field}`}
                    type="number"
                    step={step}
                    min={0}
                    required
                    value={settingsForm[field]}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        [field]: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
              ))}

              <div className="sm:col-span-3 flex justify-end border-t border-stone-200 pt-4">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="rounded-xl bg-emerald-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {savingSettings ? 'Saving Policies...' : 'Save Library Policies'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
