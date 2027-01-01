import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../utils/cardThumbnails';
import { formatInr, getNextFlavorId } from '../three/sodaPhysics';
import { getEffectivePrice } from '../dining/orders';
import {
  SLIDER_CONSTANTS,
  computeDashDirection,
  computeTextGhostCopies,
  evaluateCartFlightFrame,
  evaluateSlideSwitchFrame,
} from '../utils/sliderMotion';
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

interface HeroOverlayProps {
  flavor: FlavorId;
  itemOrder?: readonly FlavorId[];
  priceOverrides?: Partial<Record<FlavorId, number>>;
  slideDirection: 1 | -1;
  paused: boolean;
  disableAutoplay?: boolean;
  exploded: boolean;
  hasSkins?: boolean;
  activeSkinName?: string | null;
  spiritChoice?: SpiritId;
  iceCubes?: number;
  spiritAudioMuted?: boolean;
  onChangeSpirit?: (spirit: SpiritId) => void;
  onChangeIce?: (iceCubes: number) => void;
  onToggleSpiritAudio?: () => void;
  cartButtonRef: RefObject<HTMLButtonElement | null>;
  badgeRef: RefObject<HTMLSpanElement | null>;
  onSelectFlavor: (flavor: FlavorId, direction: 1 | -1) => void;
  onAddToCart: (flavor: FlavorId, options?: OrderItemOptions) => void;
  onToggleExploded: () => void;
  onLearnMore: () => void;
  onOpenStory?: () => void;
  onOpenSkins?: () => void;
}

interface TransitionVisualState {
  active: boolean;
  fromFlavor: FlavorId;
  toFlavor: FlavorId;
  direction: 1 | -1;
  outCopyX: number;
  outCopyStreak: number;
  outVisible: boolean;
  inCopyX: number;
  inCopyStreak: number;
  inOpacity: number;
}

interface FlyingCartItem {
  id: number;
  flavor: FlavorId;
  src: string;
  x: number;
  y: number;
  scale: number;
  rotateDeg: number;
  opacity: number;
  width: number;
  height: number;
}

const GHOST_LAYERS = 9;
const FLIGHT_DURATION_MS = 1050;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface CopyBlockProps {
  flavor: FlavorId;
  priceOverrides?: Partial<Record<FlavorId, number>>;
  interactive: boolean;
  hasStoryAction?: boolean;
  hasSkinsAction?: boolean;
  activeSkinName?: string | null;
  spiritChoice?: SpiritId;
  iceCubes?: number;
  spiritAudioMuted?: boolean;
  onChangeSpirit?: (spirit: SpiritId) => void;
  onChangeIce?: (iceCubes: number) => void;
  onToggleSpiritAudio?: () => void;
  onShopNow?: () => void;
  onLearnMore?: () => void;
  onOpenStory?: () => void;
  onOpenSkins?: () => void;
}

