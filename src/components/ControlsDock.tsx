import { useState } from 'react';
import {
  SlidersHorizontal,
  X,
  RotateCcw,
  Layers,
  RefreshCw,
  Camera,
  Flower2,
  Sparkles,
  Aperture,
  Volume2,
  VolumeX,
  Film,
} from 'lucide-react';
import { QUALITY_TIER_ORDER, type QualityTier } from '../studio/config';

interface ControlsDockProps {
  tableView: boolean;
  autoSpin: boolean;
  exploded: boolean;
  botanicalsEnabled: boolean;
  reduceEffects: boolean;
  activeSkinCount?: number;
  showStudioExtras?: boolean;
  cinematicEnabled?: boolean;
  audioFizzEnabled?: boolean;
  qualityPref?: 'AUTO' | QualityTier;
  onToggleTableView: () => void;
  onToggleAutoSpin: () => void;
  onToggleExploded: () => void;
  onToggleBotanicals: () => void;
  onToggleReduceEffects: () => void;
  onToggleCinematic?: () => void;
  onToggleAudioFizz?: () => void;
  onSelectQuality?: (tier: 'AUTO' | QualityTier) => void;
  onCapturePhoto?: () => void;
  onOpenSkins?: () => void;
  onResetCamera: () => void;
}

export default function ControlsDock({
  tableView,
  autoSpin,
  exploded,
  botanicalsEnabled,
  reduceEffects,
  activeSkinCount = 0,
  showStudioExtras = false,
  cinematicEnabled = true,
  audioFizzEnabled = false,
  qualityPref = 'AUTO',
  onToggleTableView,
  onToggleAutoSpin,
  onToggleExploded,
  onToggleBotanicals,
  onToggleReduceEffects,
  onToggleCinematic,
  onToggleAudioFizz,
  onSelectQuality,
  onCapturePhoto,
  onOpenSkins,
  onResetCamera,
}: ControlsDockProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="fixed bottom-4 right-5 z-40 hidden md:flex flex-col items-end pointer-events-none">
      {expanded && (
        <div
          role="region"
          aria-label="3D Studio Controls"
          className="pointer-events-auto mb-2 soda-glass-surface flex flex-col gap-1.5 rounded-2xl p-2.5 min-w-[196px]"
        >
          <button
            type="button"
            onClick={onToggleTableView}
            aria-pressed={tableView}
            className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              tableView
                ? 'bg-[#d0a473] text-[#15100a]'
                : 'bg-white/8 text-white/90 hover:bg-white/15'
            }`}
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{tableView ? 'Table Camera' : 'Studio View'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoSpin}
            aria-pressed={autoSpin}
            className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              autoSpin
                ? 'bg-[#d0a473] text-[#15100a]'
                : 'bg-white/8 text-white/90 hover:bg-white/15'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Auto-Spin</span>
          </button>

          <button
            type="button"
            onClick={onToggleExploded}
            aria-pressed={exploded}
            className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              exploded
                ? 'bg-[#d0a473] text-[#15100a]'
                : 'bg-white/8 text-white/90 hover:bg-white/15'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exploded View</span>
          </button>

          <button
            type="button"
            data-testid="toggle-botanicals"
            onClick={onToggleBotanicals}
            aria-pressed={botanicalsEnabled}
            className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              botanicalsEnabled && !reduceEffects
                ? 'bg-[#7A5BF0] text-white'
                : 'bg-white/8 text-white/90 hover:bg-white/15'
            }`}
          >
            <Flower2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Botanicals</span>
          </button>

          <button
            type="button"
            data-testid="toggle-reduce-effects"
            onClick={onToggleReduceEffects}
            aria-pressed={reduceEffects}
            className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              reduceEffects
                ? 'bg-[#d0a473] text-[#15100a]'
                : 'bg-white/8 text-white/90 hover:bg-white/15'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reduce effects</span>
          </button>

          {onOpenSkins && (
            <button
              type="button"
              data-testid="dock-open-skins"
              onClick={() => {
                setExpanded(false);
                onOpenSkins();
              }}
              className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeSkinCount > 0
                  ? 'bg-[#F4B6C8]/25 text-[#FFD9E4] border border-[#F4B6C8]/45 hover:bg-[#F4B6C8]/35'
                  : 'bg-white/8 text-white/90 hover:bg-white/15'
              }`}
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Skins</span>
              </span>
              {activeSkinCount > 0 && (
                <span className="text-[10px] font-bold tabular-nums opacity-85">
                  {activeSkinCount}
                </span>
              )}
            </button>
          )}

          {showStudioExtras && (
            <div className="border-t border-white/10 pt-1.5 mt-0.5 flex flex-col gap-1.5">
              {onToggleCinematic && (
                <button
                  type="button"
                  onClick={onToggleCinematic}
                  aria-pressed={cinematicEnabled}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    cinematicEnabled
                      ? 'bg-[#7A5BF0] text-white'
                      : 'bg-white/8 text-white/90 hover:bg-white/15'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cinematic</span>
                </button>
              )}

              {onCapturePhoto && (
                <button
                  type="button"
                  onClick={onCapturePhoto}
                  className="flex items-center gap-2 whitespace-nowrap rounded-xl bg-white/8 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-white/90 transition-colors cursor-pointer"
                >
                  <Aperture className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Photo Mode</span>
                </button>
              )}

              {onToggleAudioFizz && (
                <button
                  type="button"
                  onClick={onToggleAudioFizz}
                  aria-pressed={audioFizzEnabled}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    audioFizzEnabled
                      ? 'bg-[#d0a473] text-[#15100a]'
                      : 'bg-white/8 text-white/90 hover:bg-white/15'
                  }`}
                >
                  {audioFizzEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Fizz Audio</span>
                </button>
              )}

              {onSelectQuality && (
                <div className="flex flex-wrap gap-1 px-1 pt-0.5">
                  {(['AUTO', ...QUALITY_TIER_ORDER] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => onSelectQuality(tier)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        qualityPref === tier
                          ? 'bg-[#d0a473] text-[#15100a]'
                          : 'bg-white/10 text-white/75 hover:bg-white/20'
                      }`}
                    >
                      {tier === 'MEDIUM' ? 'MED' : tier === 'MINIMAL' ? 'MIN' : tier}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onResetCamera}
            className="flex items-center gap-2 whitespace-nowrap rounded-xl bg-white/8 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-white/90 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset View</span>
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        aria-label={expanded ? 'Hide 3D studio controls' : 'Show 3D studio controls'}
        className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/60 hover:bg-black/80 border border-white/15 px-3.5 py-2 text-[12px] font-medium text-white/85 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c]"
      >
        {expanded ? (
          <X className="w-3.5 h-3.5 text-[#d9a86c]" aria-hidden="true" />
        ) : (
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#d9a86c]" aria-hidden="true" />
        )}
        <span className="whitespace-nowrap">3D Studio</span>
      </button>
    </div>
  );
}
