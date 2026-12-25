import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Check, Plus, UtensilsCrossed } from 'lucide-react';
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
  onOpenDining?: (role?: 'picker' | 'customer' | 'restaurant') => void;
  onAddToCart: (id: FlavorId) => void;
}

export default function LandingView({
  cart,
  onSelectItem,
  onOpenCategory,
  onOpenDining,
  onAddToCart,
}: LandingViewProps) {
  const [activeCategory, setActiveCategory] = useState<LandingCategory>('all');
  const [justAdded, setJustAdded] = useState<Partial<Record<FlavorId, boolean>>>({});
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
    scrollContainerRef.current?.scrollTo({ top: 0 });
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

  return (
    <div
      ref={scrollContainerRef}
      data-testid="landing-view"
      data-category={activeCategory}
      className="fixed inset-0 z-30 overflow-y-auto bg-[radial-gradient(circle_at_50%_18%,#142322_0%,#090e0e_52%,#050708_100%)] text-white"
    >
      <main className="mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12 pt-22 sm:pt-24 pb-12">
        <header className="max-w-[680px] mb-7 sm:mb-8">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-2.5">
            <span aria-hidden="true" className="w-5 sm:w-6 h-px bg-[#cf9e61]/70 shrink-0" />
            <span className="nocturne-kicker text-[10.5px] sm:text-[12px] leading-none whitespace-nowrap">
              Curated Menu · Drinks &amp; Dum
            </span>
          </div>
          <h1 className="font-archivo text-[clamp(2.2rem,4.6vw,3.6rem)] font-black uppercase tracking-[-0.01em] leading-[0.94] text-white [text-wrap:balance]">
            {activeCategory === 'drinks'
              ? 'Beverages'
              : activeCategory === 'biryani'
              ? 'Food'
              : 'Beverages & Food'}
          </h1>
          <p className="mt-3 text-[14.5px] sm:text-[15.5px] leading-[1.55] text-white/80 max-w-[540px]">
            {activeCategory === 'drinks'
              ? 'Showing all chilled craft beverages. Click any drink to inspect it in 3D or add it to your bag.'
              : activeCategory === 'biryani'
              ? 'Showing all signature dum biryanis. Click any dish to inspect it in 3D or add it to your bag.'
              : 'Select Beverages or Food to browse a single category, or click any item to explore it in 3D.'}
          </p>

          {activeCategory !== 'all' && (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="landing-back-all"
                onClick={() => handleSelectCategory('all')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 hover:border-[#cf9e61]/60 text-[12.5px] font-semibold text-white whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c] motion-reduce:transition-none"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
                <span>All categories</span>
              </button>

              <button
                type="button"
                data-testid="landing-switch-other"
                onClick={() =>
                  handleSelectCategory(activeCategory === 'drinks' ? 'biryani' : 'drinks')
                }
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-transparent hover:bg-white/8 border border-white/15 hover:border-[#cf9e61]/55 text-[12.5px] font-semibold text-white/85 hover:text-white whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c] motion-reduce:transition-none"
              >
                <span>
                  {activeCategory === 'drinks' ? `Food (${foodIds.length})` : `Beverages (${beverageIds.length})`}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
              </button>
            </div>
          )}
        </header>

        <div
          className={`grid gap-6 lg:gap-8 items-stretch ${
            activeCategory === 'all' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {/* BEVERAGES Panel */}
          {showBeverages && (
            <section
              aria-labelledby="landing-beverages-heading"
              data-testid="landing-beverages"
              className="flex flex-col rounded-3xl bg-[#071110]/88 border border-[#cf9e61]/22 p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
            >
              <div className="border-b border-white/10 pb-3.5 mb-5">
                <button
                  type="button"
                  data-testid="landing-filter-drinks"
                  aria-pressed={activeCategory === 'drinks'}
                  aria-label={
                    onOpenCategory
                      ? `Open Beverages animated 3D showcase (${beverageIds.length} items)`
                      : activeCategory === 'drinks'
                      ? 'Showing only Beverages. Click to show all categories'
                      : `Show only Beverages (${beverageIds.length} items)`
                  }
                  onClick={() =>
                    onOpenCategory ? onOpenCategory('drinks') : handleSelectCategory('drinks')
                  }
                  className="group flex items-baseline justify-between gap-4 w-full text-left rounded-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c]"
                >
                  <div>
                    <span className="font-archivo text-[11px] font-bold tracking-[0.2em] uppercase text-[#e8be84]">
                      01
                    </span>
                    <h2
                      id="landing-beverages-heading"
                      className="flex items-center gap-2 font-archivo text-2xl sm:text-[26px] font-black uppercase tracking-[0.02em] text-white group-hover:text-[#e8be84] leading-none mt-1 transition-colors duration-200 motion-reduce:transition-none"
                    >
                      <span>Beverages</span>
                      {activeCategory === 'all' && (
                        <ArrowUpRight
                          className="w-4 h-4 text-[#e8be84]/75 group-hover:text-[#e8be84] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
                          aria-hidden="true"
                        />
                      )}
                    </h2>
                  </div>
                  <span className="text-xs sm:text-[13px] font-medium text-white/65 group-hover:text-white/90 tabular-nums whitespace-nowrap shrink-0 transition-colors duration-200 motion-reduce:transition-none">
                    {beverageIds.length} items
                  </span>
                </button>
              </div>

              <div
                className={`grid gap-3.5 flex-1 ${
                  activeCategory === 'drinks'
                    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                    : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {beverageIds.map((id) => {
                  const item = FLAVORS[id];
                  const qty = cart[id] ?? 0;
                  const added = Boolean(justAdded[id]);

                  return (
                    <article
                      key={id}
                      className="flex flex-col justify-between rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 transition-colors duration-200 hover:bg-white/[0.07] hover:border-[#cf9e61]/45 motion-reduce:transition-none"
                    >
                      <button
                        type="button"
                        data-testid={`landing-item-${id}`}
                        onClick={() => onSelectItem(id)}
                        aria-label={`Open ${item.name} in 3D view`}
                        className="group flex flex-col items-start text-left w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c]"
                      >
                        <div
                          className={`w-full flex items-center justify-center rounded-xl bg-black/25 mb-3 overflow-hidden ${
                            activeCategory === 'drinks' ? 'h-36 sm:h-40' : 'h-24 sm:h-26'
                          }`}
                        >
                          <img
                            src={thumbnails[id]}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className={`object-contain transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
                              activeCategory === 'drinks' ? 'h-32 w-28' : 'h-22 w-20'
                            }`}
                          />
                        </div>

                        <div className="flex items-start justify-between gap-2 w-full">
                          <h3 className="font-editorial text-[20px] font-semibold leading-tight text-white">
                            {item.name}
                          </h3>
                          <ArrowUpRight
                            className="w-4 h-4 text-[#e8be84] shrink-0 mt-1 opacity-75 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
                            aria-hidden="true"
                          />
                        </div>

                        <p className="mt-1.5 text-[13px] leading-[1.45] text-white/72">
                          {item.tagline}
                        </p>

                        <div className="mt-2.5 text-[11.5px] font-medium text-white/55">
                          {item.volumeLabel}
                          {qty > 0 && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="text-[#e8be84] tabular-nums">{qty} in bag</span>
                            </>
                          )}
                        </div>
                      </button>

                      <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                        <span className="text-[18px] font-bold text-white tabular-nums">
                          {formatInr(item.price)}
                        </span>
                        <button
                          type="button"
                          data-testid={`landing-add-${id}`}
                          onClick={() => handleAdd(id)}
                          aria-label={`Add ${item.name} to cart`}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-[#cd9f6e] hover:bg-[#d8ad7d] text-[#16100a] text-[12px] font-bold tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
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
            </section>
          )}

          {/* FOOD Panel */}
          {showFood && (
            <section
              aria-labelledby="landing-food-heading"
              data-testid="landing-food"
              className="flex flex-col rounded-3xl bg-[#140c07]/88 border border-[#cf9e61]/22 p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
            >
              <div className="border-b border-white/10 pb-3.5 mb-5">
                <button
                  type="button"
                  data-testid="landing-filter-biryani"
                  aria-pressed={activeCategory === 'biryani'}
                  aria-label={
                    onOpenCategory
                      ? `Open Food animated 3D showcase (${foodIds.length} items)`
                      : activeCategory === 'biryani'
                      ? 'Showing only Food. Click to show all categories'
                      : `Show only Food (${foodIds.length} items)`
                  }
                  onClick={() =>
                    onOpenCategory ? onOpenCategory('biryani') : handleSelectCategory('biryani')
                  }
                  className="group flex items-baseline justify-between gap-4 w-full text-left rounded-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c]"
                >
                  <div>
                    <span className="font-archivo text-[11px] font-bold tracking-[0.2em] uppercase text-[#e8be84]">
                      02
                    </span>
                    <h2
                      id="landing-food-heading"
                      className="flex items-center gap-2 font-archivo text-2xl sm:text-[26px] font-black uppercase tracking-[0.02em] text-white group-hover:text-[#e8be84] leading-none mt-1 transition-colors duration-200 motion-reduce:transition-none"
                    >
                      <span>Food</span>
                      {activeCategory === 'all' && (
                        <ArrowUpRight
                          className="w-4 h-4 text-[#e8be84]/75 group-hover:text-[#e8be84] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
                          aria-hidden="true"
                        />
                      )}
                    </h2>
                  </div>
                  <span className="text-xs sm:text-[13px] font-medium text-white/65 group-hover:text-white/90 tabular-nums whitespace-nowrap shrink-0 transition-colors duration-200 motion-reduce:transition-none">
                    {foodIds.length} items
                  </span>
                </button>
              </div>

              <div
                className={`grid gap-4 flex-1 ${
                  activeCategory === 'biryani' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {foodIds.map((id) => {
                  const item = FLAVORS[id];
                  const qty = cart[id] ?? 0;
                  const added = Boolean(justAdded[id]);

                  return (
                    <article
                      key={id}
                      className="flex flex-col flex-1 justify-between rounded-2xl bg-white/[0.04] border border-white/10 p-4 sm:p-5 transition-colors duration-200 hover:bg-white/[0.07] hover:border-[#cf9e61]/45 motion-reduce:transition-none"
                    >
                      <button
                        type="button"
                        data-testid={`landing-item-${id}`}
                        onClick={() => onSelectItem(id)}
                        aria-label={`Open ${item.name} in 3D view`}
                        className={`group flex gap-5 text-left w-full flex-1 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c] ${
                          activeCategory === 'biryani'
                            ? 'flex-col items-start'
                            : 'flex-col sm:flex-row sm:items-center'
                        }`}
                      >
                        <div
                          className={`relative flex items-center justify-center rounded-xl bg-[#120e0b] border border-[#cf9e61]/18 overflow-hidden shrink-0 ${
                            activeCategory === 'biryani'
                              ? 'w-full h-56 sm:h-64'
                              : 'w-full sm:w-52 h-44 sm:h-38'
                          }`}
                        >
                          <img
                            src={thumbnails[id]}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-white/8 bg-[radial-gradient(circle_at_50%_45%,transparent_55%,rgba(10,7,5,0.42)_100%)]"
                          />
                        </div>

                        <div className="flex flex-col flex-1 min-w-0 w-full">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-editorial text-[24px] sm:text-[26px] font-semibold leading-tight text-white">
                              {item.name}
                            </h3>
                            <ArrowUpRight
                              className="w-4 h-4 text-[#e8be84] shrink-0 mt-1.5 opacity-75 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
                              aria-hidden="true"
                            />
                          </div>

                          <p className="mt-2 text-[14px] leading-[1.5] text-white/75">
                            {item.tagline}
                          </p>

                          <div className="mt-3 text-[12px] font-medium text-white/55">
                            {item.volumeLabel}
                            <span aria-hidden="true"> · </span>
                            <span>Open 3D view</span>
                            {qty > 0 && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span className="text-[#e8be84] tabular-nums">{qty} in bag</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-4">
                        <span className="text-[22px] font-bold text-white tabular-nums">
                          {formatInr(item.price)}
                        </span>
                        <button
                          type="button"
                          data-testid={`landing-add-${id}`}
                          onClick={() => handleAdd(id)}
                          aria-label={`Add ${item.name} to cart`}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-5 py-2.5 rounded-full bg-[#cd9f6e] hover:bg-[#d8ad7d] text-[#16100a] text-[12.5px] font-bold tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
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
            </section>
          )}
        </div>

        {/* Dine-in Ordering Call to Action */}
        {onOpenDining && (
          <section
            aria-labelledby="landing-dining-heading"
            data-testid="landing-dining-cta"
            className="mt-8 rounded-3xl bg-[#140c07]/90 border border-[#cf9e61]/30 p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
          >
            <div className="max-w-xl">
              <div className="flex items-center gap-2.5 mb-2">
                <span aria-hidden="true" className="w-5 h-px bg-[#cf9e61]/70 shrink-0" />
                <span className="nocturne-kicker text-[10.5px] leading-none">
                  03 · Live Table Service
                </span>
              </div>
              <h2
                id="landing-dining-heading"
                className="font-archivo text-2xl sm:text-3xl font-black uppercase tracking-[-0.01em] text-white"
              >
                Dine-in Ordering
              </h2>
              <p className="mt-2 font-editorial text-[17px] sm:text-[18px] text-[#f3cfa5]/90 leading-snug">
                Seated inside? Pick your table, order straight to the kitchen, and watch every dish move live.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                data-testid="landing-order-table-btn"
                onClick={() => onOpenDining('customer')}
                className="nocturne-btn-fill inline-flex min-h-[46px] items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
                <span>Order at Table</span>
              </button>
              <button
                type="button"
                data-testid="landing-staff-console-btn"
                onClick={() => onOpenDining('restaurant')}
                className="nocturne-btn-line inline-flex min-h-[46px] items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c]"
              >
                <span>Staff Console</span>
                <ArrowUpRight className="w-4 h-4 text-[#e8be84]" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
