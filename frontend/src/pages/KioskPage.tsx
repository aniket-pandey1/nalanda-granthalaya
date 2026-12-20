import { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Cpu,
  Laptop,
  RefreshCw,
  ScanBarcode,
  WifiOff,
} from 'lucide-react';
import type { LibrarySnapshot } from '../services/libraryService.ts';
import type { Loan, Member } from '../schemas/index.ts';
import {
  enqueueOfflineAction,
  listQueuedOfflineActions,
  removeQueuedOfflineAction,
  type OfflineQueuedAction,
} from '../services/offlineOutbox.ts';
import {
  buildEscPosPlainPreview,
  enrollBrowserPasskey,
  isWebAuthnSupported,
  isWebUsbSupported,
  printViaWebUsb,
} from '../services/hardwareAndAuthApis.ts';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal.tsx';
import { deriveShelfWayfindingLocation } from '../domain/phase7Discovery.ts';
import {
  decodeIso28560TagPayload,
  encodeIso28560TagPayload,
} from '../services/phase9StandardsApis.ts';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useI18n } from '../i18n/translations.ts';

interface KioskPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  ncipEndpointUrl?: string;
  onKioskCheckout: (memberCode: string, copyBarcode: string) => Promise<Loan>;
  onCheckoutEquipment: (equipmentId: string) => Promise<void>;
  onSignEquipmentWaiver?: (
    equipmentId: string,
    signerName: string,
    signatureDataUrl: string
  ) => Promise<unknown>;
  onSubmitMakerspaceJob?: (input: {
    equipmentId: string;
    jobTitle: string;
    estimatedMinutes: number;
    materialGrams: number;
  }) => Promise<unknown>;
  onRegisterPasskey?: (credId: string, rpId: string, deviceLabel: string) => Promise<unknown>;
  onOpenAuth: () => void;
}

