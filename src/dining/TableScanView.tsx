import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Armchair,
  ArrowRight,
  Camera,
  ChevronLeft,
  Download,
  QrCode,
  ScanLine,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { TABLES } from './config';
import type { DerivedTableState } from './orders';
import { buildTableQrValue, parseTableScanInput } from './tableScan';
import chickenBiriyaniPhoto from '../assets/images/chicken_biriyani_card_1798223839649.jpg';

const CARD_THEMES = [
  {
    id: 'amber',
    name: 'Golden Amber',
    background: 'linear-gradient(155deg, #f3ca40 0%, #dda228 52%, #b07314 100%)',
  },
  {
    id: 'copper',
    name: 'Copper Roast',
    background: 'linear-gradient(155deg, #d7975c 0%, #a56433 52%, #633717 100%)',
  },
  {
    id: 'emerald',
    name: 'Botanical Emerald',
    background: 'linear-gradient(155deg, #2d8f6e 0%, #175c47 55%, #0c3529 100%)',
  },
  {
    id: 'violet',
    name: 'Royal Violet',
    background: 'linear-gradient(155deg, #7c4dff 0%, #5229a3 55%, #2a145c 100%)',
  },
] as const;

interface TableScanViewProps {
  tableStates: DerivedTableState[];
  activeTableIds?: Record<string, string>;
  initialTableId?: string | null;
  onTableResolved: (tableId: string, seat: number | null) => void;
  onOpenManualSeat: () => void;
  onSkipToMenu: () => void;
}

