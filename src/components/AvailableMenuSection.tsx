import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, LayoutGrid, MapPin, Plus, ScrollText } from 'lucide-react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';
import { filterFlavorIdsByCategory, formatInr } from '../three/sodaPhysics';
import { getEffectivePrice } from '../dining/orders';
import { getCatalogForItem } from '../skins/catalog';
import chickenBiriyaniPhoto from '../assets/images/chicken_biriyani_card_1798223839649.jpg';
import bengaliBiryaniPhoto from '../assets/images/bengali_biryani_card_1798223838676.jpg';
import VegMark from './VegMark';
import SpiritCustomizer from './SpiritCustomizer';
import {
  DEFAULT_ICE_CUBES,
  DEFAULT_SPIRIT_ID,
  hasLegalAgeConfirmed,
  type OrderItemOptions,
  type SpiritId,
} from '../data/spiritConfig';
import type { HomeThemeMode } from './themeDotMath';

type MenuCategory = 'all' | 'drinks' | 'biryani' | 'momos' | 'spirits';

export interface AvailableMenuSectionProps {
  cart: Partial<Record<FlavorId, number>>;
  priceOverrides?: Partial<Record<FlavorId, number>>;
  theme?: HomeThemeMode;
  spiritChoice?: SpiritId;
  iceCubes?: number;
  onChangeSpirit?: (spirit: SpiritId) => void;
  onChangeIce?: (iceCubes: number) => void;
  onSelectItem: (id: FlavorId) => void;
  onOpenCategory?: (category: 'drinks' | 'biryani' | 'momos' | 'spirits') => void;
  onOpenStory?: () => void;
  onAddToCart: (id: FlavorId, options?: OrderItemOptions) => void;
  onChooseTable?: () => void;
  idPrefix?: string;
  onCategoryChange?: (category: MenuCategory) => void;
}

