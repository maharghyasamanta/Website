import { useMemo } from 'react';
import { FLAVORS, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';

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
  const classicThumb = useMemo(() => createCardCanThumbnailDataUrl('classic'), []);
  const blueThumb = useMemo(() => createCardCanThumbnailDataUrl('blue'), []);

  const toggleFlavor = () => {
    if (isSwitching) return;
    onSelectFlavor(flavor === 'classic' ? 'blue' : 'classic');
  };

  return (
    <main className="relative z-30 flex h-screen w-full items-stretch justify-between px-[4%] pt-24 pb-10 pointer-events-none max-md:flex-col max-md:h-auto max-md:min-h-screen max-md:gap-6 max-md:pt-20 max-md:pb-24">
      {/* Left Column: Headline + Copy + Shop Now + Award Badge */}
      <div className="flex flex-col justify-between py-6 max-w-[420px] max-md:py-0 max-md:max-w-full">
        <div className="flex flex-col gap-6 max-md:gap-3.5">
          <h1 className="main-title select-none">
            <span>Pure</span>
            <br />
            <span>Zero</span>
          </h1>

          <p className="text-[16px] max-md:text-sm leading-[1.6] text-white/80 max-w-[380px] max-md:rounded-2xl max-md:bg-black/30 max-md:p-3">
            Unleash the crisp taste of zero sugar. Refreshment redefined in every bubble — all in one sleek design.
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

        {/* Bottom Award Badge */}
        <div className="mt-auto pt-8 flex items-center gap-3.5 max-md:hidden">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 border border-white/15 shrink-0">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 15L15 18L19 14"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M7 10L12 15L17 10"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="text-[11px] tracking-[0.12em] text-white/65 font-medium">
              DESIGN AWARDS
            </span>
            <span className="text-[13px] font-semibold text-white">
              PREMIUM BEVERAGE 2025
            </span>
          </div>
        </div>
      </div>

      {/* Right Column: Flavor Carousel Cards + Arrows + Side Headline */}
      <div className="flex flex-col items-end justify-between py-6 w-[430px] max-md:w-full max-md:items-center max-md:py-0 max-md:mt-auto">
        <div className="pointer-events-auto flex flex-col items-end gap-4 max-md:items-center mt-10 max-md:mt-16">
          <div className="flex items-end gap-4">
            {/* Classic Card */}
            <button
              type="button"
              onClick={() => onSelectFlavor('classic')}
              disabled={isSwitching}
              aria-pressed={flavor === 'classic'}
              data-flavor="classic"
              className={`flavor-card ${flavor === 'classic' ? 'active' : ''} relative flex w-[136px] max-md:w-[126px] flex-col items-center gap-4 max-md:gap-2 rounded-[28px] px-4 pt-16 max-md:pt-12 pb-4 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbcfe8]`}
            >
              <img
                src={classicThumb}
                alt="Diet Classic Can"
                className="flavor-card-img -mt-28 max-md:-mt-20 w-[124px] max-md:w-[96px] h-auto drop-shadow-[0_18px_30px_rgba(0,0,0,0.5)]"
              />
              <div className="flex flex-col gap-0.5 text-[12px] w-full">
                <span className="font-semibold text-white whitespace-nowrap">
                  {FLAVORS.classic.name}
                </span>
                <span className="text-white/70 tabular-nums">
                  ${FLAVORS.classic.price.toFixed(2)}
                </span>
              </div>
            </button>

            {/* Zero Lime Card */}
            <button
              type="button"
              onClick={() => onSelectFlavor('blue')}
              disabled={isSwitching}
              aria-pressed={flavor === 'blue'}
              data-flavor="blue"
              className={`flavor-card ${flavor === 'blue' ? 'active' : ''} relative flex w-[136px] max-md:w-[126px] flex-col items-center gap-4 max-md:gap-2 rounded-[28px] px-4 pt-16 max-md:pt-12 pb-4 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbcfe8]`}
            >
              <img
                src={blueThumb}
                alt="Zero Lime Can"
                className="flavor-card-img -mt-28 max-md:-mt-20 w-[124px] max-md:w-[96px] h-auto brightness-90 drop-shadow-[0_18px_30px_rgba(0,0,0,0.5)]"
              />
              <div className="flex flex-col gap-0.5 text-[12px] w-full">
                <span className="font-semibold text-white whitespace-nowrap">
                  {FLAVORS.blue.name}
                </span>
                <span className="text-white/70 tabular-nums">
                  ${FLAVORS.blue.price.toFixed(2)}
                </span>
              </div>
            </button>
          </div>

          {/* Carousel Navigation Arrows */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleFlavor}
              disabled={isSwitching}
              aria-label="Previous flavor"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fbcfe8]"
            >
              ←
            </button>
            <button
              type="button"
              onClick={toggleFlavor}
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
          <span>Refreshingly</span>
          <br />
          <span>Clean</span>
        </h2>
      </div>
    </main>
  );
}
