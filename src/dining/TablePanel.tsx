import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  formatClockTime,
  formatRupees,
  getNextStaffStatus,
  getStaffActionLabel,
  type DerivedTableState,
  type OrderStatus,
} from './orders';
import StatusBanner, { StatusBadge } from './StatusBanner';

interface TablePanelProps {
  tableState: DerivedTableState | null;
  errorMessage: string | null;
  onDismissError: () => void;
  onClose: () => void;
  onAdvanceOrder: (orderId: string, nextStatus: OrderStatus) => void;
  onCancelOrder: (orderId: string) => void;
  onCloseTable: (tableId: string) => void;
}

export default function TablePanel({
  tableState,
  errorMessage,
  onDismissError,
  onClose,
  onAdvanceOrder,
  onCancelOrder,
  onCloseTable,
}: TablePanelProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!tableState) return;
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      lastFocusedRef.current?.focus?.();
    };
  }, [tableState, onClose]);

  const content = tableState ? (
    <div className="flex flex-col h-full max-h-[82vh] lg:max-h-[calc(100vh-140px)]">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5 shrink-0">
        <div>
          <p className="nocturne-kicker text-[10.5px] leading-none">
            {tableState.table.area} · {tableState.table.seats} seats
          </p>
          <div className="flex flex-wrap items-center gap-2.5 mt-1">
            <h3 className="font-archivo text-2xl font-black uppercase tracking-tight text-white">
              {tableState.table.label}
            </h3>
            <span
              data-testid={`panel-table-id-${tableState.table.id}`}
              className="rounded-md bg-[#d0a473]/15 border border-[#d0a473]/40 px-2 py-0.5 font-mono text-[11px] font-bold text-[#f3cfa5]"
            >
              ID: {tableState.tableCodeId}
            </span>
          </div>
        </div>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label={`Close ${tableState.table.label} panel`}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {errorMessage && (
        <div className="mt-3 shrink-0">
          <StatusBanner tone="error" message={errorMessage} onDismiss={onDismissError} />
        </div>
      )}

      <div className="mt-4 flex-1 overflow-y-auto pr-1 space-y-3">
        {!tableState.session ? (
          <div className="rounded-2xl bg-white/5 border border-white/10 p-5 text-center text-sm text-white/70">
            This table is currently free. No open orders.
          </div>
        ) : tableState.orders.length === 0 ? (
          <div className="rounded-2xl bg-white/5 border border-white/10 p-5 text-center text-sm text-white/70">
            Session {tableState.session.id} open with no orders yet.
          </div>
        ) : (
          tableState.orders.map((order) => {
            const nextStatus = getNextStaffStatus(order.status);
            const actionLabel = getStaffActionLabel(order.status);
            const canCancel = order.status === 'new' || order.status === 'preparing';

            return (
              <article
                key={order.id}
                data-testid={`panel-order-${order.id}`}
                className="rounded-2xl bg-white/[0.05] border border-white/12 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-archivo text-sm font-black text-white tabular-nums">
                        {order.id}
                      </span>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="mt-1 text-xs text-white/70">
                      {order.seat !== null ? `Seat ${order.seat} · ` : 'Whole table · '}
                      {order.guestName} · {formatClockTime(order.createdAt)}
                    </p>
                  </div>
                  <span className="text-sm font-extrabold text-[#f3cfa5] tabular-nums">
                    {formatRupees(order.totalInr)}
                  </span>
                </div>

                <ul className="space-y-1 text-xs text-white/85">
                  {order.items.map((line) => (
                    <li
                      key={`${order.id}-${line.itemId}-${line.note}`}
                      className="flex justify-between gap-2"
                    >
                      <span>
                        <span className="text-[#f3cfa5] font-bold tabular-nums">{line.qty}×</span>{' '}
                        {line.name}
                        {line.note && <span className="text-white/60"> ({line.note})</span>}
                      </span>
                      <span className="tabular-nums text-white/70">
                        {formatRupees(line.lineTotalInr)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.orderNote && (
                  <p className="text-xs text-white/70 bg-black/35 rounded-xl px-2.5 py-1.5">
                    Note: {order.orderNote}
                  </p>
                )}

                {(nextStatus || canCancel) && (
                  <div className="pt-1.5 flex flex-wrap gap-2">
                    {nextStatus && actionLabel && (
                      <button
                        type="button"
                        data-testid={`advance-order-${order.id}`}
                        onClick={() => onAdvanceOrder(order.id, nextStatus)}
                        className="nocturne-btn-fill min-h-[36px] rounded-full px-4 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        {actionLabel}
                      </button>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => onCancelOrder(order.id)}
                        className="min-h-[36px] rounded-full border border-red-400/45 bg-red-950/50 hover:bg-red-900/60 px-3.5 py-1.5 text-xs font-semibold text-red-100 cursor-pointer"
                      >
                        Cancel order
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {tableState.session && (
        <div className="mt-4 pt-3.5 border-t border-white/10 space-y-3 shrink-0">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-white/70">
              Session {tableState.session.id} total
            </span>
            <span className="text-xl font-extrabold text-white tabular-nums">
              {formatRupees(tableState.sessionTotalInr)}
            </span>
          </div>
          <button
            type="button"
            data-testid={`close-table-${tableState.table.id}`}
            onClick={() => onCloseTable(tableState.table.id)}
            className="w-full min-h-[42px] rounded-full border border-[#cf9e61]/55 bg-white/10 hover:bg-white/18 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            Close table
          </button>
        </div>
      )}
    </div>
  ) : null;

  return (
    <AnimatePresence>
      {tableState && (
        <>
          {/* Desktop side panel */}
          <motion.aside
            role="dialog"
            aria-modal="false"
            aria-label={`${tableState.table.label} details`}
            data-testid="table-panel"
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 18 }}
            transition={{ duration: 0.2 }}
            className="hidden lg:block soda-modal-surface rounded-3xl p-5"
          >
            {content}
          </motion.aside>

          {/* Mobile bottom sheet */}
          <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/70">
            <div className="flex-1" aria-hidden="true" onClick={onClose} />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`${tableState.table.label} details`}
              data-testid="table-panel-mobile"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="soda-modal-surface rounded-t-3xl p-5"
            >
              {content}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