function SlideCopyContent({
  flavor,
  priceOverrides,
  interactive,
  hasStoryAction = false,
  hasSkinsAction = false,
  activeSkinName,
  spiritChoice = DEFAULT_SPIRIT_ID,
  iceCubes = DEFAULT_ICE_CUBES,
  spiritAudioMuted,
  onChangeSpirit,
  onChangeIce,
  onToggleSpiritAudio,
  onShopNow,
  onLearnMore,
  onOpenStory,
  onOpenSkins,
}: CopyBlockProps) {
  const item = FLAVORS[flavor];
  const HeadingTag = interactive ? 'h1' : 'div';

  return (
    <div className="flex flex-col items-center text-center max-w-[680px] mx-auto px-4">
      {/* Unboxed wide-tracked Nocturne kicker flanked by crisp hairlines */}
      <div className="flex items-center justify-center gap-3 mb-3.5 max-md:mb-2.5">
        <span aria-hidden="true" className="w-5 sm:w-6 h-px bg-[#cf9e61]/65" />
        <span className="nocturne-kicker text-[11px] sm:text-[12px] leading-none whitespace-nowrap">
          {item.shortNote} · {item.volumeLabel} · {formatInr(getEffectivePrice(flavor, priceOverrides))}
        </span>
        <span aria-hidden="true" className="w-5 sm:w-6 h-px bg-[#cf9e61]/65" />
      </div>

      {/* Huge bold wide two-line Archivo headline */}
      <HeadingTag
        className={`nocturne-headline select-none ${
          flavor === 'spirit' ? 'max-md:text-[clamp(1.65rem,7.6vw,2.45rem)]' : ''
        }`}
      >
        <span className="block">{item.heroLines[0]}</span>
        <span className="block">{item.heroLines[1]}</span>
      </HeadingTag>

      {/* Return to Scroll Story & optional Holo Skins action centered between item name and Add to cart row */}
      {(hasStoryAction || hasSkinsAction) && (
        <div className="mt-3 flex items-center justify-center gap-2">
          {hasStoryAction &&
            (interactive ? (
              <button
                type="button"
                onClick={onOpenStory}
                data-testid="showcase-back-to-story-btn"
                aria-label="Return to Scroll Story mode"
                className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full bg-black/55 hover:bg-black/80 border [border-style:ridge] border-white/18 hover:border-[#d9a86c]/70 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-white/90 hover:text-white transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c] motion-reduce:transition-none"
              >
                <ArrowLeft className="w-3 h-3 text-[#e8be84]" aria-hidden="true" />
                <span>Scroll Story</span>
              </button>
            ) : (
              <span
                aria-hidden="true"
                className="pointer-events-none inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full bg-black/55 border [border-style:ridge] border-white/18 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-white/90"
              >
                <ArrowLeft className="w-3 h-3 text-[#e8be84]" aria-hidden="true" />
                <span>Scroll Story</span>
              </span>
            ))}

          {hasSkinsAction &&
            (interactive ? (
              <button
                type="button"
                onClick={onOpenSkins}
                data-testid="showcase-skins-btn"
                aria-label={`Open Holo Skins for ${item.name}`}
                className={`pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-[0.04em] transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B6C8] motion-reduce:transition-none ${
                  activeSkinName
                    ? 'bg-[#F4B6C8]/22 hover:bg-[#F4B6C8]/32 border-[#F4B6C8]/65 text-[#FFEFF4]'
                    : 'bg-black/55 hover:bg-black/80 border-white/20 hover:border-[#F4B6C8]/60 text-white/90 hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3 text-[#F4B6C8]" aria-hidden="true" />
                <span>{activeSkinName ? `Skins · ${activeSkinName}` : 'Skins'}</span>
              </button>
            ) : (
              <span
                aria-hidden="true"
                className="pointer-events-none inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full bg-black/55 border border-white/20 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-white/90"
              >
                <Sparkles className="w-3 h-3 text-[#F4B6C8]" aria-hidden="true" />
                <span>Skins</span>
              </span>
            ))}
        </div>
      )}

      {/* Interactive Spirit & Ice Customizer when viewing Spirit of Your Choice */}
      {flavor === 'spirit' && interactive && onChangeSpirit && onChangeIce && (
        <div className="mt-3 w-full flex justify-center">
          <SpiritCustomizer
            spirit={spiritChoice}
            iceCubes={iceCubes}
            onChangeSpirit={onChangeSpirit}
            onChangeIce={onChangeIce}
            variant="hero"
            audioMuted={spiritAudioMuted}
            onToggleAudio={onToggleSpiritAudio}
          />
        </div>
      )}

      {/* Two signature Nocturne pill CTA buttons */}
      <div
        className={`${
          flavor === 'spirit' ? 'mt-3' : hasStoryAction ? 'mt-3' : 'mt-7 sm:mt-[38px]'
        } min-h-[44px] flex items-center justify-center gap-3.5 ${
          interactive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {interactive ? (
          <>
            <button
              type="button"
              onClick={onShopNow}
              data-testid="shop-now-btn"
              aria-label={`Add ${item.name} to cart`}
              className="nocturne-btn-fill inline-flex items-center justify-center gap-1.5 rounded-full px-7 sm:px-8 py-3 text-[13.5px] font-bold tracking-[0.01em] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white"
            >
              <Plus className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
              <span>Add to cart</span>
            </button>
            <button
              type="button"
              onClick={onLearnMore}
              data-testid="learn-more-btn"
              className="nocturne-btn-line rounded-full px-7 sm:px-8 py-3 text-[13.5px] font-semibold tracking-[0.01em] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#d9a86c]"
            >
              Learn More
            </button>
          </>
        ) : (
          <>
            <span className="nocturne-btn-fill inline-flex items-center justify-center gap-1.5 rounded-full px-7 sm:px-8 py-3 text-[13.5px] font-bold tracking-[0.01em] whitespace-nowrap">
              <Plus className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
              <span>Add to cart</span>
            </span>
            <span className="nocturne-btn-line rounded-full px-7 sm:px-8 py-3 text-[13.5px] font-semibold tracking-[0.01em] whitespace-nowrap">
              Learn More
            </span>
          </>
        )}
      </div>
    </div>
  );
}

export default function HeroOverlay({
  flavor,
  itemOrder = FLAVOR_ORDER,
  priceOverrides,
  slideDirection,
  paused,
  disableAutoplay = false,
  exploded,
  hasSkins = false,
  activeSkinName,
  spiritChoice = DEFAULT_SPIRIT_ID,
  iceCubes = DEFAULT_ICE_CUBES,
  spiritAudioMuted,
  onChangeSpirit,
  onChangeIce,
  onToggleSpiritAudio,
  cartButtonRef,
  badgeRef,
  onSelectFlavor,
  onAddToCart,
  onToggleExploded,
  onLearnMore,
  onOpenStory,
  onOpenSkins,
}: HeroOverlayProps) {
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

  const prevFlavorRef = useRef<FlavorId>(flavor);
  const itemOrderRef = useRef<readonly FlavorId[]>(itemOrder);
  itemOrderRef.current = itemOrder;
  const currentInCopyXRef = useRef<number>(0);
  const transitionRafRef = useRef<number | null>(null);
  const autoplayTimerRef = useRef<number | null>(null);
  const lastStepAtRef = useRef<number>(0);
  const wheelQueueRef = useRef<{ dir: 1 | -1; expiresAt: number } | null>(null);
  const wheelQueueTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const flightCounterRef = useRef<number>(0);

  const [transition, setTransition] = useState<TransitionVisualState>({
    active: false,
    fromFlavor: flavor,
    toFlavor: flavor,
    direction: 1,
    outCopyX: 0,
    outCopyStreak: 0,
    outVisible: false,
    inCopyX: 0,
    inCopyStreak: 0,
    inOpacity: 1,
  });

  const [flights, setFlights] = useState<FlyingCartItem[]>([]);

  const currentIndex = Math.max(0, itemOrder.indexOf(flavor));

  const scheduleAutoplay = useCallback(() => {
    if (autoplayTimerRef.current !== null) {
      window.clearTimeout(autoplayTimerRef.current);
      autoplayTimerRef.current = null;
    }
    if (
      paused ||
      disableAutoplay ||
      itemOrderRef.current.length <= 1 ||
      prefersReducedMotion() ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }
    autoplayTimerRef.current = window.setTimeout(() => {
      const order = itemOrderRef.current;
      const next = getNextFlavorId(order, prevFlavorRef.current, 1);
      onSelectFlavor(next, 1);
    }, SLIDER_CONSTANTS.AUTOPLAY_MS);
  }, [paused, disableAutoplay, onSelectFlavor]);

  // Reset autoplay whenever flavor changes or pause state changes
  useEffect(() => {
    scheduleAutoplay();
    const onVisibility = () => {
      if (document.hidden) {
        if (autoplayTimerRef.current !== null) {
          window.clearTimeout(autoplayTimerRef.current);
          autoplayTimerRef.current = null;
        }
      } else {
        scheduleAutoplay();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (autoplayTimerRef.current !== null) {
        window.clearTimeout(autoplayTimerRef.current);
        autoplayTimerRef.current = null;
      }
    };
  }, [flavor, paused, disableAutoplay, scheduleAutoplay]);

  // Signature Nocturne sideways slide-switch rAF motion with ghosted streaks
  useEffect(() => {
    const from = prevFlavorRef.current;
    if (from === flavor) return;
    prevFlavorRef.current = flavor;

    if (transitionRafRef.current !== null) {
      cancelAnimationFrame(transitionRafRef.current);
      transitionRafRef.current = null;
    }

    if (prefersReducedMotion()) {
      currentInCopyXRef.current = 0;
      setTransition({
        active: false,
        fromFlavor: flavor,
        toFlavor: flavor,
        direction: slideDirection,
        outCopyX: 0,
        outCopyStreak: 0,
        outVisible: false,
        inCopyX: 0,
        inCopyStreak: 0,
        inOpacity: 1,
      });
      return;
    }

    const carry = currentInCopyXRef.current;
    const startMs = performance.now();
    const dir = slideDirection;
    const pxScale = Math.min(1, window.innerWidth / 1440);

    const step = (now: number) => {
      const tSec = (now - startMs) / 1000;
      const frame = evaluateSlideSwitchFrame(tSec, dir, carry);
      currentInCopyXRef.current = frame.done ? 0 : frame.inCopyX;

      if (frame.done) {
        setTransition({
          active: false,
          fromFlavor: flavor,
          toFlavor: flavor,
          direction: dir,
          outCopyX: 0,
          outCopyStreak: 0,
          outVisible: false,
          inCopyX: 0,
          inCopyStreak: 0,
          inOpacity: 1,
        });
        transitionRafRef.current = null;
        return;
      }

      setTransition({
        active: true,
        fromFlavor: from,
        toFlavor: flavor,
        direction: dir,
        outCopyX: frame.outCopyX * pxScale,
        outCopyStreak: frame.outCopyStreak * pxScale,
        outVisible: frame.outVisible,
        inCopyX: frame.inCopyX * pxScale,
        inCopyStreak: frame.inCopyStreak * pxScale,
        inOpacity: frame.inOpacity,
      });

      transitionRafRef.current = requestAnimationFrame(step);
    };

    transitionRafRef.current = requestAnimationFrame(step);

    return () => {
      if (transitionRafRef.current !== null) {
        cancelAnimationFrame(transitionRafRef.current);
        transitionRafRef.current = null;
      }
    };
  }, [flavor, slideDirection]);

  const stepNonWrapping = useCallback(
    (dir: 1 | -1) => {
      const order = itemOrderRef.current;
      const idx = order.indexOf(prevFlavorRef.current);
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= order.length) return;
      lastStepAtRef.current = performance.now();
      onSelectFlavor(order[nextIdx], dir);
    },
    [onSelectFlavor]
  );

  const handleArrow = useCallback(
    (dir: 1 | -1) => {
      const next = getNextFlavorId(itemOrder, flavor, dir);
      lastStepAtRef.current = performance.now();
      onSelectFlavor(next, dir);
    },
    [itemOrder, flavor, onSelectFlavor]
  );

  const handleDash = useCallback(
    (targetIdx: number) => {
      const targetFlavor = itemOrder[targetIdx];
      if (!targetFlavor || targetFlavor === flavor) return;
      const dir = computeDashDirection(currentIndex, targetIdx);
      lastStepAtRef.current = performance.now();
      onSelectFlavor(targetFlavor, dir);
    },
    [itemOrder, flavor, currentIndex, onSelectFlavor]
  );

  // Wheel / trackpad, touch swipe, and keyboard slide switching
  useEffect(() => {
    if (paused) return;

    const flushQueuedWheel = () => {
      const queued = wheelQueueRef.current;
      if (!queued) return;
      const now = performance.now();
      if (now > queued.expiresAt) {
        wheelQueueRef.current = null;
        return;
      }
      const elapsed = now - lastStepAtRef.current;
      if (elapsed >= SLIDER_CONSTANTS.STEP_COOLDOWN_MS) {
        wheelQueueRef.current = null;
        stepNonWrapping(queued.dir);
      } else {
        wheelQueueTimerRef.current = window.setTimeout(
          flushQueuedWheel,
          SLIDER_CONSTANTS.STEP_COOLDOWN_MS - elapsed + 10
        );
      }
    };

    const onWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 18) return;
      const dir: 1 | -1 = delta > 0 ? 1 : -1;
      const now = performance.now();
      const elapsed = now - lastStepAtRef.current;

      if (elapsed >= SLIDER_CONSTANTS.STEP_COOLDOWN_MS) {
        wheelQueueRef.current = null;
        stepNonWrapping(dir);
      } else {
        wheelQueueRef.current = {
          dir,
          expiresAt: now + SLIDER_CONSTANTS.QUEUE_TTL_MS,
        };
        if (wheelQueueTimerRef.current === null) {
          wheelQueueTimerRef.current = window.setTimeout(() => {
            wheelQueueTimerRef.current = null;
            flushQueuedWheel();
          }, SLIDER_CONSTANTS.STEP_COOLDOWN_MS - elapsed + 10);
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        stepNonWrapping(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepNonWrapping(-1);
      } else if (e.key === ' ' && target === document.body) {
        const ds = document.body.dataset;
        const inSkinIntro =
          (ds.nagpurActive === 'true' && ds.nagpurPhase === 'intro') ||
          (ds.orchardActive === 'true' &&
            ds.orchardPhase !== 'hero' &&
            ds.orchardPhase !== 'sunset_outro' &&
            ds.orchardPhase !== 'waking' &&
            ds.orchardPhase !== 'idle' &&
            ds.orchardPhase !== 'disposed') ||
          (ds.cafeActive === 'true' && (ds.cafePhase ?? '').startsWith('intro')) ||
          (ds.dumActive === 'true' &&
            ds.dumPhase !== 'hero' &&
            ds.dumPhase !== 'outro_closing' &&
            ds.dumPhase !== 'waking' &&
            ds.dumPhase !== 'idle' &&
            ds.dumPhase !== 'disposed') ||
          (ds.bambooActive === 'true' &&
            ds.bambooPhase !== 'hero' &&
            ds.bambooPhase !== 'outro_closing' &&
            ds.bambooPhase !== 'outro_settled' &&
            ds.bambooPhase !== 'idle' &&
            ds.bambooPhase !== 'disposed') ||
          (ds.roastActive === 'true' &&
            ds.roastPhase !== 'hero' &&
            ds.roastPhase !== 'outro' &&
            ds.roastPhase !== 'idle') ||
          (ds.momoActive === 'true' &&
            ds.momoPhase !== 'settle' &&
            ds.momoPhase !== 'idle' &&
            ds.momoPhase !== 'disposed');
        if (inSkinIntro) return;
        e.preventDefault();
        stepNonWrapping(1);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    };

    const onTouchEnd = (e: TouchEvent) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || e.changedTouches.length === 0) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const dominant = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
      if (Math.abs(dominant) < 40) return;
      stepNonWrapping(dominant < 0 ? 1 : -1);
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
      if (wheelQueueTimerRef.current !== null) {
        window.clearTimeout(wheelQueueTimerRef.current);
        wheelQueueTimerRef.current = null;
      }
    };
  }, [paused, stepNonWrapping]);

  // Cart WAAPI squish + badge pop when an item lands in Cart
  const triggerCartFeedback = useCallback(() => {
    if (prefersReducedMotion()) return;
    const btn = cartButtonRef.current;
    if (btn && typeof btn.animate === 'function') {
      btn.animate(
        [
          { transform: 'scale(1, 1)' },
          { transform: 'scale(1.13, 0.88)', offset: 0.34 },
          { transform: 'scale(0.95, 1.06)', offset: 0.68 },
          { transform: 'scale(1, 1)' },
        ],
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }

    window.requestAnimationFrame(() => {
      const badge = badgeRef.current;
      if (badge && typeof badge.animate === 'function') {
        badge.animate(
          [
            { transform: 'scale(0.55)' },
            { transform: 'scale(1.25)', offset: 0.52 },
            { transform: 'scale(1)' },
          ],
          { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      }
    });
  }, [cartButtonRef, badgeRef]);

  // Flying item quadratic Bezier arc into Cart pill on "Shop Now"
  const handleShopNow = useCallback(() => {
    scheduleAutoplay();
    const targetFlavor = flavor;
    const spiritOpts: OrderItemOptions | undefined =
      targetFlavor === 'spirit' ? { spirit: spiritChoice, iceCubes } : undefined;

    if (
      prefersReducedMotion() ||
      !cartButtonRef.current ||
      (targetFlavor === 'spirit' && !hasLegalAgeConfirmed())
    ) {
      onAddToCart(targetFlavor, spiritOpts);
      if (targetFlavor !== 'spirit' || hasLegalAgeConfirmed()) {
        triggerCartFeedback();
      }
      return;
    }

    const cartRect = cartButtonRef.current.getBoundingClientRect();
    const isFood =
      FLAVORS[targetFlavor].category === 'biryani' || FLAVORS[targetFlavor].category === 'momos';
    const itemWidth = isFood ? 132 : 96;
    const itemHeight = isFood ? 96 : 114;

    const start = {
      x: window.innerWidth * 0.5,
      y: window.innerHeight * 0.32,
    };
    const end = {
      x: cartRect.left + cartRect.width * 0.5,
      y: cartRect.top + cartRect.height * 0.5,
    };

    const flightId = ++flightCounterRef.current;
    const src = thumbnails[targetFlavor];
    const startedAt = performance.now();

    const firstFrame = evaluateCartFlightFrame(0, start, end, itemHeight, cartRect.height);
    setFlights((prev) => [
      ...prev,
      {
        id: flightId,
        flavor: targetFlavor,
        src,
        ...firstFrame,
        width: itemWidth,
        height: itemHeight,
      },
    ]);

    const animateFlight = (now: number) => {
      const p = (now - startedAt) / FLIGHT_DURATION_MS;
      if (p >= 1) {
        setFlights((prev) => prev.filter((f) => f.id !== flightId));
        onAddToCart(targetFlavor, spiritOpts);
        triggerCartFeedback();
        return;
      }

      const frame = evaluateCartFlightFrame(p, start, end, itemHeight, cartRect.height);
      setFlights((prev) =>
        prev.map((f) => (f.id === flightId ? { ...f, ...frame } : f))
      );
      requestAnimationFrame(animateFlight);
    };

    requestAnimationFrame(animateFlight);
  }, [flavor, spiritChoice, iceCubes, thumbnails, cartButtonRef, onAddToCart, triggerCartFeedback, scheduleAutoplay]);

  const outGhosts = transition.active && transition.outVisible
    ? computeTextGhostCopies(transition.outCopyStreak, GHOST_LAYERS)
    : [];
  const inGhosts = transition.active
    ? computeTextGhostCopies(transition.inCopyStreak, GHOST_LAYERS)
    : [];

  return (
    <>
      {/* Subtle lower-stage scrim keeping 3D centerpiece bright and copy razor-sharp */}
      <div
        aria-hidden="true"
        className="nocturne-scrim fixed inset-x-0 bottom-0 h-[58vh] max-md:h-[63vh] z-20 pointer-events-none"
      />

      {/* Top-center editorial hairline trigger for Exploded Anatomy Mode */}
      <div className="fixed top-[68px] sm:top-[72px] md:top-[84px] lg:top-[62px] inset-x-0 z-40 pointer-events-none flex items-center justify-center px-4">
        <button
          type="button"
          onClick={onToggleExploded}
          data-testid="ingredient-ballet-btn"
          aria-pressed={exploded}
          className="pointer-events-auto group inline-flex items-center gap-2 sm:gap-2.5 rounded-sm bg-black/38 px-3 py-1 border-b border-[#cf9e61]/65 text-[9.5px] sm:text-[10.5px] font-archivo font-bold tracking-[0.15em] sm:tracking-[0.22em] uppercase text-white/92 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] hover:text-white hover:border-[#e8be84] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c]"
        >
          <span className="text-[#e8be84]">
            {String(currentIndex + 1).padStart(2, '0')}
          </span>
          <span aria-hidden="true" className="text-white/35">
            ·
          </span>
          <span>The Ingredient Ballet</span>
          <span aria-hidden="true" className="w-3 sm:w-4 h-px bg-[#cf9e61]/60" />
          <span className="text-[#e8be84] group-hover:text-white transition-colors">
            {exploded ? 'Assemble' : 'Explode Layers'}
          </span>
        </button>
      </div>

      {/* Left-edge editorial index rail matching luxury menu craftsmanship */}
      <aside
        aria-hidden="true"
        data-testid="editorial-index-rail"
        className="fixed left-8 top-[104px] hidden lg:flex flex-col items-center gap-2.5 z-30 pointer-events-none select-none"
      >
        <span className="font-archivo text-[11px] font-bold tracking-[0.22em] text-[#e8be84]">
          {String(currentIndex + 1).padStart(2, '0')}
        </span>
        <span className="w-px h-8 bg-white/25" />
        <span className="[writing-mode:vertical-rl] rotate-180 font-archivo text-[9.5px] font-semibold tracking-[0.26em] uppercase text-white/55 whitespace-nowrap">
          SECTION {String(currentIndex + 1).padStart(2, '0')} ·{' '}
          {FLAVORS[flavor].category === 'drinks'
            ? 'CRAFT BEVERAGE'
            : FLAVORS[flavor].category === 'spirits'
            ? 'CRAFT SPIRITS'
            : FLAVORS[flavor].category === 'momos'
            ? 'PAN FRIED MOMO'
            : 'SIGNATURE DUM'}
        </span>
      </aside>

      {/* Main centered Nocturne hero copy stage */}
      <main className="relative z-30 h-screen w-full overflow-hidden pointer-events-none">
        <div
          data-testid="hero-copy"
          className={`fixed inset-x-0 flex items-end justify-center px-14 max-md:px-6 ${
            flavor === 'spirit'
              ? 'bottom-[44px] max-md:bottom-[40px]'
              : 'bottom-[62px] max-md:bottom-[58px]'
          }`}
        >
          <div className="relative w-full max-w-[700px]">
            {/* Outgoing slide copy shooting sideways with GPU ghost streaks */}
            {transition.active && transition.outVisible && (
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 pointer-events-none"
                style={{
                  transform: `translate3d(${transition.outCopyX.toFixed(1)}px, 0, 0)`,
                }}
              >
                {transition.outCopyStreak >= 1.5 ? (
                  outGhosts.map((ghost, idx) => (
                    <div
                      key={idx}
                      className={idx === 0 ? 'relative' : 'absolute inset-0'}
                      style={{
                        transform: `translate3d(${ghost.offsetX.toFixed(1)}px, 0, 0)`,
                        opacity: ghost.opacity,
                      }}
                    >
                      <SlideCopyContent flavor={transition.fromFlavor} priceOverrides={priceOverrides} interactive={false} hasStoryAction={Boolean(onOpenStory)} />
                    </div>
                  ))
                ) : (
                  <SlideCopyContent flavor={transition.fromFlavor} priceOverrides={priceOverrides} interactive={false} hasStoryAction={Boolean(onOpenStory)} />
                )}
              </div>
            )}

            {/* Incoming / active slide copy */}
            <div
              className="relative"
              style={{
                transform: transition.active
                  ? `translate3d(${transition.inCopyX.toFixed(1)}px, 0, 0)`
                  : 'translate3d(0, 0, 0)',
                opacity: transition.active ? transition.inOpacity : 1,
              }}
            >
              {transition.active && transition.inCopyStreak >= 1.5 && (
                <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                  {inGhosts.slice(1).map((ghost, idx) => (
                    <div
                      key={idx}
                      className="absolute inset-0"
                      style={{
                        transform: `translate3d(${ghost.offsetX.toFixed(1)}px, 0, 0)`,
                        opacity: ghost.opacity * 0.72,
                      }}
                    >
                      <SlideCopyContent flavor={flavor} priceOverrides={priceOverrides} interactive={false} hasStoryAction={Boolean(onOpenStory)} />
                    </div>
                  ))}
                </div>
              )}

              <SlideCopyContent
                flavor={flavor}
                priceOverrides={priceOverrides}
                interactive={true}
                hasStoryAction={Boolean(onOpenStory)}
                hasSkinsAction={hasSkins && Boolean(onOpenSkins)}
                activeSkinName={activeSkinName}
                spiritChoice={spiritChoice}
                iceCubes={iceCubes}
                spiritAudioMuted={spiritAudioMuted}
                onChangeSpirit={onChangeSpirit}
                onChangeIce={onChangeIce}
                onToggleSpiritAudio={onToggleSpiritAudio}
                onShopNow={handleShopNow}
                onLearnMore={onLearnMore}
                onOpenStory={onOpenStory}
                onOpenSkins={onOpenSkins}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Fixed round white side arrows */}
      <button
        id="prev"
        type="button"
        onClick={() => handleArrow(-1)}
        aria-label="Previous item"
        data-testid="slide-prev"
        className="nocturne-arrow fixed top-[34%] md:top-1/2 -translate-y-1/2 left-3 md:left-9 z-40 flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#d9a86c]"
      >
        <ChevronLeft className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
      </button>

      <button
        id="next"
        type="button"
        onClick={() => handleArrow(1)}
        aria-label="Next item"
        data-testid="slide-next"
        className="nocturne-arrow fixed top-[34%] md:top-1/2 -translate-y-1/2 right-3 md:right-9 z-40 flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#d9a86c]"
      >
        <ChevronRight className="w-5 h-5 stroke-[2.2]" aria-hidden="true" />
      </button>

      {/* Fixed bottom centered slide dashes */}
      <div
        id="dashes"
        role="tablist"
        aria-label="Choose featured item"
        data-testid="slide-dashes"
        className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center justify-center gap-1.5 sm:gap-2.5 w-[calc(100vw-24px)] sm:w-auto max-w-[740px]"
      >
        {itemOrder.map((id, idx) => {
          const item = FLAVORS[id];
          const selected = id === flavor;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={`Show ${item.name} — ${formatInr(getEffectivePrice(id, priceOverrides))}`}
              data-testid={`dash-${id}`}
              onClick={() => handleDash(idx)}
              className="nocturne-dash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c] rounded-sm"
            />
          );
        })}
      </div>

      {/* FSSAI vegetarian mark bottom-right when viewing a vegetarian food item */}
      {FLAVORS[flavor].isVeg && (
        <div
          data-testid="showcase-veg-mark"
          className="fixed bottom-16 right-5 z-30 pointer-events-none select-none flex flex-col items-center gap-0.5"
        >
          <VegMark size="md" />
          <span className="text-[9px] font-bold tracking-[0.14em] uppercase text-white/75 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
            VEG
          </span>
        </div>
      )}

      {/* Flying Shop Now thumbnails arcing into the Cart button */}
      {flights.map((f) => (
        <img
          key={f.id}
          src={f.src}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className={`fixed top-0 left-0 z-[60] pointer-events-none select-none drop-shadow-[0_14px_24px_rgba(0,0,0,0.55)] ${
            f.flavor === 'biriyani' ||
            f.flavor === 'bengali' ||
            f.flavor === 'momos' ||
            f.flavor === 'momo' ||
            f.flavor === 'darjeelingFried' ||
            f.flavor === 'darjeelingSteamed'
              ? 'rounded-2xl object-cover ring-1 ring-[#cf9e61]/35'
              : 'object-contain'
          }`}
          style={{
            width: `${f.width}px`,
            height: `${f.height}px`,
            opacity: f.opacity,
            transform: `translate3d(${(f.x - f.width * 0.5).toFixed(1)}px, ${(
              f.y -
              f.height * 0.5
            ).toFixed(1)}px, 0) scale(${f.scale.toFixed(3)}) rotate(${f.rotateDeg.toFixed(1)}deg)`,
          }}
        />
      ))}
    </>
  );
}
