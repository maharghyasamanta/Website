import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, MapPin, Users, UtensilsCrossed } from 'lucide-react';
import { FLAVORS, type FlavorId } from '../data/flavors';
import { TABLES } from './config';
import {
  getDeviceOrdersForCurrentSession,
  type DerivedTableState,
  type DeviceDiningState,
  type DiningState,
  type DraftLine,
  type FieldErrors,
  type OrderStatus,
} from './orders';
import AvailableMenuSection from '../components/AvailableMenuSection';
import TablePicker from './TablePicker';
import MenuBrowser from './MenuBrowser';
import OrderCart from './OrderCart';
import OrderTracker from './OrderTracker';
import StatusBanner from './StatusBanner';

interface CustomerViewProps {
  preselectedTableId: string | null;
  state: DiningState;
  device: DeviceDiningState;
  tableStates: DerivedTableState[];
  siteCart: Partial<Record<FlavorId, number>>;
  priceOverrides?: Partial<Record<FlavorId, number>>;
  now: Date;
  onSelectTableRoute: (tableId: string | null) => void;
  onUpdateDevice: (updater: (prev: DeviceDiningState) => DeviceDiningState) => void;
  onUpdateDraft: (updater: (prev: DraftLine[]) => DraftLine[]) => void;
  onSubmitOrder: (input: {
    tableId: string;
    seat?: number | null;
    guestName?: string;
    tableCode?: string;
    orderNote?: string;
    items: Array<{ itemId: string; qty: number; note?: string }>;
  }) => { ok: true; value: { order: { id: string } } } | { ok: false; error: string; fieldErrors?: FieldErrors };
  onChangeOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus,
    actor: 'customer'
  ) => { ok: true } | { ok: false; error: string };
  onSelectItem?: (id: FlavorId) => void;
  onOpenCategory?: (category: 'drinks' | 'biryani') => void;
  onOpenStory?: () => void;
  onAddToCart?: (id: FlavorId) => void;
}

