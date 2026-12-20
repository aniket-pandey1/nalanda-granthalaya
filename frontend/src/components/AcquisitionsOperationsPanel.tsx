import { useEffect, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  GitBranch,
  Laptop,
  Newspaper,
  ReceiptIndianRupee,
  RefreshCw,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type {
  BookRelationType,
  SerialFrequency,
} from '../schemas/index.ts';
import {
  listQueuedOfflineActions,
  removeQueuedOfflineAction,
  type OfflineQueuedAction,
} from '../services/offlineOutbox.ts';
import {
  buildEdifactOrderOrClaimMessage,
  identifyClaimableOrdersAndIssues,
} from '../services/phase8StandardsApis.ts';
import { simulateUnsubBigDealAnalysis } from '../domain/phase9Governance.ts';
import { simulateFiscalYearRollover } from '../domain/phase10Governance.ts';
import { triggerFileDownload } from '../services/bulkTransfer.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface AcquisitionsOperationsPanelProps {
  snapshot: LibrarySnapshot;
  onCreatePurchaseOrder: (input: {
    vendorId: string;
    budgetId: string;
    title: string;
    quantity: number;
    unitPrice: number;
  }) => Promise<void>;
  onReceivePurchaseOrder: (poId: string) => Promise<void>;
  onCreateSerialSubscription: (input: {
    issn: string;
    title: string;
    vendorId?: string | null;
    frequency: SerialFrequency;
    branch: string;
    volume: number;
    issueNumber: number;
  }) => Promise<void>;
  onReceiveSerialIssue: (issueId: string) => Promise<void>;
  onReturnEquipment: (equipmentId: string) => Promise<void>;
  onCreateExhibit: (input: {
    slug: string;
    title: string;
    subtitle: string;
    description: string;
    accentColor: string;
    bookIds: string[];
  }) => Promise<void>;
  onSaveBookRelation: (input: {
    sourceBookId: string;
    targetBookId: string;
    relationType: BookRelationType;
    notes: string;
  }) => Promise<void>;
  onSaveAuthorityTerm: (input: {
    termType: 'Author' | 'Subject' | 'Title';
    variantTerm: string;
    authorizedTerm: string;
    seeAlso: string[];
  }) => Promise<void>;
  onReplayOfflineStocktake?: (payload: Record<string, unknown>) => Promise<void>;
  onCreateAcquisitionClaim?: (input: {
    targetType: 'PurchaseOrder' | 'SerialIssue';
    targetId: string;
    vendorId?: string | null;
    claimNumber: string;
    edifactMessage: string;
  }) => Promise<unknown>;
  onExecuteFiscalRollover?: (
    targetYear: string,
    rolloverEncumbrances: boolean,
    carryOverPct: number,
    inflationPct?: number
  ) => Promise<unknown>;
}

