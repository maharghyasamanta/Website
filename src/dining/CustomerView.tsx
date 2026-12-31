import { useEffect, useMemo, useState } from 'react';
import { Armchair, ArrowLeft, ArrowRight, MapPin, QrCode, Users, UtensilsCrossed } from 'lucide-react';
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
import LegalAgeGateModal from '../components/LegalAgeGateModal';
import {
  confirmLegalAgeSession,
  DEFAULT_ICE_CUBES,
  DEFAULT_SPIRIT_ID,
  getCartLineKey,
  hasLegalAgeConfirmed,
  normalizeOrderOptions,
  type OrderItemOptions,
  type ShowcaseCartLine,
  type SpiritId,
} from '../data/spiritConfig';
import TablePicker from './TablePicker';
import TableScanView from './TableScanView';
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
  siteCartLines?: ShowcaseCartLine[];
  spiritChoice?: SpiritId;
  iceCubes?: number;
  priceOverrides?: Partial<Record<FlavorId, number>>;
  now: Date;
  onChangeSpirit?: (spirit: SpiritId) => void;
  onChangeIce?: (iceCubes: number) => void;
  onSelectTableRoute: (tableId: string | null) => void;
  onUpdateDevice: (updater: (prev: DeviceDiningState) => DeviceDiningState) => void;
  onUpdateDraft: (updater: (prev: DraftLine[]) => DraftLine[]) => void;
  onSubmitOrder: (input: {
    tableId: string;
    seat?: number | null;
    guestName?: string;
    tableCode?: string;
    orderNote?: string;
    items: Array<{ itemId: string; qty: number; note?: string; options?: OrderItemOptions }>;
  }) => { ok: true; value: { order: { id: string } } } | { ok: false; error: string; fieldErrors?: FieldErrors };
  onChangeOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus,
    actor: 'customer'
  ) => { ok: true } | { ok: false; error: string };
  onSelectItem?: (id: FlavorId) => void;
  onOpenCategory?: (category: 'drinks' | 'biryani' | 'momos' | 'spirits') => void;
  onOpenStory?: () => void;
  onAddToCart?: (id: FlavorId, options?: OrderItemOptions) => void;
}

