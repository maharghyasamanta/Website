import { CheckCircle2, Clock, History } from 'lucide-react';
import {
  formatClockTime,
  formatItemsSummary,
  formatRupees,
  formatTimeAgo,
  type DiningOrder,
} from './orders';

interface DeliveredHistoryProps {
  orders: DiningOrder[];
  now: Date;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function DeliveredHistory({ orders, now }: DeliveredHistoryProps) {
  const totalRevenueInr = orders.reduce((sum, o) => sum + o.totalInr, 0);

  return (
    <section
      aria-labelledby="delivered-history-heading"
      data-testid="delivered-history"
      className="pt-4 border-t border-white/[0.1] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 shrink-0">
            <History className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="delivered-history-heading"
              className="font-archivo text-lg sm:text-xl font-black uppercase tracking-tight text-white leading-none"
            >
              Delivered Order History
            </h2>
            <p className="mt-1 text-xs text-white/60">
              Completed orders with table number, unique table ID at delivery, and timestamp.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span
            data-testid="delivered-history-count"
            className="rounded-full bg-white/[0.07] border border-white/12 px-3 py-1 font-semibold text-white/85"
          >
            {orders.length} {orders.length === 1 ? 'order' : 'orders'}
          </span>
          {orders.length > 0 && (
            <span className="rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 font-bold text-emerald-200">
              {formatRupees(totalRevenueInr)}
            </span>
          )}
        </div>
      </div>

      {orders.length === 0 ? (
        <div
          data-testid="delivered-history-empty"
          className="rounded-2xl bg-[#121620] border border-white/[0.08] px-5 py-8 text-center"
        >
          <CheckCircle2 className="h-6 w-6 text-white/30 mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm font-semibold text-white/80">No delivered orders yet</p>
          <p className="mt-1 text-xs text-white/55">
            Once an order is marked Served, it will be recorded here and that table&apos;s unique ID will rotate automatically.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#121620] border border-white/[0.08] overflow-hidden">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Table</th>
                  <th className="px-4 py-3">Table ID</th>
                  <th className="px-4 py-3">Items &amp; Guest</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Delivered Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {orders.map((order) => {
                  const deliveredIso = order.servedAt ?? order.updatedAt;
                  return (
                    <tr
                      key={order.id}
                      data-testid={`delivered-row-${order.id}`}
                      className="hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="px-4 py-3 font-archivo font-bold text-white whitespace-nowrap tabular-nums">
                        {order.id}
                      </td>
                      <td className="px-4 py-3 font-semibold text-white whitespace-nowrap">
                        {order.tableLabel}
                        {order.seat !== null && (
                          <span className="ml-1.5 text-white/55 font-normal">
                            · Seat {order.seat}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-[#d0a473]/14 border border-[#d0a473]/35 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#f3cfa5]">
                          {order.tableCodeId ?? order.sessionId}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-white/80 max-w-[340px]">
                        <div className="truncate">{formatItemsSummary(order.items)}</div>
                        <div className="text-[11px] text-white/50 mt-0.5">
                          {order.guestName}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-emerald-300 tabular-nums whitespace-nowrap">
                        {formatRupees(order.totalInr)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="font-semibold text-white tabular-nums">
                          {formatClockTime(deliveredIso)} · {formatShortDate(deliveredIso)}
                        </div>
                        <div className="text-[11px] text-white/50 tabular-nums">
                          {formatTimeAgo(deliveredIso, now)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <ul className="md:hidden divide-y divide-white/[0.07]">
            {orders.map((order) => {
              const deliveredIso = order.servedAt ?? order.updatedAt;
              return (
                <li
                  key={order.id}
                  data-testid={`delivered-card-${order.id}`}
                  className="p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-archivo text-sm font-black text-white tabular-nums">
                          {order.id}
                        </span>
                        <span className="text-xs font-semibold text-white/90">
                          {order.tableLabel}
                          {order.seat !== null ? ` · Seat ${order.seat}` : ''}
                        </span>
                      </div>
                      <span className="mt-1 inline-flex items-center rounded-md bg-[#d0a473]/14 border border-[#d0a473]/35 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#f3cfa5]">
                        ID: {order.tableCodeId ?? order.sessionId}
                      </span>
                    </div>
                    <span className="text-sm font-extrabold text-emerald-300 tabular-nums">
                      {formatRupees(order.totalInr)}
                    </span>
                  </div>

                  <p className="text-xs text-white/80">
                    {formatItemsSummary(order.items)} · <span className="text-white/55">{order.guestName}</span>
                  </p>

                  <div className="flex items-center gap-1.5 text-[11px] text-white/60 tabular-nums">
                    <Clock className="h-3 w-3 text-[#e8be84]" aria-hidden="true" />
                    <span>
                      Delivered {formatClockTime(deliveredIso)} · {formatShortDate(deliveredIso)} ({formatTimeAgo(deliveredIso, now)})
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
