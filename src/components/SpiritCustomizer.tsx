import type { SyntheticEvent } from 'react';
import { Minus, Plus, Volume2, VolumeX } from 'lucide-react';
import {
  ALCOHOL_HEALTH_WARNING,
  MAX_ICE_CUBES,
  MIN_ICE_CUBES,
  SPIRIT_OPTIONS,
  SPIRIT_ORDER,
  clampIceCubes,
  formatIceLabel,
  formatSpiritOptionsCaption,
  type SpiritId,
} from '../data/spiritConfig';

interface SpiritCustomizerProps {
  spirit: SpiritId;
  iceCubes: number;
  onChangeSpirit: (spirit: SpiritId) => void;
  onChangeIce: (iceCubes: number) => void;
  variant?: 'hero' | 'story' | 'dining' | 'card';
  theme?: 'dark' | 'light';
  showWarning?: boolean;
  audioMuted?: boolean;
  onToggleAudio?: () => void;
}

const stopBubbling = (e: SyntheticEvent) => {
  e.stopPropagation();
};

export default function SpiritCustomizer({
  spirit,
  iceCubes,
  onChangeSpirit,
  onChangeIce,
  variant = 'hero',
  theme = 'dark',
  showWarning = true,
  audioMuted,
  onToggleAudio,
}: SpiritCustomizerProps) {
  const clampedIce = clampIceCubes(iceCubes);
  const isLight = theme === 'light';
  const isHero = variant === 'hero';
  const caption = formatSpiritOptionsCaption({ spirit, iceCubes: clampedIce });

  return (
    <div
      data-testid={`spirit-customizer-${variant}`}
      onPointerDown={stopBubbling}
      onTouchStart={stopBubbling}
      onWheel={stopBubbling}
      className={`pointer-events-auto w-full ${
        isHero ? 'max-w-[540px]' : ''
      } rounded-2xl border px-3 py-2.5 sm:px-4 sm:py-3 transition-colors ${
        isLight
          ? 'bg-[#f6f2ea]/95 border-[#181614]/15 text-[#181614]'
          : isHero
          ? 'bg-[#0b0d12]/78 backdrop-blur-md border-[#cf9e61]/35 text-white shadow-[0_12px_32px_rgba(0,0,0,0.45)]'
          : 'bg-black/45 border-[#cf9e61]/30 text-white'
      }`}
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label="Choose spirit"
            className="grid grid-cols-4 gap-1.5 flex-1 min-w-[230px]"
          >
            {SPIRIT_ORDER.map((id) => {
              const opt = SPIRIT_OPTIONS[id];
              const selected = spirit === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`spirit-option-${id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeSpirit(id);
                  }}
                  className={`min-h-[44px] rounded-xl px-2 py-1.5 text-[12px] font-bold tracking-[0.02em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84] ${
                    selected
                      ? 'bg-[#d0a473] text-[#14100a] shadow-[0_2px_10px_rgba(208,164,115,0.3)]'
                      : isLight
                      ? 'bg-white hover:bg-[#ebe5da] text-[#2b2620] border border-[#181614]/12'
                      : 'bg-white/[0.08] hover:bg-white/[0.16] text-white/85 border border-white/12'
                  }`}
                >
                  {opt.name}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Ice cubes"
            className={`inline-flex items-center justify-between gap-1 rounded-xl border px-1 py-0.5 shrink-0 ${
              isLight
                ? 'bg-white border-[#181614]/12'
                : 'bg-white/[0.06] border-white/12'
            }`}
          >
            <button
              type="button"
              data-testid="ice-dec-btn"
              aria-label="Decrease ice cubes"
              disabled={clampedIce <= MIN_ICE_CUBES}
              onClick={(e) => {
                e.stopPropagation();
                onChangeIce(clampIceCubes(clampedIce - 1));
              }}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84] ${
                isLight ? 'hover:bg-[#ebe5da] text-[#181614]' : 'hover:bg-white/15 text-white'
              }`}
            >
              <Minus className="w-4 h-4" aria-hidden="true" />
            </button>

            <span
              data-testid="ice-count-label"
              aria-live="polite"
              className="min-w-[68px] text-center text-[12px] font-bold tabular-nums px-1"
            >
              {clampedIce === 0 ? '0 · Neat' : formatIceLabel(clampedIce)}
            </span>

            <button
              type="button"
              data-testid="ice-inc-btn"
              aria-label="Increase ice cubes"
              disabled={clampedIce >= MAX_ICE_CUBES}
              onClick={(e) => {
                e.stopPropagation();
                onChangeIce(clampIceCubes(clampedIce + 1));
              }}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84] ${
                isLight ? 'hover:bg-[#ebe5da] text-[#181614]' : 'hover:bg-white/15 text-white'
              }`}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <span
            data-testid="spirit-selection-caption"
            className={`font-semibold tracking-[0.02em] ${
              isLight ? 'text-[#8c5a20]' : 'text-[#e8be84]'
            }`}
          >
            {caption}
          </span>

          {onToggleAudio && (
            <button
              type="button"
              data-testid="spirit-audio-toggle"
              aria-label={audioMuted ? 'Unmute glass clink audio' : 'Mute glass clink audio'}
              aria-pressed={!audioMuted}
              onClick={(e) => {
                e.stopPropagation();
                onToggleAudio();
              }}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold cursor-pointer transition-colors ${
                isLight
                  ? 'border-[#181614]/15 bg-white text-[#2b2620]'
                  : 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-white/80'
              }`}
            >
              {audioMuted ? (
                <VolumeX className="w-3 h-3 text-white/60" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3 h-3 text-[#e8be84]" aria-hidden="true" />
              )}
              <span>{audioMuted ? 'Clink muted' : 'Clink sound'}</span>
            </button>
          )}
        </div>

        {showWarning && (
          <p
            data-testid={`spirit-health-warning-${variant}`}
            className={`text-[11px] leading-snug ${
              isLight ? 'text-[#5c5348]' : 'text-white/65'
            }`}
          >
            {ALCOHOL_HEALTH_WARNING}
          </p>
        )}
      </div>
    </div>
  );
}