export default function CustomerView({
  preselectedTableId,
  state,
  device,
  tableStates,
  siteCart,
  siteCartLines,
  spiritChoice: propSpiritChoice,
  iceCubes: propIceCubes,
  priceOverrides,
  now,
  onChangeSpirit: propOnChangeSpirit,
  onChangeIce: propOnChangeIce,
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
  const [activeOption, setActiveOption] = useState<'scan' | 'table' | 'menu'>('scan');
  const [draftPickTableId, setDraftPickTableId] = useState<string | null>(
    () => device.selectedTableId ?? TABLES[0].id
  );
  const [tableCode, setTableCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [justPlacedOrderId, setJustPlacedOrderId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [localSpirit, setLocalSpirit] = useState<SpiritId>(DEFAULT_SPIRIT_ID);
  const [localIce, setLocalIce] = useState<number>(DEFAULT_ICE_CUBES);
  const [pendingAgeAction, setPendingAgeAction] = useState<(() => void) | null>(null);

  const activeSpirit = propSpiritChoice ?? localSpirit;
  const activeIce = propIceCubes ?? localIce;
  const handleSpiritChange = propOnChangeSpirit ?? setLocalSpirit;
  const handleIceChange = propOnChangeIce ?? setLocalIce;

  useEffect(() => {
    if (preselectedTableId && TABLES.some((t) => t.id === preselectedTableId)) {
      setSelectedTableId(preselectedTableId);
    } else if (preselectedTableId === null) {
      setSelectedTableId(null);
    }
  }, [preselectedTableId]);

  useEffect(() => {
    const scroller = document.querySelector('[data-testid="dining-page"]');
    if (scroller) {
      scroller.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeOption]);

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
    setDraftPickTableId(tableId);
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

  // Scanning a QR / entering a table code / confirming manual seat lands straight on Available Menu
  const handleConfirmTableToMenu = (tableId: string, seat: number | null) => {
    const target = TABLES.find((t) => t.id === tableId);
    if (!target) return;
    const safeSeat = seat !== null && seat >= 1 && seat <= target.seats ? seat : null;
    setDraftPickTableId(tableId);
    onUpdateDevice((prev) => ({
      ...prev,
      selectedTableId: tableId,
      selectedSeat: safeSeat,
    }));
    setStatusFeedback(
      safeSeat
        ? `Seated at ${target.label} · Seat ${safeSeat}. Browse the Available Menu below.`
        : `Seated at ${target.label} (${target.area}). Browse the Available Menu below.`
    );
    setActiveOption('menu');
  };

  const seatedTable = useMemo(
    () => (device.selectedTableId ? TABLES.find((t) => t.id === device.selectedTableId) ?? null : null),
    [device.selectedTableId]
  );

  const applySetQty = (
    itemId: FlavorId,
    qty: number,
    options?: OrderItemOptions,
    explicitLineKey?: string
  ) => {
    const normalizedOpts = normalizeOrderOptions(itemId, options);
    const targetKey = explicitLineKey ?? getCartLineKey(itemId, normalizedOpts);
    onUpdateDraft((prev) => {
      if (qty <= 0) {
        return prev.filter((l) => getCartLineKey(l.itemId, l.options) !== targetKey);
      }
      const existing = prev.find((l) => getCartLineKey(l.itemId, l.options) === targetKey);
      if (existing) {
        return prev.map((l) =>
          getCartLineKey(l.itemId, l.options) === targetKey ? { ...l, qty } : l
        );
      }
      return [...prev, { itemId, qty, note: '', options: normalizedOpts }];
    });
  };

  const handleSetQty = (
    itemId: FlavorId,
    qty: number,
    options?: OrderItemOptions,
    explicitLineKey?: string
  ) => {
    if (itemId === 'spirit' && qty > 0 && !hasLegalAgeConfirmed()) {
      setPendingAgeAction(() => () => applySetQty(itemId, qty, options, explicitLineKey));
      return;
    }
    applySetQty(itemId, qty, options, explicitLineKey);
  };

  const handleSetNote = (itemId: FlavorId, note: string, explicitLineKey?: string) => {
    const targetKey = explicitLineKey ?? getCartLineKey(itemId);
    onUpdateDraft((prev) =>
      prev.map((l) => (getCartLineKey(l.itemId, l.options) === targetKey ? { ...l, note } : l))
    );
  };

  const handleImportSiteCart = () => {
    const doImport = () => {
      onUpdateDraft((prev) => {
        const map = new Map<string, DraftLine>(
          prev.map((l) => [getCartLineKey(l.itemId, l.options), { ...l }])
        );
        if (siteCartLines && siteCartLines.length > 0) {
          siteCartLines.forEach((line) => {
            if (line.qty <= 0 || !(line.itemId in FLAVORS)) return;
            const normalizedOpts = normalizeOrderOptions(line.itemId, line.options);
            const key = getCartLineKey(line.itemId, normalizedOpts);
            const existing = map.get(key);
            if (existing) {
              existing.qty = Math.min(20, existing.qty + line.qty);
            } else {
              map.set(key, {
                itemId: line.itemId,
                qty: Math.min(20, line.qty),
                note: '',
                options: normalizedOpts,
              });
            }
          });
        } else {
          (Object.keys(siteCart) as FlavorId[]).forEach((id) => {
            const qty = siteCart[id] ?? 0;
            if (qty <= 0 || !(id in FLAVORS)) return;
            const key = getCartLineKey(id);
            const existing = map.get(key);
            if (existing) {
              existing.qty = Math.min(20, existing.qty + qty);
            } else {
              map.set(key, { itemId: id, qty: Math.min(20, qty), note: '' });
            }
          });
        }
        return Array.from(map.values());
      });
      setStatusFeedback('Copied items from your showcase cart into this table order.');
    };

    const hasSpirit =
      (siteCartLines?.some((l) => l.itemId === 'spirit' && l.qty > 0) ?? false) ||
      (siteCart.spirit ?? 0) > 0;
    if (hasSpirit && !hasLegalAgeConfirmed()) {
      setPendingAgeAction(() => doImport);
      return;
    }
    doImport();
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
        options: l.options,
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
        className="mx-auto max-w-[1160px] px-4 sm:px-6 pt-2 pb-16 space-y-5 sm:space-y-6"
      >
        <div
          role="tablist"
          aria-label="Customer options"
          className="grid grid-cols-3 gap-2 sm:gap-3.5"
        >
          <button
            type="button"
            role="tab"
            id="customer-tab-scan"
            aria-selected={activeOption === 'scan'}
            aria-controls="customer-panel-scan"
            data-testid="customer-option-scan"
            onClick={() => setActiveOption('scan')}
            className={`group flex flex-col md:flex-row items-center md:items-start gap-1.5 md:gap-3.5 rounded-2xl border p-2.5 sm:p-4 text-center md:text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
              activeOption === 'scan'
                ? 'bg-[#171c28] border-[#d0a473]/70 shadow-[0_14px_34px_rgba(0,0,0,0.38)]'
                : 'bg-[#121620] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div
              className={`flex h-9 w-9 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                activeOption === 'scan'
                  ? 'bg-[#d0a473] text-[#14100a]'
                  : 'bg-[#202634] text-[#e8be84] group-hover:bg-[#293142]'
              }`}
            >
              <QrCode className="h-4.5 w-4.5 md:h-5 md:w-5 stroke-[2.2]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-center md:justify-between gap-1.5">
                <h2 className="font-manrope text-[12px] sm:text-[14px] md:text-[16.5px] font-bold tracking-[-0.015em] text-white leading-tight">
                  <span className="md:hidden">Scan</span>
                  <span className="hidden md:inline">Scan Your Table</span>
                </h2>
                <span className="hidden md:inline font-mono text-[10px] uppercase tracking-[0.06em] text-[#e8be84]">
                  Step 1
                </span>
              </div>
              <p className="hidden md:block mt-1 text-[12.5px] leading-[1.4] text-white/65">
                Scan your table QR or enter code to open the menu.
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
            className={`group flex flex-col md:flex-row items-center md:items-start gap-1.5 md:gap-3.5 rounded-2xl border p-2.5 sm:p-4 text-center md:text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
              activeOption === 'table'
                ? 'bg-[#171c28] border-[#d0a473]/70 shadow-[0_14px_34px_rgba(0,0,0,0.38)]'
                : 'bg-[#121620] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div
              className={`flex h-9 w-9 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                activeOption === 'table'
                  ? 'bg-[#d0a473] text-[#14100a]'
                  : 'bg-[#202634] text-[#e8be84] group-hover:bg-[#293142]'
              }`}
            >
              <Armchair className="h-4.5 w-4.5 md:h-5 md:w-5 stroke-[2.2]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-center md:justify-between gap-1.5">
                <h2 className="font-manrope text-[12px] sm:text-[14px] md:text-[16.5px] font-bold tracking-[-0.015em] text-white leading-tight">
                  <span className="md:hidden">Seat</span>
                  <span className="hidden md:inline">Select Seat</span>
                </h2>
                <span className="hidden md:inline font-mono text-[10px] uppercase tracking-[0.06em] text-white/50 tabular-nums">
                  {activeTablesCount > 0 ? `${activeTablesCount} active` : `${TABLES.length} tables`}
                </span>
              </div>
              <p className="hidden md:block mt-1 text-[12.5px] leading-[1.4] text-white/65">
                Pick your table and seat manually on the floor map.
              </p>
            </div>
          </button>

          <button
            type="button"
            role="tab"
            id="customer-tab-menu"
            aria-selected={activeOption === 'menu'}
            aria-controls="customer-panel-menu"
            data-testid="customer-option-menu"
            onClick={() => setActiveOption('menu')}
            className={`group flex flex-col md:flex-row items-center md:items-start gap-1.5 md:gap-3.5 rounded-2xl border p-2.5 sm:p-4 text-center md:text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
              activeOption === 'menu'
                ? 'bg-[#171c28] border-[#d0a473]/70 shadow-[0_14px_34px_rgba(0,0,0,0.38)]'
                : 'bg-[#121620] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div
              className={`flex h-9 w-9 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                activeOption === 'menu'
                  ? 'bg-[#d0a473] text-[#14100a]'
                  : 'bg-[#202634] text-[#e8be84] group-hover:bg-[#293142]'
              }`}
            >
              <UtensilsCrossed className="h-4.5 w-4.5 md:h-5 md:w-5 stroke-[2.2]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-center md:justify-between gap-1.5">
                <h2 className="font-manrope text-[12px] sm:text-[14px] md:text-[16.5px] font-bold tracking-[-0.015em] text-white leading-tight">
                  <span className="md:hidden">Menu</span>
                  <span className="hidden md:inline">Available Menu</span>
                </h2>
                {siteCartCount > 0 && (
                  <span className="hidden md:inline rounded-full bg-[#d0a473]/20 border border-[#d0a473]/40 px-2 py-0.5 text-[10px] font-semibold text-[#e8be84] tabular-nums">
                    {siteCartCount} in bag
                  </span>
                )}
              </div>
              <p className="hidden md:block mt-1 text-[12.5px] leading-[1.4] text-white/65">
                Browse drinks &amp; dum biryanis, inspect in 3D, or add to bag.
              </p>
            </div>
          </button>
        </div>

        {activeOption === 'scan' && (
          <div role="tabpanel" id="customer-panel-scan" aria-labelledby="customer-tab-scan">
            <TableScanView
              tableStates={tableStates}
              activeTableIds={state.activeTableIds}
              initialTableId={device.selectedTableId}
              onTableResolved={handleConfirmTableToMenu}
              onOpenManualSeat={() => setActiveOption('table')}
              onSkipToMenu={() => setActiveOption('menu')}
            />
          </div>
        )}

        {activeOption === 'table' && (
          <div role="tabpanel" id="customer-panel-table" aria-labelledby="customer-tab-table">
            <TablePicker
              tableStates={tableStates}
              selectedTableId={draftPickTableId}
              selectedSeat={device.selectedSeat}
              onSelectTable={(tableId) => {
                setDraftPickTableId(tableId);
                const target = TABLES.find((t) => t.id === tableId);
                onUpdateDevice((prev) => ({
                  ...prev,
                  selectedTableId: tableId,
                  selectedSeat:
                    prev.selectedSeat !== null && target && prev.selectedSeat <= target.seats
                      ? prev.selectedSeat
                      : null,
                }));
              }}
              onSelectSeat={(seat) =>
                onUpdateDevice((prev) => ({ ...prev, selectedSeat: seat }))
              }
              onConfirmSeat={handleConfirmTableToMenu}
              onBackToScan={() => setActiveOption('scan')}
            />
          </div>
        )}

        {activeOption === 'menu' && (
          <div
            role="tabpanel"
            id="customer-panel-menu"
            aria-labelledby="customer-tab-menu"
            className="space-y-6"
          >
            {statusFeedback && !seatedTable && (
              <StatusBanner
                tone="success"
                message={statusFeedback}
                onDismiss={() => setStatusFeedback(null)}
              />
            )}

            {seatedTable && (
              <div
                data-testid="seated-table-banner"
                className="rounded-2xl bg-[#151b27] border border-[#d0a473]/45 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#d0a473] text-[#14100a] shrink-0">
                    <MapPin className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-manrope text-[14.5px] font-bold text-white leading-tight">
                      {seatedTable.label}
                      {device.selectedSeat ? ` · Seat ${device.selectedSeat}` : ''}
                      <span className="ml-2 text-xs font-medium text-white/60">
                        {seatedTable.area}
                      </span>
                    </div>
                    <p className="text-[12px] text-white/60">
                      Your table is ready. Pick dishes below or open live table ordering.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="open-table-order-btn"
                    onClick={() => handleSelectTable(seatedTable.id)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] px-3.5 py-1.5 text-xs font-bold text-[#14100a] cursor-pointer transition-colors"
                  >
                    <span>Order to kitchen</span>
                    <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOption('table')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    <span>Change seat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOption('scan')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    <QrCode className="h-3.5 w-3.5 text-[#e8be84]" aria-hidden="true" />
                    <span>Table QR</span>
                  </button>
                </div>
              </div>
            )}

            <AvailableMenuSection
              cart={siteCart}
              priceOverrides={priceOverrides}
              spiritChoice={activeSpirit}
              iceCubes={activeIce}
              onChangeSpirit={handleSpiritChange}
              onChangeIce={handleIceChange}
              idPrefix="customer-menu"
              onSelectItem={(id) => onSelectItem?.(id)}
              onOpenCategory={onOpenCategory}
              onOpenStory={onOpenStory}
              onAddToCart={(id, opts) => onAddToCart?.(id, opts)}
              onChooseTable={() => setActiveOption('table')}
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
            spiritChoice={activeSpirit}
            iceCubes={activeIce}
            onChangeSpirit={handleSpiritChange}
            onChangeIce={handleIceChange}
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
          onRemoveLine={(lineKey) => {
            const match = device.draft.find(
              (l) => getCartLineKey(l.itemId, l.options) === lineKey || l.itemId === lineKey
            );
            if (match) {
              handleSetQty(match.itemId, 0, match.options, lineKey);
            }
          }}
          onClearDraft={() => onUpdateDraft(() => [])}
          onImportSiteCart={handleImportSiteCart}
          onPlaceOrder={handlePlaceOrder}
        />
      </div>

      <LegalAgeGateModal
        open={Boolean(pendingAgeAction)}
        onCancel={() => setPendingAgeAction(null)}
        onConfirm={() => {
          confirmLegalAgeSession();
          const fn = pendingAgeAction;
          setPendingAgeAction(null);
          fn?.();
        }}
      />
    </div>
  );
}
