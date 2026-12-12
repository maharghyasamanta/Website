import { useState, type FormEvent } from 'react';
import { X, Check, ShoppingBag, Star } from 'lucide-react';
import {
  FLAVORS,
  FLAVOR_ORDER,
  ECO_METRICS,
  CUSTOMER_REVIEWS,
  type FlavorId,
  type NavSectionId,
} from '../data/flavors';
import { calculatePackTotal, validateContactForm, formatInr } from '../three/sodaPhysics';

interface SectionDrawerProps {
  activeSection: NavSectionId;
  flavor: FlavorId;
  onClose: () => void;
  onSelectFlavor: (flavor: FlavorId) => void;
  onOpenShop: () => void;
}

export function SectionDrawer({
  activeSection,
  flavor,
  onClose,
  onSelectFlavor,
  onOpenShop,
}: SectionDrawerProps) {
  if (activeSection === 'home') return null;

  const current = FLAVORS[flavor];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${activeSection} details`}
        className="w-full max-w-[680px] soda-modal-surface rounded-3xl p-6 text-white"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <p className="text-xs font-medium text-[#fbcfe8] tracking-wide">
            {current.name} · {current.volumeLabel}
          </p>
          <h3 className="text-xl font-semibold capitalize mt-0.5">{activeSection}</h3>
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
                    <span className="text-xs font-semibold text-[#fbcfe8] tabular-nums shrink-0">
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
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-white/75">{current.berryLabel}</p>
              <div className="flex flex-wrap gap-2">
                {FLAVOR_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectFlavor(id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      flavor === id
                        ? 'bg-[#fbcfe8] text-[#011d17]'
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
                    <span className="text-[#fbcfe8] font-bold tabular-nums">
                      {item.score}/100
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#fbcfe8]"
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
                <div className="text-2xl font-bold text-[#fbcfe8] tabular-nums">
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
                  <div className="flex items-center gap-0.5 text-[#fbcfe8]" aria-label={`${rev.rating} out of 5 stars`}>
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

      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
        <span className="text-xs text-white/65">{current.notes[0]}</span>
        <button
          type="button"
          onClick={onOpenShop}
          className="rounded-full bg-[#fbcfe8] text-[#011d17] px-4 py-1.5 text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
        >
          Order {current.name}
        </button>
      </div>
      </div>
    </div>
  );
}

interface ShopModalProps {
  open: boolean;
  flavor: FlavorId;
  onClose: () => void;
  onSelectFlavor: (flavor: FlavorId) => void;
}

export function ShopModal({ open, flavor, onClose, onSelectFlavor }: ShopModalProps) {
  const [packCount, setPackCount] = useState<number>(6);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  if (!open) return null;

  const cfg = FLAVORS[flavor];
  const effectivePack = cfg.packSizes.includes(packCount)
    ? packCount
    : cfg.packSizes[1] ?? cfg.packSizes[0];
  const pricing = calculatePackTotal(cfg.price, effectivePack, quantity);

  const handleCheckout = () => {
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2400);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shop Diet Soda"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="soda-modal-surface w-full max-w-lg rounded-3xl p-6 text-white">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#fbcfe8]" />
            <h2 className="text-lg font-semibold">Order {cfg.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shop dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <span className="text-xs font-medium text-white/70">Select Item</span>
            <div className="mt-2 space-y-2">
              <div className="grid grid-cols-3 gap-2">
                {FLAVOR_ORDER.filter((id) => FLAVORS[id].category === 'drinks').map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectFlavor(id)}
                    className={`rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      flavor === id
                        ? 'border-[#fbcfe8] bg-white/15'
                        : 'border-white/15 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{FLAVORS[id].name}</div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-1 text-[11px] text-white/65">
                      <span className="truncate">{FLAVORS[id].volumeLabel}</span>
                      <span className="font-semibold text-[#fbcfe8] tabular-nums shrink-0">
                        {formatInr(FLAVORS[id].price)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {FLAVOR_ORDER.filter((id) => FLAVORS[id].category === 'biryani').map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectFlavor(id)}
                    className={`rounded-2xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      flavor === id
                        ? 'border-[#fbcfe8] bg-white/15'
                        : 'border-white/15 bg-white/5 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{FLAVORS[id].name}</div>
                    <div className="mt-0.5 flex items-baseline justify-between gap-1 text-[11px] text-white/65">
                      <span className="truncate">{FLAVORS[id].volumeLabel}</span>
                      <span className="font-semibold text-[#fbcfe8] tabular-nums shrink-0">
                        {formatInr(FLAVORS[id].price)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className="text-xs font-medium text-white/70">Pack Size</span>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {cfg.packSizes.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setPackCount(count)}
                  className={`rounded-xl border py-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    effectivePack === count
                      ? 'border-[#fbcfe8] bg-[#fbcfe8] text-[#011d17]'
                      : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                  }`}
                >
                  {count}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
            <span className="text-sm text-white/80">Quantity</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-sm font-bold cursor-pointer"
              >
                -
              </button>
              <span className="w-6 text-center text-sm font-semibold tabular-nums">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-sm font-bold cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <div className="text-xs text-white/65">
                {pricing.discountRate > 0
                  ? `Includes ${Math.round(pricing.discountRate * 100)}% pack savings`
                  : 'Single item pricing'}
              </div>
              <div className="text-2xl font-bold tabular-nums text-white">
                {formatInr(pricing.total)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCheckout}
              className="flex items-center gap-2 rounded-full bg-[#fbcfe8] px-6 py-3 text-sm font-bold text-[#011d17] hover:opacity-90 transition-opacity cursor-pointer"
            >
              {added ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Added to Bag</span>
                </>
              ) : (
                <span>Add to Bag</span>
              )}
            </button>
          </div>
        </div>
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
      aria-label="Contact Diet Soda"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="soda-modal-surface w-full max-w-md rounded-3xl p-6 text-white">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h2 className="text-lg font-semibold">Contact Us</h2>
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
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fbcfe8] text-[#011d17]">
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
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#fbcfe8] focus:outline-none"
              />
              {errors.name && <p className="mt-1 text-xs text-[#fbcfe8]">{errors.name}</p>}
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
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#fbcfe8] focus:outline-none"
              />
              {errors.email && <p className="mt-1 text-xs text-[#fbcfe8]">{errors.email}</p>}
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
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#fbcfe8] focus:outline-none"
              />
              {errors.message && <p className="mt-1 text-xs text-[#fbcfe8]">{errors.message}</p>}
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#fbcfe8] py-3 text-sm font-bold text-[#011d17] hover:opacity-90 transition-opacity cursor-pointer"
            >
              Send Message
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
