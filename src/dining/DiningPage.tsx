import { useCallback, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import type { FlavorId } from '../data/flavors';
import type { useDining } from './useDining';
import RolePicker from './RolePicker';
import CustomerView from './CustomerView';
import RestaurantView from './RestaurantView';
import OrderToast from './OrderToast';

export type DiningSubRoute =
  | { role: 'picker'; tableId: null }
  | { role: 'customer'; tableId: string | null }
  | { role: 'restaurant'; tableId: null };

interface DiningPageProps {
  subRoute: DiningSubRoute;
  dining: ReturnType<typeof useDining>;
  siteCart: Partial<Record<FlavorId, number>>;
  onNavigateDining: (next: DiningSubRoute) => void;
  onExitDining: () => void;
}

export default function DiningPage({
  subRoute,
  dining,
  siteCart,
  onNavigateDining,
  onExitDining,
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
      className="fixed inset-0 z-30 overflow-y-auto bg-[#0c0604]/86 text-white"
    >
      {/* Solid top backing so scrolled dining content never bleeds behind the fixed Header */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 inset-x-0 z-40 h-[72px] md:h-[86px] bg-[#0c0604] border-b border-white/6"
      />
      <div className="pt-20 sm:pt-22">
        {/* Compact dining sub-bar */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6 pb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExitDining}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white/8 hover:bg-white/15 border border-white/12 px-3 py-1 text-xs font-semibold text-white/85 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
              <span>Menu</span>
            </button>
            {subRoute.role !== 'picker' && (
              <button
                type="button"
                data-testid="switch-role-btn"
                onClick={() => onNavigateDining({ role: 'picker', tableId: null })}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white/8 hover:bg-white/15 border border-white/12 px-3 py-1 text-xs font-semibold text-white/85 hover:text-white cursor-pointer"
              >
                <RefreshCw className="w-3 h-3 text-[#e8be84]" aria-hidden="true" />
                <span>Switch role</span>
              </button>
            )}
          </div>
        </div>

        {subRoute.role === 'picker' && (
          <RolePicker
            unreadCount={dining.unreadCount}
            activeOrders={dining.kpis.activeOrders}
            onSelectCustomer={() =>
              onNavigateDining({ role: 'customer', tableId: null })
            }
            onSelectRestaurant={() =>
              onNavigateDining({ role: 'restaurant', tableId: null })
            }
          />
        )}

        {subRoute.role === 'customer' && (
          <CustomerView
            preselectedTableId={subRoute.tableId}
            state={dining.state}
            device={dining.device}
            tableStates={dining.tableStates}
            siteCart={siteCart}
            now={dining.now}
            onSelectTableRoute={(tableId) =>
              onNavigateDining({ role: 'customer', tableId })
            }
            onUpdateDevice={dining.updateDevice}
            onUpdateDraft={dining.updateDraft}
            onSubmitOrder={dining.submitOrder}
            onChangeOrderStatus={dining.changeOrderStatus}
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
