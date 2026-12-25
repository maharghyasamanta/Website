import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, Plus } from 'lucide-react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';
import { filterFlavorIdsByCategory, formatInr } from '../three/sodaPhysics';

interface LandingViewProps {
  cart: Partial<Record<FlavorId, number>>;
  onSelectItem: (id: FlavorId) => void;
  onAddToCart: (id: FlavorId) => void;
}

export default function LandingView({
  cart,
  onSelectItem,
  onAddToCart,
}: LandingViewProps) {
  const [justAdded, setJustAdded] = useState<Partial<Record<FlavorId, boolean>>>({});
  const timersRef = useRef<Partial<Record<FlavorId, number>>>({});

  const thumbnails = useMemo<Record<FlavorId, string>>(
    () => ({
      classic: createCardCanThumbnailDataUrl('classic'),
      blue: createCardCanThumbnailDataUrl('blue'),
      campa: createCardCanThumbnailDataUrl('campa'),
      coffee: createCardCanThumbnailDataUrl('coffee'),
      biriyani: createCardCanThumbnailDataUrl('biriyani'),
      bengali: createCardCanThumbnailDataUrl('bengali'),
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

  return (
    <div
      data-testid="landing-view"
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
            Beverages &amp; Food
          </h1>
          <p className="mt-3 text-[14.5px] sm:text-[15.5px] leading-[1.55] text-white/80 max-w-[540px]">
            Select any drink or signature biryani to explore it in our interactive 3D showcase, or add it directly to your bag.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-stretch">
          {/* BEVERAGES Panel */}
          <section
            aria-labelledby="landing-beverages-heading"
            data-testid="landing-beverages"
            className="flex flex-col rounded-3xl bg-[#071110]/88 border border-[#cf9e61]/22 p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
          >
            <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-3.5 mb-5">
              <div>
                <span className="font-archivo text-[11px] font-bold tracking-[0.2em] uppercase text-[#e8be84]">
                  01
                </span>
                <h2
                  id="landing-beverages-heading"
                  className="font-archivo text-2xl sm:text-[26px] font-black uppercase tracking-[0.02em] text-white leading-none mt-1"
                >
                  Beverages
                </h2>
              </div>
              <span className="text-xs sm:text-[13px] font-medium text-white/65 tabular-nums whitespace-nowrap shrink-0">
                {beverageIds.length} items
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 flex-1">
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
                      <div className="w-full h-24 sm:h-26 flex items-center justify-center rounded-xl bg-black/25 mb-3 overflow-hidden">
                        <img
                          src={thumbnails[id]}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-22 w-20 object-contain transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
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

          {/* FOOD Panel */}
          <section
            aria-labelledby="landing-food-heading"
            data-testid="landing-food"
            className="flex flex-col rounded-3xl bg-[#140c07]/88 border border-[#cf9e61]/22 p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
          >
            <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-3.5 mb-5">
              <div>
                <span className="font-archivo text-[11px] font-bold tracking-[0.2em] uppercase text-[#e8be84]">
                  02
                </span>
                <h2
                  id="landing-food-heading"
                  className="font-archivo text-2xl sm:text-[26px] font-black uppercase tracking-[0.02em] text-white leading-none mt-1"
                >
                  Food
                </h2>
              </div>
              <span className="text-xs sm:text-[13px] font-medium text-white/65 tabular-nums whitespace-nowrap shrink-0">
                {foodIds.length} items
              </span>
            </div>

            <div className="flex flex-col gap-3.5 flex-1 justify-between">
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
                      className="group flex flex-col sm:flex-row sm:items-center gap-5 text-left w-full flex-1 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c]"
                    >
                      <div className="w-full sm:w-44 h-36 sm:h-32 shrink-0 flex items-center justify-center rounded-xl bg-black/25 overflow-hidden">
                        <img
                          src={thumbnails[id]}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-28 w-36 object-contain transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                      </div>

                      <div className="flex flex-col flex-1 min-w-0">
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
        </div>
      </main>
    </div>
  );
}