export function KioskPage({
  snapshot,
  currentMember,
  ncipEndpointUrl,
  onKioskCheckout,
  onCheckoutEquipment,
  onSignEquipmentWaiver,
  onSubmitMakerspaceJob,
  onRegisterPasskey,
  onOpenAuth,
}: KioskPageProps) {
  const { t } = useI18n();
  const [wayfindQuery, setWayfindQuery] = useState('');
  const [memberCode, setMemberCode] = useState(currentMember?.member_code ?? '');
  const [copyBarcode, setCopyBarcode] = useState('');
  const [scannerTarget, setScannerTarget] = useState<'member' | 'copy' | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Loan | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [outbox, setOutbox] = useState<OfflineQueuedAction[]>([]);
  const [waiverTargetId, setWaiverTargetId] = useState<string | null>(null);
  const [waiverSigner, setWaiverSigner] = useState(currentMember?.full_name ?? '');
  const [showThermalPreview, setShowThermalPreview] = useState(false);
  const [makerJobTitle, setMakerJobTitle] = useState('');
  const [makerMinutes, setMakerMinutes] = useState(45);
  const [makerGrams, setMakerGrams] = useState(22);
  const [rfidBarcode, setRfidBarcode] = useState('9781449373320-01');
  const [rfidSecured, setRfidSecured] = useState(false);

  useEffect(() => {
    if (currentMember && !memberCode) {
      setMemberCode(currentMember.member_code);
    }
  }, [currentMember, memberCode]);

  const refreshOutbox = async () => {
    const items = await listQueuedOfflineActions();
    setOutbox(items.filter((i) => i.kind === 'kiosk_checkout'));
  };

  useEffect(() => {
    void refreshOutbox();
  }, []);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberCode.trim() || !copyBarcode.trim()) return;
    setBusy(true);
    setMessage(null);
    setReceipt(null);
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await enqueueOfflineAction('kiosk_checkout', {
          memberCode: memberCode.trim(),
          copyBarcode: copyBarcode.trim(),
        });
        await refreshOutbox();
        setMessage({
          tone: 'ok',
          text: 'Offline detected: checkout queued locally in IndexedDB and will sync automatically when online.',
        });
        setCopyBarcode('');
        return;
      }
      const loan = await onKioskCheckout(memberCode.trim(), copyBarcode.trim());
      setReceipt(loan);
      setCopyBarcode('');
      setMessage({
        tone: 'ok',
        text: `Self-checkout completed! Due back ${loan.due_date ?? 'in 14 days'}.`,
      });
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Checkout failed.';
      if (text.toLowerCase().includes('fetch') || text.toLowerCase().includes('network')) {
        await enqueueOfflineAction('kiosk_checkout', {
          memberCode: memberCode.trim(),
          copyBarcode: copyBarcode.trim(),
        });
        await refreshOutbox();
        setMessage({
          tone: 'ok',
          text: 'Connection lost: scan saved in offline outbox for replay.',
        });
      } else {
        setMessage({ tone: 'err', text });
      }
    } finally {
      setBusy(false);
    }
  };

  const syncOfflineQueue = async () => {
    setBusy(true);
    let synced = 0;
    for (const item of outbox) {
      try {
        await onKioskCheckout(
          String(item.payload.memberCode ?? ''),
          String(item.payload.copyBarcode ?? '')
        );
        await removeQueuedOfflineAction(item.id);
        synced += 1;
      } catch (err) {
        setMessage({
          tone: 'err',
          text: err instanceof Error ? err.message : 'Sync failed on queued item.',
        });
      }
    }
    await refreshOutbox();
    if (synced > 0) {
      setMessage({ tone: 'ok', text: `Synced ${synced} offline kiosk transaction(s).` });
    }
    setBusy(false);
  };

  const sampleAvailableCopy = snapshot.copies.find((c) => c.status === 'Available');
  const seedPackets = snapshot.copies.filter((c) => c.item_kind === 'SeedPacket');
  const equipmentItems = snapshot.equipment_items ?? [];
  const signedWaiverEquipIds = new Set(
    (snapshot.equipment_waivers ?? [])
      .filter((w) => currentMember && w.member_id === currentMember.id && w.accepted_terms)
      .map((w) => w.equipment_id)
  );
  const makerspaceTool = equipmentItems.find((e) => e.is_makerspace_tool);
  const myMakerJobs = (snapshot.makerspace_jobs ?? []).slice(0, 4);

  const escPosReceipt = receipt
    ? {
        libraryName: snapshot.library_settings.library_name || 'Nalanda Library',
        receiptType: 'CHECKOUT' as const,
        memberName: currentMember?.full_name || memberCode || 'Patron',
        memberCode: memberCode || currentMember?.member_code || 'SELF',
        itemTitle:
          snapshot.books.find((b) => b.id === receipt.book_id)?.title ?? receipt.book_id,
        barcode: copyBarcode || receipt.copy_id || receipt.id.slice(0, 8),
        branch: snapshot.copies.find((c) => c.id === receipt.copy_id)?.current_branch || 'Main Granthalaya',
        dueDateLabel: receipt.due_date || '14 Days',
        transactionId: receipt.id,
      }
    : null;

  const sip2PayloadPreview = JSON.stringify(
    {
      command: '11',
      institution_id: 'NALANDA',
      member_code: memberCode || 'MEM-001',
      item_barcode: copyBarcode || sampleAvailableCopy?.barcode || '9780134685991-01',
    },
    null,
    2
  );

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 px-6 py-7 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">
              Touch Terminal &amp; Offline RFID / SIP2 Mode
            </p>
            <h1 className="mt-1 font-serif-display text-3xl font-bold">{t('kioskHeading')}</h1>
            <p className="mt-1 text-sm text-emerald-100/90">
              Scan your patron QR card and book barcode for instant 2-tap circulation without queuing at the counter.
            </p>
          </div>
          {outbox.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void syncOfflineQueue()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-300"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Sync {outbox.length} Offline Checkout(s)
            </button>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="flex items-center gap-2 text-lg font-bold text-stone-900">
            <ScanBarcode className="h-5 w-5 text-emerald-800" />
            Step 1 &amp; 2: Scan Member Card + Book Barcode
          </h2>

          {message && (
            <div
              className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                message.tone === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {message.text}
            </div>
          )}

          <form onSubmit={(e) => void handleCheckoutSubmit(e)} className="mt-4 space-y-4">
            <div>
              <label htmlFor="kiosk-member-code" className="block text-xs font-semibold text-stone-700">
                Patron Card / Member Code
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="kiosk-member-code"
                  required
                  value={memberCode}
                  onChange={(e) => setMemberCode(e.target.value)}
                  placeholder="e.g. MEM-0003 or MEM-ADMIN"
                  className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono text-sm"
                />
                <button
                  type="button"
                  onClick={() => setScannerTarget('member')}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Camera className="h-4 w-4" /> Scan QR
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="kiosk-copy-barcode" className="block text-xs font-semibold text-stone-700">
                Book Barcode or Copy Code
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="kiosk-copy-barcode"
                  required
                  value={copyBarcode}
                  onChange={(e) => setCopyBarcode(e.target.value)}
                  placeholder={sampleAvailableCopy ? `e.g. ${sampleAvailableCopy.barcode}` : 'e.g. COPY-1001'}
                  className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 font-mono text-sm"
                />
                <button
                  type="button"
                  onClick={() => setScannerTarget('copy')}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <Camera className="h-4 w-4" /> Scan Book
                </button>
              </div>
              {sampleAvailableCopy && (
                <button
                  type="button"
                  onClick={() => setCopyBarcode(sampleAvailableCopy.barcode)}
                  className="mt-1.5 text-[11px] font-medium text-emerald-800 hover:underline"
                >
                  Autofill available shelf copy ({sampleAvailableCopy.copy_code} · {sampleAvailableCopy.barcode})
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-900 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy ? 'Processing Self-Checkout…' : 'Complete Self-Checkout Now'}
            </button>
          </form>

          {receipt && (
            <div className="mt-5 rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-emerald-950">
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                Digital Checkout Receipt
              </p>
              <dl className="mt-2 grid grid-cols-2 gap-2">
                <div>
                  <dt className="text-stone-500">Title</dt>
                  <dd className="font-semibold text-stone-900">
                    {snapshot.books.find((b) => b.id === receipt.book_id)?.title ?? receipt.book_id}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Due Date</dt>
                  <dd className="font-mono font-bold text-emerald-900">{receipt.due_date}</dd>
                </div>
              </dl>
              {(() => {
                const rb = snapshot.books.find((b) => b.id === receipt.book_id);
                const rc = snapshot.copies.find((c) => c.id === receipt.copy_id);
                if (!rb) return null;
                const wf = deriveShelfWayfindingLocation(
                  rb.call_number,
                  rc?.shelf_location ?? '',
                  rc?.branch
                );
                return (
                  <p className="mt-2 rounded-lg bg-white/80 px-2.5 py-1.5 text-[11px] text-emerald-950">
                    Home Shelf: <strong>{wf.floorLabel}</strong> · {wf.wingTitle} · Bay{' '}
                    <strong>{wf.bayNumber}</strong>
                  </p>
                );
              })()}
              {escPosReceipt && (
                <div className="mt-3 space-y-2 border-t border-emerald-200 pt-2.5">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowThermalPreview((v) => !v)}
                      className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-950 hover:bg-emerald-100"
                    >
                      {showThermalPreview ? 'Hide 80mm Receipt Slip' : '80mm ESC/POS Slip Preview'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void printViaWebUsb(escPosReceipt).catch((err) =>
                          setMessage({
                            tone: 'err',
                            text: err instanceof Error ? err.message : 'Thermal printer unavailable.',
                          })
                        )
                      }
                      className="rounded-lg bg-emerald-900 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                    >
                      Print via WebUSB {isWebUsbSupported() ? '(Ready)' : '(Chrome/Edge)'}
                    </button>
                  </div>
                  {showThermalPreview && (
                    <pre className="overflow-x-auto rounded-lg bg-stone-950 p-3 font-mono text-[11px] text-emerald-300">
                      {buildEscPosPlainPreview(escPosReceipt)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Community Seed Library Cabinet (#24) */}
          {seedPackets.length > 0 && (
            <div className="mt-5 rounded-xl border border-lime-200 bg-lime-50/70 p-4 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-lime-950">Community Heirloom Seed Library (Zero Late Fines)</p>
                <span className="rounded-full bg-lime-200 px-2 py-0.5 text-[10px] font-bold text-lime-950">
                  {seedPackets.length} lot(s)
                </span>
              </div>
              {seedPackets.map((sp) => (
                <div key={sp.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-lime-200 bg-white p-2.5">
                  <div>
                    <p className="font-semibold text-stone-900">{sp.seed_variety || sp.copy_code}</p>
                    <p className="text-[11px] text-stone-600">
                      Harvest {sp.seed_harvest_year ?? 2026} · {sp.germination_notes}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCopyBarcode(sp.barcode)}
                    className="rounded-lg bg-lime-800 px-2.5 py-1 font-semibold text-white hover:bg-lime-700"
                  >
                    Fill Seed Barcode ({sp.barcode})
                  </button>
                </div>
              ))}
            </div>
          )}

          {outbox.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <p className="flex items-center gap-1.5 font-semibold">
                <WifiOff className="h-3.5 w-3.5" /> {outbox.length} queued offline checkout(s) stored in IndexedDB.
              </p>
            </div>
          )}

          {/* BKFNDr Walk-Up Stack Wayfinding Finder */}
          <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50/80 p-4 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-stone-900">Walk-Up Shelf Wayfinding (BKFNDr Stack Finder)</p>
              <span className="text-[11px] text-stone-500">Find bay &amp; walking steps</span>
            </div>
            <input
              type="search"
              value={wayfindQuery}
              onChange={(e) => setWayfindQuery(e.target.value)}
              placeholder="Search title, call number, or author to locate stack bay..."
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
            />
            {(() => {
              const q = wayfindQuery.trim().toLowerCase();
              const matched = q
                ? snapshot.books.find(
                    (b) =>
                      !b.is_archived &&
                      (b.title.toLowerCase().includes(q) ||
                        b.call_number.toLowerCase().includes(q) ||
                        b.authors.some((a) => a.toLowerCase().includes(q)))
                  )
                : snapshot.books.find((b) => !b.is_archived);
              if (!matched) return <p className="text-stone-500">No stack location matches &ldquo;{wayfindQuery}&rdquo;.</p>;
              const copy = snapshot.copies.find((c) => c.book_id === matched.id);
              const wf = deriveShelfWayfindingLocation(
                matched.call_number,
                copy?.shelf_location ?? '',
                copy?.branch
              );
              return (
                <div className="rounded-lg border border-emerald-200 bg-white p-2.5 space-y-1">
                  <p className="font-semibold text-stone-900">
                    {matched.title} <span className="font-mono text-emerald-800">({matched.call_number})</span>
                  </p>
                  <p className="text-[11px] font-medium text-emerald-900">
                    {wf.floorLabel} · {wf.wingTitle} · Bay {wf.bayNumber}
                  </p>
                  <ol className="list-decimal pl-4 text-[11px] text-stone-600">
                    {wf.stepByStep.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                </div>
              );
            })()}
          </div>
        </section>

        <div className="space-y-6 lg:col-span-5">
          {/* Library of Things Equipment Desk (#27) */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
              <Laptop className="h-4 w-4 text-emerald-800" />
              {t('equipmentHeading')}
            </h2>
            <p className="mt-0.5 text-xs text-stone-600">
              Short-loan laptops, e-readers, and exam calculators tracked with hour-level due timestamps.
            </p>
            <div className="mt-3 space-y-2.5">
              {equipmentItems.map((eq) => (
                <div
                  key={eq.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold text-stone-900">
                      <span>{eq.name}</span>
                      {eq.kind && eq.kind !== 'Hardware' && (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-900">
                          {eq.kind}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      <span className="font-mono">{eq.asset_code}</span> · {eq.branch} · {eq.max_loan_hours}h limit
                      {eq.next_maintenance_due ? ` · Next service: ${eq.next_maintenance_due}` : ''}
                    </p>
                    {(eq.kit_contents ?? []).length > 0 && (
                      <p className="mt-0.5 text-[10px] text-stone-600">
                        Includes: {(eq.kit_contents ?? []).join(' · ')}
                      </p>
                    )}
                  </div>
                  {eq.status === 'Available' ? (
                    currentMember ? (
                      eq.requires_waiver && !signedWaiverEquipIds.has(eq.id) && onSignEquipmentWaiver ? (
                        <button
                          type="button"
                          onClick={() => {
                            setWaiverSigner(currentMember.full_name);
                            setWaiverTargetId(eq.id);
                          }}
                          className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1.5 font-semibold text-white hover:bg-amber-700"
                        >
                          Sign Waiver
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void (async () => {
                              setBusy(true);
                              try {
                                await onCheckoutEquipment(eq.id);
                                setMessage({ tone: 'ok', text: `Checked out ${eq.name} (${eq.asset_code}).` });
                              } catch (err) {
                                setMessage({
                                  tone: 'err',
                                  text: err instanceof Error ? err.message : 'Unable to borrow equipment.',
                                });
                              } finally {
                                setBusy(false);
                              }
                            })()
                          }
                          className="shrink-0 rounded-lg bg-stone-900 px-2.5 py-1.5 font-semibold text-white hover:bg-stone-800"
                        >
                          Borrow
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="shrink-0 rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-semibold text-stone-700"
                      >
                        Sign In
                      </button>
                    )
                  ) : (
                    <StatusBadge tone="amber">{eq.status}</StatusBadge>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Makerspace 3D Print Queue & WebAuthn Quick Unlock (#41, #42) */}
          {makerspaceTool && onSubmitMakerspaceJob && (
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-900">
                  Makerspace Queue &amp; Filament Estimator ({makerspaceTool.name})
                </h2>
                {onRegisterPasskey && currentMember && (
                  <button
                    type="button"
                    onClick={() =>
                      void (async () => {
                        try {
                          const cred = await enrollBrowserPasskey(
                            currentMember.id,
                            currentMember.full_name,
                            currentMember.email
                          );
                          await onRegisterPasskey(cred.credentialId, cred.rpId, 'Kiosk Passkey');
                          setMessage({ tone: 'ok', text: 'FIDO2 / WebAuthn passkey enrolled!' });
                        } catch (err) {
                          setMessage({
                            tone: 'err',
                            text: err instanceof Error ? err.message : 'Passkey setup failed.',
                          });
                        }
                      })()
                    }
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-900"
                  >
                    Enroll Passkey ({isWebAuthnSupported() ? 'Ready' : 'HTTPS'})
                  </button>
                )}
              </div>
              {currentMember && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!makerJobTitle.trim()) return;
                    void (async () => {
                      await onSubmitMakerspaceJob({
                        equipmentId: makerspaceTool.id,
                        jobTitle: makerJobTitle,
                        estimatedMinutes: makerMinutes,
                        materialGrams: makerGrams,
                      });
                      setMakerJobTitle('');
                      setMessage({ tone: 'ok', text: 'Makerspace job added to print queue!' });
                    })();
                  }}
                  className="grid gap-2 text-xs sm:grid-cols-5"
                >
                  <input
                    required
                    value={makerJobTitle}
                    onChange={(e) => setMakerJobTitle(e.target.value)}
                    placeholder="STL / Prototype Name"
                    className="sm:col-span-2 rounded-lg border border-stone-300 px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    min={5}
                    value={makerMinutes}
                    onChange={(e) => setMakerMinutes(Number(e.target.value))}
                    aria-label="Estimated minutes"
                    title="Estimated print time (minutes)"
                    className="rounded-lg border border-stone-300 px-2 py-1.5"
                  />
                  <input
                    type="number"
                    min={1}
                    value={makerGrams}
                    onChange={(e) => setMakerGrams(Number(e.target.value))}
                    aria-label="Filament grams"
                    title="Filament mass (grams)"
                    className="rounded-lg border border-stone-300 px-2 py-1.5"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                  >
                    Queue ({Math.round((makerMinutes / 60) * 45 + makerGrams * 0.8)} INR)
                  </button>
                </form>
              )}
              {myMakerJobs.length > 0 && (
                <div className="space-y-1 text-[11px]">
                  {myMakerJobs.map((job) => (
                    <div key={job.id} className="flex items-center justify-between rounded bg-stone-50 px-2.5 py-1">
                      <span>{job.job_title} ({job.estimated_minutes}m · INR {job.calculated_fee})</span>
                      <StatusBadge tone="sky">{job.status}</StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* HTTPS SIP2 RFID Bridge Payload Preview (#33) */}
          <section className="rounded-2xl border border-stone-200 bg-stone-950 p-4 text-stone-100 shadow-sm">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-300">
              <Cpu className="h-3.5 w-3.5" /> LAN Hardware HTTPS SIP2 Bridge Spec
            </p>
            <p className="mt-1 text-[11px] text-stone-300">
              Hardware RFID pads &amp; ESP32 kiosks post JSON SIP2 messages (99/63/11/09) to the <code className="font-mono text-amber-200">sip2-bridge</code> Edge Function:
            </p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-black/50 p-2.5 font-mono text-[10px] text-emerald-300">
              {sip2PayloadPreview}
            </pre>

            {(() => {
              const encodedRfid = encodeIso28560TagPayload({
                itemId: rfidBarcode,
                afiSecured: rfidSecured,
              });
              const decodedRfid = decodeIso28560TagPayload(encodedRfid.payloadHex);
              return (
                <div className="mt-3 space-y-2 border-t border-stone-800 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-300">
                      ISO 28560-2 HF RFID Tag &amp; AFI Security Encoder
                    </span>
                    {ncipEndpointUrl && (
                      <a
                        href={`${ncipEndpointUrl}?service=LookupItem&itemId=${encodeURIComponent(rfidBarcode)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded border border-amber-400/40 px-2 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-900/40"
                      >
                        Test NISO Z39.83 NCIP
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <input
                      value={rfidBarcode}
                      onChange={(e) => setRfidBarcode(e.target.value)}
                      placeholder="Item barcode"
                      className="flex-1 rounded border border-stone-700 bg-stone-900 px-2 py-1 font-mono text-stone-100"
                    />
                    <button
                      type="button"
                      onClick={() => setRfidSecured((v) => !v)}
                      className={`rounded px-2.5 py-1 font-semibold ${
                        rfidSecured
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      AFI: 0x{encodedRfid.afiByteHex} ({encodedRfid.afiState})
                    </button>
                  </div>
                  <p className="truncate font-mono text-[10px] text-stone-400">
                    ISO 28560-2 Hex: {encodedRfid.payloadHex.slice(0, 44)}… → Decoded ISIL {decodedRfid.ownerIsil}
                  </p>
                </div>
              );
            })()}
          </section>
        </div>
      </div>

      <BarcodeScannerModal
        isOpen={scannerTarget !== null}
        title={scannerTarget === 'member' ? 'Scan Patron QR Card' : 'Scan Book Barcode'}
        onScan={(code) => {
          if (scannerTarget === 'member') setMemberCode(code);
          else setCopyBarcode(code);
          setScannerTarget(null);
        }}
        onClose={() => setScannerTarget(null)}
      />

      {waiverTargetId && onSignEquipmentWaiver && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Digital Equipment Liability Waiver"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl space-y-4">
            <h2 className="text-base font-bold text-stone-900">
              Digital Hardware &amp; Makerspace Liability Waiver
            </h2>
            <p className="rounded-lg bg-stone-50 p-3 text-xs text-stone-700">
              {equipmentItems.find((e) => e.id === waiverTargetId)?.waiver_template ||
                'I accept responsibility for safe care and timely return of this library equipment.'}
            </p>
            <input
              type="text"
              value={waiverSigner}
              onChange={(e) => setWaiverSigner(e.target.value)}
              placeholder="Type your full legal name as digital signature"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWaiverTargetId(null)}
                className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onSignEquipmentWaiver(
                    waiverTargetId,
                    waiverSigner || currentMember?.full_name || 'Patron',
                    `signed:${new Date().toISOString()}`
                  );
                  setWaiverTargetId(null);
                  setMessage({ tone: 'ok', text: 'Digital waiver signed! You may now borrow this equipment.' });
                }}
                className="rounded-lg bg-emerald-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Accept &amp; Sign Waiver
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
