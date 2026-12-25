import { Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { TABLES } from './config';

function getTableDeepLink(tableId: string): string {
  if (typeof window === 'undefined') {
    return `#dine/customer/${tableId}`;
  }
  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  return `${base}#dine/customer/${tableId}`;
}

export default function TableCodesPrint() {
  const handlePrint = () => {
    try {
      window.print();
    } catch {
      // Print unavailable in some sandboxed frames
    }
  };

  return (
    <section aria-labelledby="table-qr-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3
            id="table-qr-heading"
            className="font-archivo text-lg font-black uppercase tracking-tight text-white"
          >
            Table QR Codes
          </h3>
          <p className="text-xs text-white/70">
            Scan any card to open the menu preselected to that exact table.
          </p>
        </div>
        <button
          type="button"
          onClick={handlePrint}
          className="print:hidden inline-flex min-h-[38px] items-center gap-2 rounded-full bg-white/12 hover:bg-white/20 px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
        >
          <Printer className="w-4 h-4 text-[#e8be84]" aria-hidden="true" />
          <span>Print cards</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {TABLES.map((table) => {
          const url = getTableDeepLink(table.id);
          return (
            <div
              key={table.id}
              data-testid={`qr-card-${table.id}`}
              className="rounded-2xl bg-white text-[#15100a] p-5 flex flex-col items-center text-center shadow-lg border border-black/10 break-inside-avoid"
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#8a5b2c]">
                レストラン Resutoran
              </div>
              <div className="font-archivo text-xl font-black uppercase mt-1">
                {table.label}
              </div>
              <div className="text-xs font-medium text-neutral-600 mb-3">
                {table.area} · {table.seats} seats
              </div>

              <div className="rounded-xl bg-white p-2 border border-neutral-200">
                <QRCodeSVG
                  value={url}
                  size={136}
                  level="M"
                  marginSize={2}
                />
              </div>

              <div className="mt-3 text-[11px] font-semibold text-neutral-700 break-all">
                #dine/customer/{table.id}
              </div>
              <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Scan to order · No app needed
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
