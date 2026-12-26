import { ArrowRight, Armchair, MapPin, QrCode, Users } from 'lucide-react';
import type { DerivedTableState } from './orders';
import FloorPlan from './FloorPlan';

interface TablePickerProps {
  tableStates: DerivedTableState[];
  selectedTableId: string | null;
  selectedSeat?: number | null;
  onSelectTable: (tableId: string) => void;
  onSelectSeat?: (seat: number | null) => void;
  onConfirmSeat?: (tableId: string, seat: number | null) => void;
  onBackToScan?: () => void;
}

export default function TablePicker({
  tableStates,
  selectedTableId,
  selectedSeat = null,
  onSelectTable,
  onSelectSeat,
  onConfirmSeat,
  onBackToScan,
}: TablePickerProps) {
  const activeEntry =
    tableStates.find((ts) => ts.table.id === selectedTableId) ?? null;

  const seatNumbers = activeEntry
    ? Array.from({ length: activeEntry.table.seats }, (_, idx) => idx + 1)
    : [];

  return (
    <section aria-labelledby="table-picker-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 mb-2">
            <span aria-hidden="true" className="w-5 h-px bg-[#cf9e61]/70" />
            <span className="nocturne-kicker text-[10.5px] leading-none">
              Manual Check-In · Choose Table &amp; Seat
            </span>
          </div>
          <h2
            id="table-picker-heading"
            className="font-archivo text-2xl sm:text-3xl font-black uppercase tracking-tight text-white"
          >
            Which table are you at?
          </h2>
          <p className="mt-1.5 text-sm text-white/75">
            Tap your table card or floor map, pick your seat, then head to the Available Menu.
          </p>
        </div>

        {onBackToScan && (
          <button
            type="button"
            data-testid="back-to-scan-btn"
            onClick={onBackToScan}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer transition-colors"
          >
            <QrCode className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
            <span>Scan Table QR instead</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {tableStates.map((ts) => {
          const isFree = ts.status === 'available';
          const isSelected = selectedTableId === ts.table.id;
          return (
            <button
              key={ts.table.id}
              type="button"
              data-testid={`pick-table-${ts.table.id}`}
              aria-pressed={isSelected}
              onClick={() => onSelectTable(ts.table.id)}
              className={`group rounded-2xl border p-4 sm:p-5 text-left transition-colors cursor-pointer min-h-[126px] flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
                isSelected
                  ? 'bg-[#d0a473]/20 border-[#d0a473] shadow-[0_10px_28px_rgba(208,164,115,0.18)]'
                  : 'soda-glass-surface hover:border-[#d0a473]/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-archivo text-xl font-black uppercase tracking-tight text-white">
                  {ts.table.label}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                    isFree
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-red-900/55 text-red-100 border border-red-400/45'
                  }`}
                >
                  {isFree ? 'Free' : 'In use'}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 text-xs text-white/75">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
                  {ts.table.area}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
                  {ts.table.seats} seats
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Step 2: Optional manual seat selector when a table is highlighted */}
      {activeEntry && onConfirmSeat && (
        <div
          data-testid="manual-seat-panel"
          className="rounded-2xl bg-[#151a26] border border-[#d0a473]/45 p-5 sm:p-6 shadow-[0_16px_40px_rgba(0,0,0,0.35)] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d0a473] text-[#14100a] shrink-0">
                <Armchair className="w-4.5 h-4.5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-manrope text-[16px] font-bold text-white leading-tight">
                  Select your seat at {activeEntry.table.label}
                </h3>
                <p className="text-xs text-white/60">
                  {activeEntry.table.area} · Tap a seat number or continue with any open seat
                </p>
              </div>
            </div>
          </div>

          <div
            role="group"
            aria-label={`Choose seat at ${activeEntry.table.label}`}
            className="flex flex-wrap items-center gap-2"
          >
            {seatNumbers.map((num) => {
              const isSeatActive = selectedSeat === num;
              return (
                <button
                  key={num}
                  type="button"
                  data-testid={`pick-seat-${num}`}
                  aria-pressed={isSeatActive}
                  onClick={() => onSelectSeat?.(isSeatActive ? null : num)}
                  className={`min-h-[40px] min-w-[82px] rounded-xl border px-3.5 py-2 text-[13px] font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
                    isSeatActive
                      ? 'bg-[#d0a473] border-[#d0a473] text-[#14100a]'
                      : 'bg-white/[0.06] border-white/15 text-white/85 hover:border-[#d0a473]/60 hover:text-white'
                  }`}
                >
                  Seat {num}
                </button>
              );
            })}
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-testid="confirm-seat-open-menu-btn"
              onClick={() => onConfirmSeat(activeEntry.table.id, selectedSeat)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#d0a473] hover:bg-[#dbb283] px-5 py-2.5 text-[13.5px] font-bold text-[#14100a] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span>
                {selectedSeat
                  ? `Confirm ${activeEntry.table.label} · Seat ${selectedSeat} & Open Menu`
                  : `Confirm ${activeEntry.table.label} & Open Menu`}
              </span>
              <ArrowRight className="w-4 h-4 stroke-[2.4]" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="max-w-xl">
        <div className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#e8be84]">
          Floor Map
        </div>
        <FloorPlan
          tableStates={tableStates}
          selectedTableId={selectedTableId}
          compact
          interactive
          onSelectTable={onSelectTable}
        />
      </div>
    </section>
  );
}
