import { useState } from 'react';
import { Check, Search, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { TABLES } from './config';
import { formatSpiritOrderTag } from '../data/spiritConfig';
import {
  findOrderByIdAndTable,
  formatClockTime,
  formatRupees,
  formatTimeAgo,
  type DiningOrder,
  type DiningState,
  type OrderStatus,
} from './orders';
import { StatusBadge } from './StatusBanner';

const STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'new', label: 'New' },
  { status: 'preparing', label: 'Preparing' },
  { status: 'ready', label: 'Ready' },
  { status: 'served', label: 'Served' },
];

const STEP_INDEX: Record<OrderStatus, number> = {
  new: 0,
  preparing: 1,
  ready: 2,
  served: 3,
  cancelled: -1,
};

function OrderProgressCard({
  order,
  now,
  onCancel,
}: {
  order: DiningOrder;
  now: Date;
  onCancel: (orderId: string) => void;
}) {
  const currentStep = STEP_INDEX[order.status];
  const isCancelled = order.status === 'cancelled';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      data-testid={`tracked-order-${order.id}`}
      className="soda-modal-surface rounded-2xl p-4 sm:p-5 space-y-4 border border-[#cf9e61]/30"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-archivo text-base font-black text-white tabular-nums">
              {order.id}
            </span>
            <StatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-xs text-white/70">
            {order.tableLabel}
            {order.seat !== null ? ` · Seat ${order.seat}` : ''} · {order.guestName} ·{' '}
            {formatClockTime(order.createdAt)} ({formatTimeAgo(order.createdAt, now)})
          </p>
        </div>
        <span className="text-lg font-extrabold text-[#f3cfa5] tabular-nums">
          {formatRupees(order.totalInr)}
        </span>
      </div>

      {/* Live step tracker */}
      {isCancelled ? (
        <div className="flex items-center gap-2 rounded-xl bg-red-950/60 border border-red-500/35 px-3 py-2.5 text-xs text-red-100">
          <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Cancelled {order.cancelledBy === 'customer' ? 'by you' : 'by staff'}.
          </span>
        </div>
      ) : (
        <ol className="grid grid-cols-4 gap-2" aria-label={`Status for ${order.id}`}>
          {STEPS.map((step, idx) => {
            const done = idx < currentStep;
            const active = idx === currentStep;
            return (
              <li key={step.status} className="flex flex-col items-center text-center gap-1.5">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-extrabold transition-colors ${
                    done || active
                      ? 'bg-[#d0a473] border-[#d0a473] text-[#15100a]'
                      : 'bg-white/5 border-white/20 text-white/55'
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : idx + 1}
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    active ? 'text-[#f3cfa5]' : done ? 'text-white' : 'text-white/55'
                  }`}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <ul className="space-y-1 text-xs text-white/85 border-t border-white/10 pt-3">
        {order.items.map((line, lineIdx) => (
          <li
            key={`${order.id}-${line.itemId}-${line.options?.spirit ?? ''}-${line.options?.iceCubes ?? ''}-${line.note}-${lineIdx}`}
            className="flex justify-between gap-2"
          >
            <span>
              <span className="text-[#f3cfa5] font-bold tabular-nums">{line.qty}×</span>{' '}
              {line.name}
              {line.options && (
                <span className="text-[#e8be84] font-medium">
                  {' '}
                  · {formatSpiritOrderTag(line.options)}
                </span>
              )}
              {line.note && <span className="text-white/60"> ({line.note})</span>}
            </span>
            <span className="tabular-nums text-white/75">{formatRupees(line.lineTotalInr)}</span>
          </li>
        ))}
      </ul>

      {order.orderNote && (
        <p className="text-xs text-white/70 bg-white/5 rounded-xl px-3 py-2">
          Note: {order.orderNote}
        </p>
      )}

      {order.status === 'new' && (
        <div className="pt-1 flex justify-end">
          <button
            type="button"
            data-testid={`cancel-order-${order.id}`}
            onClick={() => onCancel(order.id)}
            className="rounded-full border border-red-400/45 bg-red-950/50 hover:bg-red-900/60 px-4 py-1.5 text-xs font-semibold text-red-100 cursor-pointer"
          >
            Cancel order
          </button>
        </div>
      )}
    </motion.div>
  );
}

interface OrderTrackerProps {
  state: DiningState;
  tableId: string;
  myOrders: DiningOrder[];
  justPlacedOrderId: string | null;
  now: Date;
  onCancelOrder: (orderId: string) => void;
}

export default function OrderTracker({
  state,
  tableId,
  myOrders,
  justPlacedOrderId,
  now,
  onCancelOrder,
}: OrderTrackerProps) {
  const [lookupId, setLookupId] = useState('');
  const [lookupTableId, setLookupTableId] = useState(tableId);
  const [lookupResult, setLookupResult] = useState<DiningOrder | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const found = findOrderByIdAndTable(state, lookupId, lookupTableId);
    if (!found) {
      setLookupResult(null);
      setLookupError('No order found with that ID for the selected table.');
      return;
    }
    setLookupError(null);
    setLookupResult(found);
  };

  // Keep lookupResult synced with live state updates
  const liveLookupOrder = lookupResult
    ? state.orders.find((o) => o.id === lookupResult.id) ?? lookupResult
    : null;

  return (
    <section aria-labelledby="order-tracker-heading" className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="order-tracker-heading"
          className="font-archivo text-xl sm:text-2xl font-black uppercase tracking-tight text-white"
        >
          My orders at this table
        </h2>
        {justPlacedOrderId && (
          <span className="text-xs font-bold text-emerald-300" role="status" aria-live="polite">
            Order {justPlacedOrderId} sent to kitchen
          </span>
        )}
      </div>

      {myOrders.length > 0 ? (
        <div className="space-y-3.5">
          {myOrders.map((order) => (
            <OrderProgressCard
              key={order.id}
              order={order}
              now={now}
              onCancel={onCancelOrder}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-white/65 rounded-2xl bg-white/5 border border-white/10 px-4 py-4">
          Orders you place from this device during the current table session appear here with live kitchen status.
        </p>
      )}

      {/* Find my order lookup */}
      <form
        onSubmit={handleLookup}
        className="soda-glass-surface rounded-2xl p-4 space-y-3"
        aria-label="Find an order"
      >
        <div className="text-xs font-bold uppercase tracking-[0.14em] text-[#e8be84]">
          Find my order
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-2.5">
          <div>
            <label htmlFor="lookup-order-id" className="sr-only">
              Order ID
            </label>
            <input
              id="lookup-order-id"
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="e.g. ORD-2001"
              className="w-full rounded-xl bg-black/45 border border-white/18 px-3 py-2 text-sm text-white placeholder:text-white/45 focus:border-[#d0a473] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="lookup-table-id" className="sr-only">
              Table
            </label>
            <select
              id="lookup-table-id"
              value={lookupTableId}
              onChange={(e) => setLookupTableId(e.target.value)}
              className="w-full rounded-xl bg-black/70 border border-white/18 px-3 py-2 text-sm text-white focus:border-[#d0a473] focus:outline-none"
            >
              {TABLES.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#180d07] text-white">
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Find</span>
          </button>
        </div>

        {lookupError && (
          <p role="alert" className="text-xs text-red-300">
            {lookupError}
          </p>
        )}

        {liveLookupOrder && !myOrders.some((o) => o.id === liveLookupOrder.id) && (
          <div className="pt-2">
            <OrderProgressCard
              order={liveLookupOrder}
              now={now}
              onCancel={onCancelOrder}
            />
          </div>
        )}
      </form>
    </section>
  );
}
