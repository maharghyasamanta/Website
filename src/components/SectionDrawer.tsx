import { useMemo, useState, type FormEvent } from 'react';
import { X, Check, ShoppingBag, Star, Plus, Minus, Trash2, ChevronDown } from 'lucide-react';
import {
  FLAVORS,
  FLAVOR_ORDER,
  ECO_METRICS,
  CUSTOMER_REVIEWS,
  type FlavorId,
  type NavSectionId,
} from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../utils/cardThumbnails';
import { validateContactForm, formatInr } from '../three/sodaPhysics';
import { getEffectivePrice } from '../dining/orders';
import { computeCartSummary } from '../utils/sliderMotion';
import chickenBiriyaniPhoto from '../assets/images/chicken_biriyani_card_1798223839649.jpg';
import bengaliBiryaniPhoto from '../assets/images/bengali_biryani_card_1798223838676.jpg';
import {
  ALCOHOL_HEALTH_WARNING,
  DEFAULT_ICE_CUBES,
  DEFAULT_SPIRIT_ID,
  formatSpiritOptionsCaption,
  getCartLineKey,
  type OrderItemOptions,
  type ShowcaseCartLine,
  type SpiritId,
} from '../data/spiritConfig';

const SECTION_TABS: Array<{ id: Exclude<NavSectionId, 'home'>; label: string }> = [
  { id: 'ingredients', label: 'Ingredients' },
  { id: 'taste', label: 'Taste' },
  { id: 'eco', label: 'Eco' },
  { id: 'reviews', label: 'Reviews' },
];

interface SectionDrawerProps {
  activeSection: NavSectionId;
  flavor: FlavorId;
  priceOverrides?: Partial<Record<FlavorId, number>>;
  spiritChoice?: SpiritId;
  iceCubes?: number;
  onClose: () => void;
  onSelectSection: (section: NavSectionId) => void;
  onSelectFlavor: (flavor: FlavorId, direction?: 1 | -1) => void;
  onAddToCart: (flavor: FlavorId, options?: OrderItemOptions) => void;
  onOpenCart: () => void;
}

