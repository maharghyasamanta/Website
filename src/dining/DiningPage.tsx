import { useCallback, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { FlavorId } from '../data/flavors';
import type { OrderItemOptions, ShowcaseCartLine, SpiritId } from '../data/spiritConfig';
import type { useDining } from './useDining';
import CustomerView from './CustomerView';
import RestaurantView from './RestaurantView';
import OrderToast from './OrderToast';

export type DiningSubRoute =
  | { role: 'customer'; tableId: string | null }
  | { role: 'restaurant'; tableId: null };

interface DiningPageProps {
  subRoute: DiningSubRoute;
  dining: ReturnType<typeof useDining>;
  siteCart: Partial<Record<FlavorId, number>>;
  siteCartLines?: ShowcaseCartLine[];
  spiritChoice?: SpiritId;
  iceCubes?: number;
  onChangeSpirit?: (spirit: SpiritId) => void;
  onChangeIce?: (iceCubes: number) => void;
  onNavigateDining: (next: DiningSubRoute) => void;
  onExitDining: () => void;
  onSelectItem: (id: FlavorId) => void;
  onOpenCategory: (category: 'drinks' | 'biryani' | 'momos' | 'spirits') => void;
  onOpenStory: () => void;
  onAddToCart: (id: FlavorId, options?: OrderItemOptions) => void;
}

export default function DiningPage({
  subRoute,
  dining,
  siteCart,
  siteCartLines,
  spiritChoice,
  iceCubes,
  onChangeSpirit,
  onChangeIce,
  onNavigateDining,
  onExitDining,
  onSelectItem,
  onOpenCategory,
  onOpenStory,
  onAddToCart,
}: DiningPageProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [selectedRoomTableId, setSelectedRoomTableId] = useState<string | null>(null);

  const handleViewTableFromAlert = useCallback(
    (tableId: string, notificationId: string) => {
      dining.markSeen(notificationId);
      setSelectedRoomTableId(tableId);
      if (subRoute.role !== 'restaurant') {
        onNavigateDining({ role: 'restaurant', tableId: null });
      }
      window.setTimeout(() => {
        const el = document.querySelector(`[data-testid="room-table-${tableId}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    },
    [dining, subRoute.role, onNavigateDining]
  );

  return (
    <div
      ref={scrollRef}
      data-testid="dining-page"
      data-role={subRoute.role}
      className="fixed inset-0 z-30 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0%,#161c28_0%,#0b0e14_54%,#080a0f_100%)] text-white"
    >
      {/* Solid top backing so scrolled dining content never bleeds behind the fixed Header */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 inset-x-0 z-40 h-[74px] md:h-[84px] bg-[#0b0e14]/92 backdrop-blur-md border-b border-white/[0.06]"
      />
      <div className="pt-20 sm:pt-24">
        {/* Compact dining sub-bar */}
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 pb-2 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="dining-back-home-btn"
            onClick={onExitDining}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 px-3.5 py-1 text-xs font-semibold text-white/85 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
            <span>All views &amp; menu</span>
          </button>
        </div>

        {subRoute.role === 'customer' && (
          <CustomerView
            preselectedTableId={subRoute.tableId}
            state={dining.state}
            device={dining.device}
            tableStates={dining.tableStates}
            siteCart={siteCart}
            siteCartLines={siteCartLines}
            spiritChoice={spiritChoice}
            iceCubes={iceCubes}
            priceOverrides={dining.priceOverrides}
            now={dining.now}
            onChangeSpirit={onChangeSpirit}
            onChangeIce={onChangeIce}
            onSelectTableRoute={(tableId) =>
              onNavigateDining({ role: 'customer', tableId })
            }
            onUpdateDevice={dining.updateDevice}
            onUpdateDraft={dining.updateDraft}
            onSubmitOrder={dining.submitOrder}
            onChangeOrderStatus={dining.changeOrderStatus}
            onSelectItem={onSelectItem}
            onOpenCategory={onOpenCategory}
            onOpenStory={onOpenStory}
            onAddToCart={onAddToCart}
          />
        )}

        {subRoute.role === 'restaurant' && (
          <RestaurantView
            state={dining.state}
            tableStates={dining.tableStates}
            kpis={dining.kpis}
            prefs={dining.prefs}
            unreadCount={dining.unreadCount}
            highlight={dining.highlight}
            now={dining.now}
            selectedTableId={selectedRoomTableId}
            deliveredOrders={dining.deliveredOrders}
            priceOverrides={dining.priceOverrides}
            onSelectTable={setSelectedRoomTableId}
            onViewTableFromAlert={handleViewTableFromAlert}
            onMarkSeen={dining.markSeen}
            onMarkAllSeen={dining.markAllSeen}
            onToggleSound={dining.toggleSound}
            onToggleBrowserNotifications={dining.toggleBrowserNotifications}
            onAdvanceOrder={(orderId, nextStatus) =>
              dining.changeOrderStatus(orderId, nextStatus, 'staff')
            }
            onCancelOrder={(orderId) => dining.changeOrderStatus(orderId, 'cancelled', 'staff')}
            onCloseTable={dining.closeTable}
            onUpdatePrice={dining.updateMenuPrice}
            onResetPrice={dining.resetMenuPrice}
          />
        )}
      </div>

      {/* Persistent toast alerts anywhere in Restaurant role */}
      {subRoute.role === 'restaurant' && (
        <OrderToast
          toasts={dining.visibleToasts}
          onViewTable={handleViewTableFromAlert}
          onMarkSeen={dining.markSeen}
        />
      )}
    </div>
  );
}
