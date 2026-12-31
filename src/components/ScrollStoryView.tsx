import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown, ArrowUpRight, Check, Plus, X } from 'lucide-react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';
import { formatInr } from '../three/sodaPhysics';
import { getEffectivePrice } from '../dining/orders';
import {
  computeBeatOpacity,
  computeOverallStoryProgress,
  computeStoryExplode,
  computeStorySpinDeg,
  getStoryBeatIndex,
  type StoryBeatIndex,
} from '../utils/scrollStory';
import type { StorySceneControl } from './SodaSceneCanvas';
import DesktopStoryWorkspace from './DesktopStoryWorkspace';
import chickenBiriyaniPhoto from '../assets/images/chicken_biriyani_card_1798223839649.jpg';
import bengaliBiryaniPhoto from '../assets/images/bengali_biryani_card_1798223838676.jpg';
import SpiritCustomizer from './SpiritCustomizer';
import {
  DEFAULT_ICE_CUBES,
  DEFAULT_SPIRIT_ID,
  hasLegalAgeConfirmed,
  type OrderItemOptions,
  type SpiritId,
} from '../data/spiritConfig';

gsap.registerPlugin(ScrollTrigger);

interface ScrollStoryViewProps {
  initialFlavor?: FlavorId;
  cart: Partial<Record<FlavorId, number>>;
  priceOverrides?: Partial<Record<FlavorId, number>>;
  spiritChoice?: SpiritId;
  iceCubes?: number;
  onChangeSpirit?: (spirit: SpiritId) => void;
  onChangeIce?: (iceCubes: number) => void;
  storyControlRef: MutableRefObject<StorySceneControl>;
  storyWakeRef: MutableRefObject<((durationMs?: number) => void) | null>;
  onSelectFlavor: (id: FlavorId, dir?: 1 | -1) => void;
  onAddToCart: (id: FlavorId, options?: OrderItemOptions) => void;
  onOpenInShowcase: (id: FlavorId) => void;
  onBackToLanding: () => void;
}

const BEAT_LABELS: ReadonlyArray<{ index: StoryBeatIndex; code: string; label: string }> = [
  { index: 0, code: '01', label: 'INGREDIENTS' },
  { index: 1, code: '02', label: 'TASTE' },
  { index: 2, code: '03', label: 'PRICE' },
];

