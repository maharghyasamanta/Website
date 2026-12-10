import { useMemo } from 'react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';
import { getNextFlavorId, formatInr } from '../three/sodaPhysics';

interface HeroOverlayProps {
  flavor: FlavorId;
  isSwitching: boolean;
  onSelectFlavor: (flavor: FlavorId) => void;
  onOpenShop: () => void;
}

export default function HeroOverlay({
  flavor,
  isSwitching,
  onSelectFlavor,
  onOpenShop,
}: HeroOverlayProps) {
  const thumbnails = useMemo<Record<FlavorId, string>>(
    () => ({
      classic: createCardCanThumbnailDataUrl('classic'),
      blue: createCardCanThumbnailDataUrl('blue'),
      campa: createCardCanThumbnailDataUrl('campa'),
      biriyani: createCardCanThumbnailDataUrl('biriyani'),
      bengali: createCardCanThumbnailDataUrl('bengali'),
    }),
    []
  );

  const current = FLAVORS[flavor];

  const handleStep = (direction: -1 | 1) => {
    if (isSwitching) return;
    onSelectFlavor(getNextFlavorId(FLAVOR_ORDER, flavor, direction));
  };

  return (
    <main className="relative z-30 flex h-screen w-full items-stretch justify-between px-[4%] pt-24 pb-10 pointer-events-none max-md:flex-col max-md:h-auto max-md:min-h-screen max-md:gap-6 max-md:pt-20 max-md:pb-24">
      {/* Left Column: Headline + Copy + Shop Now */}
      <div className="flex flex-col justify-start py-6 max-w-[420px] max-md:py-0 max-md:max-w-full">
        <div className="flex flex-col gap-6 max-md:gap-3.5">
          <h1 className="main-title select-none">
            <span>{current.heroLines[0]}</span>
            <br />
            <span>{current.heroLines[1]}</span>
          </h1>

          <p className="text-[16px] max-md:text-sm leading-[1.6] text-white/80 max-w-[380px] max-md:rounded-2xl max-md:bg-black/30 max-md:p-3">
            {current.heroDescription}
          </p>

          <div className="pt-1 pointer-events-auto">
            <button
              type="button"
              onClick={onOpenShop}
              className="group flex items-center gap-5 rounded-full bg-black/65 hover:bg-black/80 border border-white/15 py-1.5 pl-6 pr-1.5 text-sm font-bold text-white transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbcfe8]"
            >
              <span className="whitespace-nowrap">Shop Now</span>
              <span
                aria-hidden="true"
                className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#fbcfe8] text-[#011d17] text-xl font-black leading-none pb-0.5 transition-transform duration-200 group-hover:rotate-90"
              >
                +
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Right Column: 5-Item Carousel Cards + Arrows + Side Headline */}
      <div className="flex flex-col items-end justify-between py-6 w-[536px] max-md:w-full max-md:items-center max-md:py-0 max-md:mt-auto">
        <div className="pointer-events-auto flex flex-col items-end gap-4 max-md:items-center mt-10 max-md:mt-14">
          <div className="flex items-end gap-2 max-md:gap-1.5">
            {FLAVOR_ORDER.map((id) => {
              const item = FLAVORS[id];
              const active = flavor === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectFlavor(id)}
                  disabled={isSwitching}
                  aria-pressed={active}
                  data-flavor={id}
                  className={`flavor-card ${active ? 'active' : ''} relative flex w-[100px] max-md:w-[68px] flex-col items-center gap-2 max-md:gap-1 rounded-[22px] max-md:rounded-[16px] px-1.5 max-md:px-1 pt-11 max-md:pt-8 pb-3 max-md:pb-2 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbcfe8]`}
                >
                  <img
                    src={thumbnails[id]}
                    alt={`${item.name} preview`}
                    className={`flavor-card-img -mt-20 max-md:-mt-14 w-[86px] max-md:w-[58px] h-auto drop-shadow-[0_18px_30px_rgba(0,0,0,0.5)] ${
                      id === 'blue' ? 'brightness-90' : ''
                    }`}
                  />
                  <div className="flex flex-col gap-0.5 text-[10.5px] max-md:text-[9.5px] w-full">
                    <span className="font-semibold tracking-tight text-white whitespace-nowrap">
                      {item.name}
                    </span>
                    <span className="text-white/70 tabular-nums">
                      {formatInr(item.price)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Carousel Navigation Arrows */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleStep(-1)}
              disabled={isSwitching}
              aria-label="Previous flavor"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fbcfe8]"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => handleStep(1)}
              disabled={isSwitching}
              aria-label="Next flavor"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fbcfe8]"
            >
              →
            </button>
          </div>
        </div>

        {/* Bottom Right Headline */}
        <h2 className="side-title select-none text-right max-md:text-center max-md:mt-4">
          <span>{current.sideLines[0]}</span>
          <br />
          <span>{current.sideLines[1]}</span>
        </h2>
      </div>
    </main>
  );
}