export default function AvailableMenuSection({
  cart,
  priceOverrides,
  theme = 'dark',
  spiritChoice: propSpiritChoice,
  iceCubes: propIceCubes,
  onChangeSpirit: propOnChangeSpirit,
  onChangeIce: propOnChangeIce,
  onSelectItem,
  onOpenCategory,
  onOpenStory,
  onAddToCart,
  onChooseTable,
  idPrefix = 'landing',
  onCategoryChange,
}: AvailableMenuSectionProps) {
  const [activeCategory, setActiveCategory] = useState<MenuCategory>('all');
  const [localSpirit, setLocalSpirit] = useState<SpiritId>(DEFAULT_SPIRIT_ID);
  const [localIce, setLocalIce] = useState<number>(DEFAULT_ICE_CUBES);
  const [justAdded, setJustAdded] = useState<Partial<Record<FlavorId, boolean>>>({});
  const timersRef = useRef<Partial<Record<FlavorId, number>>>({});

  const activeSpirit = propSpiritChoice ?? localSpirit;
  const activeIce = propIceCubes ?? localIce;
  const handleSpiritChange = propOnChangeSpirit ?? setLocalSpirit;
  const handleIceChange = propOnChangeIce ?? setLocalIce;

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

  const beverageIds = useMemo(
    () => filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, 'drinks'),
    []
  );

  const foodIds = useMemo(
    () => filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, 'biryani'),
    []
  );

  const momoIds = useMemo(
    () => filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, 'momos'),
    []
  );

  const spiritIds = useMemo(
    () => filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, 'spirits'),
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

  const handleSelectCategory = (next: MenuCategory) => {
    setActiveCategory((prev) => {
      const resolved = prev === next && next !== 'all' ? 'all' : next;
      onCategoryChange?.(resolved);
      return resolved;
    });
  };

  const handleAdd = (id: FlavorId) => {
    const opts: OrderItemOptions | undefined =
      id === 'spirit' ? { spirit: activeSpirit, iceCubes: activeIce } : undefined;
    onAddToCart(id, opts);
    if (id === 'spirit' && !hasLegalAgeConfirmed()) {
      return;
    }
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
  const showMomos = activeCategory === 'all' || activeCategory === 'momos';
  const showSpirits = activeCategory === 'all' || activeCategory === 'spirits';
  const totalCount = beverageIds.length + foodIds.length + momoIds.length + spiritIds.length;
  const headingId = `${idPrefix}-available-menu-heading`;
  const foodHeadingId = `${idPrefix}-food-heading`;
  const momosHeadingId = `${idPrefix}-momos-heading`;
  const beveragesHeadingId = `${idPrefix}-beverages-heading`;
  const spiritsHeadingId = `${idPrefix}-spirits-heading`;
  const isLight = theme === 'light';

  return (
    <section
      aria-labelledby={headingId}
      data-testid={`${idPrefix}-available-menu`}
      className="max-w-[1160px] mx-auto"
    >
      <div
        className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b mb-7 transition-colors duration-300 ${
          isLight ? 'border-[#181614]/[0.10]' : 'border-white/[0.08]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">
          <h2
            id={headingId}
            className={`font-manrope text-[20px] sm:text-[22px] font-bold tracking-[-0.015em] ${
              isLight ? 'text-[#181614]' : 'text-white'
            }`}
          >
            Available Menu
          </h2>

          <div role="tablist" aria-label="Filter menu" className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${totalCount})` },
                { id: 'drinks', label: `Beverages (${beverageIds.length})` },
                { id: 'biryani', label: `Food (${foodIds.length})` },
                { id: 'momos', label: `Momos (${momoIds.length})` },
                { id: 'spirits', label: `Spirits (${spiritIds.length})` },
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
                      ? isLight
                        ? 'bg-[#d0a473]/22 text-[#7e4f19] border border-[#b98240]/45'
                        : 'bg-[#d0a473]/18 text-[#e8be84] border border-[#d0a473]/40'
                      : isLight
                      ? 'bg-transparent text-[#575046] hover:text-[#181614] border border-transparent hover:border-[#181614]/10'
                      : 'bg-transparent text-white/60 hover:text-white border border-transparent hover:border-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className={`flex flex-wrap items-center gap-3 text-[13px] ${isLight ? 'text-[#575046]' : 'text-white/55'}`}>
          {onChooseTable && (
            <button
              type="button"
              data-testid="menu-pick-table-btn"
              onClick={onChooseTable}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-3 py-1 text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
                isLight
                  ? 'bg-[#d0a473]/22 hover:bg-[#d0a473]/34 border-[#b98240]/45 text-[#7e4f19]'
                  : 'bg-[#d0a473]/16 hover:bg-[#d0a473]/26 border-[#d0a473]/40 text-[#e8be84]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pick a table</span>
            </button>
          )}
          {onOpenStory && (
            <div
              role="group"
              aria-label="Menu layout"
              data-testid="layout-picker"
              className={`inline-flex items-center rounded-lg border p-0.5 transition-colors duration-300 ${
                isLight ? 'bg-[#ebe7e0] border-[#181614]/[0.09]' : 'bg-[#121620] border-white/[0.1]'
              }`}
            >
              <button
                type="button"
                aria-pressed="true"
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap cursor-default ${
                  isLight ? 'bg-white text-[#181614] shadow-sm' : 'bg-[#202634] text-white'
                }`}
              >
                <LayoutGrid className={`w-3.5 h-3.5 ${isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'}`} aria-hidden="true" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                data-testid="layout-picker-story"
                aria-pressed="false"
                onClick={onOpenStory}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
                  isLight
                    ? 'text-[#4e4840] hover:text-[#181614] hover:bg-white/60'
                    : 'text-white/75 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <ScrollText className={`w-3.5 h-3.5 ${isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'}`} aria-hidden="true" />
                <span>Scroll story</span>
              </button>
            </div>
          )}
          {activeCategory !== 'all' && (
            <button
              type="button"
              data-testid={`${idPrefix}-back-all`}
              onClick={() => handleSelectCategory('all')}
              className={`hover:underline font-medium cursor-pointer ${
                isLight ? 'text-[#8c5a20]' : 'text-[#e8be84]'
              }`}
            >
              Show all
            </button>
          )}
          {activeCategory !== 'all' && (
            <button
              type="button"
              data-testid={`${idPrefix}-switch-other`}
              onClick={() =>
                handleSelectCategory(activeCategory === 'drinks' ? 'biryani' : 'drinks')
              }
              className={`font-medium cursor-pointer ${
                isLight ? 'text-[#4e4840] hover:text-[#181614]' : 'text-white/75 hover:text-white'
              }`}
            >
              {activeCategory === 'drinks'
                ? `Food (${foodIds.length})`
                : `Beverages (${beverageIds.length})`}
            </button>
          )}
        </div>
      </div>

      <div className="space-y-10">
        {/* MOMOS Showcase */}
        {showMomos && momoIds.length > 0 && (
          <div data-testid={`${idPrefix}-momos`} aria-labelledby={momosHeadingId}>
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <button
                type="button"
                data-testid={`${idPrefix}-filter-momos`}
                aria-pressed={activeCategory === 'momos'}
                onClick={() =>
                  onOpenCategory ? onOpenCategory('momos') : handleSelectCategory('momos')
                }
                className="group inline-flex items-center gap-1.5 text-left cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
              >
                <h3
                  id={momosHeadingId}
                  className={`font-manrope text-[15px] font-bold uppercase tracking-[0.06em] transition-colors ${
                    isLight ? 'text-[#2b2620] group-hover:text-[#9e6728]' : 'text-white/90 group-hover:text-[#e8be84]'
                  }`}
                >
                  Momos · Pan Fried
                </h3>
                <ArrowUpRight
                  className={`w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${
                    isLight ? 'text-[#9e6728]/80' : 'text-[#e8be84]/80'
                  }`}
                  aria-hidden="true"
                />
              </button>
              <span className={`text-[12.5px] tabular-nums ${isLight ? 'text-[#6e675d]' : 'text-white/50'}`}>
                {momoIds.length} {momoIds.length === 1 ? 'dish' : 'dishes'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {momoIds.map((id) => {
                const item = FLAVORS[id];
                const qty = cart[id] ?? 0;
                const added = Boolean(justAdded[id]);

                return (
                  <article
                    key={id}
                    className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors duration-300 motion-reduce:transition-none ${
                      isLight
                        ? 'bg-white border-[#181614]/[0.09] hover:border-[#b98240]/45 shadow-[0_12px_30px_rgba(24,18,12,0.06)]'
                        : 'bg-[#121620] border-white/[0.08] hover:border-[#d0a473]/35'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`${idPrefix}-item-${id}`}
                      onClick={() => onSelectItem(id)}
                      aria-label={`Open ${item.name} in 3D scroll story`}
                      className="group flex flex-col sm:flex-row sm:items-center gap-4 text-left w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
                    >
                      <div
                        className={`relative w-full sm:w-44 h-40 sm:h-32 rounded-xl border overflow-hidden shrink-0 flex items-center justify-center p-2 ${
                          isLight ? 'bg-[#f4f1ec] border-[#181614]/[0.08]' : 'bg-[#0e1118] border-white/[0.08]'
                        }`}
                      >
                        <img
                          src={thumbnails[id]}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4
                            className={`font-manrope text-[19px] font-bold leading-tight ${
                              isLight ? 'text-[#181614]' : 'text-white'
                            }`}
                          >
                            {item.name}
                          </h4>
                          <ArrowUpRight
                            className={`w-4 h-4 shrink-0 mt-0.5 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${
                              isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'
                            }`}
                            aria-hidden="true"
                          />
                        </div>
                        <p className={`mt-1.5 text-[13.5px] leading-[1.5] ${isLight ? 'text-[#4e4840]' : 'text-white/68'}`}>
                          {item.tagline}
                        </p>
                        <div className={`mt-2.5 text-[12px] ${isLight ? 'text-[#6e675d]' : 'text-white/48'}`}>
                          {item.volumeLabel} ·{' '}
                          {getCatalogForItem(id).length > 0
                            ? `${getCatalogForItem(id).length} Skins`
                            : item.shortNote}
                          {qty > 0 && (
                            <span className={`ml-2 font-semibold tabular-nums ${isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'}`}>
                              {qty} in bag
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div
                      className={`mt-4 pt-3.5 border-t flex items-center justify-between gap-3 ${
                        isLight ? 'border-[#181614]/[0.08]' : 'border-white/[0.07]'
                      }`}
                    >
                      <span className={`text-[19px] font-bold tabular-nums ${isLight ? 'text-[#181614]' : 'text-white'}`}>
                        {formatInr(getEffectivePrice(id, priceOverrides))}
                      </span>
                      <button
                        type="button"
                        data-testid={`${idPrefix}-add-${id}`}
                        onClick={() => handleAdd(id)}
                        aria-label={`Add ${item.name} to cart`}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] text-[#14100a] text-[12.5px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181614] motion-reduce:transition-none"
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

        {/* FOOD Showcase */}
        {showFood && (
          <div data-testid={`${idPrefix}-food`} aria-labelledby={foodHeadingId}>
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <button
                type="button"
                data-testid={`${idPrefix}-filter-biryani`}
                aria-pressed={activeCategory === 'biryani'}
                onClick={() =>
                  onOpenCategory ? onOpenCategory('biryani') : handleSelectCategory('biryani')
                }
                className="group inline-flex items-center gap-1.5 text-left cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
              >
                <h3
                  id={foodHeadingId}
                  className={`font-manrope text-[15px] font-bold uppercase tracking-[0.06em] transition-colors ${
                    isLight ? 'text-[#2b2620] group-hover:text-[#9e6728]' : 'text-white/90 group-hover:text-[#e8be84]'
                  }`}
                >
                  Food
                </h3>
                <ArrowUpRight
                  className={`w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${
                    isLight ? 'text-[#9e6728]/80' : 'text-[#e8be84]/80'
                  }`}
                  aria-hidden="true"
                />
              </button>
              <span className={`text-[12.5px] tabular-nums ${isLight ? 'text-[#6e675d]' : 'text-white/50'}`}>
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
                    className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors duration-300 motion-reduce:transition-none ${
                      isLight
                        ? 'bg-white border-[#181614]/[0.09] hover:border-[#b98240]/45 shadow-[0_12px_30px_rgba(24,18,12,0.06)]'
                        : 'bg-[#121620] border-white/[0.08] hover:border-[#d0a473]/35'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`${idPrefix}-item-${id}`}
                      onClick={() => onSelectItem(id)}
                      aria-label={`Open ${item.name} in 3D scroll story`}
                      className="group flex flex-col sm:flex-row sm:items-center gap-4 text-left w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
                    >
                      <div
                        className={`relative w-full sm:w-44 h-40 sm:h-32 rounded-xl border overflow-hidden shrink-0 ${
                          isLight ? 'bg-[#f4f1ec] border-[#181614]/[0.08]' : 'bg-[#0e1118] border-white/[0.08]'
                        }`}
                      >
                        <img
                          src={thumbnails[id]}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                        {item.isVeg && (
                          <span className="absolute bottom-2 right-2">
                            <VegMark size="sm" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4
                            className={`font-manrope text-[19px] font-bold leading-tight ${
                              isLight ? 'text-[#181614]' : 'text-white'
                            }`}
                          >
                            {item.name}
                          </h4>
                          <ArrowUpRight
                            className={`w-4 h-4 shrink-0 mt-0.5 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${
                              isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'
                            }`}
                            aria-hidden="true"
                          />
                        </div>
                        <p className={`mt-1.5 text-[13.5px] leading-[1.5] ${isLight ? 'text-[#4e4840]' : 'text-white/68'}`}>
                          {item.tagline}
                        </p>
                        <div className={`mt-2.5 text-[12px] ${isLight ? 'text-[#6e675d]' : 'text-white/48'}`}>
                          {item.volumeLabel} · Scroll story
                          {qty > 0 && (
                            <span className={`ml-2 font-semibold tabular-nums ${isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'}`}>
                              {qty} in bag
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div
                      className={`mt-4 pt-3.5 border-t flex items-center justify-between gap-3 ${
                        isLight ? 'border-[#181614]/[0.08]' : 'border-white/[0.07]'
                      }`}
                    >
                      <span className={`text-[19px] font-bold tabular-nums ${isLight ? 'text-[#181614]' : 'text-white'}`}>
                        {formatInr(getEffectivePrice(id, priceOverrides))}
                      </span>
                      <button
                        type="button"
                        data-testid={`${idPrefix}-add-${id}`}
                        onClick={() => handleAdd(id)}
                        aria-label={`Add ${item.name} to cart`}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] text-[#14100a] text-[12.5px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181614] motion-reduce:transition-none"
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
          <div data-testid={`${idPrefix}-beverages`} aria-labelledby={beveragesHeadingId}>
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <button
                type="button"
                data-testid={`${idPrefix}-filter-drinks`}
                aria-pressed={activeCategory === 'drinks'}
                onClick={() =>
                  onOpenCategory ? onOpenCategory('drinks') : handleSelectCategory('drinks')
                }
                className="group inline-flex items-center gap-1.5 text-left cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
              >
                <h3
                  id={beveragesHeadingId}
                  className={`font-manrope text-[15px] font-bold uppercase tracking-[0.06em] transition-colors ${
                    isLight ? 'text-[#2b2620] group-hover:text-[#9e6728]' : 'text-white/90 group-hover:text-[#e8be84]'
                  }`}
                >
                  Beverages · Chilled Craft &amp; Campa
                </h3>
                <ArrowUpRight
                  className={`w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${
                    isLight ? 'text-[#9e6728]/80' : 'text-[#e8be84]/80'
                  }`}
                  aria-hidden="true"
                />
              </button>
              <span className={`text-[12.5px] tabular-nums ${isLight ? 'text-[#6e675d]' : 'text-white/50'}`}>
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
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors duration-300 motion-reduce:transition-none ${
                      isLight
                        ? 'bg-white border-[#181614]/[0.09] hover:border-[#b98240]/45 shadow-[0_12px_30px_rgba(24,18,12,0.06)]'
                        : 'bg-[#121620] border-white/[0.08] hover:border-[#d0a473]/35'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`${idPrefix}-item-${id}`}
                      onClick={() => onSelectItem(id)}
                      aria-label={`Open ${item.name} in 3D scroll story`}
                      className="group flex flex-col items-start text-left w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
                    >
                      <div
                        className={`w-full h-32 flex items-center justify-center rounded-xl border mb-3.5 overflow-hidden ${
                          isLight ? 'bg-[#f4f1ec] border-[#181614]/[0.07]' : 'bg-[#0c0f16] border-white/[0.06]'
                        }`}
                      >
                        <img
                          src={thumbnails[id]}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-28 w-24 object-contain transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                      </div>

                      <div className="flex items-start justify-between gap-2 w-full">
                        <h4
                          className={`font-manrope text-[16.5px] font-bold leading-tight ${
                            isLight ? 'text-[#181614]' : 'text-white'
                          }`}
                        >
                          {item.name}
                        </h4>
                        <ArrowUpRight
                          className={`w-4 h-4 shrink-0 mt-0.5 opacity-65 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${
                            isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'
                          }`}
                          aria-hidden="true"
                        />
                      </div>

                      <p className={`mt-1.5 text-[12.5px] leading-[1.45] line-clamp-2 ${isLight ? 'text-[#554e45]' : 'text-white/62'}`}>
                        {item.tagline}
                      </p>

                      <div className={`mt-2 text-[11.5px] ${isLight ? 'text-[#6e675d]' : 'text-white/48'}`}>
                        {item.volumeLabel}
                        {qty > 0 && (
                          <span className={`ml-2 font-semibold tabular-nums ${isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'}`}>
                            {qty} in bag
                          </span>
                        )}
                      </div>
                    </button>

                    <div
                      className={`mt-3.5 pt-3 border-t flex items-center justify-between gap-2 ${
                        isLight ? 'border-[#181614]/[0.08]' : 'border-white/[0.07]'
                      }`}
                    >
                      <span className={`text-[17px] font-bold tabular-nums ${isLight ? 'text-[#181614]' : 'text-white'}`}>
                        {formatInr(getEffectivePrice(id, priceOverrides))}
                      </span>
                      <button
                        type="button"
                        data-testid={`${idPrefix}-add-${id}`}
                        onClick={() => handleAdd(id)}
                        aria-label={`Add ${item.name} to cart`}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] text-[#14100a] text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181614] motion-reduce:transition-none"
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

        {/* SPIRITS Showcase */}
        {showSpirits && spiritIds.length > 0 && (
          <div data-testid={`${idPrefix}-spirits`} aria-labelledby={spiritsHeadingId}>
            <div className="flex items-baseline justify-between gap-4 mb-4">
              <button
                type="button"
                data-testid={`${idPrefix}-filter-spirits`}
                aria-pressed={activeCategory === 'spirits'}
                onClick={() =>
                  onOpenCategory ? onOpenCategory('spirits') : handleSelectCategory('spirits')
                }
                className="group inline-flex items-center gap-1.5 text-left cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
              >
                <h3
                  id={spiritsHeadingId}
                  className={`font-manrope text-[15px] font-bold uppercase tracking-[0.06em] transition-colors ${
                    isLight ? 'text-[#2b2620] group-hover:text-[#9e6728]' : 'text-white/90 group-hover:text-[#e8be84]'
                  }`}
                >
                  Spirits · Bar Pour
                </h3>
                <ArrowUpRight
                  className={`w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${
                    isLight ? 'text-[#9e6728]/80' : 'text-[#e8be84]/80'
                  }`}
                  aria-hidden="true"
                />
              </button>
              <span className={`text-[12.5px] tabular-nums ${isLight ? 'text-[#6e675d]' : 'text-white/50'}`}>
                {spiritIds.length} {spiritIds.length === 1 ? 'pour' : 'pours'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {spiritIds.map((id) => {
                const item = FLAVORS[id];
                const qty = cart[id] ?? 0;
                const added = Boolean(justAdded[id]);

                return (
                  <article
                    key={id}
                    className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors duration-300 motion-reduce:transition-none ${
                      isLight
                        ? 'bg-white border-[#181614]/[0.09] hover:border-[#b98240]/45 shadow-[0_12px_30px_rgba(24,18,12,0.06)]'
                        : 'bg-[#121620] border-white/[0.08] hover:border-[#d0a473]/35'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`${idPrefix}-item-${id}`}
                      onClick={() => onSelectItem(id)}
                      aria-label={`Open ${item.name} in 3D`}
                      className="group flex flex-col sm:flex-row sm:items-center gap-4 text-left w-full cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d0a473]"
                    >
                      <div
                        className={`relative w-full sm:w-44 h-40 sm:h-32 rounded-xl border overflow-hidden shrink-0 flex items-center justify-center p-2 ${
                          isLight ? 'bg-[#f4f1ec] border-[#181614]/[0.08]' : 'bg-[#0e1118] border-white/[0.08]'
                        }`}
                      >
                        <img
                          src={thumbnails[id]}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4
                            className={`font-manrope text-[19px] font-bold leading-tight ${
                              isLight ? 'text-[#181614]' : 'text-white'
                            }`}
                          >
                            {item.name}
                          </h4>
                          <ArrowUpRight
                            className={`w-4 h-4 shrink-0 mt-0.5 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${
                              isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'
                            }`}
                            aria-hidden="true"
                          />
                        </div>
                        <p className={`mt-1.5 text-[13.5px] leading-[1.5] ${isLight ? 'text-[#4e4840]' : 'text-white/68'}`}>
                          {item.tagline}
                        </p>
                        <div className={`mt-2.5 text-[12px] ${isLight ? 'text-[#6e675d]' : 'text-white/48'}`}>
                          {item.volumeLabel} · {item.shortNote}
                          {qty > 0 && (
                            <span className={`ml-2 font-semibold tabular-nums ${isLight ? 'text-[#9e6728]' : 'text-[#e8be84]'}`}>
                              {qty} in bag
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="mt-4">
                      <SpiritCustomizer
                        spirit={activeSpirit}
                        iceCubes={activeIce}
                        onChangeSpirit={handleSpiritChange}
                        onChangeIce={handleIceChange}
                        variant="card"
                        theme={theme}
                      />
                    </div>

                    <div
                      className={`mt-4 pt-3.5 border-t flex items-center justify-between gap-3 ${
                        isLight ? 'border-[#181614]/[0.08]' : 'border-white/[0.07]'
                      }`}
                    >
                      <span className={`text-[19px] font-bold tabular-nums ${isLight ? 'text-[#181614]' : 'text-white'}`}>
                        {formatInr(getEffectivePrice(id, priceOverrides))}
                      </span>
                      <button
                        type="button"
                        data-testid={`${idPrefix}-add-${id}`}
                        onClick={() => handleAdd(id)}
                        aria-label={`Add ${item.name} to cart`}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] text-[#14100a] text-[12.5px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181614] motion-reduce:transition-none"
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
      </div>
    </section>
  );
}
