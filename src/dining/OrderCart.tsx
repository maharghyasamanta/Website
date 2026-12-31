import { useState } from 'react';
import { ChevronDown, ChevronUp, Download, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FLAVORS, type FlavorId } from '../data/flavors';
import {
  ALCOHOL_HEALTH_WARNING,
  formatSpiritOptionsCaption,
  getCartLineKey,
} from '../data/spiritConfig';
import { DINING_FLAGS, ORDER_LIMITS, type TableConfig } from './config';
import { formatRupees, getEffectivePrice, type DraftLine, type FieldErrors } from './orders';
import StatusBanner from './StatusBanner';

interface OrderCartProps {
  table: TableConfig;
  draft: DraftLine[];
  priceOverrides?: Partial<Record<FlavorId, number>>;
  seat: number | null;
  guestName: string;
  tableCode: string;
  orderNote: string;
  siteCartCount: number;
  fieldErrors: FieldErrors;
  submitError: string | null;
  onSeatChange: (seat: number | null) => void;
  onGuestNameChange: (name: string) => void;
  onTableCodeChange: (code: string) => void;
  onOrderNoteChange: (note: string) => void;
  onRemoveLine: (lineKey: string) => void;
  onClearDraft: () => void;
  onImportSiteCart: () => void;
  onPlaceOrder: () => boolean;
}

