import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import {
  FLAVORS,
  FLAVOR_ORDER,
  type FlavorCategory,
  type FlavorId,
} from '../data/flavors';
import {
  filterFlavorIdsByCategory,
  formatInr,
  getNextFlavorId,
} from '../three/sodaPhysics';

interface ItemShowcaseProps {
  flavor: FlavorId;
  isSwitching: boolean;
  thumbnails: Record<FlavorId, string>;
  onSelectFlavor: (flavor: FlavorId) => void;
}

const CATEGORY_TABS: Array<{ id: FlavorCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'drinks', label: 'Drinks' },
  { id: 'biryani', label: 'Biryani' },
];

const STAGE_SPOTLIGHTS: Record<FlavorId, string> = {
  classic:
    'radial-gradient(circle at 50% 42%, rgba(16, 185, 129, 0.34) 0%, rgba(4, 47, 34, 0.55) 72%, rgba(2, 24, 18, 0.8) 100%)',
  blue:
    'radial-gradient(circle at 50% 42%, rgba(56, 189, 248, 0.32) 0%, rgba(12, 36, 97, 0.55) 72%, rgba(4, 16, 40, 0.82) 100%)',
  campa:
    'radial-gradient(circle at 50% 42%, rgba(168, 85, 247, 0.36) 0%, rgba(59, 7, 100, 0.55) 72%, rgba(23, 4, 43, 0.82) 100%)',
  biriyani:
    'radial-gradient(circle at 50% 44%, rgba(245, 158, 11, 0.34) 0%, rgba(107, 40, 9, 0.56) 72%, rgba(28, 10, 3, 0.84) 100%)',
  bengali:
    'radial-gradient(circle at 50% 44%, rgba(250, 204, 21, 0.32) 0%, rgba(113, 63, 18, 0.54) 72%, rgba(28, 16, 4, 0.84) 100%)',
};

