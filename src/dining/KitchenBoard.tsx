import { Clock } from 'lucide-react';
import { formatSpiritOrderTag } from '../data/spiritConfig';
import { StatusBadge } from './StatusBanner';
import {
  formatClockTime,
  formatElapsedCompact,
  formatRupees,
  getNextStaffStatus,
  getStaffActionLabel,
  type DiningOrder,
  type DiningState,
  type OrderStatus,
} from './orders';

const COLUMNS: Array<{ status: OrderStatus; title: string; emptyText: string }> = [
  { status: 'new', title: 'New', emptyText: 'No waiting orders.' },
  { status: 'preparing', title: 'Preparing', emptyText: 'Nothing on the stove.' },
  { status: 'ready', title: 'Ready', emptyText: 'Nothing waiting to serve.' },
  { status: 'served', title: 'Served', emptyText: 'No served orders yet.' },
];

interface KitchenBoardProps {
  state: DiningState;
  now: Date;
  onAdvanceOrder: (orderId: string, nextStatus: OrderStatus) => void;
  onCancelOrder: (orderId: string) => void;
}

export default function KitchenBoard({
  state,
  now,
  onAdvanceOrder,
  onCancelOrder,
}: KitchenBoardProps) {
  const byStatus = (status: OrderStatus): DiningOrder[] => {
    const filtered = state.orders.filter((o) => o.status === status);
    // Oldest New tickets first; Served shows newest first for quick reference
    if (status === 'served') {
      return filtered.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    }
    return filtered.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
      {COLUMNS.map((col) => {
        const tickets = byStatus(col.status);
        return (
          <section
            key={col.status}
            aria-labelledby={`kitchen-col-${col.status}`}
            className="soda-glass-surface rounded-2xl p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/12">
              <h3
                id={`kitchen-col-${col.status}`}
                className="font-archivo text-base sm:text-lg font-black uppercase tracking-wider text-white"
              >
                {col.title}
              </h3>
              <span className="rounded-md bg-white/12 px-2.5 py-1 text-sm font-black text-[#f3cfa5] tabular-nums">
                {tickets.length}
              </span>
            </div>

            {tickets.length === 0 ? (
              <p className="py-10 text-center text-sm text-white/60">{col.emptyText}</p>
            ) : (
              <div className="space-y-3.5">
                {tickets.map((order) => {
                  const nextStatus = getNextStaffStatus(order.status);
                  const actionLabel = getStaffActionLabel(order.status);
                  const canCancel = order.status === 'new' || order.status === 'preparing';

                  return (
                    <article
                      key={order.id}
                      data-testid={`order-ticket-${order.id}`}
                      className="rounded-2xl bg-[#160c07] border border-[#cf9e61]/32 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="font-archivo text-base sm:text-lg font-black leading-tight text-white">
                            {order.tableLabel}
                            {order.seat !== null ? ` · Seat ${order.seat}` : ''}
                          </div>
                          <div className="text-xs text-white/70">
                            {order.id} · {order.guestName}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-xs font-bold text-[#f3cfa5] tabular-nums shrink-0">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {formatElapsedCompact(order.createdAt, now)}
                        </span>
                      </div>

                      <div>
                        <StatusBadge status={order.status} />
                      </div>

                      <ul className="space-y-1.5 text-sm sm:text-[15px] leading-snug text-white/95 border-t border-white/12 pt-2.5">
                        {order.items.map((line, lineIdx) => (
                          <li
                            key={`${order.id}-${line.itemId}-${line.options?.spirit ?? ''}-${line.options?.iceCubes ?? ''}-${line.note}-${lineIdx}`}
                          >
                            <span className="font-black text-[#f3cfa5] tabular-nums">
                              {line.qty}×
                            </span>{' '}
                            <span className="font-semibold">{line.name}</span>
                            {line.options && (
                              <span className="block text-xs font-semibold text-[#e8be84] pl-5 mt-0.5">
                                {formatSpiritOrderTag(line.options)}
                              </span>
                            )}
                            {line.note && (
                              <span className="block text-xs font-medium text-amber-200/95 pl-5 mt-0.5">
                                ↳ {line.note}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>

                      {order.orderNote && (
                        <p className="rounded-xl bg-amber-500/14 border border-amber-400/30 px-3 py-2 text-xs sm:text-sm text-amber-100">
                          {order.orderNote}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1 text-xs text-white/70">
                        <span>Placed {formatClockTime(order.createdAt)}</span>
                        <span className="text-sm font-bold text-white/90 tabular-nums">
                          {formatRupees(order.totalInr)}
                        </span>
                      </div>

                      {(nextStatus || canCancel) && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {nextStatus && actionLabel && (
                            <button
                              type="button"
                              onClick={() => onAdvanceOrder(order.id, nextStatus)}
                              className="nocturne-btn-fill flex-1 min-h-[44px] rounded-full px-4 py-2 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c]"
                            >
                              {actionLabel}
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => onCancelOrder(order.id)}
                              className="min-h-[44px] rounded-full border border-red-400/45 bg-red-950/60 hover:bg-red-900/70 px-4 py-2 text-sm font-semibold text-red-100 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-300"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
