import { useEffect, useRef, useState } from 'react';
import { Check, Lock, Sparkles, X } from 'lucide-react';
import { FLAVORS, type FlavorId } from '../data/flavors';
import {
  SKINS_REQUIRE_UNLOCK,
  SKIN_UI_LABEL,
  ZERO_LIME_FLAVOR_ID,
  getCatalogForItem,
} from './catalog';
import type { SkinTier } from './types';

interface SkinsPanelProps {
  open: boolean;
  flavor: FlavorId;
  activeSkinId: string | null;
  portraits: Record<string, string>;
  baseThumbnailSrc?: string;
  onSelectSkin: (skinId: string | null) => void;
  onClose: () => void;
  onOpenTurnaround?: () => void;
}

function tierBadgeClass(tier: SkinTier): string {
  switch (tier) {
    case 'COMMON':
      return 'bg-zinc-600/40 text-zinc-200 border-zinc-400/35';
    case 'RARE':
      return 'bg-blue-600/35 text-blue-100 border-blue-400/45';
    case 'HOLO':
      return 'bg-gradient-to-r from-[#ffd9e4]/90 via-[#b8d4ff]/90 to-[#f7c6ff]/90 text-[#1c1024] border-white/60 shadow-[0_0_12px_rgba(244,182,200,0.45)]';
  }
}