export function SectionDrawer({
  activeSection,
  flavor,
  priceOverrides,
  spiritChoice = DEFAULT_SPIRIT_ID,
  iceCubes = DEFAULT_ICE_CUBES,
  onClose,
  onSelectSection,
  onSelectFlavor,
  onAddToCart,
  onOpenCart,
}: SectionDrawerProps) {
  if (activeSection === 'home') return null;

  const current = FLAVORS[flavor];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${activeSection} details`}
        className="w-full max-w-[680px] soda-modal-surface rounded-3xl p-6 text-white"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="nocturne-kicker text-[11px] leading-none">
              {current.name} · {current.volumeLabel} · {formatInr(getEffectivePrice(flavor, priceOverrides))}
            </p>
            <h3 className="font-archivo text-2xl font-extrabold uppercase tracking-tight mt-1.5">
              {activeSection}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${activeSection}`}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section switcher tabs (essential on mobile where top nav links collapse) */}
        <div role="tablist" aria-label="Product sections" className="mt-4 flex flex-wrap gap-2">
          {SECTION_TABS.map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectSection(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#d0a473] text-[#15100a]'
                    : 'bg-white/8 text-white/80 hover:bg-white/15 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 max-h-[46vh] overflow-y-auto pr-1">
          {activeSection === 'ingredients' && (
            <div className="space-y-3">
              <p className="text-sm text-white/75">{current.tagline}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {current.ingredients.map((ing) => (
                  <div
                    key={ing.name}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{ing.name}</span>
                      <span className="text-xs font-bold text-[#d9a86c] tabular-nums shrink-0">
                        {ing.amount}
                      </span>
                    </div>
                    <p className="text-xs text-white/65 mt-1 leading-relaxed">{ing.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'taste' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-white/75">{current.berryLabel}</p>
                <div className="flex flex-wrap gap-1.5">
                  {FLAVOR_ORDER.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectFlavor(id)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        flavor === id
                          ? 'bg-[#d0a473] text-[#15100a]'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {FLAVORS[id].name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {current.tasteProfile.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-2xl bg-white/5 border border-white/10 p-3"
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-white/80 font-medium">{item.label}</span>
                      <span className="text-[#d9a86c] font-bold tabular-nums">
                        {item.score}/100
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#d0a473]"
                        style={{ width: `${item.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeSection === 'eco' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {ECO_METRICS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white/5 border border-white/10 p-4"
                >
                  <div className="text-2xl font-bold text-[#d9a86c] tabular-nums">
                    {item.metric}
                  </div>
                  <div className="text-sm font-semibold text-white mt-1">{item.title}</div>
                  <p className="text-xs text-white/65 mt-1.5 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'reviews' && (
            <div className="space-y-3">
              {CUSTOMER_REVIEWS.map((rev) => (
                <div
                  key={rev.author}
                  className="rounded-2xl bg-white/5 border border-white/10 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-white">{rev.author}</div>
                      <div className="text-xs text-white/60">{rev.role}</div>
                    </div>
                    <div
                      className="flex items-center gap-0.5 text-[#d9a86c]"
                      aria-label={`${rev.rating} out of 5 stars`}
                    >
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-white/80 mt-2 leading-relaxed">“{rev.quote}”</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="block text-xs text-white/65">{current.notes[0]}</span>
            {flavor === 'spirit' && (
              <span className="block text-[11px] text-amber-200/80">{ALCOHOL_HEALTH_WARNING}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onAddToCart(
                flavor,
                flavor === 'spirit' ? { spirit: spiritChoice, iceCubes } : undefined
              );
              onClose();
              onOpenCart();
            }}
            className="nocturne-btn-fill rounded-full px-5 py-2 text-xs font-bold cursor-pointer"
          >
            Add {current.name} · {formatInr(getEffectivePrice(flavor, priceOverrides))}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ShopModalProps {
  open: boolean;
  flavor: FlavorId;
  cart: Partial<Record<FlavorId, number>>;
  cartLines?: ShowcaseCartLine[];
  priceOverrides?: Partial<Record<FlavorId, number>>;
  equippedSkins?: Partial<Record<FlavorId, string | null>>;
  skinPortraits?: Record<string, string>;
  spiritChoice?: SpiritId;
  iceCubes?: number;
  onClose: () => void;
  onSelectFlavor: (flavor: FlavorId) => void;
  onAddToCart: (flavor: FlavorId, options?: OrderItemOptions) => void;
  onUpdateCartQuantity: (flavor: FlavorId, delta: number, lineKey?: string) => void;
  onRemoveFromCart: (flavor: FlavorId, lineKey?: string) => void;
  onClearCart: () => void;
}

export function ShopModal({
  open,
  flavor,
  cart,
  cartLines,
  priceOverrides,
  equippedSkins,
  skinPortraits,
  spiritChoice = DEFAULT_SPIRIT_ID,
  iceCubes = DEFAULT_ICE_CUBES,
  onClose,
  onSelectFlavor,
  onAddToCart,
  onUpdateCartQuantity,
  onRemoveFromCart,
  onClearCart,
}: ShopModalProps) {
  const [checkedOut, setCheckedOut] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const thumbnails = useMemo<Record<FlavorId, string>>(
    () => ({
      classic: createCardCanThumbnailDataUrl('classic'),
      blue: createCardCanThumbnailDataUrl('blue'),
      campa: createCardCanThumbnailDataUrl('campa'),
      campaLemon: createCardCanThumbnailDataUrl('campaLemon'),
      campaColaCan: createCardCanThumbnailDataUrl('campaColaCan'),
      campaOrange: createCardCanThumbnailDataUrl('campaOrange'),
      coffee: createCardCanThumbnailDataUrl('coffee'),
      biriyani: chickenBiriyaniPhoto,
      bengali: bengaliBiryaniPhoto,
      momos: '/assets/aistudio/image_2f586e9b.png',
      momo: createCardCanThumbnailDataUrl('momo'),
      darjeelingFried: createCardCanThumbnailDataUrl('darjeelingFried'),
      darjeelingSteamed: createCardCanThumbnailDataUrl('darjeelingSteamed'),
      spirit: createCardCanThumbnailDataUrl('spirit'),
    }),
    []
  );

  if (!open) return null;

  const resolvedLines: ShowcaseCartLine[] =
    cartLines && cartLines.length > 0
      ? cartLines.filter((l) => l.qty > 0)
      : FLAVOR_ORDER.filter((id) => (cart[id] ?? 0) > 0).map((id) => ({
          key: getCartLineKey(id),
          itemId: id,
          qty: cart[id] ?? 0,
        }));

  const priceLookup = (Object.keys(FLAVORS) as FlavorId[]).reduce(
    (acc, id) => {
      acc[id] = { price: getEffectivePrice(id, priceOverrides) };
      return acc;
    },
    {} as Record<FlavorId, { price: number }>
  );
  const summary =
    resolvedLines.length > 0
      ? resolvedLines.reduce(
          (acc, line) => {
            const unit = priceLookup[line.itemId]?.price ?? 0;
            acc.totalItems += line.qty;
            acc.totalAmount = Number((acc.totalAmount + unit * line.qty).toFixed(2));
            return acc;
          },
          { totalItems: 0, totalAmount: 0 }
        )
      : computeCartSummary(cart, priceLookup);
  const hasSpiritInCart = resolvedLines.some((line) => line.itemId === 'spirit');

  const handlePlaceOrder = () => {
    if (summary.totalItems === 0) return;
    setCheckedOut(true);
    onClearCart();
  };

  const handleClose = () => {
    setCheckedOut(false);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your Cart"
      data-testid="cart-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="soda-modal-surface w-full max-w-xl rounded-3xl p-6 text-white max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-white/10 pb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#d9a86c]" aria-hidden="true" />
            <h2 className="font-archivo text-lg font-extrabold uppercase tracking-tight">
              Your Cart
            </h2>
            {summary.totalItems > 0 && (
              <span className="text-xs font-semibold text-[#d9a86c] tabular-nums">
                ({summary.totalItems} {summary.totalItems === 1 ? 'item' : 'items'})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close cart dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {checkedOut ? (
          <div className="py-10 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#d0a473] text-[#15100a]">
              <Check className="w-6 h-6" />
            </div>
            <h3 className="font-archivo text-xl font-extrabold uppercase">Order Confirmed</h3>
            <p className="text-sm text-white/75 max-w-sm mx-auto">
              Your fresh レストラン Resutoran selection is being chilled and prepared for dispatch.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-2 nocturne-btn-fill rounded-full px-6 py-2.5 text-sm font-bold cursor-pointer"
            >
              Back to Showcase
            </button>
          </div>
        ) : (
          <div className="mt-4 flex-1 overflow-y-auto pr-1 space-y-5">
            {/* Active Cart Line Items */}
            {resolvedLines.length > 0 ? (
              <div className="space-y-2.5">
                {resolvedLines.map((line) => {
                  const id = line.itemId;
                  const cfg = FLAVORS[id];
                  const qty = line.qty;
                  const optionCaption =
                    id === 'spirit' ? formatSpiritOptionsCaption(line.options) : null;
                  return (
                    <div
                      key={line.key}
                      data-testid={`cart-line-${line.key}`}
                      className="flex items-center justify-between gap-2 sm:gap-3 rounded-2xl bg-white/5 border border-white/10 px-2.5 sm:px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        {(() => {
                          const skinId = equippedSkins?.[id];
                          const skinThumb = skinId ? skinPortraits?.[skinId] : undefined;
                          const src = skinThumb ?? thumbnails[id];
                          return (
                            <img
                              src={src}
                              alt={cfg.name}
                              referrerPolicy="no-referrer"
                              className={
                                cfg.category === 'biryani' || cfg.category === 'momos'
                                  ? 'h-11 w-12 sm:h-12 sm:w-14 rounded-lg object-cover object-center shrink-0 ring-1 ring-[#cf9e61]/25'
                                  : 'h-11 w-9 sm:h-12 sm:w-12 object-contain shrink-0'
                              }
                            />
                          );
                        })()}
                        <div className="min-w-0">
                          <div className="text-[13px] sm:text-sm font-semibold leading-tight text-white">
                            {cfg.name}
                          </div>
                          {optionCaption && (
                            <div
                              data-testid={`cart-line-options-${line.key}`}
                              className="text-[11px] font-medium text-[#e8be84] mt-0.5 truncate"
                            >
                              {optionCaption}
                            </div>
                          )}
                          <div className="text-[11px] sm:text-xs text-white/60 tabular-nums whitespace-nowrap mt-0.5">
                            {formatInr(getEffectivePrice(id, priceOverrides))} · {cfg.volumeLabel}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                        <button
                          type="button"
                          aria-label={`Decrease ${cfg.name} quantity`}
                          onClick={() => onUpdateCartQuantity(id, -1, line.key)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-5 sm:w-6 text-center text-sm font-bold tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase ${cfg.name} quantity`}
                          onClick={() => onUpdateCartQuantity(id, 1, line.key)}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${cfg.name}`}
                          onClick={() => onRemoveFromCart(id, line.key)}
                          className="sm:ml-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/5 hover:bg-white/15 text-white/60 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-6 text-center">
                <p className="text-sm font-medium text-white/85">Your bag is empty</p>
                <p className="text-xs text-white/60 mt-1">
                  Tap Add to cart on any slide or quick-add from the full collection below.
                </p>
              </div>
            )}

            {/* Collapsible Quick-Add Menu */}
            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                aria-expanded={quickAddOpen}
                onClick={() => setQuickAddOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 py-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c] rounded-lg"
              >
                <span className="nocturne-kicker text-[10.5px]">
                  {resolvedLines.length > 0 ? 'Add more items' : 'Quick Add Collection'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#e5b378] transition-transform duration-200 ${
                    quickAddOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              {quickAddOpen && (
                <div className="mt-2.5 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    {FLAVOR_ORDER.filter((id) => FLAVORS[id].category === 'drinks').map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onSelectFlavor(id);
                          onAddToCart(id);
                        }}
                        className={`rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                          flavor === id
                            ? 'border-[#d9a86c] bg-white/12'
                            : 'border-white/12 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{FLAVORS[id].name}</div>
                        <div className="mt-0.5 flex items-baseline justify-between gap-1 text-[11px] text-white/65">
                          <span className="truncate">{FLAVORS[id].volumeLabel}</span>
                          <span className="font-bold text-[#d9a86c] tabular-nums shrink-0">
                            +{formatInr(getEffectivePrice(id, priceOverrides))}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {FLAVOR_ORDER.filter(
                      (id) =>
                        FLAVORS[id].category === 'biryani' ||
                        FLAVORS[id].category === 'momos' ||
                        FLAVORS[id].category === 'spirits'
                    ).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onSelectFlavor(id);
                          onAddToCart(
                            id,
                            id === 'spirit' ? { spirit: spiritChoice, iceCubes } : undefined
                          );
                        }}
                        className={`rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                          flavor === id
                            ? 'border-[#d9a86c] bg-white/12'
                            : 'border-white/12 bg-white/5 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{FLAVORS[id].name}</div>
                        <div className="mt-0.5 flex items-baseline justify-between gap-1 text-[11px] text-white/65">
                          <span className="truncate">
                            {id === 'spirit'
                              ? formatSpiritOptionsCaption({ spirit: spiritChoice, iceCubes })
                              : FLAVORS[id].volumeLabel}
                          </span>
                          <span className="font-bold text-[#d9a86c] tabular-nums shrink-0">
                            +{formatInr(getEffectivePrice(id, priceOverrides))}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {!checkedOut && (
          <div className="mt-5 pt-4 border-t border-white/10 space-y-3 shrink-0">
            {hasSpiritInCart && (
              <p
                data-testid="cart-alcohol-health-warning"
                className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-[11.5px] text-amber-100/90"
              >
                {ALCOHOL_HEALTH_WARNING}
              </p>
            )}
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-white/65">Total (Incl. taxes)</div>
                <div
                  data-testid="cart-total"
                  className="text-2xl font-bold tabular-nums text-white"
                >
                  {formatInr(summary.totalAmount)}
                </div>
              </div>
              <button
                type="button"
                disabled={summary.totalItems === 0}
                onClick={handlePlaceOrder}
                data-testid="place-order-btn"
                className="nocturne-btn-fill rounded-full px-6 py-3 text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Place Order
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ContactModalProps {
  open: boolean;
  onClose: () => void;
}

export function ContactModal({ open, onClose }: ContactModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = validateContactForm({ name, email, message });
    if (!res.valid) {
      setErrors(res.errors);
      return;
    }
    setErrors({});
    setSubmitted(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Contact レストラン Resutoran"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="soda-modal-surface w-full max-w-md rounded-3xl p-6 text-white">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h2 className="font-archivo text-lg font-extrabold uppercase tracking-tight">
            Contact Us
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contact dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#d0a473] text-[#15100a]">
              <Check className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-semibold">Message Received</h3>
            <p className="text-sm text-white/75">
              Thanks, {name.trim()}. Our beverage team will reply to {email.trim()} shortly.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setName('');
                setEmail('');
                setMessage('');
                onClose();
              }}
              className="mt-2 rounded-full bg-white/15 hover:bg-white/25 px-6 py-2.5 text-sm font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="contact-name" className="block text-xs font-medium text-white/75 mb-1">
                Full Name
              </label>
              <input
                id="contact-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jordan Taylor"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#d9a86c] focus:outline-none"
              />
              {errors.name && <p className="mt-1 text-xs text-[#d9a86c]">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="contact-email" className="block text-xs font-medium text-white/75 mb-1">
                Email Address
              </label>
              <input
                id="contact-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@example.com"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#d9a86c] focus:outline-none"
              />
              {errors.email && <p className="mt-1 text-xs text-[#d9a86c]">{errors.email}</p>}
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-xs font-medium text-white/75 mb-1">
                Message
              </label>
              <textarea
                id="contact-message"
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Wholesale inquiries, tasting events, or feedback..."
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#d9a86c] focus:outline-none"
              />
              {errors.message && <p className="mt-1 text-xs text-[#d9a86c]">{errors.message}</p>}
            </div>

            <button
              type="submit"
              className="nocturne-btn-fill w-full rounded-full py-3 text-sm font-bold cursor-pointer"
            >
              Send Message
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