export default function OrderCart({
  table,
  draft,
  priceOverrides,
  seat,
  guestName,
  tableCode,
  orderNote,
  siteCartCount,
  fieldErrors,
  submitError,
  onSeatChange,
  onGuestNameChange,
  onTableCodeChange,
  onOrderNoteChange,
  onRemoveLine,
  onClearDraft,
  onImportSiteCart,
  onPlaceOrder,
}: OrderCartProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const hasSpiritInDraft = draft.some((l) => l.itemId === 'spirit');
  const totalUnits = draft.reduce((sum, l) => sum + l.qty, 0);
  const subtotalInr = draft.reduce(
    (sum, l) => sum + getEffectivePrice(l.itemId, priceOverrides) * l.qty,
    0
  );

  const cartBody = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div>
          <p className="nocturne-kicker text-[10px] leading-none">
            {table.label} · {table.area}
          </p>
          <h2 className="font-archivo text-lg font-black uppercase tracking-tight text-white mt-1">
            Your Order
          </h2>
        </div>
        {draft.length > 0 && (
          <button
            type="button"
            onClick={onClearDraft}
            className="text-xs font-semibold text-white/65 hover:text-white underline cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {siteCartCount > 0 && (
        <button
          type="button"
          data-testid="import-site-cart-btn"
          onClick={onImportSiteCart}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#cf9e61]/45 bg-[#d0a473]/12 hover:bg-[#d0a473]/22 px-3.5 py-2.5 text-xs font-bold text-[#f3cfa5] transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Import from my cart ({siteCartCount})</span>
        </button>
      )}

      {/* Optional Seat chooser */}
      <div>
        <span className="block text-xs font-semibold text-white/80 mb-1.5">
          Seat (optional)
        </span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Choose seat">
          <button
            type="button"
            role="radio"
            aria-checked={seat === null}
            data-testid="seat-whole"
            onClick={() => onSeatChange(null)}
            className={`min-h-[34px] rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              seat === null
                ? 'bg-[#d0a473] text-[#15100a]'
                : 'bg-white/10 text-white/80 hover:bg-white/18'
            }`}
          >
            Whole table
          </button>
          {Array.from({ length: table.seats }, (_, idx) => {
            const seatNum = idx + 1;
            const active = seat === seatNum;
            return (
              <button
                key={seatNum}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`seat-${seatNum}`}
                onClick={() => onSeatChange(seatNum)}
                className={`min-h-[34px] rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#d0a473] text-[#15100a]'
                    : 'bg-white/10 text-white/80 hover:bg-white/18'
                }`}
              >
                Seat {seatNum}
              </button>
            );
          })}
        </div>
        {fieldErrors.seat && (
          <p role="alert" className="mt-1 text-xs text-red-300">
            {fieldErrors.seat}
          </p>
        )}
      </div>

      {/* Optional Guest first name */}
      <div>
        <label htmlFor="dining-guest-name" className="block text-xs font-semibold text-white/80 mb-1">
          First name (optional)
        </label>
        <input
          id="dining-guest-name"
          data-testid="dining-guest-name"
          type="text"
          maxLength={ORDER_LIMITS.MAX_GUEST_NAME_LEN}
          value={guestName}
          aria-invalid={Boolean(fieldErrors.guestName)}
          aria-describedby={fieldErrors.guestName ? 'dining-guest-name-error' : undefined}
          onChange={(e) => onGuestNameChange(e.target.value)}
          placeholder="Guest"
          className="w-full rounded-xl bg-black/45 border border-white/18 px-3 py-2.5 text-sm text-white placeholder:text-white/45 focus:border-[#d0a473] focus:outline-none"
        />
        {fieldErrors.guestName && (
          <p id="dining-guest-name-error" role="alert" className="mt-1 text-xs text-red-300">
            {fieldErrors.guestName}
          </p>
        )}
      </div>

      {/* Optional 4-digit table code when required */}
      {DINING_FLAGS.TABLE_CODE_REQUIRED && (
        <div>
          <label htmlFor="dining-table-code" className="block text-xs font-semibold text-white/80 mb-1">
            Table code (4 digits)
          </label>
          <input
            id="dining-table-code"
            data-testid="dining-table-code"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={tableCode}
            aria-invalid={Boolean(fieldErrors.tableCode)}
            aria-describedby={fieldErrors.tableCode ? 'dining-table-code-error' : undefined}
            onChange={(e) => onTableCodeChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="4-digit code"
            className="w-full rounded-xl bg-black/45 border border-white/18 px-3 py-2.5 text-sm text-white tracking-[0.25em] placeholder:tracking-normal placeholder:text-white/45 focus:border-[#d0a473] focus:outline-none"
          />
          {fieldErrors.tableCode && (
            <p id="dining-table-code-error" role="alert" className="mt-1 text-xs text-red-300">
              {fieldErrors.tableCode}
            </p>
          )}
        </div>
      )}

      {/* Draft lines */}
      {draft.length === 0 ? (
        <div className="rounded-2xl bg-black/30 border border-white/10 px-4 py-6 text-center">
          <ShoppingBag className="w-6 h-6 text-[#d0a473]/70 mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm font-medium text-white/85">No items added yet</p>
          <p className="text-xs text-white/60 mt-1">
            Tap Add on any drink or biryani to build your table order.
          </p>
        </div>
      ) : (
        <ul className="space-y-1.5 max-h-[180px] overflow-y-auto pr-1" aria-label="Order draft items">
          {draft.map((line) => {
            const item = FLAVORS[line.itemId];
            const lineKey = getCartLineKey(line.itemId, line.options);
            const optionCaption =
              line.itemId === 'spirit' ? formatSpiritOptionsCaption(line.options) : null;
            const lineTotal = getEffectivePrice(line.itemId, priceOverrides) * line.qty;
            return (
              <li
                key={lineKey}
                className="flex items-start justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-white">
                    <span className="text-[#f3cfa5] tabular-nums">{line.qty}×</span> {item.name}
                  </div>
                  {optionCaption && (
                    <div className="text-[11px] font-medium text-[#e8be84] mt-0.5">
                      {optionCaption}
                    </div>
                  )}
                  {line.note && (
                    <div className="text-[11px] text-white/65 mt-0.5 break-words">
                      Note: {line.note}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs sm:text-sm font-bold text-white tabular-nums">
                    {formatRupees(lineTotal)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => onRemoveLine(lineKey)}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white/75 hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Order-wide note */}
      <div>
        <label htmlFor="dining-order-note" className="block text-xs font-semibold text-white/80 mb-1">
          Order note (optional)
        </label>
        <textarea
          id="dining-order-note"
          rows={2}
          maxLength={ORDER_LIMITS.MAX_ORDER_NOTE_LEN}
          value={orderNote}
          aria-invalid={Boolean(fieldErrors.orderNote)}
          aria-describedby={fieldErrors.orderNote ? 'dining-order-note-error' : undefined}
          onChange={(e) => onOrderNoteChange(e.target.value)}
          placeholder="Allergies, serve drinks first, extra plates..."
          className="w-full rounded-xl bg-black/45 border border-white/18 px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#d0a473] focus:outline-none"
        />
        {fieldErrors.orderNote && (
          <p id="dining-order-note-error" role="alert" className="mt-1 text-xs text-red-300">
            {fieldErrors.orderNote}
          </p>
        )}
      </div>

      {submitError && <StatusBanner tone="error" message={submitError} />}

      {hasSpiritInDraft && (
        <p
          data-testid="dining-cart-health-warning"
          className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-[11px] text-amber-100/90"
        >
          {ALCOHOL_HEALTH_WARNING}
        </p>
      )}

      <div className="pt-3 border-t border-white/10 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-white/70">
            Subtotal ({totalUnits} {totalUnits === 1 ? 'unit' : 'units'})
          </span>
          <span
            data-testid="table-order-subtotal"
            className="text-2xl font-extrabold text-white tabular-nums"
          >
            {formatRupees(subtotalInr)}
          </span>
        </div>

        <button
          type="button"
          data-testid="table-place-order-btn"
          disabled={draft.length === 0}
          onClick={() => {
            if (onPlaceOrder()) {
              setMobileOpen(false);
            }
          }}
          className="nocturne-btn-fill w-full min-h-[48px] rounded-full px-6 py-3 text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Place Order
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sticky sidebar */}
      <aside
        aria-label="Order summary"
        className="hidden lg:block sticky top-20 soda-modal-surface rounded-3xl p-4 max-h-[calc(100vh-96px)] overflow-y-auto"
      >
        {cartBody}
      </aside>

      {/* Mobile sticky bottom summary bar */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#cf9e61]/35 bg-[#120905] px-4 py-3 shadow-[0_-10px_30px_rgba(0,0,0,0.55)]">
        <button
          type="button"
          data-testid="mobile-cart-toggle"
          onClick={() => setMobileOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d0a473] text-[#15100a] font-extrabold text-sm tabular-nums shrink-0">
              {totalUnits}
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">
                {draft.length === 0 ? 'Your table order' : `${formatRupees(subtotalInr)} subtotal`}
              </div>
              <div className="text-[11px] text-white/70 truncate">
                {table.label}{seat !== null ? ` · Seat ${seat}` : ''} · Tap to review &amp; place
              </div>
            </div>
          </div>
          {mobileOpen ? (
            <ChevronDown className="w-5 h-5 text-[#e8be84] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronUp className="w-5 h-5 text-[#e8be84] shrink-0" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile bottom sheet */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/70">
            <div
              className="flex-1"
              aria-hidden="true"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Review your table order"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="soda-modal-surface rounded-t-3xl p-5 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  aria-label="Close order summary"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {cartBody}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