export default function SkinsPanel({
  open,
  flavor,
  activeSkinId,
  portraits,
  baseThumbnailSrc,
  onSelectSkin,
  onClose,
  onOpenTurnaround,
}: SkinsPanelProps) {
  const [liveMessage, setLiveMessage] = useState('');
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const skins = getCatalogForItem(flavor);
  const itemName = FLAVORS[flavor].name;
  const totalOptions = 1 + skins.length; // index 0 = Off, 1..N = registered skins
  const activeOptionIndex =
    activeSkinId === null
      ? 0
      : Math.max(0, skins.findIndex((s) => s.id === activeSkinId) + 1);
  const [focusedIndex, setFocusedIndex] = useState(activeOptionIndex);

  useEffect(() => {
    if (!open) return;
    setFocusedIndex(activeOptionIndex);
    const id = window.requestAnimationFrame(() => {
      radioRefs.current[activeOptionIndex]?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, activeOptionIndex]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleChoose = (skinId: string | null, label: string, locked: boolean) => {
    if (locked) {
      setLiveMessage(`${label} is locked.`);
      return;
    }
    onSelectSkin(skinId);
    setLiveMessage(
      skinId ? `Equipped ${label} skin on ${itemName}.` : `Removed skin on ${itemName}. Showing original can.`
    );
  };

  const handleRadioKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (totalOptions <= 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIdx = (idx + 1) % totalOptions;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIdx = (idx - 1 + totalOptions) % totalOptions;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = totalOptions - 1;
    }
    if (nextIdx !== null) {
      e.preventDefault();
      setFocusedIndex(nextIdx);
      radioRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${SKIN_UI_LABEL} for ${itemName}`}
      data-testid="skins-panel"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="soda-modal-surface w-full max-w-3xl rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-white max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-[#F4B6C8] shrink-0" aria-hidden="true" />
              <h2 className="font-archivo text-base sm:text-xl font-extrabold uppercase tracking-tight">
                {SKIN_UI_LABEL}
              </h2>
            </div>
            <p className="text-[11px] sm:text-xs text-white/65 mt-0.5 truncate">
              Cosmetic display finishes for <span className="text-white/90 font-medium">{itemName}</span> · Never affects menu price or orders
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${SKIN_UI_LABEL}`}
            data-testid="skins-panel-close"
            className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Polite aria-live announcement for screen readers */}
        <div role="status" aria-live="polite" className="sr-only">
          {liveMessage}
        </div>

        {/* Radio group of skin cards */}
        <div className="mt-4 flex-1 overflow-y-auto pr-0.5">
          <div
            role="radiogroup"
            aria-label={`Available ${SKIN_UI_LABEL} for ${itemName}`}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            {/* "Off" original can card */}
            {(() => {
              const selected = activeSkinId === null;
              return (
                <button
                  ref={(el) => {
                    radioRefs.current[0] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={focusedIndex === 0 ? 0 : -1}
                  aria-label={`Original ${itemName} can, no skin${selected ? ', equipped' : ''}`}
                  data-testid="skin-card-off"
                  onFocus={() => setFocusedIndex(0)}
                  onKeyDown={(e) => handleRadioKeyDown(e, 0)}
                  onClick={() => handleChoose(null, 'Original', false)}
                  className={`group relative flex sm:flex-col items-center sm:items-stretch gap-3 sm:gap-2.5 rounded-2xl border p-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84] ${
                    selected
                      ? 'border-[#e8be84] bg-white/12'
                      : 'border-white/12 bg-white/5 hover:bg-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="relative h-20 w-16 sm:h-36 sm:w-full shrink-0 rounded-xl bg-gradient-to-b from-white/8 to-black/35 flex items-center justify-center overflow-hidden">
                    {baseThumbnailSrc ? (
                      <img
                        src={baseThumbnailSrc}
                        alt=""
                        aria-hidden="true"
                        className="h-[88%] w-auto object-contain"
                      />
                    ) : (
                      <div className="h-14 w-9 rounded-md bg-gradient-to-b from-[#1d4ed8] to-[#0c2461] ring-1 ring-white/25" />
                    )}
                    {selected && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-[#e8be84] px-2 py-0.5 text-[10px] font-bold text-[#15100a]">
                        <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                        <span className="hidden sm:inline">Equipped</span>
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-archivo text-xs sm:text-sm font-bold uppercase tracking-wide text-white">
                        Off
                      </span>
                      <span className="inline-flex items-center rounded-md border border-white/20 bg-white/10 px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.08em] text-white/75">
                        BASE
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-white/60">
                      Original chilled {itemName} can
                    </p>
                  </div>
                </button>
              );
            })()}

            {/* Registered skin cards */}
            {skins.map((skin, idx) => {
              const optionIndex = idx + 1;
              const selected = activeSkinId === skin.id;
              const locked = SKINS_REQUIRE_UNLOCK && Boolean(skin.lockedByDefault);
              const portraitUrl = portraits[skin.id];

              return (
                <button
                  key={skin.id}
                  ref={(el) => {
                    radioRefs.current[optionIndex] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={focusedIndex === optionIndex ? 0 : -1}
                  aria-disabled={locked}
                  aria-label={`${skin.name}, ${skin.tier} tier skin for ${itemName}${
                    locked ? ', locked' : selected ? ', equipped' : ''
                  }`}
                  data-testid={`skin-card-${skin.id}`}
                  onFocus={() => setFocusedIndex(optionIndex)}
                  onKeyDown={(e) => handleRadioKeyDown(e, optionIndex)}
                  onClick={() => handleChoose(skin.id, skin.name, locked)}
                  className={`group relative flex sm:flex-col items-center sm:items-stretch gap-3 sm:gap-2.5 rounded-2xl border p-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84] ${
                    selected
                      ? skin.tier === 'HOLO'
                        ? 'border-[#F4B6C8] bg-[#F4B6C8]/12'
                        : 'border-[#93c5fd] bg-blue-500/12'
                      : 'border-white/12 bg-white/5 hover:bg-white/10 hover:border-white/25'
                  } ${locked ? 'opacity-65 cursor-not-allowed' : ''}`}
                >
                  <div
                    className="relative h-20 w-16 sm:h-36 sm:w-full shrink-0 rounded-xl flex items-center justify-center overflow-hidden"
                    style={{
                      background: `radial-gradient(circle at 50% 35%, ${skin.previewSwatch[1]}33, #070b14 82%)`,
                    }}
                  >
                    {portraitUrl ? (
                      <img
                        src={portraitUrl}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5">
                        <div className="flex -space-x-1">
                          {skin.previewSwatch.map((hex, i) => (
                            <span
                              key={i}
                              className="h-6 w-6 rounded-full ring-2 ring-black/40"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <span className="text-[10px] font-medium text-white/65">
                          {skin.tier}
                        </span>
                      </div>
                    )}

                    {selected && (
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-[#e8be84] px-2 py-0.5 text-[10px] font-bold text-[#15100a]">
                        <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                        <span className="hidden sm:inline">Equipped</span>
                      </span>
                    )}

                    {locked && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <Lock className="w-5 h-5 text-white/90" aria-hidden="true" />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-archivo text-xs sm:text-[13.5px] font-bold uppercase tracking-wide text-white leading-tight">
                        {skin.name}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-[0.08em] ${tierBadgeClass(
                          skin.tier
                        )}`}
                      >
                        {skin.tier}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-white/65">
                      {locked && skin.unlockLabel ? skin.unlockLabel : skin.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {skins.length === 0 && (
            <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-5 text-center text-xs text-white/70">
              No Holo Skins registered yet for {itemName}. Select Zero Lime to inspect Classic Foil and Sakura Bonsai.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0 text-[11px] text-white/55">
          <span>Saved locally per item · Switch off anytime</span>
          {onOpenTurnaround && flavor === ZERO_LIME_FLAVOR_ID && skins.length > 0 && (
            <button
              type="button"
              onClick={onOpenTurnaround}
              data-testid="open-turnaround-btn"
              className="text-[#e8be84] hover:text-white underline underline-offset-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84]"
            >
              Inspect Turnaround Sheet
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
