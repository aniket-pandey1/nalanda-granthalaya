import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, QrCode, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  title?: string;
  hint?: string;
  onClose: () => void;
  onScan: (code: string) => void;
}

export function BarcodeScannerModal({
  isOpen,
  title,
  hint,
  onClose,
  onScan,
}: BarcodeScannerModalProps) {
  const scannerRegionId = useId().replace(/:/g, '_');
  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    return () => {
      if (scannerRef.current) {
        scannerRef.current
          .stop()
          .catch(() => undefined)
          .finally(() => {
            scannerRef.current?.clear();
            scannerRef.current = null;
          });
      }
      setCameraActive(false);
    };
  }, [isOpen]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const instance = new Html5Qrcode(scannerRegionId);
      scannerRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 140 } },
        (decodedText) => {
          onScan(decodedText.trim());
          onClose();
        },
        () => undefined
      );
      setCameraActive(true);
    } catch (err) {
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Camera unavailable: ${err.message}. You can enter or scan via USB reader below.`
          : 'Camera permission denied. Use manual/USB barcode entry below.'
      );
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-emerald-800" aria-hidden="true" />
            <h2 id="scanner-modal-title" className="text-lg font-semibold text-stone-900">
              {title ?? 'Barcode / QR Copy Scanner'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div
            id={scannerRegionId}
            className="flex min-h-44 items-center justify-center overflow-hidden rounded-xl border border-dashed border-stone-300 bg-stone-50"
          >
            {!cameraActive && (
              <div className="p-4 text-center">
                <Camera className="mx-auto h-8 w-8 text-stone-500" aria-hidden="true" />
                <p className="mt-2 text-sm text-stone-700">
                  {hint ?? 'Use your webcam or mobile camera to scan a book ISBN or copy barcode.'}
                </p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="mt-3 rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
                >
                  Start Camera Scanner
                </button>
              </div>
            )}
          </div>

          {cameraError && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
              {cameraError}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualCode.trim()) return;
              onScan(manualCode.trim());
              setManualCode('');
              onClose();
            }}
            className="space-y-2 border-t border-stone-200 pt-3"
          >
            <label
              htmlFor="manual-barcode-input"
              className="block text-xs font-semibold uppercase tracking-wide text-stone-700"
            >
              USB Scanner / Manual Barcode or Copy Code
            </label>
            <div className="flex gap-2">
              <input
                id="manual-barcode-input"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="e.g. 9780134685991-01 or COPY-1001"
                className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono text-stone-900"
              />
              <button
                type="submit"
                className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
              >
                Apply
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
