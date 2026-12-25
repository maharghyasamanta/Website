import { Users, MapPin } from 'lucide-react';
import type { DerivedTableState } from './orders';
import FloorPlan from './FloorPlan';

interface TablePickerProps {
  tableStates: DerivedTableState[];
  selectedTableId: string | null;
  onSelectTable: (tableId: string) => void;
}

export default function TablePicker({
  tableStates,
  selectedTableId,
  onSelectTable,
}: TablePickerProps) {
  return (
    <section aria-labelledby="table-picker-heading" className="space-y-6">
      <div>
        <div className="flex items-center gap-2.5 mb-2">
          <span aria-hidden="true" className="w-5 h-px bg-[#cf9e61]/70" />
          <span className="nocturne-kicker text-[10.5px] leading-none">Step 1 · Choose Your Seat</span>
        </div>
        <h2
          id="table-picker-heading"
          className="font-archivo text-2xl sm:text-3xl font-black uppercase tracking-tight text-white"
        >
          Which table are you at?
        </h2>
        <p className="mt-1.5 text-sm text-white/75">
          Tap your table card or pick it directly on the floor map below.
        </p>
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
                  ? 'bg-[#d0a473]/20 border-[#d0a473]'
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
