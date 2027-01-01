import {
  formatRupees,
  type DerivedTableState,
  type OrderStatus,
  type RoomKpis,
} from './orders';
import type { TableHighlightState } from './useDining';
import FloorPlan from './FloorPlan';
import TablePanel from './TablePanel';

interface RoomOverviewProps {
  tableStates: DerivedTableState[];
  kpis: RoomKpis;
  selectedTableId: string | null;
  highlight: TableHighlightState | null;
  panelError: string | null;
  onDismissPanelError: () => void;
  onSelectTable: (tableId: string | null) => void;
  onAdvanceOrder: (orderId: string, nextStatus: OrderStatus) => void;
  onCancelOrder: (orderId: string) => void;
  onCloseTable: (tableId: string) => void;
}

export default function RoomOverview({
  tableStates,
  kpis,
  selectedTableId,
  highlight,
  panelError,
  onDismissPanelError,
  onSelectTable,
  onAdvanceOrder,
  onCancelOrder,
  onCloseTable,
}: RoomOverviewProps) {
  const selectedTableState =
    tableStates.find((t) => t.table.id === selectedTableId) ?? null;

  return (
    <div data-testid="room-overview" className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div
          data-testid="kpi-active-orders"
          className="soda-glass-surface rounded-2xl px-4 py-3"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
            Active Orders
          </div>
          <div className="mt-1 font-archivo text-2xl font-black text-[#f3cfa5] tabular-nums">
            {kpis.activeOrders}
          </div>
        </div>

        <div
          data-testid="kpi-tables-occupied"
          className="soda-glass-surface rounded-2xl px-4 py-3"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
            Tables Occupied
          </div>
          <div className="mt-1 font-archivo text-2xl font-black text-white tabular-nums">
            {kpis.tablesOccupied} / {kpis.tablesTotal}
          </div>
        </div>

        <div
          data-testid="kpi-orders-today"
          className="soda-glass-surface rounded-2xl px-4 py-3"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
            Orders Today
          </div>
          <div className="mt-1 font-archivo text-2xl font-black text-white tabular-nums">
            {kpis.ordersToday}
          </div>
        </div>

        <div
          data-testid="kpi-revenue-today"
          className="soda-glass-surface rounded-2xl px-4 py-3"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
            Revenue Today
          </div>
          <div className="mt-1 font-archivo text-2xl font-black text-emerald-300 tabular-nums">
            {formatRupees(kpis.revenueTodayInr)}
          </div>
        </div>

        <div
          data-testid="kpi-avg-prep"
          className="soda-glass-surface rounded-2xl px-4 py-3 col-span-2 sm:col-span-1"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
            Avg Prep Time
          </div>
          <div className="mt-1 font-archivo text-2xl font-black text-white tabular-nums">
            {kpis.avgPrepMinutes !== null ? `${kpis.avgPrepMinutes}m` : '—'}
          </div>
        </div>
      </div>

      {/* State Legend */}
      <div className="inline-flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-white/12 bg-[#0e0805]/90 px-4 py-2 text-xs text-white/88">
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full bg-[#0f2419] border-2 border-emerald-400" />
          Available
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full bg-[#B91C1C] border-2 border-red-300" />
          Occupied
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full bg-[#B91C1C] ring-2 ring-[var(--accent-caramel)]" />
          Order active
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full bg-emerald-500 border border-[#0d0704]" />
          Ready to serve
        </span>
      </div>

      {/* Floor Plan + Table Panel */}
      <div
        className={`grid gap-5 items-start ${
          selectedTableState ? 'grid-cols-1 lg:grid-cols-[1fr_360px]' : 'grid-cols-1'
        }`}
      >
        <FloorPlan
          tableStates={tableStates}
          selectedTableId={selectedTableId}
          highlight={highlight}
          interactive
          onSelectTable={(id) => onSelectTable(id)}
        />

        <TablePanel
          tableState={selectedTableState}
          errorMessage={panelError}
          onDismissError={onDismissPanelError}
          onClose={() => onSelectTable(null)}
          onAdvanceOrder={onAdvanceOrder}
          onCancelOrder={onCancelOrder}
          onCloseTable={onCloseTable}
        />
      </div>
    </div>
  );
}
