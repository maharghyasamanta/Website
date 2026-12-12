import { useMemo } from 'react';
import { FLAVORS, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';
import ItemShowcase from './ItemShowcase';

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

  return (
    <main className="relative z-30 flex h-screen w-full items-stretch justify-between px-[4%] pt-24 pb-10 pointer-events-none max-md:flex-col max-md:h-auto max-md:min-h-screen max-md:gap-6 max-md:pt-20 max-md:pb-24">
      {/* Left Column: Headline + Copy + Shop Now */}
      <div className="flex flex-col justify-start py-6 max-w-[390px] max-md:py-0 max-md:max-w-full">
        <div className="flex flex-col gap-6 max-md:gap-3.5">
          <h1 className="main-title select-none">
            <span>{current.heroLines[0]}</span>
            <br />
            <span>{current.heroLines[1]}</span>
          </h1>

          <p className="text-[16px] max-md:text-sm leading-[1.6] text-white/80 max-w-[370px] max-md:rounded-2xl max-md:bg-black/30 max-md:p-3">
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

      {/* Right Column: Curated Menu Showcase + Bottom-Right Display Title */}
      <div className="flex flex-col items-end justify-between py-2 w-[392px] max-md:w-full max-md:items-center max-md:py-0 max-md:mt-auto">
        <ItemShowcase
          flavor={flavor}
          isSwitching={isSwitching}
          thumbnails={thumbnails}
          onSelectFlavor={onSelectFlavor}
        />

        {/* Bottom Right Headline */}
        <h2 className="side-title select-none text-right max-md:hidden">
          <span>{current.sideLines[0]}</span>
          <br />
          <span>{current.sideLines[1]}</span>
        </h2>
      </div>
    </main>
  );
}