export function AcquisitionsOperationsPanel({
  snapshot,
  onCreatePurchaseOrder,
  onReceivePurchaseOrder,
  onCreateSerialSubscription,
  onReceiveSerialIssue,
  onReturnEquipment,
  onCreateExhibit,
  onSaveBookRelation,
  onSaveAuthorityTerm,
  onReplayOfflineStocktake,
  onCreateAcquisitionClaim,
  onExecuteFiscalRollover,
}: AcquisitionsOperationsPanelProps) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [offlineScans, setOfflineScans] = useState<OfflineQueuedAction[]>([]);

  // PO form
  const vendors = snapshot.vendors ?? [];
  const budgets = snapshot.fiscal_budgets ?? [];
  const [poVendorId, setPoVendorId] = useState(vendors[0]?.id ?? '');
  const [poBudgetId, setPoBudgetId] = useState(budgets[0]?.id ?? '');
  const [poTitle, setPoTitle] = useState('');
  const [poQty, setPoQty] = useState(3);
  const [poUnitPrice, setPoUnitPrice] = useState(650);

  // Serials form
  const [serIssn, setSerIssn] = useState('');
  const [serTitle, setSerTitle] = useState('');
  const [serFreq, setSerFreq] = useState<SerialFrequency>('Monthly');

  // Knowledge graph edge form
  const [relSource, setRelSource] = useState(snapshot.books[0]?.id ?? '');
  const [relTarget, setRelTarget] = useState(snapshot.books[1]?.id ?? '');
  const [relType, setRelType] = useState<BookRelationType>('thematic_companion');
  const [relNote, setRelNote] = useState('');

  // Authority alias form
  const [authCanon, setAuthCanon] = useState('');
  const [authVariants, setAuthVariants] = useState('');

  // Curated Exhibit form
  const [exTitle, setExTitle] = useState('');
  const [exSubtitle, setExSubtitle] = useState('');
  const [exDesc, setExDesc] = useState('');
  const [exBookId, setExBookId] = useState(snapshot.books[0]?.id ?? '');

  // Unsub Big-Deal simulator state
  const [bundleAnnualCost, setBundleAnnualCost] = useState(420000);
  const [illUnitCost, setIllUnitCost] = useState(320);

  useEffect(() => {
    void listQueuedOfflineActions().then((all) =>
      setOfflineScans(all.filter((x) => x.kind === 'stocktake_scan'))
    );
  }, []);

  const run = async (fn: () => Promise<void>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ tone: 'ok', text: okText });
    } catch (err) {
      setMsg({ tone: 'err', text: err instanceof Error ? err.message : 'Operation failed.' });
    } finally {
      setBusy(false);
    }
  };

  const pos = snapshot.purchase_orders ?? [];
  const subs = snapshot.serial_subscriptions ?? [];
  const issues = snapshot.serial_issues ?? [];
  const equipLoans = (snapshot.equipment_loans ?? []).filter((l) => l.status !== 'Returned');

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`rounded-xl border p-3 text-xs font-medium ${
            msg.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {msg.text}
        </div>
      )}

      {offlineScans.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <span>
            <strong>Offline Stocktake Outbox:</strong> {offlineScans.length} audit batch(es) waiting to sync.
          </span>
          {onReplayOfflineStocktake && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  for (const item of offlineScans) {
                    await onReplayOfflineStocktake(item.payload);
                    await removeQueuedOfflineAction(item.id);
                  }
                  setOfflineScans([]);
                }, 'Synced offline stocktake batches cleanly!')
              }
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 font-bold text-stone-950"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Sync All
            </button>
          )}
        </div>
      )}

      {/* Fiscal Budgets & Purchase Orders */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs lg:col-span-7">
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <ReceiptIndianRupee className="h-4 w-4 text-emerald-800" />
            Fiscal Funds &amp; Acquisitions Purchase Orders
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {budgets.map((b) => {
              const remaining = b.allocated_amount - b.encumbered_amount - b.spent_amount;
              return (
                <div key={b.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                  <div className="flex justify-between font-bold text-stone-900">
                    <span>{b.department}</span>
                    <span className="font-mono text-emerald-800">₹{remaining.toLocaleString()} left</span>
                  </div>
                  <p className="text-stone-600">{b.branch} · {b.fiscal_year}</p>
                  <p className="mt-1 font-mono text-[11px] text-stone-500">
                    Alloc ₹{b.allocated_amount.toLocaleString()} · Encum ₹{b.encumbered_amount.toLocaleString()} · Spent ₹{b.spent_amount.toLocaleString()}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mt-4 space-y-2">
            {pos.map((po) => (
              <div
                key={po.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-stone-800">{po.po_number}</span> ·{' '}
                  <strong>{po.title}</strong>
                  <p className="text-stone-500">
                    {po.quantity} × ₹{po.unit_price} = ₹{po.total_cost.toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={po.status === 'Received' ? 'emerald' : 'amber'}>
                    {po.status}
                  </StatusBadge>
                  {po.status !== 'Received' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => onReceivePurchaseOrder(po.id),
                          `Purchase order ${po.po_number} marked received & expensed.`
                        )
                      }
                      className="rounded-lg bg-emerald-900 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                    >
                      Receive Invoice
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        `${po.po_number.toLowerCase()}.edi`,
                        buildEdifactOrderOrClaimMessage(po.status === 'Received' ? 'INVOIC' : 'ORDERS', {
                          vendorCode: po.vendor_id.slice(0, 8).toUpperCase(),
                          reference: po.po_number,
                          title: po.title,
                          quantity: po.quantity,
                          unitPrice: po.unit_price,
                          currency: snapshot.library_settings.currency,
                        }),
                        'application/edifact'
                      )
                    }
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    EDIFACT .edi
                  </button>
                </div>
              </div>
            ))}
            {(() => {
              const claims = identifyClaimableOrdersAndIssues(
                pos,
                snapshot.serial_issues ?? [],
                7
              );
              const existingClaims = snapshot.acquisition_claims ?? [];
              return (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-950">
                      FOLIO EDIFACT Overdue Claims ({claims.length} due · {existingClaims.length} dispatched)
                    </span>
                  </div>
                  {claims.map((c) => (
                    <div key={c.targetId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 border border-amber-200">
                      <span>
                        <strong>{c.reference}</strong> · {c.title} ({c.daysOverdue}d overdue)
                      </span>
                      {onCreateAcquisitionClaim && (
                        <button
                          type="button"
                          onClick={() =>
                            void run(async () => {
                              const claimNo = `CLM-${Date.now().toString().slice(-5)}`;
                              const edi = buildEdifactOrderOrClaimMessage('CLAIM', {
                                vendorCode: (c.vendorId ?? 'VENDOR').slice(0, 8).toUpperCase(),
                                reference: claimNo,
                                title: c.title,
                                quantity: 1,
                                unitPrice: 0,
                                currency: snapshot.library_settings.currency,
                              });
                              await onCreateAcquisitionClaim({
                                targetType: c.targetType,
                                targetId: c.targetId,
                                vendorId: c.vendorId,
                                claimNumber: claimNo,
                                edifactMessage: edi,
                              });
                            }, `Generated EDIFACT vendor claim for ${c.reference}.`)
                          }
                          className="rounded bg-amber-800 px-2 py-0.5 font-semibold text-white hover:bg-amber-900"
                        >
                          Send EDIFACT Claim
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs lg:col-span-5">
          <h3 className="text-sm font-bold text-stone-900">Create Purchase Order (Encumbers Budget)</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await onCreatePurchaseOrder({
                  vendorId: poVendorId,
                  budgetId: poBudgetId,
                  title: poTitle,
                  quantity: poQty,
                  unitPrice: poUnitPrice,
                });
                setPoTitle('');
              }, 'Purchase order submitted and fund balance encumbered.');
            }}
            className="mt-3 space-y-2.5 text-xs"
          >
            <select
              value={poVendorId}
              onChange={(e) => setPoVendorId(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.discount_percent}% disc.)
                </option>
              ))}
            </select>
            <select
              value={poBudgetId}
              onChange={(e) => setPoBudgetId(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-2.5 py-1.5"
            >
              {budgets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.department} — {b.branch}
                </option>
              ))}
            </select>
            <input
              required
              value={poTitle}
              onChange={(e) => setPoTitle(e.target.value)}
              placeholder="Title / ISBN / Batch description"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={poQty}
                onChange={(e) => setPoQty(Number(e.target.value))}
                placeholder="Qty"
                className="rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
              <input
                type="number"
                min={1}
                value={poUnitPrice}
                onChange={(e) => setPoUnitPrice(Number(e.target.value))}
                placeholder="Unit INR"
                className="rounded-lg border border-stone-300 px-2.5 py-1.5"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !vendors.length || !budgets.length}
              className="w-full rounded-lg bg-emerald-900 px-3 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Create Encumbered PO
            </button>
          </form>
        </section>
      </div>

      {/* Serials & Periodicals + Equipment Return */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs lg:col-span-7">
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Newspaper className="h-4 w-4 text-emerald-800" />
            Serials &amp; Periodicals Check-In ({subs.length} subscriptions)
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {subs.map((sub) => {
              const subIssues = issues.filter((i) => i.subscription_id === sub.id);
              return (
                <div key={sub.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <p className="font-bold text-stone-900">
                      {sub.title} <span className="font-mono text-stone-500">ISSN {sub.issn}</span>
                    </p>
                    <StatusBadge tone="sky">{sub.frequency}</StatusBadge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {subIssues.map((iss) => (
                      <div key={iss.id} className="flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1">
                        <span>
                          Vol. {iss.volume} · No. {iss.issue_number}
                        </span>
                        <StatusBadge tone={iss.status === 'Received' ? 'emerald' : 'amber'}>
                          {iss.status}
                        </StatusBadge>
                        {iss.status !== 'Received' && (
                          <button
                            type="button"
                            onClick={() =>
                              void run(
                                () => onReceiveSerialIssue(iss.id),
                                `Checked in ${sub.title} Vol. ${iss.volume} No. ${iss.issue_number}.`
                              )
                            }
                            className="rounded bg-emerald-800 px-2 py-0.5 text-[11px] font-semibold text-white"
                          >
                            Check In
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await onCreateSerialSubscription({
                  issn: serIssn,
                  title: serTitle,
                  frequency: serFreq,
                  branch: 'Main Granthalaya',
                  volume: 1,
                  issueNumber: 1,
                });
                setSerIssn('');
                setSerTitle('');
              }, 'Serial subscription & expected issue scheduled.');
            }}
            className="mt-4 grid grid-cols-2 gap-2 border-t border-stone-100 pt-3 text-xs sm:grid-cols-5"
          >
            <input
              required
              value={serIssn}
              onChange={(e) => setSerIssn(e.target.value)}
              placeholder="ISSN"
              className="rounded-lg border border-stone-300 px-2.5 py-1.5 font-mono"
            />
            <input
              required
              value={serTitle}
              onChange={(e) => setSerTitle(e.target.value)}
              placeholder="Journal Title"
              className="rounded-lg border border-stone-300 px-2.5 py-1.5 sm:col-span-2"
            />
            <select
              value={serFreq}
              onChange={(e) => setSerFreq(e.target.value as SerialFrequency)}
              className="rounded-lg border border-stone-300 px-2 py-1.5"
            >
              <option value="Weekly">Weekly</option>
              <option value="Monthly">Monthly</option>
              <option value="Quarterly">Quarterly</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-stone-900 px-3 py-1.5 font-semibold text-white"
            >
              Add Serial
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Laptop className="h-4 w-4 text-emerald-800" />
            Active Equipment Loans ({equipLoans.length})
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {equipLoans.length === 0 ? (
              <p className="text-stone-500">All Library of Things hardware is returned.</p>
            ) : (
              equipLoans.map((el) => {
                const eq = (snapshot.equipment_items ?? []).find((e) => e.id === el.equipment_id);
                const holder = snapshot.members.find((m) => m.id === el.member_id);
                return (
                  <div
                    key={el.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3"
                  >
                    <div>
                      <p className="font-semibold text-stone-900">
                        {eq?.name ?? el.equipment_id} ({eq?.asset_code})
                      </p>
                      <p className="text-stone-500">
                        Holder: {holder?.full_name ?? el.member_id} · Due {el.due_at.slice(0, 16)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => onReturnEquipment(el.equipment_id),
                          `Returned ${eq?.name ?? 'equipment'} cleanly.`
                        )
                      }
                      className="rounded-lg bg-emerald-900 px-2.5 py-1 font-semibold text-white"
                    >
                      Check In
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Knowledge Graph Edge Linker, Authority Alias & Curated Exhibits Builder */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs text-xs space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <GitBranch className="h-4 w-4 text-purple-700" />
            Knowledge Graph &amp; Authority Control Editor
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await onSaveBookRelation({
                  sourceBookId: relSource,
                  targetBookId: relTarget,
                  relationType: relType,
                  notes: relNote,
                });
                setRelNote('');
              }, 'Knowledge graph relation added.');
            }}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <select value={relSource} onChange={(e) => setRelSource(e.target.value)} className="rounded-lg border border-stone-300 px-2 py-1.5">
              {snapshot.books.map((b) => (
                <option key={b.id} value={b.id}>
                  Source: {b.title}
                </option>
              ))}
            </select>
            <select value={relTarget} onChange={(e) => setRelTarget(e.target.value)} className="rounded-lg border border-stone-300 px-2 py-1.5">
              {snapshot.books.map((b) => (
                <option key={b.id} value={b.id}>
                  Target: {b.title}
                </option>
              ))}
            </select>
            <select value={relType} onChange={(e) => setRelType(e.target.value as BookRelationType)} className="rounded-lg border border-stone-300 px-2 py-1.5">
              <option value="thematic_companion">Thematic Companion</option>
              <option value="prerequisite">Prerequisite</option>
              <option value="cites">Cites / Builds On</option>
              <option value="sequel">Sequel</option>
              <option value="translation_of">Translation / Edition</option>
            </select>
            <input
              value={relNote}
              onChange={(e) => setRelNote(e.target.value)}
              placeholder="Edge annotation note"
              className="rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
            <button type="submit" disabled={busy} className="sm:col-span-2 rounded-lg bg-purple-800 px-3 py-1.5 font-semibold text-white">
              Link Titles in Knowledge Graph
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await onSaveAuthorityTerm({
                  termType: 'Subject',
                  variantTerm: authCanon,
                  authorizedTerm: authVariants.split(',')[0]?.trim() || authCanon,
                  seeAlso: authVariants.split(',').map((s) => s.trim()).filter(Boolean),
                });
                setAuthCanon('');
                setAuthVariants('');
              }, 'Authority control synonym registered.');
            }}
            className="grid grid-cols-1 gap-2 border-t border-stone-100 pt-3 sm:grid-cols-3"
          >
            <input
              required
              value={authCanon}
              onChange={(e) => setAuthCanon(e.target.value)}
              placeholder="Variant Term (e.g. Kautilya)"
              className="rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
            <input
              required
              value={authVariants}
              onChange={(e) => setAuthVariants(e.target.value)}
              placeholder="Authorized & See Also"
              className="rounded-lg border border-stone-300 px-2.5 py-1.5"
            />
            <button type="submit" disabled={busy} className="rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 font-semibold text-purple-900">
              Add Authority Alias
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs text-xs space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <BookMarked className="h-4 w-4 text-emerald-800" />
            Publish Curated Digital Exhibit
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await onCreateExhibit({
                  slug: exTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                  title: exTitle,
                  subtitle: exSubtitle || 'Curated Spotlight',
                  description: exDesc,
                  accentColor: '#134e4a',
                  bookIds: exBookId ? [exBookId] : [],
                });
                setExTitle('');
                setExDesc('');
              }, 'Curated digital exhibit published on Catalog home.');
            }}
            className="space-y-2"
          >
            <input
              required
              value={exTitle}
              onChange={(e) => setExTitle(e.target.value)}
              placeholder="Exhibit Title (e.g. Women in Science Showcase)"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
            />
            <input
              value={exSubtitle}
              onChange={(e) => setExSubtitle(e.target.value)}
              placeholder="Subtitle"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
            />
            <textarea
              rows={2}
              required
              value={exDesc}
              onChange={(e) => setExDesc(e.target.value)}
              placeholder="Curator introduction..."
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5"
            />
            <select value={exBookId} onChange={(e) => setExBookId(e.target.value)} className="w-full rounded-lg border border-stone-300 px-3 py-1.5">
              {snapshot.books.map((b) => (
                <option key={b.id} value={b.id}>
                  Feature: {b.title}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-900 px-3 py-2 font-semibold text-white">
              <CheckCircle2 className="h-3.5 w-3.5" /> Publish Exhibit
            </button>
          </form>
        </section>
      </div>

      {/* Phase 9: OurResearch Unsub Big-Deal Unbundling & Cost-Per-Paid-Use Simulator */}
      {(() => {
        const sim = simulateUnsubBigDealAnalysis({
          bundleAnnualCostInr: bundleAnnualCost,
          illUnitCostInr: illUnitCost,
          journals: (snapshot.counter_usage_reports ?? []).length > 0
            ? (snapshot.counter_usage_reports ?? []).slice(0, 4).map((rep, idx) => ({
                issn: `2456-000${idx + 1}`,
                title: rep.title || rep.package_name || `Subscribed Package #${idx + 1}`,
                annualDownloads: rep.request_count || 120,
                openAccessSharePct: 38 + idx * 8,
                postTerminationAccessPct: 45,
                aLaCartePriceInr: 72000 + idx * 14000,
              }))
            : [
                { issn: '0011-3891', title: 'Current Science', annualDownloads: 640, openAccessSharePct: 62, postTerminationAccessPct: 70, aLaCartePriceInr: 45000 },
                { issn: '0012-9976', title: 'Economic & Political Weekly', annualDownloads: 280, openAccessSharePct: 24, postTerminationAccessPct: 50, aLaCartePriceInr: 135000 },
              ],
        });
        return (
          <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-2xs text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-indigo-950">
                  OurResearch Unsub — Journal Package Big-Deal Unbundling Simulator
                </h2>
                <p className="text-[11px] text-indigo-800">
                  Models COUNTER R5.1 demand vs % Open Access, Post-Termination Access (PTA), and DELNET ILL costs.
                </p>
              </div>
              <StatusBadge tone="emerald">
                Est. Savings: {snapshot.library_settings.currency} {sim.netAnnualSavingsInr.toLocaleString()} ({sim.savingsPct}%)
              </StatusBadge>
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-1.5 font-semibold text-stone-700">
                Bundle Renewal (INR):
                <input
                  type="number"
                  value={bundleAnnualCost}
                  onChange={(e) => setBundleAnnualCost(Math.max(10000, Number(e.target.value) || 0))}
                  className="w-28 rounded border border-stone-300 bg-white px-2 py-1 font-mono"
                />
              </label>
              <label className="flex items-center gap-1.5 font-semibold text-stone-700">
                ILL Cost / Article (INR):
                <input
                  type="number"
                  value={illUnitCost}
                  onChange={(e) => setIllUnitCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-20 rounded border border-stone-300 bg-white px-2 py-1 font-mono"
                />
              </label>
              <span className="self-center font-semibold text-emerald-900">
                Instant Coverage Retained: {sim.instantAccessCoveragePct}%
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {sim.decisions.map((d) => (
                <div key={d.issn} className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-white p-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-stone-900">{d.title}</p>
                    <p className="text-[10px] text-stone-600">
                      Paid Uses: {d.paidUsesRemaining} · CPPU: {snapshot.library_settings.currency} {d.costPerPaidUseInr} · OA {d.openAccessSharePct}%
                    </p>
                  </div>
                  <StatusBadge tone={d.recommendation === 'Keep Individually' ? 'emerald' : 'amber'}>
                    {d.recommendation}
                  </StatusBadge>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Phase 10: FOLIO Finance Fiscal Year Rollover (FYRO) Simulator & Executor */}
      {(() => {
        const budgets = snapshot.fiscal_budgets ?? [];
        const fyPreview = simulateFiscalYearRollover(budgets, snapshot.purchase_orders ?? [], {
          targetYear: 'FY2027-28',
          rolloverEncumbrances: true,
          carryOverFreeBalancePct: 50,
          inflationBufferPct: 5,
        });
        return (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-2xs text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-emerald-950">
                  Fiscal Year Rollover (FYRO) &amp; Encumbrance Carryover (FOLIO Finance)
                </h2>
                <p className="text-[11px] text-emerald-800">
                  Pre-computes next-year department budgets (+5% inflation, 50% unspent balance carryover, open PO encumbrances).
                </p>
              </div>
              {onExecuteFiscalRollover && (
                <button
                  type="button"
                  onClick={() =>
                    void onExecuteFiscalRollover('FY2027-28', true, 50, 5).then(() =>
                      setMsg({ tone: 'ok', text: 'Executed Fiscal Year Rollover into FY2027-28!' })
                    )
                  }
                  className="rounded-xl bg-emerald-900 px-3.5 py-2 font-semibold text-white hover:bg-emerald-800"
                >
                  Execute FY2027-28 Rollover
                </button>
              )}
            </div>
            {fyPreview.length === 0 ? (
              <p className="text-stone-600">No active fiscal budgets found to roll over.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {fyPreview.map((line) => (
                  <div key={line.budgetId} className="rounded-xl border border-emerald-200 bg-white p-2.5">
                    <div className="flex items-center justify-between font-bold text-stone-900">
                      <span>{line.department} ({line.branch})</span>
                      <span className="font-mono text-emerald-900">
                        {line.currency} {line.nextYearAllocated.toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-stone-600">
                      Encumbered Rolled: {line.currency} {line.rolledEncumbrances.toLocaleString()} · Carried Balance: {line.currency} {line.freeBalanceCarried.toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })()}
    </div>
  );
}