export default function ItemShowcase({
  flavor,
  isSwitching,
  thumbnails,
  onSelectFlavor,
}: ItemShowcaseProps) {
  const [category, setCategory] = useState<FlavorCategory>('all');

  const visibleIds = filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, category);
  const drinkIds = visibleIds.filter((id) => FLAVORS[id].category === 'drinks');
  const biryaniIds = visibleIds.filter((id) => FLAVORS[id].category === 'biryani');

  const currentIndex = FLAVOR_ORDER.indexOf(flavor);
  const current = FLAVORS[flavor];

  const handleStep = (direction: -1 | 1) => {
    if (isSwitching) return;
    const pool = visibleIds.length > 0 ? visibleIds : FLAVOR_ORDER;
    const nextId = pool.includes(flavor)
      ? getNextFlavorId(pool, flavor, direction)
      : pool[0];
    onSelectFlavor(nextId);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        if (isSwitching) return;
        const pool = visibleIds.length > 0 ? visibleIds : FLAVOR_ORDER;
        const nextId = pool.includes(flavor)
          ? getNextFlavorId(pool, flavor, -1)
          : pool[0];
        onSelectFlavor(nextId);
      } else if (e.key === 'ArrowRight') {
        if (isSwitching) return;
        const pool = visibleIds.length > 0 ? visibleIds : FLAVOR_ORDER;
        const nextId = pool.includes(flavor)
          ? getNextFlavorId(pool, flavor, 1)
          : pool[0];
        onSelectFlavor(nextId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flavor, isSwitching, category, onSelectFlavor, visibleIds]);

  const renderCard = (id: FlavorId, variant: 'drink' | 'biryani', expanded: boolean) => {
    const item = FLAVORS[id];
    const active = flavor === id;
    const stageHeightClass =
      variant === 'drink'
        ? expanded
          ? 'h-[116px] max-md:h-[92px]'
          : 'h-[88px] max-md:h-[78px]'
        : expanded
          ? 'h-[112px] max-md:h-[88px]'
          : 'h-[84px] max-md:h-[76px]';

    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectFlavor(id)}
        disabled={isSwitching}
        aria-pressed={active}
        data-flavor={id}
        className={`showcase-card ${active ? 'active' : ''} group relative flex flex-col rounded-[18px] p-2 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbcfe8]`}
      >
        {/* Framed studio pedestal stage — zero top clipping */}
        <div
          className={`relative flex w-full ${stageHeightClass} items-center justify-center overflow-hidden rounded-[12px] px-1.5 py-1.5`}
          style={{ background: STAGE_SPOTLIGHTS[id] }}
        >
          <img
            src={thumbnails[id]}
            alt=""
            aria-hidden="true"
            className={`showcase-thumb max-h-full max-w-full object-contain drop-shadow-[0_10px_16px_rgba(0,0,0,0.48)] ${
              id === 'blue' ? 'brightness-95' : ''
            }`}
          />
          {active && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#fbcfe8] text-[#011d17]"
            >
              <Check className="h-2.5 w-2.5 stroke-[3]" />
            </span>
          )}
        </div>

        {/* Clean aligned typography & tabular INR price */}
        <div className="mt-2 flex flex-col gap-0.5 px-0.5">
          <span className="truncate text-[12px] max-md:text-[11px] font-semibold tracking-tight text-white leading-snug">
            {item.name}
          </span>
          <div className="flex items-baseline justify-between gap-1.5">
            <span className="truncate text-[10.5px] text-white/60 leading-none">
              {variant === 'drink' ? item.volumeLabel.replace(' Bottle', '') : item.volumeLabel}
            </span>
            <span
              className={`shrink-0 text-[12px] font-bold tabular-nums leading-none ${
                active ? 'text-[#fbcfe8]' : 'text-white/90'
              }`}
            >
              {formatInr(item.price)}
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <section
      aria-label="Menu showcase"
      data-testid="item-showcase"
      className="pointer-events-auto soda-glass-surface w-[392px] max-md:w-full rounded-[26px] p-3.5 text-white"
    >
      {/* Top Toolbar: Category Filter Tabs + Stepper Controls */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div
          role="group"
          aria-label="Filter showcase by category"
          className="flex items-center gap-0.5 rounded-xl bg-black/35 p-0.5 border border-white/10"
        >
          {CATEGORY_TABS.map((tab) => {
            const isTabActive = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                aria-pressed={isTabActive}
                className={`whitespace-nowrap shrink-0 rounded-[9px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fbcfe8] ${
                  isTabActive
                    ? 'bg-[#fbcfe8] text-[#011d17]'
                    : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-white/65 tabular-nums whitespace-nowrap">
            {String(currentIndex + 1).padStart(2, '0')} /{' '}
            {String(FLAVOR_ORDER.length).padStart(2, '0')}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleStep(-1)}
              disabled={isSwitching}
              aria-label="Previous item"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 border border-white/12 text-white transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fbcfe8]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleStep(1)}
              disabled={isSwitching}
              aria-label="Next item"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 border border-white/12 text-white transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fbcfe8]"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Asymmetric Bento Item Grid: 3 vertical drinks over 2 wide biryanis */}
      <div className="mt-3 space-y-2.5">
        {drinkIds.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {drinkIds.map((id) => renderCard(id, 'drink', category === 'drinks'))}
          </div>
        )}

        {biryaniIds.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {biryaniIds.map((id) => renderCard(id, 'biryani', category === 'biryani'))}
          </div>
        )}
      </div>

      {/* Active Selection Summary Strip — clean unboxed metadata */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 px-1 text-[11.5px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-semibold text-white truncate">{current.name}</span>
          <span aria-hidden="true" className="text-white/35">
            ·
          </span>
          <span className="text-white/65 truncate">{current.volumeLabel}</span>
          <span aria-hidden="true" className="text-white/35 max-sm:hidden">
            ·
          </span>
          <span className="text-white/65 truncate max-sm:hidden">{current.shortNote}</span>
        </div>
        <span className="shrink-0 font-bold text-[#fbcfe8] tabular-nums">
          {formatInr(current.price)}
        </span>
      </div>
    </section>
  );
}
