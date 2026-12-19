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
import { BarcodeScannerModal } from '../components/BarcodeScannerModal.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { useI18n } from '../i18n/translations.ts';

interface KioskPageProps {
  snapshot: LibrarySnapshot;
  currentMember: Member | null;
  onKioskCheckout: (memberCode: string, copyBarcode: string) => Promise<Loan>;
  onCheckoutEquipment: (equipmentId: string) => Promise<void>;
  onOpenAuth: () => void;
}

export function KioskPage({
  snapshot,
  currentMember,
  onKioskCheckout,
  onCheckoutEquipment,
  onOpenAuth,
}: KioskPageProps) {
  const { t } = useI18n();
  const [memberCode, setMemberCode] = useState(currentMember?.member_code ?? '');
  const [copyBarcode, setCopyBarcode] = useState('');
  const [scannerTarget, setScannerTarget] = useState<'member' | 'copy' | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Loan | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [outbox, setOutbox] = useState<OfflineQueuedAction[]>([]);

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
  const equipmentItems = snapshot.equipment_items ?? [];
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
            </div>
          )}

          {outbox.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <p className="flex items-center gap-1.5 font-semibold">
                <WifiOff className="h-3.5 w-3.5" /> {outbox.length} queued offline checkout(s) stored in IndexedDB.
              </p>
            </div>
          )}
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
                    <p className="font-semibold text-stone-900">{eq.name}</p>
                    <p className="text-[11px] text-stone-500">
                      <span className="font-mono">{eq.asset_code}</span> · {eq.branch} · {eq.max_loan_hours}h limit
                    </p>
                  </div>
                  {eq.status === 'Available' ? (
                    currentMember ? (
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
    </div>
  );
}