export default function CustomerView({
  preselectedTableId,
  state,
  device,
  tableStates,
  siteCart,
  priceOverrides,
  now,
  onSelectTableRoute,
  onUpdateDevice,
  onUpdateDraft,
  onSubmitOrder,
  onChangeOrderStatus,
  onSelectItem,
  onOpenCategory,
  onOpenStory,
  onAddToCart,
}: CustomerViewProps) {
  const [selectedTableId, setSelectedTableId] = useState<string | null>(() => {
    if (preselectedTableId && TABLES.some((t) => t.id === preselectedTableId)) {
      return preselectedTableId;
    }
    return null;
  });
  const [activeOption, setActiveOption] = useState<'menu' | 'table'>('menu');
  const [tableCode, setTableCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [justPlacedOrderId, setJustPlacedOrderId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedTableId && TABLES.some((t) => t.id === preselectedTableId)) {
      setSelectedTableId(preselectedTableId);
    } else if (preselectedTableId === null) {
      setSelectedTableId(null);
    }
  }, [preselectedTableId]);

  const activeTable = useMemo(
    () => TABLES.find((t) => t.id === selectedTableId) ?? null,
    [selectedTableId]
  );

  const activeTableCodeId = useMemo(
    () =>
      activeTable
        ? tableStates.find((ts) => ts.table.id === activeTable.id)?.tableCodeId ?? null
        : null,
    [activeTable, tableStates]
  );

  const siteCartCount = useMemo(
    () => Object.values(siteCart).reduce((sum, qty) => sum + (qty ?? 0), 0),
    [siteCart]
  );

  const myOrders = useMemo(() => {
    if (!activeTable) return [];
    const ids = device.myOrderIdsByTable[activeTable.id] ?? [];
    return getDeviceOrdersForCurrentSession(state, activeTable.id, ids);
  }, [activeTable, device.myOrderIdsByTable, state]);

  const handleSelectTable = (tableId: string) => {
    setSelectedTableId(tableId);
    setFieldErrors({});
    setSubmitError(null);
    setTableCode('');
    setJustPlacedOrderId(null);
    onUpdateDevice((prev) => {
      const target = TABLES.find((t) => t.id === tableId);
      const safeSeat =
        prev.selectedSeat !== null && target && prev.selectedSeat <= target.seats
          ? prev.selectedSeat
          : null;
      return { ...prev, selectedTableId: tableId, selectedSeat: safeSeat };
    });
    onSelectTableRoute(tableId);
  };

  const handleSetQty = (itemId: FlavorId, qty: number) => {
    onUpdateDraft((prev) => {
      if (qty <= 0) {
        return prev.filter((l) => l.itemId !== itemId);
      }
      const existing = prev.find((l) => l.itemId === itemId);
      if (existing) {
        return prev.map((l) => (l.itemId === itemId ? { ...l, qty } : l));
      }
      return [...prev, { itemId, qty, note: '' }];
    });
  };

  const handleSetNote = (itemId: FlavorId, note: string) => {
    onUpdateDraft((prev) =>
      prev.map((l) => (l.itemId === itemId ? { ...l, note } : l))
    );
  };

  const handleImportSiteCart = () => {
    onUpdateDraft((prev) => {
      const map = new Map<FlavorId, DraftLine>(prev.map((l) => [l.itemId, { ...l }]));
      (Object.keys(siteCart) as FlavorId[]).forEach((id) => {
        const qty = siteCart[id] ?? 0;
        if (qty <= 0 || !(id in FLAVORS)) return;
        const existing = map.get(id);
        if (existing) {
          existing.qty = Math.min(20, existing.qty + qty);
        } else {
          map.set(id, { itemId: id, qty: Math.min(20, qty), note: '' });
        }
      });
      return Array.from(map.values());
    });
    setStatusFeedback('Copied items from your showcase cart into this table order.');
  };

  const handlePlaceOrder = (): boolean => {
    if (!activeTable) return false;
    setFieldErrors({});
    setSubmitError(null);
    setStatusFeedback(null);

    const res = onSubmitOrder({
      tableId: activeTable.id,
      seat: device.selectedSeat,
      guestName: device.guestName,
      tableCode,
      orderNote: device.orderNote,
      items: device.draft.map((l) => ({
        itemId: l.itemId,
        qty: l.qty,
        note: l.note,
      })),
    });

    if (!res.ok) {
      setFieldErrors(res.fieldErrors ?? {});
      setSubmitError(res.error);
      return false;
    }

    setJustPlacedOrderId(res.value.order.id);
    setTableCode('');
    setStatusFeedback(
      `Order ${res.value.order.id} placed for ${activeTable.label}. Track its live progress below.`
    );
    return true;
  };

  const handleCancelOrder = (orderId: string) => {
    const res = onChangeOrderStatus(orderId, 'cancelled', 'customer');
    if (!res.ok) {
      setSubmitError(res.error);
      return;
    }
    setStatusFeedback(`Order ${orderId} was cancelled.`);
  };

  const activeTablesCount = useMemo(
    () => tableStates.filter((ts) => ts.openOrderCount > 0).length,
    [tableStates]
  );

  if (!activeTable) {
    return (
      <div
        data-testid="customer-hub"
        className="mx-auto max-w-[1160px] px-4 sm:px-6 pt-4 pb-16 space-y-8"
      >
        <div
          role="tablist"
          aria-label="Customer options"
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <button
            type="button"
            role="tab"
            id="customer-tab-menu"
            aria-selected={activeOption === 'menu'}
            aria-controls="customer-panel-menu"
            data-testid="customer-option-menu"
            onClick={() => setActiveOption('menu')}
            className={`group flex items-start gap-4 rounded-2xl border p-5 sm:p-6 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
              activeOption === 'menu'
                ? 'bg-[#171c28] border-[#d0a473]/70 shadow-[0_14px_34px_rgba(0,0,0,0.38)]'
                : 'bg-[#121620] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                activeOption === 'menu'
                  ? 'bg-[#d0a473] text-[#14100a]'
                  : 'bg-[#202634] text-[#e8be84] group-hover:bg-[#293142]'
              }`}
            >
              <UtensilsCrossed className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-manrope text-[19px] font-bold tracking-[-0.015em] text-white">
                  Available Menu
                </h2>
                {siteCartCount > 0 && (
                  <span className="rounded-full bg-[#d0a473]/20 border border-[#d0a473]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#e8be84] tabular-nums">
                    {siteCartCount} in bag
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[13.5px] leading-[1.5] text-white/65">
                Browse chilled drinks &amp; dum biryanis, inspect in 3D, or add to bag.
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            id="customer-tab-table"
            aria-selected={activeOption === 'table'}
            aria-controls="customer-panel-table"
            data-testid="customer-option-table"
            onClick={() => setActiveOption('table')}
            className={`group flex items-start gap-4 rounded-2xl border p-5 sm:p-6 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
              activeOption === 'table'
                ? 'bg-[#171c28] border-[#d0a473]/70 shadow-[0_14px_34px_rgba(0,0,0,0.38)]'
                : 'bg-[#121620] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                activeOption === 'table'
                  ? 'bg-[#d0a473] text-[#14100a]'
                  : 'bg-[#202634] text-[#e8be84] group-hover:bg-[#293142]'
              }`}
            >
              <MapPin className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-manrope text-[19px] font-bold tracking-[-0.015em] text-white">
                  Which table are you at?
                </h2>
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-white/50 tabular-nums">
                  {activeTablesCount > 0 ? `${activeTablesCount} active` : `${TABLES.length} tables`}
                </span>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-[1.5] text-white/65">
                Choose your table &amp; seat on the floor map to order straight to the kitchen.
              </p>
            </div>
          </button>
        </div>

        {activeOption === 'menu' ? (
          <div role="tabpanel" id="customer-panel-menu" aria-labelledby="customer-tab-menu">
            <AvailableMenuSection
              cart={siteCart}
              priceOverrides={priceOverrides}
              idPrefix="customer-menu"
              onSelectItem={(id) => onSelectItem?.(id)}
              onOpenCategory={onOpenCategory}
              onOpenStory={onOpenStory}
              onAddToCart={(id) => onAddToCart?.(id)}
              onChooseTable={() => setActiveOption('table')}
            />
          </div>
        ) : (
          <div role="tabpanel" id="customer-panel-table" aria-labelledby="customer-tab-table">
            <TablePicker
              tableStates={tableStates}
              selectedTableId={selectedTableId}
              onSelectTable={handleSelectTable}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-4 pb-28 lg:pb-16 space-y-6">
      {/* Table context header */}
      <div className="soda-glass-surface rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            data-testid="change-table-btn"
            onClick={() => {
              setSelectedTableId(null);
              setActiveOption('table');
              onSelectTableRoute(null);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/18 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
            <span>Change table</span>
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-archivo text-xl sm:text-2xl font-black uppercase tracking-tight text-white leading-none">
                {activeTable.label}
              </h1>
              {activeTableCodeId && (
                <span
                  data-testid="customer-table-code-id"
                  className="rounded-md bg-[#d0a473]/15 border border-[#d0a473]/40 px-2 py-0.5 font-mono text-[11px] font-bold text-[#f3cfa5]"
                >
                  ID: {activeTableCodeId}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-white/75">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
                {activeTable.area}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Users className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
                {activeTable.seats} seats
              </span>
            </div>
          </div>
        </div>
      </div>

      {statusFeedback && (
        <StatusBanner
          tone="success"
          message={statusFeedback}
          onDismiss={() => setStatusFeedback(null)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        <div className="space-y-8 min-w-0">
          <MenuBrowser
            draft={device.draft}
            priceOverrides={priceOverrides}
            itemNoteErrors={fieldErrors.itemNotes}
            onSetQty={handleSetQty}
            onSetNote={handleSetNote}
          />

          <OrderTracker
            state={state}
            tableId={activeTable.id}
            myOrders={myOrders}
            justPlacedOrderId={justPlacedOrderId}
            now={now}
            onCancelOrder={handleCancelOrder}
          />
        </div>

        <OrderCart
          table={activeTable}
          draft={device.draft}
          priceOverrides={priceOverrides}
          seat={device.selectedSeat}
          guestName={device.guestName}
          tableCode={tableCode}
          orderNote={device.orderNote}
          siteCartCount={siteCartCount}
          fieldErrors={fieldErrors}
          submitError={submitError}
          onSeatChange={(seat) =>
            onUpdateDevice((prev) => ({ ...prev, selectedSeat: seat }))
          }
          onGuestNameChange={(guestName) =>
            onUpdateDevice((prev) => ({ ...prev, guestName }))
          }
          onTableCodeChange={setTableCode}
          onOrderNoteChange={(orderNote) =>
            onUpdateDevice((prev) => ({ ...prev, orderNote }))
          }
          onRemoveLine={(itemId) => handleSetQty(itemId, 0)}
          onClearDraft={() => onUpdateDraft(() => [])}
          onImportSiteCart={handleImportSiteCart}
          onPlaceOrder={handlePlaceOrder}
        />
      </div>
    </div>
  );
}
