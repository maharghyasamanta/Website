import { useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';
import type { FlavorId } from '../data/flavors';
import { DINING_FLAGS } from './config';
import { isStaffPinUnlocked, setStaffPinUnlocked } from './storage';
import {
  formatRupees,
  type DerivedTableState,
  type DiningOrder,
  type DiningPreferences,
  type DiningState,
  type OrderStatus,
  type RoomKpis,
} from './orders';
import type { TableHighlightState } from './useDining';
import NotificationBell from './NotificationBell';
import RoomOverview from './RoomOverview';
import KitchenBoard from './KitchenBoard';
import TableCodesPrint from './TableCodesPrint';
import DeliveredHistory from './DeliveredHistory';
import MenuPriceEditor from './MenuPriceEditor';
import StatusBanner from './StatusBanner';

type RestaurantTab = 'live' | 'kitchen' | 'tables' | 'prices';

interface RestaurantViewProps {
  state: DiningState;
  tableStates: DerivedTableState[];
  kpis: RoomKpis;
  prefs: DiningPreferences;
  unreadCount: number;
  highlight: TableHighlightState | null;
  now: Date;
  selectedTableId: string | null;
  deliveredOrders: DiningOrder[];
  priceOverrides: Partial<Record<FlavorId, number>>;
  onSelectTable: (tableId: string | null) => void;
  onViewTableFromAlert: (tableId: string, notificationId: string) => void;
  onMarkSeen: (id: string) => void;
  onMarkAllSeen: () => void;
  onToggleSound: () => void;
  onToggleBrowserNotifications: () => void;
  onAdvanceOrder: (
    orderId: string,
    nextStatus: OrderStatus
  ) => { ok: true; value?: { rotatedTableCodeId?: string | null } } | { ok: false; error: string };
  onCancelOrder: (orderId: string) => { ok: true } | { ok: false; error: string };
  onCloseTable: (tableId: string) => { ok: true } | { ok: false; error: string };
  onUpdatePrice: (
    itemId: FlavorId,
    rawPrice: string
  ) => { ok: true; value: { itemId: FlavorId; price: number } } | { ok: false; error: string };
  onResetPrice: (itemId?: FlavorId) => void;
}

export default function RestaurantView({
  state,
  tableStates,
  kpis,
  prefs,
  unreadCount,
  highlight,
  now,
  selectedTableId,
  deliveredOrders,
  priceOverrides,
  onSelectTable,
  onViewTableFromAlert,
  onMarkSeen,
  onMarkAllSeen,
  onToggleSound,
  onToggleBrowserNotifications,
  onAdvanceOrder,
  onCancelOrder,
  onCloseTable,
  onUpdatePrice,
  onResetPrice,
}: RestaurantViewProps) {
  const [tab, setTab] = useState<RestaurantTab>('live');
  const [panelError, setPanelError] = useState<string | null>(null);
  const [tableNotice, setTableNotice] = useState<string | null>(null);

  // Demo-grade staff PIN gate (NOT real security). Disabled by default.
  const [unlocked, setUnlocked] = useState<boolean>(
    () => !DINING_FLAGS.STAFF_PIN_ENABLED || isStaffPinUnlocked()
  );
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const handlePinSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === DINING_FLAGS.STAFF_PIN) {
      setStaffPinUnlocked(true);
      setUnlocked(true);
      setPinError(null);
      return;
    }
    setPinError('Incorrect PIN.');
  };

  if (!unlocked) {
    return (
      <div className="mx-auto max-w-sm px-4 pt-12">
        <form
          onSubmit={handlePinSubmit}
          className="soda-modal-surface rounded-3xl p-6 space-y-4 text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#d0a473]/20 text-[#e8be84]">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-archivo text-xl font-black uppercase text-white">
              Staff Access
            </h1>
            <p className="mt-1 text-xs text-white/70">
              Enter the staff PIN to open the live dining console.
            </p>
          </div>
          <div>
            <label htmlFor="staff-pin" className="sr-only">
              Staff PIN
            </label>
            <input
              id="staff-pin"
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="4-digit PIN"
              className="w-full rounded-xl bg-black/45 border border-white/20 px-4 py-2.5 text-center text-lg tracking-[0.3em] text-white focus:border-[#d0a473] focus:outline-none"
            />
            {pinError && (
              <p role="alert" className="mt-1.5 text-xs text-red-300">
                {pinError}
              </p>
            )}
          </div>
          <button
            type="submit"
            className="nocturne-btn-fill w-full min-h-[44px] rounded-full text-sm font-bold cursor-pointer"
          >
            Unlock
          </button>
        </form>
      </div>
    );
  }

  const handleAdvance = (orderId: string, nextStatus: OrderStatus) => {
    setPanelError(null);
    setTableNotice(null);
    const res = onAdvanceOrder(orderId, nextStatus);
    if (!res.ok) {
      setPanelError(res.error);
      return;
    }
    if (nextStatus === 'served' && res.value?.rotatedTableCodeId) {
      const order = state.orders.find((o) => o.id === orderId);
      const label = order?.tableLabel ?? 'Table';
      setTableNotice(
        `${orderId} delivered! ${label} unique ID rotated to ${res.value.rotatedTableCodeId}.`
      );
    }
  };

  const handleCancel = (orderId: string) => {
    setPanelError(null);
    const res = onCancelOrder(orderId);
    if (!res.ok) setPanelError(res.error);
  };

  const handleCloseTable = (tableId: string) => {
    setPanelError(null);
    setTableNotice(null);
    const current = tableStates.find((t) => t.table.id === tableId);
    const billedTotal = current?.sessionTotalInr ?? 0;
    const res = onCloseTable(tableId);
    if (!res.ok) {
      setPanelError(res.error);
      return;
    }
    const label = current?.table.label ?? tableId;
    setTableNotice(
      `${label} billed out (${formatRupees(billedTotal)}). Table is now free and its unique ID has been rotated.`
    );
  };

  const handleViewTable = (tableId: string, notificationId: string) => {
    setTab('live');
    onViewTableFromAlert(tableId, notificationId);
  };

  const tabs: Array<{ id: RestaurantTab; label: string }> = [
    { id: 'live', label: 'Live Room' },
    { id: 'kitchen', label: 'Kitchen' },
    { id: 'tables', label: 'Tables' },
    { id: 'prices', label: 'Prices' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-4 pb-24 space-y-5">
      {/* Top Console Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="nocturne-kicker text-[10.5px] leading-none">
            Restaurant Operations
          </p>
          <h1 className="font-archivo text-2xl sm:text-3xl font-black uppercase tracking-tight text-white mt-1">
            Live Dining Console
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 max-w-full">
          <div role="tablist" aria-label="Restaurant views" className="flex items-center gap-0.5 sm:gap-1 rounded-full bg-black/45 border border-white/15 p-1">
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`restaurant-tab-${t.id}`}
                  onClick={() => {
                    setTab(t.id);
                    setPanelError(null);
                  }}
                  className={`min-h-[34px] rounded-full px-2.5 sm:px-3.5 py-1 text-[11.5px] sm:text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#d0a473] text-[#15100a]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <NotificationBell
            state={state}
            unreadCount={unreadCount}
            prefs={prefs}
            now={now}
            onMarkSeen={onMarkSeen}
            onMarkAllSeen={onMarkAllSeen}
            onViewTable={handleViewTable}
            onToggleSound={onToggleSound}
            onToggleBrowserNotifications={onToggleBrowserNotifications}
          />
        </div>
      </div>

      {tableNotice && (
        <StatusBanner
          tone="success"
          message={tableNotice}
          onDismiss={() => setTableNotice(null)}
        />
      )}

      {tab === 'live' && (
        <RoomOverview
          tableStates={tableStates}
          kpis={kpis}
          selectedTableId={selectedTableId}
          highlight={highlight}
          panelError={panelError}
          onDismissPanelError={() => setPanelError(null)}
          onSelectTable={(id) => {
            setPanelError(null);
            onSelectTable(id);
          }}
          onAdvanceOrder={handleAdvance}
          onCancelOrder={handleCancel}
          onCloseTable={handleCloseTable}
        />
      )}

      {tab === 'kitchen' && (
        <KitchenBoard
          state={state}
          now={now}
          onAdvanceOrder={handleAdvance}
          onCancelOrder={handleCancel}
        />
      )}

      {tab === 'tables' && (
        <div className="space-y-8">
          {panelError && (
            <StatusBanner
              tone="error"
              message={panelError}
              onDismiss={() => setPanelError(null)}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {tableStates.map((ts) => {
              const isFree = ts.status === 'available';
              return (
                <div
                  key={ts.table.id}
                  className="soda-glass-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-archivo text-lg font-black uppercase text-white">
                        {ts.table.label}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                          isFree
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : 'bg-red-900/55 text-red-100 border border-red-400/45'
                        }`}
                      >
                        {isFree ? 'Available' : ts.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-white/65">
                      {ts.table.area} · {ts.table.seats} seats
                    </p>
                    <span
                      data-testid={`table-code-id-${ts.table.id}`}
                      className="mt-2 inline-flex items-center rounded-md bg-[#d0a473]/14 border border-[#d0a473]/35 px-2 py-0.5 font-mono text-[11px] font-bold text-[#f3cfa5]"
                    >
                      ID: {ts.tableCodeId}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10.5px] text-white/60">Session total</div>
                      <div className="text-base font-extrabold text-white tabular-nums">
                        {formatRupees(ts.sessionTotalInr)}
                      </div>
                    </div>
                    {ts.session && (
                      <button
                        type="button"
                        onClick={() => handleCloseTable(ts.table.id)}
                        className="min-h-[34px] rounded-full border border-[#cf9e61]/55 bg-white/10 hover:bg-white/18 px-3.5 py-1 text-xs font-bold text-white cursor-pointer"
                      >
                        Bill out
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <TableCodesPrint />
        </div>
      )}

      {tab === 'prices' && (
        <MenuPriceEditor
          priceOverrides={priceOverrides}
          onUpdatePrice={onUpdatePrice}
          onResetPrice={onResetPrice}
        />
      )}

      <DeliveredHistory orders={deliveredOrders} now={now} />
    </div>
  );
}
