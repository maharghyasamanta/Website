import { Clock } from 'lucide-react';
import { formatSpiritOrderTag } from '../data/spiritConfig';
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
            className="soda-glass-surface rounded-2xl p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <h3
                id={`kitchen-col-${col.status}`}
                className="font-archivo text-sm font-black uppercase tracking-wider text-white"
              >
                {col.title}
              </h3>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-bold text-[#f3cfa5] tabular-nums">
                {tickets.length}
              </span>
            </div>

            {tickets.length === 0 ? (
              <p className="py-8 text-center text-xs text-white/55">{col.emptyText}</p>
            ) : (
              <div className="space-y-3">
                {tickets.map((order) => {
                  const nextStatus = getNextStaffStatus(order.status);
                  const actionLabel = getStaffActionLabel(order.status);
                  const canCancel = order.status === 'new' || order.status === 'preparing';

                  return (
                    <article
                      key={order.id}
                      data-testid={`order-ticket-${order.id}`}
                      className="rounded-2xl bg-[#160c07] border border-[#cf9e61]/28 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-archivo text-sm font-black text-white">
                            {order.tableLabel}
                            {order.seat !== null ? ` · Seat ${order.seat}` : ''}
                          </div>
                          <div className="text-[11px] text-white/65">
                            {order.id} · {order.guestName}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/8 px-2 py-0.5 text-[10.5px] font-semibold text-[#f3cfa5] tabular-nums shrink-0">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {formatElapsedCompact(order.createdAt, now)}
                        </span>
                      </div>

                      <ul className="space-y-1 text-xs text-white/90 border-t border-white/10 pt-2">
                        {order.items.map((line, lineIdx) => (
                          <li
                            key={`${order.id}-${line.itemId}-${line.options?.spirit ?? ''}-${line.options?.iceCubes ?? ''}-${line.note}-${lineIdx}`}
                          >
                            <span className="font-extrabold text-[#f3cfa5] tabular-nums">
                              {line.qty}×
                            </span>{' '}
                            {line.name}
                            {line.options && (
                              <span className="block text-[11px] font-semibold text-[#e8be84] pl-4">
                                {formatSpiritOrderTag(line.options)}
                              </span>
                            )}
                            {line.note && (
                              <span className="block text-[11px] text-amber-200/90 pl-4">
                                ↳ {line.note}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>

                      {order.orderNote && (
                        <p className="rounded-xl bg-amber-500/12 border border-amber-400/25 px-2.5 py-1.5 text-[11px] text-amber-100">
                          {order.orderNote}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-white/60">
                        <span>Placed {formatClockTime(order.createdAt)}</span>
                        <span className="font-bold text-white/85 tabular-nums">
                          {formatRupees(order.totalInr)}
                        </span>
                      </div>

                      {(nextStatus || canCancel) && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {nextStatus && actionLabel && (
                            <button
                              type="button"
                              onClick={() => onAdvanceOrder(order.id, nextStatus)}
                              className="nocturne-btn-fill flex-1 min-h-[36px] rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer"
                            >
                              {actionLabel}
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => onCancelOrder(order.id)}
                              className="min-h-[36px] rounded-full border border-red-400/40 bg-red-950/50 hover:bg-red-900/60 px-3 py-1.5 text-xs font-semibold text-red-100 cursor-pointer"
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
