import React, { useMemo, useState } from 'react';
import {
  Accessibility,
  BookCheck,
  CalendarClock,
  CheckCircle2,
  Coins,
  ShieldCheck,
} from 'lucide-react';
import type {
  AccessibilityRemediationRecord,
  Book,
  CounterUsageReport,
  EbaSelectionAllocation,
  ErmLicense,
  IllRequest,
  LibrarySettings,
  Loan,
  RepositoryItem,
} from '../schemas/index.ts';
import {
  buildIsbdmManifestationRecord,
  buildPrivacyFirstAnalyticsSummary,
  evaluateEbaPoolSelection,
  evaluateErmRenewalQueue,
} from '../domain/index.ts';

interface Phase13OperationsLabProps {
  books: Book[];
  loans: Loan[];
  ermLicenses: ErmLicense[];
  counterReports: CounterUsageReport[];
  repositoryItems: RepositoryItem[];
  illRequests: IllRequest[];
  settings: LibrarySettings;
  armRecords: AccessibilityRemediationRecord[];
  ebaAllocations: EbaSelectionAllocation[];
  onSaveArmRecord: (
    input: Omit<AccessibilityRemediationRecord, 'id' | 'created_at'>
  ) => Promise<void>;
  onSaveEbaAllocation: (
    input: Omit<EbaSelectionAllocation, 'id' | 'updated_at'>
  ) => Promise<void>;
  onSelectEbaPermanent: (id: string) => Promise<void>;
}