export default function TableScanView({
  tableStates,
  activeTableIds,
  initialTableId,
  onTableResolved,
  onOpenManualSeat,
  onSkipToMenu,
}: TableScanViewProps) {
  const [themeIndex, setThemeIndex] = useState(0);
  const [previewTableId, setPreviewTableId] = useState<string>(() => {
    if (initialTableId && TABLES.some((t) => t.id === initialTableId)) {
      return initialTableId;
    }
    return TABLES[0].id;
  });
  const [scannerOpen, setScannerOpen] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'active' | 'unavailable'>('idle');
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const qrWrapRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectTimerRef = useRef<number | null>(null);

  const theme = CARD_THEMES[themeIndex];
  const previewTable = useMemo(
    () => TABLES.find((t) => t.id === previewTableId) ?? TABLES[0],
    [previewTableId]
  );
  const previewState = useMemo(
    () => tableStates.find((ts) => ts.table.id === previewTable.id) ?? null,
    [tableStates, previewTable.id]
  );
  const qrValue = useMemo(() => buildTableQrValue(previewTable.id), [previewTable.id]);

  // Manage live camera preview & BarcodeDetector when Scan QR mode is open
  useEffect(() => {
    if (!scannerOpen) {
      if (detectTimerRef.current !== null) {
        window.clearInterval(detectTimerRef.current);
        detectTimerRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
      setCameraStatus('idle');
      return;
    }

    let cancelled = false;
    setScanError(null);

    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) setCameraStatus('unavailable');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraStatus('active');

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
            };
          }
        ).BarcodeDetector;

        if (BarcodeDetectorCtor) {
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          detectTimerRef.current = window.setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const codes = await detector.detect(videoRef.current);
              for (const code of codes) {
                if (!code.rawValue) continue;
                const parsed = parseTableScanInput(code.rawValue, activeTableIds);
                if (parsed) {
                  setScannerOpen(false);
                  onTableResolved(parsed.table.id, parsed.seat);
                  return;
                }
              }
            } catch {
              // Ignore transient frame detection failures
            }
          }, 420);
        }
      } catch {
        if (!cancelled) {
          setCameraStatus('unavailable');
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (detectTimerRef.current !== null) {
        window.clearInterval(detectTimerRef.current);
        detectTimerRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
  }, [scannerOpen, activeTableIds, onTableResolved]);

  const handleCycleTheme = () => {
    setThemeIndex((i) => (i + 1) % CARD_THEMES.length);
  };

  const handleCodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseTableScanInput(codeInput, activeTableIds);
    if (!parsed) {
      setScanError('Enter a valid table ID or code (e.g., T1, T2, or 1111–4444).');
      return;
    }
    setScanError(null);
    setCodeInput('');
    setScannerOpen(false);
    onTableResolved(parsed.table.id, parsed.seat);
  };

  const handleDownloadQr = () => {
    const svg = qrWrapRef.current?.querySelector('svg');
    if (!svg) return;
    try {
      const serializer = new XMLSerializer();
      const source = serializer.serializeToString(svg);
      const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `resutoran-${previewTable.id}-qr.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloadNote(`Saved ${previewTable.label} QR`);
      window.setTimeout(() => setDownloadNote(null), 1800);
    } catch {
      setDownloadNote('Download unavailable here');
      window.setTimeout(() => setDownloadNote(null), 1800);
    }
  };

  return (
    <section
      aria-label="Scan your table or choose seat"
      data-testid="table-scan-view"
      className="flex flex-col items-center"
    >
      <div
        style={{ background: theme.background }}
        data-testid="table-scan-backdrop"
        data-theme={theme.id}
        onClick={handleCycleTheme}
        className="relative w-full max-w-[430px] rounded-[32px] overflow-hidden border border-white/20 shadow-[0_28px_80px_rgba(0,0,0,0.55)] flex flex-col justify-between transition-[background] duration-300 cursor-pointer select-none"
      >
        {/* Top bar inside gradient poster */}
        <div
          className="flex items-center justify-between px-4 pt-3.5 pb-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Skip to Available Menu"
            onClick={onSkipToMenu}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/15 hover:bg-black/25 text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-white/90">
            Table Check-In
          </span>

          <button
            type="button"
            data-testid="toggle-scanner-btn"
            aria-label={scannerOpen ? 'Show table QR code' : 'Open QR camera scanner'}
            aria-pressed={scannerOpen}
            onClick={() => setScannerOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/15 hover:bg-black/25 text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {scannerOpen ? (
              <QrCode className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <ScanLine className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Center crisp white rounded QR card */}
        <div className="px-4 pt-5 pb-1.5 flex flex-col items-center">
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[300px] rounded-[24px] bg-white text-[#17120c] px-4 pt-8 pb-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.22)] flex flex-col items-center text-center cursor-default"
          >
            {/* Overlapping circular dish emblem */}
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 h-[52px] w-[52px] rounded-full ring-4 ring-white shadow-md overflow-hidden bg-[#14100a]">
              <img
                src={chickenBiriyaniPhoto}
                alt="Resutoran signature biryani"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            <h2 className="font-manrope text-[20px] font-extrabold tracking-[-0.02em] text-[#17120c]">
              {scannerOpen ? 'Scan Your Table' : 'Scan Your Table'}
            </h2>
            <p className="mt-0.5 text-[12px] font-medium text-neutral-500">
              {scannerOpen
                ? 'Point camera at a table QR or enter code'
                : `${previewTable.label} · ${previewTable.area} · ${previewTable.seats} seats`}
            </p>

            {/* Quick table switcher inside card */}
            {!scannerOpen && (
              <div
                role="group"
                aria-label="Preview table QR"
                className="mt-3 flex items-center gap-1.5 rounded-full bg-neutral-100 p-1"
              >
                {TABLES.map((t) => {
                  const selected = t.id === previewTable.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`scan-preview-${t.id}`}
                      aria-pressed={selected}
                      onClick={() => setPreviewTableId(t.id)}
                      className={`min-w-[44px] rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#17120c] text-white shadow-sm'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {t.label.replace('Table ', 'T')}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Main QR code OR Live Camera Scanner + code entry */}
            {scannerOpen ? (
              <div className="mt-4 w-full space-y-3">
                <div className="relative mx-auto h-[184px] w-full max-w-[240px] rounded-2xl bg-[#10131b] overflow-hidden flex items-center justify-center border border-neutral-200">
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    className={`h-full w-full object-cover ${
                      cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  {/* Corner scan brackets */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-4 rounded-xl border-2 border-[#e8be84]/70"
                  />
                  {cameraStatus !== 'active' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center text-white/80">
                      <Camera className="h-7 w-7 text-[#e8be84] mb-2" aria-hidden="true" />
                      <p className="text-[11.5px] leading-snug">
                        {cameraStatus === 'unavailable'
                          ? 'Camera unavailable here. Enter your table code below.'
                          : 'Requesting camera access…'}
                      </p>
                    </div>
                  )}
                </div>

                <form onSubmit={handleCodeSubmit} className="space-y-2 text-left">
                  <label
                    htmlFor="table-scan-code-input"
                    className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500"
                  >
                    Or type table code / ID
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="table-scan-code-input"
                      data-testid="table-scan-code-input"
                      type="text"
                      value={codeInput}
                      onChange={(e) => {
                        setCodeInput(e.target.value);
                        if (scanError) setScanError(null);
                      }}
                      placeholder="T2 or 2222"
                      autoComplete="off"
                      className="min-w-0 flex-1 rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-[13px] font-semibold text-neutral-900 placeholder:text-neutral-400 focus:border-[#b07314] focus:outline-none"
                    />
                    <button
                      type="submit"
                      data-testid="table-scan-code-submit"
                      className="rounded-xl bg-[#17120c] hover:bg-[#2c2318] px-3.5 py-2 text-[12.5px] font-bold text-white cursor-pointer shrink-0"
                    >
                      Go
                    </button>
                  </div>
                  {scanError && (
                    <p role="alert" className="text-[11.5px] font-medium text-red-600">
                      {scanError}
                    </p>
                  )}
                </form>
              </div>
            ) : (
              <div className="mt-2 flex flex-col items-center">
                <div
                  ref={qrWrapRef}
                  className="rounded-2xl bg-white p-1.5 border border-neutral-200 shadow-inner"
                >
                  <QRCodeSVG
                    value={qrValue}
                    size={124}
                    level="M"
                    marginSize={1}
                    fgColor="#120f0a"
                    bgColor="#ffffff"
                  />
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-neutral-600 max-w-[215px]">
                  Scan this QR code at your table or select your seat manually below
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-[#17120c]">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#d0a473]" />
                  <span>レストラン Resutoran</span>
                  {previewState?.tableCodeId && (
                    <span className="ml-1 font-mono text-[10px] font-semibold text-neutral-500">
                      · {previewTable.tableCode}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleCycleTheme}
            className="mt-2 mb-1 text-[11px] font-medium text-white/95 hover:text-white cursor-pointer drop-shadow-sm"
          >
            Tap background to change color
          </button>
          {downloadNote && (
            <div className="mb-1 rounded-full bg-black/35 px-3 py-0.5 text-[11px] font-semibold text-white">
              {downloadNote}
            </div>
          )}
        </div>

        {/* Bottom docked white action sheet (matches reference 2nd SS) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="rounded-t-[22px] bg-white text-[#17120c] px-4 pt-2.5 pb-3.5 shadow-[0_-12px_32px_rgba(0,0,0,0.16)] cursor-default"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-bold text-neutral-800">
              Choose how to continue
            </span>
            <button
              type="button"
              aria-label="Close check-in and open Available Menu"
              onClick={onSkipToMenu}
              className="flex h-7 w-7 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <button
              type="button"
              data-testid="scan-action-camera"
              onClick={() => setScannerOpen((v) => !v)}
              className="flex flex-col items-center gap-1 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b07314] rounded-xl"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e8f8f0] text-[#178a5b] group-hover:scale-105 transition-transform">
                <Camera className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="text-[10.5px] font-semibold text-neutral-700 leading-tight">
                {scannerOpen ? 'Show QR' : 'Scan QR'}
              </span>
            </button>

            <button
              type="button"
              data-testid="scan-action-manual-seat"
              onClick={onOpenManualSeat}
              className="flex flex-col items-center gap-1 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b07314] rounded-xl"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#fbf0df] text-[#a56433] group-hover:scale-105 transition-transform">
                <Armchair className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="text-[10.5px] font-semibold text-neutral-700 leading-tight">
                Select Seat
              </span>
            </button>

            <button
              type="button"
              data-testid="scan-action-download"
              onClick={handleDownloadQr}
              className="flex flex-col items-center gap-1 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b07314] rounded-xl"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-700 group-hover:scale-105 transition-transform">
                <Download className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="text-[10.5px] font-semibold text-neutral-700 leading-tight">
                Download
              </span>
            </button>

            <button
              type="button"
              data-testid="scan-action-menu"
              onClick={onSkipToMenu}
              className="flex flex-col items-center gap-1 group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b07314] rounded-xl"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#17120c] text-[#e8be84] group-hover:scale-105 transition-transform">
                <UtensilsCrossed className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="text-[10.5px] font-semibold text-neutral-700 leading-tight">
                Menu
              </span>
            </button>
          </div>

          <button
            type="button"
            data-testid="scan-confirm-table-btn"
            onClick={() => onTableResolved(previewTable.id, null)}
            className="mt-3 w-full inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#d0a473] hover:bg-[#c5955f] px-4 py-2 text-[13px] font-bold text-[#14100a] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17120c]"
          >
            <span>Sit at {previewTable.label} &amp; Open Menu</span>
            <ArrowRight className="h-4 w-4 stroke-[2.4]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