export default function ScrollStoryView({
  initialFlavor = FLAVOR_ORDER[0],
  cart,
  priceOverrides,
  spiritChoice = DEFAULT_SPIRIT_ID,
  iceCubes = DEFAULT_ICE_CUBES,
  onChangeSpirit,
  onChangeIce,
  storyControlRef,
  storyWakeRef,
  onSelectFlavor,
  onAddToCart,
  onOpenInShowcase,
  onBackToLanding,
}: ScrollStoryViewProps) {
  const initialChapterIdx = Math.max(0, FLAVOR_ORDER.indexOf(initialFlavor));
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const chapterRefs = useRef<Array<HTMLElement | null>>([]);
  const summaryRef = useRef<HTMLElement | null>(null);
  const railFillRef = useRef<HTMLDivElement | null>(null);
  const beatElRefs = useRef<Array<[HTMLDivElement | null, HTMLDivElement | null, HTMLDivElement | null]>>([]);
  const progressBarRefs = useRef<Array<HTMLDivElement | null>>([]);
  const activeChapterIdxRef = useRef(initialChapterIdx);
  const activeBeatRef = useRef<StoryBeatIndex>(0);
  const inSummaryRef = useRef(false);
  const lastFlavorRef = useRef<FlavorId>(FLAVOR_ORDER[initialChapterIdx]);
  const addedTimersRef = useRef<Partial<Record<FlavorId, number>>>({});
  const onSelectFlavorRef = useRef(onSelectFlavor);
  const initialFlavorRef = useRef(initialFlavor);
  initialFlavorRef.current = initialFlavor;

  useEffect(() => {
    onSelectFlavorRef.current = onSelectFlavor;
  }, [onSelectFlavor]);

  const [activeChapterIdx, setActiveChapterIdx] = useState(initialChapterIdx);
  const [activeBeat, setActiveBeat] = useState<StoryBeatIndex>(0);
  const [inSummary, setInSummary] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [mobileCardOpen, setMobileCardOpen] = useState(false);
  const [justAdded, setJustAdded] = useState<Partial<Record<FlavorId, boolean>>>({});
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [isDesktopWorkspace, setIsDesktopWorkspace] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(min-width: 1280px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopWorkspace(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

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

  // Clean up add-to-cart feedback timers
  useEffect(() => {
    const timers = addedTimersRef.current;
    return () => {
      (Object.keys(timers) as FlavorId[]).forEach((id) => {
        const t = timers[id];
        if (t !== undefined) window.clearTimeout(t);
      });
    };
  }, []);

  const handleAdd = (id: FlavorId) => {
    onAddToCart(id, id === 'spirit' ? { spirit: spiritChoice, iceCubes } : undefined);
    if (id === 'spirit' && !hasLegalAgeConfirmed()) return;
    setJustAdded((prev) => ({ ...prev, [id]: true }));
    const existing = addedTimersRef.current[id];
    if (existing !== undefined) window.clearTimeout(existing);
    addedTimersRef.current[id] = window.setTimeout(() => {
      setJustAdded((prev) => ({ ...prev, [id]: false }));
      delete addedTimersRef.current[id];
    }, 1100);
  };

  // GSAP ScrollTrigger pinning & chapter orchestration against our dedicated scroller container (mobile & tablet)
  useEffect(() => {
    if (isDesktopWorkspace) return;
    const scroller = scrollRef.current;
    if (!scroller) return;

    let cachedViewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const handleViewportResize = () => {
      cachedViewportWidth = window.innerWidth;
    };
    window.addEventListener('resize', handleViewportResize, { passive: true });

    const startIdx = Math.max(0, FLAVOR_ORDER.indexOf(initialFlavorRef.current));
    const startFlavor = FLAVOR_ORDER[startIdx];
    activeChapterIdxRef.current = startIdx;
    activeBeatRef.current = 0;
    inSummaryRef.current = false;
    lastFlavorRef.current = startFlavor;

    storyControlRef.current.active = true;
    storyControlRef.current.spinDeg = 0;
    storyControlRef.current.explode = 0;
    storyWakeRef.current?.(1800);

    const applyBeatVisuals = (chapterIdx: number, progress: number) => {
      const triple = beatElRefs.current[chapterIdx];
      if (triple) {
        for (let b = 0; b < 3; b += 1) {
          const el = triple[b as StoryBeatIndex];
          if (!el) continue;
          const opacity = computeBeatOpacity(progress, b as StoryBeatIndex, reducedMotion);
          el.style.opacity = String(opacity);
          el.style.pointerEvents = opacity > 0.45 ? 'auto' : 'none';
          el.style.transform = reducedMotion
            ? 'none'
            : `translate3d(0, ${(1 - opacity) * 14}px, 0)`;
          el.setAttribute('aria-hidden', opacity <= 0.15 ? 'true' : 'false');
        }
      }
      const bar = progressBarRefs.current[chapterIdx];
      if (bar) {
        bar.style.transform = `scaleX(${Math.max(0.02, Math.min(1, progress))})`;
      }
    };

    // Seed initial visual beat states so target chapter beat 0 is visible immediately
    FLAVOR_ORDER.forEach((_, idx) => applyBeatVisuals(idx, 0));

    // Pre-position scroll container on the tapped item's chapter before ScrollTrigger binds
    const startSectionEl = chapterRefs.current[startIdx];
    if (startSectionEl && startIdx > 0) {
      scroller.scrollTop = startSectionEl.offsetTop + 2;
    } else {
      scroller.scrollTop = 0;
    }

    if (railFillRef.current) {
      railFillRef.current.style.transform = `scaleY(${computeOverallStoryProgress(
        startIdx,
        0,
        FLAVOR_ORDER.length
      )})`;
    }

    let isBinding = true;
    const ctx = gsap.context(() => {
      const chapterCount = FLAVOR_ORDER.length;

      FLAVOR_ORDER.forEach((id, idx) => {
        const sectionEl = chapterRefs.current[idx];
        if (!sectionEl) return;

        ScrollTrigger.create({
          trigger: sectionEl,
          scroller,
          start: 'top top',
          end: 'bottom bottom',
          scrub: reducedMotion ? true : 0.35,
          onToggle: (self) => {
            if (isBinding || !self.isActive) return;
            const prevIdx = activeChapterIdxRef.current;
            const dir: 1 | -1 = idx >= prevIdx ? 1 : -1;
            activeChapterIdxRef.current = idx;
            inSummaryRef.current = false;
            setInSummary(false);
            setActiveChapterIdx(idx);
            if (lastFlavorRef.current !== id) {
              lastFlavorRef.current = id;
              onSelectFlavorRef.current(id, dir);
              storyWakeRef.current?.(2200);
            }
          },
          onUpdate: (self) => {
            const p = self.progress;
            applyBeatVisuals(idx, p);

            if (isBinding) return;
            if (p > 0.02) {
              setHasScrolled(true);
            }

            if (self.isActive) {
              if (inSummaryRef.current) {
                inSummaryRef.current = false;
                setInSummary(false);
              }
              if (activeChapterIdxRef.current !== idx) {
                const prevIdx = activeChapterIdxRef.current;
                activeChapterIdxRef.current = idx;
                setActiveChapterIdx(idx);
                if (lastFlavorRef.current !== id) {
                  lastFlavorRef.current = id;
                  onSelectFlavorRef.current(id, idx >= prevIdx ? 1 : -1);
                  storyWakeRef.current?.(2200);
                }
              }

              const nextBeat = getStoryBeatIndex(p);
              if (activeBeatRef.current !== nextBeat) {
                activeBeatRef.current = nextBeat;
                setActiveBeat(nextBeat);
              }

              storyControlRef.current.active = true;
              storyControlRef.current.spinDeg = computeStorySpinDeg(p, reducedMotion);
              storyControlRef.current.explode = computeStoryExplode(
                p,
                reducedMotion,
                cachedViewportWidth
              );
              storyWakeRef.current?.(650);

              if (railFillRef.current) {
                const overall = computeOverallStoryProgress(idx, p, chapterCount);
                railFillRef.current.style.transform = `scaleY(${overall})`;
              }
            }
          },
        });
      });

      if (summaryRef.current) {
        ScrollTrigger.create({
          trigger: summaryRef.current,
          scroller,
          start: 'top 55%',
          end: 'bottom bottom',
          onEnter: () => {
            inSummaryRef.current = true;
            setInSummary(true);
            storyControlRef.current.explode = 0;
            storyWakeRef.current?.(500);
            if (railFillRef.current) {
              railFillRef.current.style.transform = 'scaleY(1)';
            }
          },
          onLeaveBack: () => {
            inSummaryRef.current = false;
            setInSummary(false);
          },
        });
      }
    }, scroller);

    ScrollTrigger.refresh();
    isBinding = false;

    return () => {
      window.removeEventListener('resize', handleViewportResize);
      ctx.revert();
      storyControlRef.current.active = false;
      storyControlRef.current.spinDeg = 0;
      storyControlRef.current.explode = 0;
      storyWakeRef.current?.(600);
    };
  }, [reducedMotion, isDesktopWorkspace, storyControlRef, storyWakeRef]);

  // Keep scroll chapter synced when route hash or Header "Scroll story" changes flavor externally
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || lastFlavorRef.current === initialFlavor) return;
    const targetIdx = Math.max(0, FLAVOR_ORDER.indexOf(initialFlavor));
    const el = chapterRefs.current[targetIdx];
    lastFlavorRef.current = FLAVOR_ORDER[targetIdx];
    activeChapterIdxRef.current = targetIdx;
    activeBeatRef.current = 0;
    inSummaryRef.current = false;
    setInSummary(false);
    setActiveChapterIdx(targetIdx);
    setActiveBeat(0);
    if (el) {
      scroller.scrollTop = targetIdx > 0 ? el.offsetTop + 2 : 0;
    }
    storyWakeRef.current?.(1600);
  }, [initialFlavor, storyWakeRef]);

  // Keep DOM state attributes synchronized for inspection & accessibility debugging
  useEffect(() => {
    document.body.dataset.storyChapter = inSummary ? 'summary' : FLAVOR_ORDER[activeChapterIdx];
    document.body.dataset.storyBeat = String(activeBeat);
    return () => {
      delete document.body.dataset.storyChapter;
      delete document.body.dataset.storyBeat;
    };
  }, [activeChapterIdx, activeBeat, inSummary]);

  const scrollToElement = (el: HTMLElement | null, chapterIdx?: number) => {
    const scroller = scrollRef.current;
    if (!el || !scroller) return;
    const prevIdx = activeChapterIdxRef.current;
    if (typeof chapterIdx === 'number' && chapterIdx >= 0 && chapterIdx < FLAVOR_ORDER.length) {
      const targetId = FLAVOR_ORDER[chapterIdx];
      const dir: 1 | -1 = chapterIdx >= prevIdx ? 1 : -1;
      activeChapterIdxRef.current = chapterIdx;
      activeBeatRef.current = 0;
      inSummaryRef.current = false;
      setInSummary(false);
      setActiveChapterIdx(chapterIdx);
      setActiveBeat(0);
      setHasScrolled(true);
      storyControlRef.current.active = true;
      storyControlRef.current.spinDeg = 0;
      storyControlRef.current.explode = 0;
      if (lastFlavorRef.current !== targetId) {
        lastFlavorRef.current = targetId;
        onSelectFlavorRef.current(targetId, dir);
      }
      storyWakeRef.current?.(2200);
    } else if (el === summaryRef.current) {
      inSummaryRef.current = true;
      setInSummary(true);
      setHasScrolled(true);
      storyControlRef.current.explode = 0;
      storyWakeRef.current?.(600);
      if (railFillRef.current) {
        railFillRef.current.style.transform = 'scaleY(1)';
      }
    }
    const distanceChapters = typeof chapterIdx === 'number' ? Math.abs(chapterIdx - prevIdx) : 99;
    scroller.scrollTo({
      top: el.offsetTop + 2,
      behavior: reducedMotion || distanceChapters > 1 ? 'auto' : 'smooth',
    });
  };

  const scrollToBeatInChapter = (chapterIdx: number, beatIdx: StoryBeatIndex) => {
    const scroller = scrollRef.current;
    const section = chapterRefs.current[chapterIdx];
    if (!scroller || !section) return;
    const maxScroll = Math.max(0, section.offsetHeight - scroller.clientHeight);
    const targetFraction = beatIdx === 0 ? 0.08 : beatIdx === 1 ? 0.5 : 0.84;
    const top = section.offsetTop + maxScroll * targetFraction;
    scroller.scrollTo({
      top,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const currentChapterId = inSummary ? 'summary' : FLAVOR_ORDER[activeChapterIdx];

  if (isDesktopWorkspace) {
    return (
      <DesktopStoryWorkspace
        activeFlavor={initialFlavor}
        cart={cart}
        priceOverrides={priceOverrides}
        justAdded={justAdded}
        spiritChoice={spiritChoice}
        iceCubes={iceCubes}
        onChangeSpirit={onChangeSpirit}
        onChangeIce={onChangeIce}
        storyControlRef={storyControlRef}
        storyWakeRef={storyWakeRef}
        onSelectFlavor={onSelectFlavor}
        onAddToCart={handleAdd}
        onOpenInShowcase={onOpenInShowcase}
      />
    );
  }

  return (
    <div
      ref={scrollRef}
      data-testid="scroll-story-view"
      data-active-chapter={currentChapterId}
      data-active-beat={activeBeat}
      className="fixed inset-0 z-20 overflow-y-auto overflow-x-hidden overscroll-y-contain no-scrollbar text-[#f5f4ef]"
    >
      {/* Subtle non-blocking edge scrims so text stays readable while the 3D scene shines through center */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 hidden lg:block bg-[linear-gradient(90deg,rgba(8,10,15,0.78)_0%,rgba(8,10,15,0.28)_34%,rgba(8,10,15,0)_56%,rgba(8,10,15,0.34)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 lg:hidden bg-[linear-gradient(180deg,rgba(8,10,15,0.42)_0%,rgba(8,10,15,0)_18%,rgba(8,10,15,0)_54%,rgba(8,10,15,0.88)_86%)]"
      />

      {/* Vertical Progress Rail */}
      <nav
        aria-label="Scroll story chapters"
        data-testid="story-progress-rail"
        className="fixed right-2.5 sm:right-5 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center"
      >
        <div className="relative flex flex-col items-center gap-0.5 py-2 px-1 rounded-full bg-[#0b0e14]/75 border border-white/[0.1]">
          {/* Vertical spine */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-4 bottom-4 left-1/2 -translate-x-1/2 w-[1.5px] bg-white/15"
          >
            <div
              ref={railFillRef}
              className="h-full w-full origin-top bg-[#d0a473]"
              style={{ transform: 'scaleY(0)' }}
            />
          </div>

          {FLAVOR_ORDER.map((id, idx) => {
            const item = FLAVORS[id];
            const isActive = !inSummary && activeChapterIdx === idx;
            return (
              <button
                key={id}
                type="button"
                data-testid={`story-rail-dot-${id}`}
                aria-label={`Jump to chapter ${idx + 1}: ${item.name}`}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => scrollToElement(chapterRefs.current[idx], idx)}
                className="group relative flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84]"
              >
                <span
                  aria-hidden="true"
                  className={`block rounded-full transition-all duration-200 motion-reduce:transition-none ${
                    isActive
                      ? 'h-3 w-3 bg-[#e8be84] shadow-[0_0_0_3px_rgba(208,164,115,0.28)]'
                      : 'h-2 w-2 bg-white/40 group-hover:bg-white/85'
                  }`}
                />
                <span
                  className="pointer-events-none hidden sm:block absolute right-8 whitespace-nowrap rounded-md bg-[#0b0e14]/95 border border-white/12 px-2.5 py-1 text-[11.5px] font-semibold text-white/90 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 motion-reduce:transition-none"
                >
                  <span className="mr-1.5 font-mono text-[10px] text-[#e8be84] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  {item.name}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            data-testid="story-rail-dot-summary"
            aria-label="Jump to full menu summary"
            aria-current={inSummary ? 'step' : undefined}
            onClick={() => scrollToElement(summaryRef.current)}
            className="group relative mt-1 flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84]"
          >
            <span
              aria-hidden="true"
              className={`block h-2.5 w-2.5 rotate-45 transition-all duration-200 motion-reduce:transition-none ${
                inSummary
                  ? 'bg-[#e8be84] scale-110 shadow-[0_0_0_3px_rgba(208,164,115,0.28)]'
                  : 'border border-white/55 bg-[#0b0e14] group-hover:border-white'
              }`}
            />
            <span className="pointer-events-none hidden sm:block absolute right-8 whitespace-nowrap rounded-md bg-[#0b0e14]/95 border border-white/12 px-2.5 py-1 text-[11.5px] font-semibold text-white/90 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 motion-reduce:transition-none">
              Menu Summary
            </span>
          </button>
        </div>
      </nav>

      {/* Lightweight scroll-trigger chapters (no scrolling text colliding with the 3D hero or header) */}
      {FLAVOR_ORDER.map((id, idx) => {
        const item = FLAVORS[id];
        return (
          <section
            key={id}
            id={`story-chapter-${id}`}
            data-testid={`story-chapter-${id}`}
            ref={(el) => {
              chapterRefs.current[idx] = el;
            }}
            aria-label={`Chapter ${idx + 1}: ${item.name}`}
            className={`relative z-10 pointer-events-none ${
              reducedMotion ? 'min-h-[160vh]' : 'min-h-[210vh] md:min-h-[230vh]'
            }`}
          />
        );
      })}

      {/* Single fixed bottom Editorial Dock: stays locked in place and crossfades item info smoothly */}
      {(() => {
        const activeId = FLAVOR_ORDER[activeChapterIdx] ?? FLAVOR_ORDER[0];
        const activeItem = FLAVORS[activeId];
        const activeQty = cart[activeId] ?? 0;
        const activeAdded = Boolean(justAdded[activeId]);
        const activeChapterNum = String(activeChapterIdx + 1).padStart(2, '0');
        const totalNum = String(FLAVOR_ORDER.length).padStart(2, '0');

        return (
          <div
            data-testid="story-fixed-dock"
            aria-hidden={inSummary}
            className={`fixed inset-x-0 bottom-0 z-30 pointer-events-none px-4 sm:px-7 lg:px-10 pb-5 sm:pb-7 lg:pb-8 pr-12 sm:pr-16 transition-[opacity,transform] duration-250 ease-out motion-reduce:transition-none ${
              inSummary ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3">
              <div className="flex flex-col items-start gap-2.5 w-full lg:w-auto">
                {/* Toggleable Ingredients / Taste / Price panel anchored cleanly above the buttons */}
                {mobileCardOpen && !inSummary && (
                  <div
                    id={`story-beat-card-${activeId}`}
                    data-testid={`story-beat-card-${activeId}`}
                    className="story-swap-in pointer-events-auto relative w-[290px] sm:w-[390px] max-w-[calc(100vw-4rem)] max-h-[42vh] overflow-y-auto rounded-2xl bg-[#090b10]/94 border border-[#f5f4ef]/14 p-4 sm:p-5 shadow-[0_24px_60px_rgba(0,0,0,0.58)]"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#f5f4ef]/10">
                      <div className="flex items-center gap-3">
                        {BEAT_LABELS.map((b) => {
                          const isCurrentBeat = activeBeat === b.index;
                          return (
                            <button
                              key={b.code}
                              type="button"
                              onClick={() => scrollToBeatInChapter(activeChapterIdx, b.index)}
                              className={`text-left text-[10.5px] sm:text-[11px] font-bold tracking-[0.12em] uppercase transition-colors cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378] ${
                                isCurrentBeat
                                  ? 'text-[#e5b378]'
                                  : 'text-[#f5f4ef]/45 hover:text-[#f5f4ef]/80'
                              }`}
                            >
                              <span className="font-mono tabular-nums mr-1">{b.code}</span>
                              <span>{b.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => setMobileCardOpen(false)}
                        aria-label="Close ingredients panel"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#f5f4ef]/60 hover:text-[#f5f4ef] hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378]"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {activeBeat === 0 && (
                      <ul className="mt-3 space-y-2">
                        {activeItem.ingredients.slice(0, 4).map((ing) => (
                          <li
                            key={ing.name}
                            className="flex items-start justify-between gap-3 border-b border-dashed border-[#f5f4ef]/10 pb-1.5 last:border-b-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-semibold text-[#f5f4ef] leading-tight">
                                {ing.name}
                              </div>
                              <div className="hidden sm:block text-[11px] text-[#f5f4ef]/58 leading-snug mt-0.5 line-clamp-2">
                                {ing.detail}
                              </div>
                            </div>
                            <span className="font-mono text-[11.5px] font-semibold text-[#e5b378] whitespace-nowrap shrink-0 tabular-nums">
                              {ing.amount}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {activeBeat === 1 && (
                      <div className="mt-3 space-y-2.5">
                        {activeItem.tasteProfile.map((metric) => (
                          <div key={metric.label}>
                            <div className="flex items-baseline justify-between text-[12.5px] mb-1">
                              <span className="font-medium text-[#f5f4ef]/90">{metric.label}</span>
                              <span className="font-mono text-[11.5px] font-semibold text-[#e5b378] tabular-nums">
                                {metric.score} / 100
                              </span>
                            </div>
                            <div className="h-[3px] w-full rounded-full bg-[#f5f4ef]/12 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#e5b378]"
                                style={{ width: `${Math.max(8, Math.min(100, metric.score))}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {activeBeat === 2 && (
                      <div className="mt-3">
                        <div className="flex items-baseline gap-2.5">
                          <span className="font-editorial text-[32px] font-semibold leading-none text-[#e5b378] tabular-nums">
                            {formatInr(getEffectivePrice(activeId, priceOverrides))}
                          </span>
                          <span className="text-[12.5px] font-medium text-[#f5f4ef]/60">
                            {activeItem.volumeLabel}
                          </span>
                        </div>
                        <p className="mt-1.5 font-mono text-[11px] text-[#f5f4ef]/60">
                          Packs available: {activeItem.packSizes.join(' · ')}
                        </p>
                        <ul className="mt-2.5 space-y-1 text-[12px] text-[#f5f4ef]/75">
                          {activeItem.notes.slice(0, 2).map((note) => (
                            <li key={note} className="line-clamp-1">
                              {note}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Heading block: crossfades cleanly in place on chapter change instead of sliding upward */}
                <div
                  key={activeId}
                  data-testid={`story-heading-${activeId}`}
                  className="story-swap-in max-w-[315px] sm:max-w-[430px] lg:max-w-[480px]"
                >
                  <p className="font-mono text-[10.5px] sm:text-[11.5px] font-medium uppercase tracking-[0.16em] text-[#e5b378] tabular-nums">
                    {activeChapterNum} / {totalNum} ·{' '}
                    {activeItem.category === 'biryani'
                      ? 'FOOD'
                      : activeItem.category === 'momos'
                      ? 'MOMOS'
                      : activeItem.category === 'spirits'
                      ? 'SPIRITS'
                      : 'BEVERAGE'}{' '}
                    · {activeItem.shortNote}
                  </p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <h2 className="font-editorial text-[clamp(2rem,8.5vw,2.85rem)] font-bold tracking-[-0.025em] leading-[0.98] text-[#f5f4ef] [text-wrap:balance]">
                      {activeItem.name}
                    </h2>
                    <div className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                      <span
                        data-testid={`story-heading-price-${activeId}`}
                        className="font-editorial text-[26px] sm:text-[30px] font-semibold leading-none text-[#e5b378] tabular-nums"
                      >
                        {formatInr(getEffectivePrice(activeId, priceOverrides))}
                      </span>
                      <span className="text-[12.5px] sm:text-[13px] font-medium text-[#f5f4ef]/60">
                        {activeItem.volumeLabel}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 font-editorial italic text-[14.5px] sm:text-[16px] leading-snug text-[#f5f4ef]/80">
                    {activeItem.tagline}
                  </p>
                </div>

                {activeId === 'spirit' && onChangeSpirit && onChangeIce && (
                  <div className="w-full max-w-[360px]">
                    <SpiritCustomizer
                      spirit={spiritChoice}
                      iceCubes={iceCubes}
                      onChangeSpirit={onChangeSpirit}
                      onChangeIce={onChangeIce}
                      variant="story"
                    />
                  </div>
                )}

                {/* Locked action bar: Ingredients | + Add to cart | 3D ↗ */}
                <div
                  className={`flex flex-wrap items-center gap-1.5 sm:gap-2.5 ${
                    inSummary ? 'pointer-events-none' : 'pointer-events-auto'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`story-ingredients-toggle-${activeId}`}
                    aria-expanded={mobileCardOpen}
                    aria-controls={`story-beat-card-${activeId}`}
                    onClick={() => setMobileCardOpen((open) => !open)}
                    className={`group relative inline-flex min-h-[36px] sm:min-h-[38px] items-center justify-center rounded-none px-3.5 sm:px-4 py-1.5 whitespace-nowrap shrink-0 font-editorial text-[12.5px] sm:text-[13.5px] font-medium tracking-[0.06em] transition-[color,background,transform,box-shadow] duration-150 ease-out active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5b378] motion-reduce:transition-none ${
                      mobileCardOpen
                        ? 'bg-[linear-gradient(135deg,rgba(62,43,21,0.9)_0%,rgba(18,14,10,0.95)_100%)] text-[#f7dca8]'
                        : 'bg-[linear-gradient(135deg,rgba(26,19,12,0.78)_0%,rgba(10,12,17,0.88)_100%)] text-[#fbf2e2] hover:text-[#f7dca8]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-0 right-0 h-[11px] w-[16px] border-t-[1.5px] border-r-[1.5px] ${
                        mobileCardOpen ? 'border-[#f5d393]' : 'border-[#e5b378]'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-[2.5px] right-[2.5px] h-[6px] w-[9px] border-t border-r ${
                        mobileCardOpen ? 'border-[#f5d393]/75' : 'border-[#d0a473]/55'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-0 left-0 h-[11px] w-[16px] border-b-[1.5px] border-l-[1.5px] ${
                        mobileCardOpen ? 'border-[#f5d393]' : 'border-[#e5b378]'
                      }`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-[2.5px] left-[2.5px] h-[6px] w-[9px] border-b border-l ${
                        mobileCardOpen ? 'border-[#f5d393]/75' : 'border-[#d0a473]/55'
                      }`}
                    />
                    <span>Ingredients</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`story-mobile-add-${activeId}`}
                    onClick={() => handleAdd(activeId)}
                    aria-label={`Add ${activeItem.name} to cart`}
                    className="inline-flex min-h-[36px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#e5b378] hover:bg-[#ecc28f] px-3.5 sm:px-4 py-1.5 text-[12px] sm:text-[12.5px] font-bold text-[#14100a] whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f4ef] motion-reduce:transition-none"
                  >
                    {activeAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                        <span>Added to cart</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                        <span>Add to cart</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid={`story-mobile-3d-${activeId}`}
                    onClick={() => onOpenInShowcase(activeId)}
                    aria-label={`Open ${activeItem.name} in 3D studio`}
                    className="inline-flex min-h-[36px] sm:min-h-[38px] items-center gap-1 rounded-lg border border-[#f5f4ef]/15 bg-white/[0.06] hover:bg-white/[0.12] px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-[12px] font-semibold text-[#f5f4ef]/90 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378]"
                  >
                    <span>3D</span>
                    <ArrowUpRight className="w-3 h-3 text-[#e5b378]" aria-hidden="true" />
                  </button>

                  {activeQty > 0 && (
                    <span className="text-[11px] font-semibold text-[#e5b378] whitespace-nowrap tabular-nums">
                      {activeQty} in bag
                    </span>
                  )}
                </div>
              </div>

              {!hasScrolled && (
                <div
                  aria-hidden="true"
                  className="hidden md:flex items-center gap-2 text-[11.5px] font-mono tracking-[0.08em] uppercase text-[#f5f4ef]/65 shrink-0"
                >
                  <ArrowDown className="w-3.5 h-3.5 text-[#e5b378] animate-bounce motion-reduce:animate-none" />
                  <span className="lg:hidden">Scroll to rotate in 360°</span>
                  <span className="hidden lg:inline">Scroll to rotate &amp; explore layers</span>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Final Full Menu Summary */}
      <section
        id="story-summary"
        ref={summaryRef}
        data-testid="story-summary"
        aria-labelledby="story-summary-heading"
        className="relative z-30 min-h-screen bg-[#0b0e14] border-t border-white/[0.1] px-5 sm:px-8 pt-24 pb-20 pr-14 sm:pr-20"
      >
        <div className="mx-auto max-w-[1160px]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08] mb-8">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e8be84]">
                Complete Collection · {FLAVOR_ORDER.length} Items
              </p>
              <h2
                id="story-summary-heading"
                className="mt-1.5 font-display text-[clamp(1.8rem,3.4vw,2.8rem)] font-bold uppercase tracking-[-0.02em] leading-none text-white"
              >
                Menu Summary
              </h2>
              <p className="mt-2 font-editorial italic text-[17px] text-white/70">
                Every chilled craft drink and slow-cooked dum biryani, ready to add to your bag.
              </p>
            </div>

            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-white/15 bg-[#121620] hover:bg-[#1a202e] px-4 py-2 text-[13px] font-semibold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84]"
            >
              Back to Menu
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FLAVOR_ORDER.map((id) => {
              const item = FLAVORS[id];
              const qty = cart[id] ?? 0;
              const added = Boolean(justAdded[id]);
              const isFood = item.category === 'biryani' || item.category === 'momos';

              return (
                <article
                  key={id}
                  data-testid={`story-summary-item-${id}`}
                  className="flex flex-col justify-between rounded-2xl bg-[#121620] border border-white/[0.08] p-5 hover:border-[#d0a473]/35 transition-colors motion-reduce:transition-none"
                >
                  <div>
                    <div
                      className={`w-full h-36 rounded-xl border border-white/[0.06] overflow-hidden mb-4 flex items-center justify-center ${
                        isFood ? 'bg-[#0e1118]' : 'bg-[#0c0f16]'
                      }`}
                    >
                      <img
                        src={thumbnails[id]}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className={
                          isFood
                            ? 'h-full w-full object-cover object-center'
                            : 'h-30 w-24 object-contain'
                        }
                      />
                    </div>

                    <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.15em] text-[#e8be84]">
                      {item.category === 'spirits' ? 'Spirits' : isFood ? 'Food' : 'Beverage'} · {item.shortNote}
                    </p>
                    <h3 className="mt-1 font-manrope text-[18px] font-bold text-white leading-tight">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-[13px] leading-snug text-white/62 line-clamp-2">
                      {item.tagline}
                    </p>
                    <p className="mt-2 text-[12px] text-white/48">
                      {item.volumeLabel}
                      {qty > 0 && (
                        <span className="ml-2 font-semibold text-[#e8be84] tabular-nums">
                          {qty} in bag
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-white/[0.07] flex items-center justify-between gap-2.5">
                    <span className="text-[19px] font-bold text-white tabular-nums">
                      {formatInr(getEffectivePrice(id, priceOverrides))}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenInShowcase(id)}
                        aria-label={`Open ${item.name} in 3D showcase`}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/14 bg-white/[0.04] hover:bg-white/[0.1] px-2.5 py-1.5 text-[12px] font-semibold text-white/85 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8be84]"
                      >
                        <span>3D</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-testid={`story-summary-add-${id}`}
                        onClick={() => handleAdd(id)}
                        aria-label={`Add ${item.name} to cart`}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] px-3.5 py-1.5 text-[12.5px] font-bold text-[#14100a] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none"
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
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
