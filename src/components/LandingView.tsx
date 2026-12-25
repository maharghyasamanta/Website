import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, LayoutGrid, Plus, ScrollText } from 'lucide-react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';
import { filterFlavorIdsByCategory, formatInr } from '../three/sodaPhysics';
import chickenBiriyaniPhoto from '../assets/images/chicken_biriyani_card_1798223839649.jpg';
import bengaliBiryaniPhoto from '../assets/images/bengali_biryani_card_1798223838676.jpg';

type LandingCategory = 'all' | 'drinks' | 'biryani';

interface LandingViewProps {
  cart: Partial<Record<FlavorId, number>>;
  onSelectItem: (id: FlavorId) => void;
  onOpenCategory?: (category: 'drinks' | 'biryani') => void;
  onOpenStory?: () => void;
  onOpenDining?: (role?: 'picker' | 'customer' | 'restaurant') => void;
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
  onSelectItem,
  onOpenCategory,
  onOpenStory,
  onOpenDining,
  onAddToCart,
}: LandingViewProps) {
  const [activeCategory, setActiveCategory] = useState<LandingCategory>('all');
  const [justAdded, setJustAdded] = useState<Partial<Record<FlavorId, boolean>>>({});
  const [timestamp, setTimestamp] = useState<string>(() => formatLiveTimestamp(new Date()));
  const timersRef = useRef<Partial<Record<FlavorId, number>>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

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
    }),
    []
  );

  const beverageIds = useMemo(
    () => filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, 'drinks'),
    []
  );

  const foodIds = useMemo(
    () => filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, 'biryani'),
    []
  );

  useEffect(() => {
    const tick = window.setInterval(() => {
      setTimestamp(formatLiveTimestamp(new Date()));
    }, 30_000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      (Object.keys(timers) as FlavorId[]).forEach((id) => {
        const timerId = timers[id];
        if (timerId !== undefined) {
          window.clearTimeout(timerId);
        }
      });
    };
  }, []);

  const handleSelectCategory = (next: LandingCategory) => {
    setActiveCategory((prev) => (prev === next && next !== 'all' ? 'all' : next));
  };

  const handleAdd = (id: FlavorId) => {
    onAddToCart(id);
    setJustAdded((prev) => ({ ...prev, [id]: true }));
    const existing = timersRef.current[id];
    if (existing !== undefined) {
      window.clearTimeout(existing);
    }
    timersRef.current[id] = window.setTimeout(() => {
      setJustAdded((prev) => ({ ...prev, [id]: false }));
      delete timersRef.current[id];
    }, 1100);
  };

  const showBeverages = activeCategory === 'all' || activeCategory === 'drinks';
  const showFood = activeCategory === 'all' || activeCategory === 'biryani';
  const totalCount = beverageIds.length + foodIds.length;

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
          <h1 className="font-manrope text-[clamp(2.15rem,4.5vw,3.35rem)] font-extrabold tracking-[-0.025em] leading-[1.08] text-white [text-wrap:balance]">
            Resutoran Table &amp; Menu
          </h1>
          <p className="mt-3.5 text-[15px] sm:text-[16px] leading-[1.6] text-white/75 max-w-[660px] mx-auto">
            Chilled craft sodas, Campa 50-Year heritage cans &amp; slow-cooked dum biryanis.
            <br className="hidden sm:inline" /> Walk-in table ordering · Live kitchen board · Interactive 3D menu.
          </p>
          <p className="mt-4 font-mono text-[13px] tracking-[0.03em] text-white/55 tabular-nums">
            {timestamp}
          </p>
        </header>

        {/* Two Symmetrical Role Action Cards */}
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
            <article className="flex flex-col justify-between rounded-2xl bg-[#121620] border border-white/[0.08] p-7 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.35)]">
              <div>
                <h3 className="font-manrope text-[21px] sm:text-[22px] font-bold tracking-[-0.015em] text-white">
                  Customer View
                </h3>
                <p className="mt-3 text-[14.5px] leading-[1.6] text-white/70">
                  Pick your table, browse chilled drinks and signature dum biryanis, add dish notes,
                  and send your order straight to the kitchen with live status updates.
                </p>
                <ul className="mt-5 space-y-2.5 text-[13.5px] text-white/58">
                  <li className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1 w-1 rounded-full bg-white/45 shrink-0"
                    />
                    <span>Walk-in table &amp; optional seat picker (no login required)</span>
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

              <div className="mt-7">
                <button
                  type="button"
                  data-testid="landing-order-table-btn"
                  onClick={() => onOpenDining('customer')}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#d0a473] hover:bg-[#dbb283] px-5 py-2.5 text-[13.5px] font-bold text-[#14100a] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
                >
                  Open Customer View
                </button>
              </div>
            </article>

            {/* Restaurant View Card */}
            <article className="flex flex-col justify-between rounded-2xl bg-[#121620] border border-white/[0.08] p-7 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.35)]">
              <div>
                <h3 className="font-manrope text-[21px] sm:text-[22px] font-bold tracking-[-0.015em] text-white">
                  Restaurant View
                </h3>
                <p className="mt-3 text-[14.5px] leading-[1.6] text-white/70">
                  Full floor and kitchen desk showing live active tables, instant incoming order
                  alerts, kitchen status board, and printable per-table QR codes.
                </p>
                <ul className="mt-5 space-y-2.5 text-[13.5px] text-white/58">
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

              <div className="mt-7">
                <button
                  type="button"
                  data-testid="landing-staff-console-btn"
                  onClick={() => onOpenDining('restaurant')}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#202634] hover:bg-[#293142] border border-white/12 px-5 py-2.5 text-[13.5px] font-semibold text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] motion-reduce:transition-none"
                >
                  Open Restaurant View
                </button>
              </div>
            </article>
          </section>
        )}

        {/* Menu Header Row (matching reference "Available Doctors" + right caption) */}
        <section aria-labelledby="available-menu-heading" className="max-w-[1160px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-white/[0.08] mb-7">
            <div className="flex flex-wrap items-center gap-4">
              <h2
                id="available-menu-heading"
                className="font-manrope text-[20px] sm:text-[22px] font-bold tracking-[-0.015em] text-white"
              >
                Available Menu
              </h2>

              <div role="tablist" aria-label="Filter menu" className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${totalCount})` },
                    { id: 'drinks', label: `Beverages (${beverageIds.length})` },
                    { id: 'biryani', label: `Food (${foodIds.length})` },
                  ] as const
                ).map((tab) => {
                  const selected = activeCategory === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => handleSelectCategory(tab.id)}
                      className={`min-h-[32px] rounded-md px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
                        selected
                          ? 'bg-[#d0a473]/18 text-[#e8be84] border border-[#d0a473]/40'
                          : 'bg-transparent text-white/60 hover:text-white border border-transparent hover:border-white/10'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[13px] text-white/55">
              {onOpenStory && (
                <div
                  role="group"
                  aria-label="Menu layout"
                  data-testid="layout-picker"
                  className="inline-flex items-center rounded-lg bg-[#121620] border border-white/[0.1] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed="true"
                    className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md bg-[#202634] px-2.5 py-1 text-[12px] font-semibold text-white whitespace-nowrap cursor-default"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    data-testid="layout-picker-story"
                    aria-pressed="false"
                    onClick={onOpenStory}
                    className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold text-white/75 hover:text-white hover:bg-white/[0.06] whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473]"
                  >
                    <ScrollText className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
                    <span>Scroll story</span>
                  </button>
                </div>
              )}
              {activeCategory !== 'all' && (
                <button
                  type="button"
                  data-testid="landing-back-all"
                  onClick={() => handleSelectCategory('all')}
                  className="text-[#e8be84] hover:underline font-medium cursor-pointer"
                >
                  Show all
                </button>
              )}
              {activeCategory !== 'all' && (
                <button
                  type="button"
                  data-testid="landing-switch-other"
                  onClick={() =>
                    handleSelectCategory(activeCategory === 'drinks' ? 'biryani' : 'drinks')
                  }
                  className="text-white/75 hover:text-white font-medium cursor-pointer"
                >
                  {activeCategory === 'drinks'
                    ? `Food (${foodIds.length})`
                    : `Beverages (${beverageIds.length})`}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-10">
            {/* FOOD Showcase */}
            {showFood && (
              <div data-testid="landing-food" aria-labelledby="landing-food-heading">
                <div className="flex items-baseline justify-between gap-4 mb-4">
                  <button
                    type="button"
                    data-testid="landing-filter-biryani"
                    aria-pressed={activeCategory === 'biryani'}
                    onClick={() =>
                      onOpenCategory ? onOpenCategory('biryani') : handleSelectCategory('biryani')
                    }
                    className="group inline-flex items-center gap-1.5 text-left cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
                  >
                    <h3
                      id="landing-food-heading"
                      className="font-manrope text-[15px] font-bold uppercase tracking-[0.06em] text-white/90 group-hover:text-[#e8be84] transition-colors"
                    >
                      Food · Dum Biryani
                    </h3>
                    <ArrowUpRight
                      className="w-4 h-4 text-[#e8be84]/80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </button>
                  <span className="text-[12.5px] text-white/50 tabular-nums">
                    {foodIds.length} dishes
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {foodIds.map((id) => {
                    const item = FLAVORS[id];
                    const qty = cart[id] ?? 0;
                    const added = Boolean(justAdded[id]);

                    return (
                      <article
                        key={id}
                        className="flex flex-col justify-between rounded-2xl bg-[#121620] border border-white/[0.08] p-5 transition-colors hover:border-[#d0a473]/35 motion-reduce:transition-none"
                      >
                        <button
                          type="button"
                          data-testid={`landing-item-${id}`}
                          onClick={() => onSelectItem(id)}
                          aria-label={`Open ${item.name} in 3D view`}
                          className="group flex flex-col sm:flex-row sm:items-center gap-4 text-left w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
                        >
                          <div className="relative w-full sm:w-44 h-40 sm:h-32 rounded-xl bg-[#0e1118] border border-white/[0.08] overflow-hidden shrink-0">
                            <img
                              src={thumbnails[id]}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="font-manrope text-[19px] font-bold leading-tight text-white">
                                {item.name}
                              </h4>
                              <ArrowUpRight
                                className="w-4 h-4 text-[#e8be84] shrink-0 mt-0.5 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                                aria-hidden="true"
                              />
                            </div>
                            <p className="mt-1.5 text-[13.5px] leading-[1.5] text-white/68">
                              {item.tagline}
                            </p>
                            <div className="mt-2.5 text-[12px] text-white/48">
                              {item.volumeLabel} · 3D view
                              {qty > 0 && (
                                <span className="ml-2 text-[#e8be84] font-semibold tabular-nums">
                                  {qty} in bag
                                </span>
                              )}
                            </div>
                          </div>
                        </button>

                        <div className="mt-4 pt-3.5 border-t border-white/[0.07] flex items-center justify-between gap-3">
                          <span className="text-[19px] font-bold text-white tabular-nums">
                            {formatInr(item.price)}
                          </span>
                          <button
                            type="button"
                            data-testid={`landing-add-${id}`}
                            onClick={() => handleAdd(id)}
                            aria-label={`Add ${item.name} to cart`}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] text-[#14100a] text-[12.5px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
                          >
                            {added ? (
                              <>
                                <Check className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                                <span>Added</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                                <span>Add to cart</span>
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* BEVERAGES Showcase */}
            {showBeverages && (
              <div data-testid="landing-beverages" aria-labelledby="landing-beverages-heading">
                <div className="flex items-baseline justify-between gap-4 mb-4">
                  <button
                    type="button"
                    data-testid="landing-filter-drinks"
                    aria-pressed={activeCategory === 'drinks'}
                    onClick={() =>
                      onOpenCategory ? onOpenCategory('drinks') : handleSelectCategory('drinks')
                    }
                    className="group inline-flex items-center gap-1.5 text-left cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
                  >
                    <h3
                      id="landing-beverages-heading"
                      className="font-manrope text-[15px] font-bold uppercase tracking-[0.06em] text-white/90 group-hover:text-[#e8be84] transition-colors"
                    >
                      Beverages · Chilled Craft &amp; Campa
                    </h3>
                    <ArrowUpRight
                      className="w-4 h-4 text-[#e8be84]/80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </button>
                  <span className="text-[12.5px] text-white/50 tabular-nums">
                    {beverageIds.length} drinks
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {beverageIds.map((id) => {
                    const item = FLAVORS[id];
                    const qty = cart[id] ?? 0;
                    const added = Boolean(justAdded[id]);

                    return (
                      <article
                        key={id}
                        className="flex flex-col justify-between rounded-2xl bg-[#121620] border border-white/[0.08] p-4 transition-colors hover:border-[#d0a473]/35 motion-reduce:transition-none"
                      >
                        <button
                          type="button"
                          data-testid={`landing-item-${id}`}
                          onClick={() => onSelectItem(id)}
                          aria-label={`Open ${item.name} in 3D view`}
                          className="group flex flex-col items-start text-left w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
                        >
                          <div className="w-full h-32 flex items-center justify-center rounded-xl bg-[#0c0f16] border border-white/[0.06] mb-3.5 overflow-hidden">
                            <img
                              src={thumbnails[id]}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="h-28 w-24 object-contain transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                            />
                          </div>

                          <div className="flex items-start justify-between gap-2 w-full">
                            <h4 className="font-manrope text-[16.5px] font-bold leading-tight text-white">
                              {item.name}
                            </h4>
                            <ArrowUpRight
                              className="w-4 h-4 text-[#e8be84] shrink-0 mt-0.5 opacity-65 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                              aria-hidden="true"
                            />
                          </div>

                          <p className="mt-1.5 text-[12.5px] leading-[1.45] text-white/62 line-clamp-2">
                            {item.tagline}
                          </p>

                          <div className="mt-2 text-[11.5px] text-white/48">
                            {item.volumeLabel}
                            {qty > 0 && (
                              <span className="ml-2 text-[#e8be84] font-semibold tabular-nums">
                                {qty} in bag
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="mt-3.5 pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2">
                          <span className="text-[17px] font-bold text-white tabular-nums">
                            {formatInr(item.price)}
                          </span>
                          <button
                            type="button"
                            data-testid={`landing-add-${id}`}
                            onClick={() => handleAdd(id)}
                            aria-label={`Add ${item.name} to cart`}
                            className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] text-[#14100a] text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
                          >
                            {added ? (
                              <>
                                <Check className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                                <span>Added</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                                <span>Add</span>
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
