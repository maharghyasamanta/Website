import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChefHat, UtensilsCrossed } from 'lucide-react';
import type { FlavorId } from '../data/flavors';
import AvailableMenuSection from './AvailableMenuSection';

type LandingCategory = 'all' | 'drinks' | 'biryani';

interface LandingViewProps {
  cart: Partial<Record<FlavorId, number>>;
  priceOverrides?: Partial<Record<FlavorId, number>>;
  diningUnreadCount?: number;
  diningActiveOrders?: number;
  onSelectItem: (id: FlavorId) => void;
  onOpenCategory?: (category: 'drinks' | 'biryani') => void;
  onOpenStory?: () => void;
  onOpenDining?: (role?: 'customer' | 'restaurant') => void;
  onAddToCart: (id: FlavorId) => void;
}

function formatLiveTimestamp(date: Date): string {
  const weekday = date.toLocaleDateString('en-IN', { weekday: 'long' });
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).slice(-2);
  const time = date
    .toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
    .replace(/^0/, '');
  return `${weekday}, ${day}-${month}-${year} · ${time}`;
}

export default function LandingView({
  cart,
  priceOverrides,
  diningUnreadCount = 0,
  diningActiveOrders = 0,
  onSelectItem,
  onOpenCategory,
  onOpenStory,
  onOpenDining,
  onAddToCart,
}: LandingViewProps) {
  const [activeCategory, setActiveCategory] = useState<LandingCategory>('all');
  const [timestamp, setTimestamp] = useState<string>(() => formatLiveTimestamp(new Date()));
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setTimestamp(formatLiveTimestamp(new Date()));
    }, 30_000);
    return () => window.clearInterval(tick);
  }, []);

  return (
    <div
      ref={scrollContainerRef}
      data-testid="landing-view"
      data-category={activeCategory}
      className="fixed inset-0 z-30 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0%,#161c28_0%,#0b0e14_54%,#080a0f_100%)] text-white"
    >
      {/* Solid blurred backing bar so the fixed header stays crisp while scrolling */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 h-[74px] md:h-[84px] z-40 bg-[#0b0e14]/90 backdrop-blur-md border-b border-white/[0.06] pointer-events-none"
      />
      <main className="mx-auto w-full max-w-[1160px] px-5 sm:px-8 pt-26 sm:pt-28 pb-16">
        {/* Centered Minimalist Hero */}
        <header className="text-center max-w-[760px] mx-auto mb-10 sm:mb-12">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#e8be84] mb-3">
            Walk-In Dine-In Service
          </p>
          <h1 className="font-manrope text-[clamp(2.15rem,4.5vw,3.35rem)] font-extrabold tracking-[-0.025em] leading-[1.08] text-white [text-wrap:balance]">
            Resutoran Table &amp; Menu
          </h1>
          <p className="mt-3.5 text-[15px] sm:text-[16px] leading-[1.6] text-white/75 max-w-[660px] mx-auto">
            Chilled craft sodas, Campa 50-Year heritage cans &amp; slow-cooked dum biryanis.
            <br className="hidden sm:inline" /> No reservations, no app download, no login required.
          </p>
          <p className="mt-4 font-mono text-[13px] tracking-[0.03em] text-white/55 tabular-nums">
            {timestamp}
          </p>
        </header>

        {/* Merged Role Selection Cards (Customer View & Restaurant View with live kitchen status) */}
        {onOpenDining && (
          <section
            aria-labelledby="landing-dining-heading"
            data-testid="landing-dining-cta"
            className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 max-w-[960px] mx-auto mb-14 sm:mb-16"
          >
            <h2 id="landing-dining-heading" className="sr-only">
              Choose Dining View
            </h2>

            {/* Customer View Card */}
            <article className="flex flex-col justify-between rounded-2xl bg-[#121620] border border-white/[0.08] hover:border-[#d0a473]/35 p-7 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.35)] transition-colors">
              <div>
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#d0a473] text-[#14100a] shrink-0">
                    <UtensilsCrossed className="h-5 w-5 stroke-[2.2]" aria-hidden="true" />
                  </div>
                </div>
                <h3 className="font-manrope text-[21px] sm:text-[22px] font-bold tracking-[-0.015em] text-white">
                  Customer View
                </h3>
                <p className="mt-2.5 text-[14.5px] leading-[1.6] text-white/70">
                  Browse chilled drinks and dum biryanis, pick your table and seat, add dish notes,
                  and track your order live from kitchen to table.
                </p>
                <ul className="mt-5 space-y-2 text-[13.5px] text-white/58">
                  <li className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1 w-1 rounded-full bg-white/45 shrink-0"
                    />
                    <span>Available Menu &amp; walk-in table picker inside</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1 w-1 rounded-full bg-white/45 shrink-0"
                    />
                    <span>Full menu with Campa 50-Year cans &amp; fresh dum biryanis</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1 w-1 rounded-full bg-white/45 shrink-0"
                    />
                    <span>Live order tracking right from your table device</span>
                  </li>
                </ul>
              </div>

              <div className="mt-7 pt-5 border-t border-white/[0.07] flex items-center justify-between gap-3">
                <button
                  type="button"
                  data-testid="landing-order-table-btn"
                  onClick={() => onOpenDining('customer')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] px-5 py-2.5 text-[13.5px] font-bold text-[#14100a] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
                >
                  <span>Open Customer View</span>
                  <ArrowRight className="h-4 w-4 stroke-[2.4]" aria-hidden="true" />
                </button>
              </div>
            </article>

            {/* Restaurant View Card */}
            <article className="flex flex-col justify-between rounded-2xl bg-[#121620] border border-white/[0.08] hover:border-[#d0a473]/35 p-7 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.35)] transition-colors">
              <div>
                <div className="flex items-center justify-between gap-3 mb-5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#202634] border border-white/12 text-[#e8be84] shrink-0">
                    <ChefHat className="h-5 w-5 stroke-[2.1]" aria-hidden="true" />
                  </div>
                  {diningUnreadCount > 0 && (
                    <span
                      data-testid="landing-staff-unread-badge"
                      className="inline-flex items-center rounded-full bg-[#d0a473] text-[#14100a] px-3 py-1 text-[11.5px] font-bold tabular-nums"
                    >
                      {diningUnreadCount} new
                    </span>
                  )}
                </div>
                <h3 className="font-manrope text-[21px] sm:text-[22px] font-bold tracking-[-0.015em] text-white">
                  Restaurant View
                </h3>
                <p className="mt-2.5 text-[14.5px] leading-[1.6] text-white/70">
                  Live floor and kitchen desk showing active tables, instant incoming order alerts,
                  kitchen status board, and printable per-table QR codes.
                </p>
                <ul className="mt-5 space-y-2 text-[13.5px] text-white/58">
                  <li className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1 w-1 rounded-full bg-white/45 shrink-0"
                    />
                    <span>Live room overview highlighting active tables &amp; seats</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1 w-1 rounded-full bg-white/45 shrink-0"
                    />
                    <span>Kanban kitchen board (New, Preparing, Ready, Served)</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1 w-1 rounded-full bg-white/45 shrink-0"
                    />
                    <span>Printable QR code cards for every walk-in table</span>
                  </li>
                </ul>
              </div>

              <div className="mt-7 pt-5 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  data-testid="landing-staff-console-btn"
                  onClick={() => onOpenDining('restaurant')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#202634] hover:bg-[#293142] border border-white/12 px-5 py-2.5 text-[13.5px] font-semibold text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] motion-reduce:transition-none"
                >
                  <span>Open Restaurant View</span>
                  <ArrowRight className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
                </button>
                <span
                  data-testid="landing-staff-active-count"
                  className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-white/55 tabular-nums"
                >
                  {diningActiveOrders} active
                </span>
              </div>
            </article>
          </section>
        )}

        <AvailableMenuSection
          cart={cart}
          priceOverrides={priceOverrides}
          idPrefix="landing"
          onSelectItem={onSelectItem}
          onOpenCategory={onOpenCategory}
          onOpenStory={onOpenStory}
          onAddToCart={onAddToCart}
          onCategoryChange={setActiveCategory}
        />
      </main>
    </div>
  );
}