export const Phase13OperationsLab: React.FC<Phase13OperationsLabProps> = ({
  books,
  loans,
  ermLicenses,
  counterReports,
  repositoryItems,
  illRequests,
  settings,
  armRecords,
  ebaAllocations,
  onSaveArmRecord,
  onSaveEbaAllocation,
  onSelectEbaPermanent,
}) => {
  const [selectedBookId, setSelectedBookId] = useState(books[0]?.id ?? '');
  const selectedBook = books.find((b) => b.id === selectedBookId) ?? books[0] ?? null;

  const [remType, setRemType] = useState<AccessibilityRemediationRecord['remediation_type']>('ScreenReaderPDF');
  const [remSource, setRemSource] = useState('Nalanda Accessibility Lab · NISO ARM');
  const [remNotes, setRemNotes] = useState('Verified MathML headings and structured diagram alt-text.');
  const [ebaPoolName, setEbaPoolName] = useState('STEM & Systems Consortial EBA 2026');
  const [ebaDeposit, setEbaDeposit] = useState(25000);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const ebaPlan = useMemo(
    () => evaluateEbaPoolSelection(books, loans, ebaDeposit),
    [books, loans, ebaDeposit]
  );
  const ermQueue = useMemo(
    () => evaluateErmRenewalQueue(ermLicenses, counterReports),
    [ermLicenses, counterReports]
  );
  const telemetry = useMemo(
    () =>
      buildPrivacyFirstAnalyticsSummary({
        books,
        loans,
        repository_items: repositoryItems,
        ill_requests: illRequests,
        library_settings: settings,
      }),
    [books, loans, repositoryItems, illRequests, settings]
  );
  const isbdm = useMemo(
    () => (selectedBook ? buildIsbdmManifestationRecord(selectedBook) : null),
    [selectedBook]
  );

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-display text-lg font-bold text-stone-900">
              EBA Optimizer · NISO ARM Registry · Koha 26 ERM Queue · IFLA ISBDM
            </h2>
            <p className="text-xs text-stone-600">
              Evidence-Based Acquisition Deposit Retention · Shared NISO Accessibility Remediation Metadata · ERM License Renewals · Cookieless Telemetry
            </p>
          </div>
          {toast && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <p className="text-stone-600">Cookieless Matomo Events</p>
            <p className="text-lg font-bold text-emerald-900">{telemetry.totalCatalogEvents}</p>
            <p className="text-[10px] text-emerald-800">Zero cookies · Zero PII tracking</p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3">
            <p className="text-stone-600">EBA Optimal Spend Fit</p>
            <p className="text-lg font-bold text-sky-900">
              INR {ebaPlan.selectedTotalInr.toLocaleString('en-IN')}
            </p>
            <p className="text-[10px] text-sky-800">
              of INR {ebaPlan.depositBudgetInr.toLocaleString('en-IN')} pool budget
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
            <p className="text-stone-600">ERM Active Agreements</p>
            <p className="text-lg font-bold text-amber-950">{ermQueue.length}</p>
            <p className="text-[10px] text-amber-900">
              {ermQueue.filter((r) => r.statusTag === 'RenewSoon').length} expiring &lt;= 45 days
            </p>
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
            <p className="text-stone-600">NISO ARM Remediations</p>
            <p className="text-lg font-bold text-indigo-950">{armRecords.length}</p>
            <p className="text-[10px] text-indigo-800">Shared accessible formats indexed</p>
          </div>
        </div>
      </div>

      {/* Row 1: EBA Pool Optimizer + NISO ARM Remediation Logger */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <Coins className="h-4 w-4 text-emerald-800" /> Evidence-Based Acquisition (EBA) Pool Optimizer
            </h3>
            <label className="inline-flex items-center gap-1 text-[11px] text-stone-600">
              Deposit (INR):
              <input
                type="number"
                value={ebaDeposit}
                onChange={(e) => setEbaDeposit(Math.max(1000, Number(e.target.value) || 1000))}
                className="w-24 rounded border border-stone-300 px-2 py-0.5 text-stone-900"
              />
            </label>
          </div>
          <div className="max-h-40 space-y-1.5 overflow-y-auto">
            {ebaPlan.candidates.slice(0, 5).map((cand) => (
              <div
                key={cand.bookId}
                className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-stone-900">{cand.title}</p>
                  <p className="text-[10px] text-stone-500">
                    Usage: {cand.usageEvents} · CPU: INR {cand.costPerUseInr} · Cost: INR {cand.estimatedUnitCostInr}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveEbaAllocation({
                      book_id: cand.bookId,
                      book_title: cand.title,
                      pool_name: ebaPoolName,
                      deposit_inr: cand.estimatedUnitCostInr,
                      usage_clicks: cand.usageEvents,
                      selected_permanent: true,
                      fiscal_year: 'FY2026-27',
                    });
                    notify(`Locked ${cand.title} for permanent EBA purchase.`);
                  }}
                  className="shrink-0 rounded-lg bg-emerald-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                >
                  Select Permanent
                </button>
              </div>
            ))}
          </div>
          <div className="space-y-1 pt-1">
            <p className="font-semibold text-stone-700">Saved EBA Ledger ({ebaAllocations.length})</p>
            {ebaAllocations.slice(0, 3).map((row) => (
              <div key={row.id} className="flex items-center justify-between rounded bg-emerald-50 px-2.5 py-1">
                <span className="truncate font-medium text-emerald-950">
                  {row.book_title} ({row.fiscal_year})
                </span>
                {row.selected_permanent ? (
                  <span className="rounded bg-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-950">
                    Permanent
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await onSelectEbaPermanent(row.id);
                      notify('Marked permanent.');
                    }}
                    className="rounded bg-emerald-900 px-2 py-0.5 text-[10px] font-semibold text-white"
                  >
                    Finalize
                  </button>
                )}
              </div>
            ))}
          </div>
          <input
            aria-label="EBA Consortium Pool Name"
            value={ebaPoolName}
            onChange={(e) => setEbaPoolName(e.target.value)}
            className="w-full rounded border border-stone-300 px-2 py-1 text-[11px]"
          />
        </section>

        <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 font-bold text-stone-900">
              <Accessibility className="h-4 w-4 text-sky-800" /> NISO ARM · IFLA ISBDM Inspector
            </h3>
            <select
              aria-label="Select catalog title for ISBDM and ARM"
              value={selectedBook?.id ?? ''}
              onChange={(e) => setSelectedBookId(e.target.value)}
              className="max-w-48 rounded border border-stone-300 px-2 py-1 text-[11px]"
            >
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          </div>

          {isbdm && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-1">
              <div className="flex items-center justify-between font-bold text-indigo-950">
                <span className="inline-flex items-center gap-1">
                  <BookCheck className="h-3.5 w-3.5" /> IFLA ISBDM Manifestation Profile
                </span>
                <span className="rounded bg-white px-2 py-0.5 text-[10px]">
                  {isbdm.isbdmCompliant ? '4/4 Stipulations Met' : `${isbdm.mandatoryElementsPresent}/4 Met`}
                </span>
              </div>
              <p className="text-[11px] text-indigo-900">
                <strong>Statement:</strong> {isbdm.statementOfTitleAndResponsibility}
              </p>
              <p className="text-[10px] text-indigo-800">
                Carrier: {isbdm.carrierCategory} · Extent: {isbdm.extentStatement} · Audience: {isbdm.intendedAudience}
              </p>
            </div>
          )}

          {selectedBook && (
            <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
              <p className="font-semibold text-stone-800">Register Shared NISO ARM Remediation</p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="NISO ARM Remediation Type"
                  value={remType}
                  onChange={(e) =>
                    setRemType(e.target.value as AccessibilityRemediationRecord['remediation_type'])
                  }
                  className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
                >
                  <option value="ScreenReaderPDF">ScreenReaderPDF</option>
                  <option value="MathML">MathML</option>
                  <option value="TactileGraphics">TactileGraphics</option>
                  <option value="AltTextLongDesc">AltTextLongDesc</option>
                  <option value="DaisyAudio">DaisyAudio</option>
                </select>
                <input
                  value={remSource}
                  onChange={(e) => setRemSource(e.target.value)}
                  placeholder="Remediation Source"
                  className="rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
                />
              </div>
              <input
                value={remNotes}
                onChange={(e) => setRemNotes(e.target.value)}
                placeholder="Verification details"
                className="w-full rounded border border-stone-300 bg-white px-2 py-1 text-[11px]"
              />
              <button
                type="button"
                onClick={async () => {
                  await onSaveArmRecord({
                    book_id: selectedBook.id,
                    book_title: selectedBook.title,
                    remediation_type: remType,
                    conformance_wcag: 'WCAG 2.2 AA',
                    remediation_source: remSource,
                    notes: remNotes,
                    verified_by: 'Accessibility Coordinator',
                  });
                  notify(`Logged NISO ARM (${remType}) for ${selectedBook.title}.`);
                }}
                className="rounded-lg bg-sky-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-800"
              >
                Register ARM Accessibility Record
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Koha 26.05 ERM License Renewal Countdown */}
      <section className="space-y-2.5 rounded-2xl border border-stone-200 bg-white p-5 text-xs">
        <h3 className="inline-flex items-center gap-1.5 font-bold text-stone-900">
          <CalendarClock className="h-4 w-4 text-amber-700" /> Koha 26.05 Unified ERM License Renewal Countdown
        </h3>
        {ermQueue.length === 0 ? (
          <p className="text-stone-600">No ERM licenses configured yet; add agreements in the ERM · PREMIS tab.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ermQueue.map((item) => (
              <div key={item.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-bold text-stone-900">{item.packageName}</span>
                  <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[10px] font-bold text-stone-800 border border-stone-200">
                    <ShieldCheck className="h-3 w-3 text-emerald-700" /> {item.statusTag}
                  </span>
                </div>
                <p className="text-[11px] text-stone-600">
                  Vendor: {item.vendorName} · Ends {item.endDate} ({item.daysUntilExpiry}d) · CPU: INR {item.costPerRequestInr}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
