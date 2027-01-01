import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  FLAVORS,
  FLAVOR_ORDER,
  type FlavorCategory,
  type FlavorId,
  type NavSectionId,
} from './data/flavors';
import { filterFlavorIdsByCategory } from './three/sodaPhysics';
import { computeCartSummary, computeDashDirection } from './utils/sliderMotion';
import { useDining } from './dining/useDining';
import { buildEffectiveMenu } from './dining/orders';
import type { DiningSubRoute } from './dining/DiningPage';
import { TABLES } from './dining/config';
import type { StorySceneControl } from './components/SodaSceneCanvas';
import { readRenderQualityMode, type RenderQualityMode } from './perf';
import Header from './components/Header';
import LandingView from './components/LandingView';
import ScrollStoryView from './components/ScrollStoryView';
import HeroOverlay from './components/HeroOverlay';
import ControlsDock from './components/ControlsDock';
import LegalAgeGateModal from './components/LegalAgeGateModal';
import {
  clampIceCubes,
  confirmLegalAgeSession,
  DEFAULT_ICE_CUBES,
  DEFAULT_SPIRIT_ID,
  getCartLineKey,
  hasLegalAgeConfirmed,
  normalizeOrderOptions,
  type OrderItemOptions,
  type ShowcaseCartLine,
  type SpiritId,
} from './data/spiritConfig';
import IngredientCalloutOverlay, {
  type CalloutFrameUpdater,
} from './components/IngredientCalloutOverlay';
import { SectionDrawer, ShopModal, ContactModal } from './components/SectionDrawer';
import {
  BAMBOO_UNVEIL_SKIN_ID,
  BIRIYANI_FLAVOR_ID,
  CAMPA_COLA_CAN_FLAVOR_ID,
  CAMPA_ORANGE_FLAVOR_ID,
  CAMPA_VIOLET_BLOOM_SKIN_ID,
  COFFEE_FLAVOR_ID,
  DUM_REVEAL_SKIN_ID,
  DYNASTY_LANTERN_SKIN_ID,
  EMERALD_SOVEREIGN_SKIN_ID,
  GLACIAL_SHATTER_SKIN_ID,
  MIDNIGHT_CAFE_SKIN_ID,
  MOMO_CHILLI_OIL_CASCADE_SKIN_ID,
  MOMO_FLAVOR_ID,
  MOMOS_FLAVOR_ID,
  NAGPUR_SUNRISE_SKIN_ID,
  ORCHARD_STORM_SKIN_ID,
  ROAST_VORTEX_SKIN_ID,
  ZERO_LIME_FLAVOR_ID,
  getCatalogById,
  getCatalogForItem,
  getCatalogIds,
  parseSkinFromUrlSearch,
  readEquippedSkinId,
  writeEquippedSkinId,
  type SkinPerfSnapshot,
} from './skins/catalog';
import type { OrchardStormController } from './orchardStorm/OrchardStormController';
import type { DumRevealController } from './dumReveal/DumRevealController';
import type { BambooUnveilController } from './bambooUnveil/BambooUnveilController';
import type { DynastyLanternController } from './dynastyLantern/DynastyLanternController';
import type { GlacialShatterController } from './glacialShatter/GlacialShatterController';
import type { EmeraldSovereignController } from './emeraldSovereign/EmeraldSovereignController';
import type { MomoCascadeController } from './momoCascade/MomoCascadeController';
import {
  computeThemeWipeGeometry,
  type HomeThemeMode,
  type ThemeWipeOrigin,
} from './components/themeDotMath';
import { createDefaultCanAnchor, type RoastCanAnchor } from './roast/simulation';
import { createCardCanThumbnailDataUrl } from './utils/cardThumbnails';

import {
  readStoredBotanicals,
  writeStoredBotanicals,
  readStoredQuality,
  type QualityPreference,
} from './studio/qualityGovernor';
import { exportCanvasPhoto, playProceduralFizz, triggerHapticTap } from './studio/extras';
import type { CampaStudioController, StudioStatusSnapshot } from './studio/StudioController';
import SakuraPetalOverlay from './skins/SakuraPetalOverlay';
import SkinsPanel from './skins/SkinsPanel';
import AppLoader from './components/AppLoader';
import { lazyWithRetry } from './utils/lazyRetry';

const SodaSceneCanvas = lazyWithRetry(() => import('./components/SodaSceneCanvas'));
const DiningPage = lazyWithRetry(() => import('./dining/DiningPage'));
const RoastVortexOverlay = lazyWithRetry(() => import('./roast/RoastVortexOverlay'));
const CafeGlassOverlay = lazyWithRetry(() => import('./cafe/CafeGlassOverlay'));
const SkinTurnaroundView = lazyWithRetry(() => import('./skins/SkinTurnaroundView'));
const SkinPerfOverlay = import.meta.env.DEV
  ? lazyWithRetry(() => import('./skins/SkinPerfOverlay'))
  : null;
const StudioDebugPanel = import.meta.env.DEV
  ? lazyWithRetry(() => import('./studio/StudioDebugPanel'))
  : null;

type ViewMode = 'landing' | 'showcase' | 'dining' | 'story' | 'turnaround';

interface ParsedRoute {
  viewMode: ViewMode;
  category: FlavorCategory;
  storyFlavor: FlavorId | null;
  dining: DiningSubRoute;
}

function parseFlavorId(candidate: string | undefined): FlavorId | null {
  if (!candidate) return null;
  return FLAVOR_ORDER.find((id) => id.toLowerCase() === candidate.toLowerCase()) ?? null;
}

function readInitialRoute(): ParsedRoute {
  if (typeof window === 'undefined') {
    return {
      viewMode: 'landing',
      category: 'all',
      storyFlavor: null,
      dining: { role: 'customer', tableId: null },
    };
  }
  const hash = window.location.hash;
  const lower = hash.toLowerCase();
  if (lower === '#showcase') {
    return {
      viewMode: 'showcase',
      category: 'all',
      storyFlavor: null,
      dining: { role: 'customer', tableId: null },
    };
  }
  if (lower === '#beverages' || lower === '#drinks') {
    return {
      viewMode: 'showcase',
      category: 'drinks',
      storyFlavor: null,
      dining: { role: 'customer', tableId: null },
    };
  }
  if (lower === '#food' || lower === '#biryani') {
    return {
      viewMode: 'showcase',
      category: 'biryani',
      storyFlavor: null,
      dining: { role: 'customer', tableId: null },
    };
  }
  if (lower === '#momos' || lower === '#momo') {
    return {
      viewMode: 'showcase',
      category: 'momos',
      storyFlavor: null,
      dining: { role: 'customer', tableId: null },
    };
  }
  if (lower === '#spirits' || lower === '#spirit') {
    return {
      viewMode: 'showcase',
      category: 'spirits',
      storyFlavor: null,
      dining: { role: 'customer', tableId: null },
    };
  }
  if (lower === '#skin-turnaround') {
    return {
      viewMode: 'turnaround',
      category: 'all',
      storyFlavor: null,
      dining: { role: 'customer', tableId: null },
    };
  }
  if (lower === '#story' || lower.startsWith('#story/')) {
    const rawId = hash.slice('#story'.length).replace(/^\//, '').trim();
    return {
      viewMode: 'story',
      category: 'all',
      storyFlavor: parseFlavorId(rawId),
      dining: { role: 'customer', tableId: null },
    };
  }
  if (lower.startsWith('#dine/')) {
    const parts = lower.replace(/^#dine\/?/, '').split('/').filter(Boolean);
    if (parts[0] === 'customer') {
      const candidateTable = parts[1] ?? null;
      const validTable =
        candidateTable && TABLES.some((t) => t.id === candidateTable)
          ? candidateTable
          : null;
      return {
        viewMode: 'dining',
        category: 'all',
        storyFlavor: null,
        dining: { role: 'customer', tableId: validTable },
      };
    }
    if (parts[0] === 'restaurant') {
      return {
        viewMode: 'dining',
        category: 'all',
        storyFlavor: null,
        dining: { role: 'restaurant', tableId: null },
      };
    }
  }
  return {
    viewMode: 'landing',
    category: 'all',
    storyFlavor: null,
    dining: { role: 'customer', tableId: null },
  };
}

function diningRouteToHash(route: DiningSubRoute): string {
  if (route.role === 'customer') {
    return route.tableId ? `#dine/customer/${route.tableId}` : '#dine/customer';
  }
  return '#dine/restaurant';
}

function updateUrlHash(nextHash: string) {
  if (typeof window === 'undefined') return;
  try {
    if (window.location.hash !== nextHash) {
      window.history.pushState(
        null,
        '',
        nextHash || window.location.pathname + window.location.search
      );
    }
  } catch {
    // Ignore history restrictions in sandboxed environments
  }
}

export default function App() {
  const initialRoute = useMemo(() => readInitialRoute(), []);
  const [viewMode, setViewMode] = useState<ViewMode>(initialRoute.viewMode);
  const [cartAnnouncement, setCartAnnouncement] = useState('');
  const [diningRoute, setDiningRoute] = useState<DiningSubRoute>(initialRoute.dining);
  const [showcaseCategory, setShowcaseCategory] = useState<FlavorCategory>(initialRoute.category);
  const [flavor, setFlavor] = useState<FlavorId>(() => {
    if (typeof window !== 'undefined' && initialRoute.viewMode === 'showcase') {
      const urlSkin = parseSkinFromUrlSearch(window.location.search, getCatalogIds());
      const urlItem = urlSkin ? getCatalogById(urlSkin)?.targetItemId : null;
      if (urlItem) return urlItem as FlavorId;
    }
    if (initialRoute.viewMode === 'story' && initialRoute.storyFlavor) {
      return initialRoute.storyFlavor;
    }
    if (initialRoute.category === 'momos') {
      return 'momo';
    }
    if (initialRoute.category === 'spirits') {
      return 'spirit';
    }
    if (initialRoute.category === 'biryani' || initialRoute.viewMode === 'dining') {
      return 'biriyani';
    }
    return 'classic';
  });
  const [entranceSignal, setEntranceSignal] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [activeSection, setActiveSection] = useState<NavSectionId>('home');
  const [, setIsSwitching] = useState(false);
  const [tableView, setTableView] = useState(true);
  const [autoSpin, setAutoSpin] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [botanicalsEnabled, setBotanicalsEnabled] = useState<boolean>(() => readStoredBotanicals());
  const [studioCinematic, setStudioCinematic] = useState(true);
  const [audioFizzEnabled, setAudioFizzEnabled] = useState(false);
  const [studioQualityPref, setStudioQualityPref] = useState<QualityPreference>(() =>
    readStoredQuality()
  );
  const [studioStatus, setStudioStatus] = useState<StudioStatusSnapshot | null>(null);
  const [studioDebugOpen, setStudioDebugOpen] = useState<boolean>(
    () => import.meta.env.DEV && typeof window !== 'undefined' && window.location.hash.toLowerCase() === '#studio-debug'
  );
  const [reduceEffects, setReduceEffects] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [qualityMode, setQualityMode] = useState<RenderQualityMode>(() => readRenderQualityMode());
  const [resetSignal, setResetSignal] = useState(0);
  const [shopOpen, setShopOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [skinsOpen, setSkinsOpen] = useState(false);
  const [spiritChoice, setSpiritChoice] = useState<SpiritId>(DEFAULT_SPIRIT_ID);
  const [iceCubes, setIceCubes] = useState<number>(DEFAULT_ICE_CUBES);
  const [spiritAudioMuted, setSpiritAudioMuted] = useState<boolean>(true);
  const [legalAgePendingAction, setLegalAgePendingAction] = useState<(() => void) | null>(null);
  const [skinCartPulseSignal, setSkinCartPulseSignal] = useState(0);
  const [skinPortraits, setSkinPortraits] = useState<Record<string, string>>({});
  const [skinPerfStats, setSkinPerfStats] = useState<SkinPerfSnapshot | null>(null);
  const [nagpurDuskTextAlpha, setNagpurDuskTextAlpha] = useState(0);
  const [orchardUiAlpha, setOrchardUiAlpha] = useState(1);
  const [orchardSunsetTextAlpha, setOrchardSunsetTextAlpha] = useState(0);
  const [orchardMuted, setOrchardMuted] = useState(true);
  const [roastDuskTextAlpha, setRoastDuskTextAlpha] = useState(0);
  const [cafeStayTextAlpha, setCafeStayTextAlpha] = useState(0);
  const [dumUiAlpha, setDumUiAlpha] = useState(1);
  const [dumOutroTextAlpha, setDumOutroTextAlpha] = useState(0);
  const [dumMuted, setDumMuted] = useState(true);
  const [bambooUiAlpha, setBambooUiAlpha] = useState(1);
  const [bambooOutroTextAlpha, setBambooOutroTextAlpha] = useState(0);
  const [bambooMuted, setBambooMuted] = useState(true);
  const [dynastyUiAlpha, setDynastyUiAlpha] = useState(1);
  const [dynastyOutroTextAlpha, setDynastyOutroTextAlpha] = useState(0);
  const [dynastyMuted, setDynastyMuted] = useState(true);
  const [glacialUiAlpha, setGlacialUiAlpha] = useState(1);
  const [glacialMuted, setGlacialMuted] = useState(true);
  const [emeraldUiAlpha, setEmeraldUiAlpha] = useState(1);
  const [emeraldMuted, setEmeraldMuted] = useState(true);
  const [momoUiAlpha, setMomoUiAlpha] = useState(1);
  const [momoMuted, setMomoMuted] = useState(true);
  const [homeTheme, setHomeTheme] = useState<HomeThemeMode>(() => {
    try {
      return typeof window !== 'undefined' &&
        window.localStorage.getItem('resutoran_home_theme') === 'light'
        ? 'light'
        : 'dark';
    } catch {
      return 'dark';
    }
  });
  const themeWipeGenRef = useRef(0);
  const handleToggleHomeTheme = useCallback(
    (origin?: ThemeWipeOrigin) => {
      const commitToggle = () => {
        setHomeTheme((prev) => {
          const next: HomeThemeMode = prev === 'dark' ? 'light' : 'dark';
          try {
            window.localStorage.setItem('resutoran_home_theme', next);
          } catch {
            // ignore storage errors
          }
          return next;
        });
      };

      const docWithTransition =
        typeof document !== 'undefined'
          ? (document as Document & {
              startViewTransition?: (callback: () => void) => {
                ready: Promise<void>;
                finished: Promise<void>;
              };
            })
          : null;

      if (
        !docWithTransition?.startViewTransition ||
        reduceEffects ||
        viewMode !== 'landing' ||
        typeof window === 'undefined'
      ) {
        commitToggle();
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const { cx, cy, endRadius } = computeThemeWipeGeometry(
        origin?.x ?? vw - 180,
        origin?.y ?? 36,
        vw,
        vh
      );

      const gen = ++themeWipeGenRef.current;
      document.documentElement.classList.add('theme-wipe-active');

      const transition = docWithTransition.startViewTransition(() => {
        flushSync(() => {
          commitToggle();
        });
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${cx}px ${cy}px)`,
                `circle(${endRadius}px at ${cx}px ${cy}px)`,
              ],
            },
            {
              duration: 600,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        })
        .catch(() => {
          // ignore interrupted view transitions
        });

      transition.finished.finally(() => {
        if (themeWipeGenRef.current === gen) {
          document.documentElement.classList.remove('theme-wipe-active');
        }
      });
    },
    [reduceEffects, viewMode]
  );
  const roastCanAnchorRef = useRef<RoastCanAnchor>(createDefaultCanAnchor(1280, 720));
  const orchardControllerRef = useRef<OrchardStormController | null>(null);
  const dumControllerRef = useRef<DumRevealController | null>(null);
  const bambooControllerRef = useRef<BambooUnveilController | null>(null);
  const dynastyControllerRef = useRef<DynastyLanternController | null>(null);
  const glacialControllerRef = useRef<GlacialShatterController | null>(null);
  const emeraldControllerRef = useRef<EmeraldSovereignController | null>(null);
  const momoControllerRef = useRef<MomoCascadeController | null>(null);
  const [equippedSkins, setEquippedSkins] = useState<Partial<Record<FlavorId, string | null>>>(() => {
    const validIds = getCatalogIds();
    const urlSkin =
      typeof window !== 'undefined'
        ? parseSkinFromUrlSearch(window.location.search, validIds)
        : null;
    const urlSkinItem = urlSkin ? getCatalogById(urlSkin)?.targetItemId ?? null : null;
    const savedBlue = readEquippedSkinId(ZERO_LIME_FLAVOR_ID, validIds);
    const savedCampa = readEquippedSkinId(CAMPA_COLA_CAN_FLAVOR_ID, validIds);
    const savedOrange = readEquippedSkinId(CAMPA_ORANGE_FLAVOR_ID, validIds);
    const savedCoffee = readEquippedSkinId(COFFEE_FLAVOR_ID, validIds);
    const savedBiriyani = readEquippedSkinId(BIRIYANI_FLAVOR_ID, validIds);
    const savedMomos = readEquippedSkinId(MOMOS_FLAVOR_ID, validIds);
    const savedMomo = readEquippedSkinId(MOMO_FLAVOR_ID, validIds);
    const chosenBlue = urlSkinItem === ZERO_LIME_FLAVOR_ID ? urlSkin : savedBlue;
    const chosenCampa = urlSkinItem === CAMPA_COLA_CAN_FLAVOR_ID ? urlSkin : savedCampa;
    const chosenOrange = urlSkinItem === CAMPA_ORANGE_FLAVOR_ID ? urlSkin : savedOrange;
    const chosenCoffee = urlSkinItem === COFFEE_FLAVOR_ID ? urlSkin : savedCoffee;
    const chosenBiriyani = urlSkinItem === BIRIYANI_FLAVOR_ID ? urlSkin : savedBiriyani;
    const chosenMomos = urlSkinItem === MOMOS_FLAVOR_ID ? urlSkin : savedMomos;
    const chosenMomo = urlSkinItem === MOMO_FLAVOR_ID ? urlSkin : savedMomo;
    const initial: Partial<Record<FlavorId, string | null>> = {};
    if (chosenBlue) initial[ZERO_LIME_FLAVOR_ID] = chosenBlue;
    if (chosenCampa) initial[CAMPA_COLA_CAN_FLAVOR_ID] = chosenCampa;
    if (chosenOrange) initial[CAMPA_ORANGE_FLAVOR_ID] = chosenOrange;
    if (chosenCoffee) initial[COFFEE_FLAVOR_ID] = chosenCoffee;
    if (chosenBiriyani) initial[BIRIYANI_FLAVOR_ID] = chosenBiriyani;
    if (chosenMomos) initial[MOMOS_FLAVOR_ID] = chosenMomos;
    if (chosenMomo) initial[MOMO_FLAVOR_ID] = chosenMomo;
    return initial;
  });
  const [orchardApplyToken, setOrchardApplyToken] = useState<number>(() =>
    equippedSkins[CAMPA_ORANGE_FLAVOR_ID] === ORCHARD_STORM_SKIN_ID ? 1 : 0
  );
  const [roastApplyToken, setRoastApplyToken] = useState<number>(() =>
    equippedSkins[COFFEE_FLAVOR_ID] === ROAST_VORTEX_SKIN_ID ? 1 : 0
  );
  const [cafeApplyToken, setCafeApplyToken] = useState<number>(() =>
    equippedSkins[COFFEE_FLAVOR_ID] === MIDNIGHT_CAFE_SKIN_ID ? 1 : 0
  );
  const [dumApplyToken, setDumApplyToken] = useState<number>(() =>
    equippedSkins[BIRIYANI_FLAVOR_ID] === DUM_REVEAL_SKIN_ID ? 1 : 0
  );
  const [bambooApplyToken, setBambooApplyToken] = useState<number>(() =>
    equippedSkins[MOMOS_FLAVOR_ID] === BAMBOO_UNVEIL_SKIN_ID ? 1 : 0
  );
  const [dynastyApplyToken, setDynastyApplyToken] = useState<number>(() =>
    equippedSkins[MOMOS_FLAVOR_ID] === DYNASTY_LANTERN_SKIN_ID ? 1 : 0
  );
  const [glacialApplyToken, setGlacialApplyToken] = useState<number>(() =>
    equippedSkins[CAMPA_COLA_CAN_FLAVOR_ID] === GLACIAL_SHATTER_SKIN_ID ? 1 : 0
  );
  const [emeraldApplyToken, setEmeraldApplyToken] = useState<number>(() =>
    equippedSkins[CAMPA_COLA_CAN_FLAVOR_ID] === EMERALD_SOVEREIGN_SKIN_ID ? 1 : 0
  );
  const [momoApplyToken, setMomoApplyToken] = useState<number>(() =>
    equippedSkins[MOMO_FLAVOR_ID] === MOMO_CHILLI_OIL_CASCADE_SKIN_ID ? 1 : 0
  );
  const [cartLinesMap, setCartLinesMap] = useState<Record<string, ShowcaseCartLine>>({});
  const [sceneMounted, setSceneMounted] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduceEffects(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Only mount the heavy 3D WebGL scene when showcase or scroll story view is active (keeps menu & dining instant)
  useEffect(() => {
    if ((viewMode !== 'showcase' && viewMode !== 'story') || sceneMounted) return;
    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        if (!cancelled) setSceneMounted(true);
      }, 0);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [viewMode, sceneMounted]);

  const cartButtonRef = useRef<HTMLButtonElement | null>(null);
  const badgeRef = useRef<HTMLSpanElement | null>(null);
  const calloutUpdaterRef = useRef<CalloutFrameUpdater | null>(null);
  const studioControllerRef = useRef<CampaStudioController | null>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const storyControlRef = useRef<StorySceneControl>({
    active: initialRoute.viewMode === 'story',
    spinDeg: 0,
    explode: 0,
  });
  const storyWakeRef = useRef<((durationMs?: number) => void) | null>(null);

  useEffect(() => {
    if (viewMode === 'story') {
      storyControlRef.current.active = true;
    } else {
      storyControlRef.current.active = false;
      storyControlRef.current.spinDeg = 0;
      storyControlRef.current.explode = 0;
    }
  }, [viewMode]);

  const registerCalloutUpdater = useCallback((fn: CalloutFrameUpdater | null) => {
    calloutUpdaterRef.current = fn;
  }, []);

  const dining = useDining({
    isRestaurantActive: viewMode === 'dining' && diningRoute.role === 'restaurant',
  });

  const activeOrder = useMemo(
    () => filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, showcaseCategory),
    [showcaseCategory]
  );

  const cartLines = useMemo<ShowcaseCartLine[]>(() => {
    const entries = Object.values(cartLinesMap).filter((l) => l.qty > 0);
    entries.sort((a, b) => {
      const idxA = FLAVOR_ORDER.indexOf(a.itemId);
      const idxB = FLAVOR_ORDER.indexOf(b.itemId);
      if (idxA !== idxB) return idxA - idxB;
      return a.key.localeCompare(b.key);
    });
    return entries;
  }, [cartLinesMap]);

  const cart = useMemo<Partial<Record<FlavorId, number>>>(() => {
    const agg: Partial<Record<FlavorId, number>> = {};
    cartLines.forEach((line) => {
      agg[line.itemId] = (agg[line.itemId] ?? 0) + line.qty;
    });
    return agg;
  }, [cartLines]);

  const effectiveMenu = useMemo(
    () => buildEffectiveMenu(dining.priceOverrides),
    [dining.priceOverrides]
  );

  const cartSummary = useMemo(
    () => computeCartSummary(cart, effectiveMenu),
    [cart, effectiveMenu]
  );

  useEffect(() => {
    document.body.dataset.viewMode = viewMode;
    document.body.dataset.showcaseCategory = showcaseCategory;
    document.body.dataset.flavor = flavor;
    document.body.dataset.canExploded = String(exploded);
    document.body.dataset.tableView = String(tableView);
    document.body.dataset.botanicals = String(botanicalsEnabled);
    document.body.dataset.reduceEffects = String(reduceEffects);
    document.body.dataset.cartCount = String(cartSummary.totalItems);
  }, [
    viewMode,
    showcaseCategory,
    flavor,
    exploded,
    tableView,
    botanicalsEnabled,
    reduceEffects,
    cartSummary.totalItems,
  ]);

  // Keep browser Back/Forward and manual hash links in sync
  useEffect(() => {
    const onHashOrPop = () => {
      const route = readInitialRoute();
      setShowcaseCategory(route.category);
      setDiningRoute(route.dining);
      if (route.viewMode === 'showcase') {
        const order = filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, route.category);
        setFlavor(order[0] ?? 'classic');
        setActiveSection('home');
        setExploded(false);
        setEntranceSignal((n) => n + 1);
      } else if (route.viewMode === 'story') {
        setFlavor(route.storyFlavor ?? FLAVOR_ORDER[0]);
        setAutoSpin(false);
        setActiveSection('home');
        setShopOpen(false);
        setContactOpen(false);
        setExploded(false);
        setEntranceSignal((n) => n + 1);
      } else if (route.viewMode === 'dining') {
        setFlavor('biriyani');
        setAutoSpin(false);
        setActiveSection('home');
        setShopOpen(false);
        setContactOpen(false);
        setExploded(false);
      } else {
        setActiveSection('home');
        setShopOpen(false);
        setContactOpen(false);
        setExploded(false);
      }
      setViewMode(route.viewMode);
    };
    window.addEventListener('popstate', onHashOrPop);
    window.addEventListener('hashchange', onHashOrPop);
    return () => {
      window.removeEventListener('popstate', onHashOrPop);
      window.removeEventListener('hashchange', onHashOrPop);
    };
  }, []);

  // Escape closes global modals/drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (legalAgePendingAction) setLegalAgePendingAction(null);
      else if (skinsOpen) setSkinsOpen(false);
      else if (shopOpen) setShopOpen(false);
      else if (contactOpen) setContactOpen(false);
      else if (activeSection !== 'home') setActiveSection('home');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalAgePendingAction, skinsOpen, shopOpen, contactOpen, activeSection]);

  const handleSelectFlavor = useCallback(
    (next: FlavorId, explicitDirection?: 1 | -1) => {
      if (next === flavor) return;
      const order = activeOrder.includes(next) ? activeOrder : FLAVOR_ORDER;
      const dir =
        explicitDirection ??
        computeDashDirection(order.indexOf(flavor), order.indexOf(next));
      setSlideDirection(dir);
      setFlavor(next);
    },
    [flavor, activeOrder]
  );

  const handleEnterShowcaseFromLanding = useCallback(
    (id: FlavorId) => {
      setShowcaseCategory('all');
      setSlideDirection(
        computeDashDirection(FLAVOR_ORDER.indexOf(flavor), FLAVOR_ORDER.indexOf(id))
      );
      setFlavor(id);
      setActiveSection('home');
      setExploded(false);
      setEntranceSignal((n) => n + 1);
      setViewMode('showcase');
      updateUrlHash('#showcase');
    },
    [flavor]
  );

  const handleOpenCategoryShowcase = useCallback(
    (category: 'drinks' | 'biryani' | 'momos' | 'spirits') => {
      const order = filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, category);
      const firstItem =
        order[0] ??
        (category === 'momos'
          ? 'momo'
          : category === 'biryani'
          ? 'biriyani'
          : category === 'spirits'
          ? 'spirit'
          : 'classic');
      setShowcaseCategory(category);
      setFlavor(firstItem);
      setSlideDirection(1);
      setActiveSection('home');
      setExploded(false);
      setShopOpen(false);
      setContactOpen(false);
      setEntranceSignal((n) => n + 1);
      setViewMode('showcase');
      updateUrlHash(
        category === 'drinks'
          ? '#beverages'
          : category === 'momos'
          ? '#momos'
          : category === 'spirits'
          ? '#spirits'
          : '#food'
      );
    },
    []
  );

  const handleOpenDining = useCallback(
    (role: 'customer' | 'restaurant' = 'customer') => {
      const nextRoute: DiningSubRoute = { role, tableId: null };
      setDiningRoute(nextRoute);
      setFlavor('biriyani');
      setAutoSpin(false);
      setExploded(false);
      setActiveSection('home');
      setShopOpen(false);
      setContactOpen(false);
      setViewMode('dining');
      updateUrlHash(diningRouteToHash(nextRoute));
    },
    []
  );

  const handleNavigateDining = useCallback((next: DiningSubRoute) => {
    setDiningRoute(next);
    setViewMode('dining');
    updateUrlHash(diningRouteToHash(next));
  }, []);

  const handleOpenItemStory = useCallback(
    (id: FlavorId) => {
      setShowcaseCategory('all');
      setSlideDirection(
        computeDashDirection(FLAVOR_ORDER.indexOf(flavor), FLAVOR_ORDER.indexOf(id))
      );
      setFlavor(id);
      setAutoSpin(false);
      setActiveSection('home');
      setShopOpen(false);
      setContactOpen(false);
      setExploded(false);
      setEntranceSignal((n) => n + 1);
      setViewMode('story');
      updateUrlHash(`#story/${id}`);
    },
    [flavor]
  );

  const handleOpenStory = useCallback(() => {
    setShowcaseCategory('all');
    setFlavor(FLAVOR_ORDER[0]);
    setSlideDirection(1);
    setAutoSpin(false);
    setExploded(false);
    setActiveSection('home');
    setShopOpen(false);
    setContactOpen(false);
    setEntranceSignal((n) => n + 1);
    setViewMode('story');
    updateUrlHash('#story');
  }, []);

  const handleReturnToLanding = useCallback(() => {
    setActiveSection('home');
    setShopOpen(false);
    setContactOpen(false);
    setExploded(false);
    setViewMode('landing');
    updateUrlHash('');
  }, []);

  const commitAddToCart = useCallback(
    (id: FlavorId, resolvedOptions?: OrderItemOptions) => {
      const lineKey = getCartLineKey(id, resolvedOptions);
      setCartLinesMap((prev) => {
        const existing = prev[lineKey];
        const nextQty = Math.min(99, (existing?.qty ?? 0) + 1);
        return {
          ...prev,
          [lineKey]: {
            key: lineKey,
            itemId: id,
            qty: nextQty,
            options: resolvedOptions,
          },
        };
      });
      setCartAnnouncement(`Added ${FLAVORS[id].name} to cart.`);
      if (id === ZERO_LIME_FLAVOR_ID) {
        setSkinCartPulseSignal((n) => n + 1);
      }
      if (id === 'campaColaCan') {
        triggerHapticTap(reduceEffects);
        if (audioFizzEnabled) playProceduralFizz(0.2);
      }
    },
    [reduceEffects, audioFizzEnabled]
  );

  const handleAddToCart = useCallback(
    (id: FlavorId, explicitOptions?: OrderItemOptions) => {
      const resolvedOptions =
        id === 'spirit'
          ? normalizeOrderOptions(id, explicitOptions ?? { spirit: spiritChoice, iceCubes })
          : undefined;
      if (id === 'spirit' && !hasLegalAgeConfirmed()) {
        setLegalAgePendingAction(() => () => commitAddToCart(id, resolvedOptions));
        return;
      }
      commitAddToCart(id, resolvedOptions);
    },
    [spiritChoice, iceCubes, commitAddToCart]
  );

  const handleSelectSkin = useCallback((itemId: FlavorId, skinId: string | null) => {
    setEquippedSkins((prev) => {
      const next = { ...prev, [itemId]: skinId };
      writeEquippedSkinId(itemId, skinId);
      return next;
    });
    if (itemId === CAMPA_ORANGE_FLAVOR_ID && skinId === ORCHARD_STORM_SKIN_ID) {
      setOrchardApplyToken((n) => n + 1);
      setSkinsOpen(false);
    } else if (itemId === COFFEE_FLAVOR_ID && skinId === ROAST_VORTEX_SKIN_ID) {
      setRoastApplyToken((n) => n + 1);
      setSkinsOpen(false);
    } else if (itemId === COFFEE_FLAVOR_ID && skinId === MIDNIGHT_CAFE_SKIN_ID) {
      setCafeApplyToken((n) => n + 1);
      setSkinsOpen(false);
    } else if (itemId === BIRIYANI_FLAVOR_ID && skinId === DUM_REVEAL_SKIN_ID) {
      setDumApplyToken((n) => n + 1);
      setSkinsOpen(false);
    } else if (itemId === MOMOS_FLAVOR_ID && skinId === BAMBOO_UNVEIL_SKIN_ID) {
      setBambooApplyToken((n) => n + 1);
      setSkinsOpen(false);
    } else if (itemId === MOMOS_FLAVOR_ID && skinId === DYNASTY_LANTERN_SKIN_ID) {
      setDynastyApplyToken((n) => n + 1);
      setSkinsOpen(false);
    } else if (itemId === CAMPA_COLA_CAN_FLAVOR_ID && skinId === GLACIAL_SHATTER_SKIN_ID) {
      setGlacialApplyToken((n) => n + 1);
      setSkinsOpen(false);
    } else if (itemId === CAMPA_COLA_CAN_FLAVOR_ID && skinId === EMERALD_SOVEREIGN_SKIN_ID) {
      setEmeraldApplyToken((n) => n + 1);
      setSkinsOpen(false);
    } else if (itemId === MOMO_FLAVOR_ID && skinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID) {
      setMomoApplyToken((n) => n + 1);
      setSkinsOpen(false);
    }
  }, []);

  const handleOpenTurnaround = useCallback(() => {
    setSkinsOpen(false);
    setViewMode('turnaround');
    updateUrlHash('#skin-turnaround');
  }, []);

  const handleEquipFromTurnaround = useCallback(
    (skinId: string | null) => {
      handleSelectSkin(ZERO_LIME_FLAVOR_ID, skinId);
      setShowcaseCategory('all');
      setFlavor(ZERO_LIME_FLAVOR_ID);
      setExploded(false);
      setActiveSection('home');
      setViewMode('showcase');
      updateUrlHash('#showcase');
    },
    [handleSelectSkin]
  );

  const handleSkinPortraitsReady = useCallback((rendered: Record<string, string>) => {
    setSkinPortraits((prev) => ({ ...prev, ...rendered }));
  }, []);

  const activeFlavorSkins = useMemo(() => getCatalogForItem(flavor), [flavor]);
  const activeFlavorSkinId = equippedSkins[flavor] ?? null;
  const activeFlavorSkinName = useMemo(
    () => (activeFlavorSkinId ? getCatalogById(activeFlavorSkinId)?.name ?? null : null),
    [activeFlavorSkinId]
  );
  const baseSkinThumb = useMemo(() => {
    if (!skinsOpen || FLAVORS[flavor].category !== 'drinks') return undefined;
    try {
      return createCardCanThumbnailDataUrl(flavor);
    } catch {
      return undefined;
    }
  }, [skinsOpen, flavor]);
  const equippedSkinCount = useMemo(
    () => Object.values(equippedSkins).filter(Boolean).length,
    [equippedSkins]
  );

  const handleUpdateCartQuantity = useCallback(
    (id: FlavorId, delta: number, explicitLineKey?: string) => {
      const targetKey = explicitLineKey ?? getCartLineKey(id);
      setCartLinesMap((prev) => {
        const existing = prev[targetKey];
        const nextQty = (existing?.qty ?? 0) + delta;
        if (nextQty <= 0) {
          const clone = { ...prev };
          delete clone[targetKey];
          return clone;
        }
        return {
          ...prev,
          [targetKey]: {
            key: targetKey,
            itemId: id,
            qty: Math.min(99, nextQty),
            options: existing?.options,
          },
        };
      });
      setCartAnnouncement(
        delta > 0
          ? `Increased ${FLAVORS[id].name} quantity.`
          : `Decreased ${FLAVORS[id].name} quantity.`
      );
    },
    []
  );

  const handleRemoveFromCart = useCallback((id: FlavorId, explicitLineKey?: string) => {
    const targetKey = explicitLineKey ?? getCartLineKey(id);
    setCartLinesMap((prev) => {
      const clone = { ...prev };
      delete clone[targetKey];
      return clone;
    });
    setCartAnnouncement(`Removed ${FLAVORS[id].name} from cart.`);
  }, []);

  const handleClearCart = useCallback(() => {
    setCartLinesMap({});
    setCartAnnouncement('Cart cleared.');
  }, []);

  const handleChangeIce = useCallback((nextIce: number) => {
    setIceCubes(clampIceCubes(nextIce));
  }, []);

  const overlayPaused =
    viewMode === 'landing' ||
    viewMode === 'dining' ||
    viewMode === 'story' ||
    viewMode === 'turnaround' ||
    activeSection !== 'home' ||
    shopOpen ||
    contactOpen ||
    skinsOpen ||
    Boolean(legalAgePendingAction);

  if (viewMode === 'turnaround') {
    return (
      <>
        {bootLoading && (
          <AppLoader
            variant="boot"
            theme={homeTheme}
            onComplete={() => setBootLoading(false)}
          />
        )}
        <Suspense fallback={<AppLoader variant="suspense" theme={homeTheme} />}>
          <SkinTurnaroundView
            initialSkinId={equippedSkins[ZERO_LIME_FLAVOR_ID] ?? 'zero-lime-sakura-bonsai'}
            onExit={handleReturnToLanding}
            onEquipInShowcase={handleEquipFromTurnaround}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#090b10]">
      {bootLoading && (
        <AppLoader
          variant="boot"
          theme={homeTheme}
          onComplete={() => setBootLoading(false)}
        />
      )}
      {sceneMounted && (
        <Suspense fallback={<AppLoader variant="suspense" theme={homeTheme} />}>
          <SodaSceneCanvas
            flavor={viewMode === 'dining' ? 'biriyani' : flavor}
            viewMode={viewMode}
            itemOrder={viewMode === 'dining' || viewMode === 'story' ? FLAVOR_ORDER : activeOrder}
            entranceSignal={entranceSignal}
            slideDirection={slideDirection}
            tableView={viewMode === 'story' ? false : tableView}
            autoSpin={viewMode === 'dining' || viewMode === 'story' ? false : autoSpin}
            exploded={viewMode === 'dining' || viewMode === 'story' ? false : exploded}
            botanicalsEnabled={botanicalsEnabled}
            reduceEffects={reduceEffects}
            qualityMode={qualityMode}
            spiritChoice={spiritChoice}
            iceCubes={iceCubes}
            spiritAudioMuted={spiritAudioMuted}
            activeSkins={equippedSkins}
            skinCartPulseSignal={skinCartPulseSignal}
            overlayOpen={overlayPaused}
            resetSignal={resetSignal}
            calloutUpdaterRef={calloutUpdaterRef}
            storyControlRef={storyControlRef}
            storyWakeRef={storyWakeRef}
            containerClassName={
              viewMode === 'story'
                ? 'fixed inset-0 xl:inset-auto xl:top-[72px] xl:bottom-[48px] xl:left-[462px] xl:right-[290px] min-[1400px]:left-[548px] min-[1400px]:right-[340px] overflow-hidden z-20 pointer-events-auto'
                : undefined
            }
            onSwitchingChange={setIsSwitching}
            onSkinPortraitsReady={handleSkinPortraitsReady}
            onSkinPerfUpdate={import.meta.env.DEV ? setSkinPerfStats : undefined}
            studioControllerRef={studioControllerRef}
            onStudioStatus={setStudioStatus}
            onNagpurDuskAlpha={setNagpurDuskTextAlpha}
            orchardApplyToken={orchardApplyToken}
            orchardControllerRef={orchardControllerRef}
            onOrchardUiAlpha={setOrchardUiAlpha}
            onOrchardSunsetAlpha={setOrchardSunsetTextAlpha}
            onOrchardStatus={(st) => {
              if (st) setOrchardMuted(st.muted);
            }}
            roastApplyToken={roastApplyToken}
            roastCanAnchorRef={roastCanAnchorRef}
            onRoastDuskAlpha={setRoastDuskTextAlpha}
            cafeApplyToken={cafeApplyToken}
            onCafeStayAlpha={setCafeStayTextAlpha}
            dumApplyToken={dumApplyToken}
            dumControllerRef={dumControllerRef}
            onDumUiAlpha={setDumUiAlpha}
            onDumOutroAlpha={setDumOutroTextAlpha}
            onDumStatus={(st) => {
              if (st) setDumMuted(st.muted);
            }}
            bambooApplyToken={bambooApplyToken}
            bambooControllerRef={bambooControllerRef}
            onBambooUiAlpha={setBambooUiAlpha}
            onBambooOutroAlpha={setBambooOutroTextAlpha}
            onBambooStatus={(st) => {
              if (st) setBambooMuted(st.muted);
            }}
            dynastyApplyToken={dynastyApplyToken}
            dynastyControllerRef={dynastyControllerRef}
            onDynastyUiAlpha={setDynastyUiAlpha}
            onDynastyOutroAlpha={setDynastyOutroTextAlpha}
            onDynastyStatus={(st) => {
              if (st) setDynastyMuted(st.muted);
            }}
            glacialApplyToken={glacialApplyToken}
            glacialControllerRef={glacialControllerRef}
            onGlacialUiAlpha={setGlacialUiAlpha}
            onGlacialStatus={(st) => {
              if (st) setGlacialMuted(st.muted);
            }}
            emeraldApplyToken={emeraldApplyToken}
            emeraldControllerRef={emeraldControllerRef}
            onEmeraldUiAlpha={setEmeraldUiAlpha}
            onEmeraldStatus={(st) => {
              if (st) setEmeraldMuted(st.muted);
            }}
            momoApplyToken={momoApplyToken}
            momoControllerRef={momoControllerRef}
            onMomoUiAlpha={setMomoUiAlpha}
            onMomoStatus={(st) => {
              if (st) setMomoMuted(st.muted);
            }}
            onCanvasReady={(c) => {
              webglCanvasRef.current = c;
            }}
          />
        </Suspense>
      )}

      <div
        className={
          viewMode === 'showcase' &&
          ((flavor === CAMPA_ORANGE_FLAVOR_ID &&
            activeFlavorSkinId === ORCHARD_STORM_SKIN_ID &&
            orchardUiAlpha < 0.08) ||
            (flavor === BIRIYANI_FLAVOR_ID &&
              activeFlavorSkinId === DUM_REVEAL_SKIN_ID &&
              dumUiAlpha < 0.08) ||
            (flavor === MOMOS_FLAVOR_ID &&
              activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID &&
              bambooUiAlpha < 0.08) ||
            (flavor === MOMOS_FLAVOR_ID &&
              activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID &&
              dynastyUiAlpha < 0.08) ||
            (flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
              activeFlavorSkinId === GLACIAL_SHATTER_SKIN_ID &&
              glacialUiAlpha < 0.08) ||
            (flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
              activeFlavorSkinId === EMERALD_SOVEREIGN_SKIN_ID &&
              emeraldUiAlpha < 0.08) ||
            (flavor === MOMO_FLAVOR_ID &&
              activeFlavorSkinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID &&
              momoUiAlpha < 0.08))
            ? 'pointer-events-none select-none'
            : undefined
        }
        style={
          viewMode === 'showcase' &&
          flavor === CAMPA_ORANGE_FLAVOR_ID &&
          activeFlavorSkinId === ORCHARD_STORM_SKIN_ID
            ? { opacity: orchardUiAlpha, transition: 'opacity 120ms linear' }
            : viewMode === 'showcase' &&
                flavor === BIRIYANI_FLAVOR_ID &&
                activeFlavorSkinId === DUM_REVEAL_SKIN_ID
              ? { opacity: dumUiAlpha, transition: 'opacity 120ms linear' }
              : viewMode === 'showcase' &&
                  flavor === MOMOS_FLAVOR_ID &&
                  activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID
                ? { opacity: bambooUiAlpha, transition: 'opacity 120ms linear' }
                : viewMode === 'showcase' &&
                    flavor === MOMOS_FLAVOR_ID &&
                    activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID
                  ? { opacity: dynastyUiAlpha, transition: 'opacity 120ms linear' }
                  : viewMode === 'showcase' &&
                      flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
                      activeFlavorSkinId === GLACIAL_SHATTER_SKIN_ID
                    ? { opacity: glacialUiAlpha, transition: 'opacity 120ms linear' }
                    : viewMode === 'showcase' &&
                        flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
                        activeFlavorSkinId === EMERALD_SOVEREIGN_SKIN_ID
                      ? { opacity: emeraldUiAlpha, transition: 'opacity 120ms linear' }
                      : viewMode === 'showcase' &&
                          flavor === MOMO_FLAVOR_ID &&
                          activeFlavorSkinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID
                        ? { opacity: momoUiAlpha, transition: 'opacity 120ms linear' }
                        : undefined
        }
      >
        <Header
          activeSection={activeSection}
          cartCount={cartSummary.totalItems}
          cartButtonRef={cartButtonRef}
          badgeRef={badgeRef}
          viewMode={viewMode}
          diningUnreadCount={dining.unreadCount}
          homeTheme={homeTheme}
          onToggleHomeTheme={handleToggleHomeTheme}
          onOpenDining={() => handleOpenDining('customer')}
          onOpenStory={handleOpenStory}
          onBackToLanding={handleReturnToLanding}
          onSelectSection={setActiveSection}
          onOpenContact={() => setContactOpen(true)}
          onOpenCart={() => setShopOpen(true)}
        />
      </div>

      {viewMode === 'landing' && (
        <LandingView
          cart={cart}
          priceOverrides={dining.priceOverrides}
          diningUnreadCount={dining.unreadCount}
          diningActiveOrders={dining.kpis.activeOrders}
          theme={homeTheme}
          spiritChoice={spiritChoice}
          iceCubes={iceCubes}
          onChangeSpirit={setSpiritChoice}
          onChangeIce={handleChangeIce}
          onSelectItem={handleOpenItemStory}
          onOpenCategory={handleOpenCategoryShowcase}
          onOpenStory={handleOpenStory}
          onOpenDining={handleOpenDining}
          onAddToCart={handleAddToCart}
        />
      )}

      {viewMode === 'story' && (
        <ScrollStoryView
          initialFlavor={flavor}
          cart={cart}
          priceOverrides={dining.priceOverrides}
          spiritChoice={spiritChoice}
          iceCubes={iceCubes}
          onChangeSpirit={setSpiritChoice}
          onChangeIce={handleChangeIce}
          storyControlRef={storyControlRef}
          storyWakeRef={storyWakeRef}
          onSelectFlavor={handleSelectFlavor}
          onAddToCart={handleAddToCart}
          onOpenInShowcase={handleEnterShowcaseFromLanding}
          onBackToLanding={handleReturnToLanding}
        />
      )}

      {viewMode === 'dining' && (
        <Suspense fallback={<div className="min-h-screen bg-[#090b10]" aria-busy="true" />}>
          <DiningPage
            subRoute={diningRoute}
            dining={dining}
            siteCart={cart}
            siteCartLines={cartLines}
            spiritChoice={spiritChoice}
            iceCubes={iceCubes}
            onChangeSpirit={setSpiritChoice}
            onChangeIce={handleChangeIce}
            onNavigateDining={handleNavigateDining}
            onExitDining={handleReturnToLanding}
            onSelectItem={handleOpenItemStory}
            onOpenCategory={handleOpenCategoryShowcase}
            onOpenStory={handleOpenStory}
            onAddToCart={handleAddToCart}
          />
        </Suspense>
      )}

      {viewMode === 'showcase' && (
        <div
          className={
            (flavor === CAMPA_ORANGE_FLAVOR_ID &&
              activeFlavorSkinId === ORCHARD_STORM_SKIN_ID &&
              orchardUiAlpha < 0.08) ||
            (flavor === BIRIYANI_FLAVOR_ID &&
              activeFlavorSkinId === DUM_REVEAL_SKIN_ID &&
              dumUiAlpha < 0.08) ||
            (flavor === MOMOS_FLAVOR_ID &&
              activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID &&
              bambooUiAlpha < 0.08) ||
            (flavor === MOMOS_FLAVOR_ID &&
              activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID &&
              dynastyUiAlpha < 0.08) ||
            (flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
              activeFlavorSkinId === GLACIAL_SHATTER_SKIN_ID &&
              glacialUiAlpha < 0.08) ||
            (flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
              activeFlavorSkinId === EMERALD_SOVEREIGN_SKIN_ID &&
              emeraldUiAlpha < 0.08) ||
            (flavor === MOMO_FLAVOR_ID &&
              activeFlavorSkinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID &&
              momoUiAlpha < 0.08)
              ? 'pointer-events-none select-none'
              : undefined
          }
          style={
            flavor === CAMPA_ORANGE_FLAVOR_ID &&
            activeFlavorSkinId === ORCHARD_STORM_SKIN_ID
              ? { opacity: orchardUiAlpha, transition: 'opacity 120ms linear' }
              : flavor === BIRIYANI_FLAVOR_ID && activeFlavorSkinId === DUM_REVEAL_SKIN_ID
                ? { opacity: dumUiAlpha, transition: 'opacity 120ms linear' }
                : flavor === MOMOS_FLAVOR_ID && activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID
                  ? { opacity: bambooUiAlpha, transition: 'opacity 120ms linear' }
                  : flavor === MOMOS_FLAVOR_ID && activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID
                    ? { opacity: dynastyUiAlpha, transition: 'opacity 120ms linear' }
                    : flavor === CAMPA_COLA_CAN_FLAVOR_ID && activeFlavorSkinId === GLACIAL_SHATTER_SKIN_ID
                      ? { opacity: glacialUiAlpha, transition: 'opacity 120ms linear' }
                      : flavor === CAMPA_COLA_CAN_FLAVOR_ID && activeFlavorSkinId === EMERALD_SOVEREIGN_SKIN_ID
                        ? { opacity: emeraldUiAlpha, transition: 'opacity 120ms linear' }
                        : flavor === MOMO_FLAVOR_ID && activeFlavorSkinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID
                          ? { opacity: momoUiAlpha, transition: 'opacity 120ms linear' }
                          : undefined
          }
        >
          <IngredientCalloutOverlay
            flavor={flavor}
            exploded={exploded && !overlayPaused}
            registerUpdater={registerCalloutUpdater}
          />

          <HeroOverlay
            flavor={flavor}
            itemOrder={activeOrder}
            priceOverrides={dining.priceOverrides}
            slideDirection={slideDirection}
            paused={overlayPaused || exploded}
            disableAutoplay={
              (flavor === COFFEE_FLAVOR_ID &&
                (activeFlavorSkinId === ROAST_VORTEX_SKIN_ID ||
                  activeFlavorSkinId === MIDNIGHT_CAFE_SKIN_ID)) ||
              (flavor === CAMPA_ORANGE_FLAVOR_ID &&
                (activeFlavorSkinId === NAGPUR_SUNRISE_SKIN_ID ||
                  activeFlavorSkinId === ORCHARD_STORM_SKIN_ID)) ||
              (flavor === BIRIYANI_FLAVOR_ID && activeFlavorSkinId === DUM_REVEAL_SKIN_ID) ||
              (flavor === MOMOS_FLAVOR_ID &&
                (activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID ||
                  activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID)) ||
              (flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
                (activeFlavorSkinId === GLACIAL_SHATTER_SKIN_ID ||
                  activeFlavorSkinId === EMERALD_SOVEREIGN_SKIN_ID)) ||
              (flavor === MOMO_FLAVOR_ID &&
                activeFlavorSkinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID)
            }
            exploded={exploded}
            hasSkins={activeFlavorSkins.length > 0}
            activeSkinName={activeFlavorSkinName}
            spiritChoice={spiritChoice}
            iceCubes={iceCubes}
            spiritAudioMuted={spiritAudioMuted}
            onChangeSpirit={setSpiritChoice}
            onChangeIce={handleChangeIce}
            onToggleSpiritAudio={() => setSpiritAudioMuted((m) => !m)}
            cartButtonRef={cartButtonRef}
            badgeRef={badgeRef}
            onSelectFlavor={handleSelectFlavor}
            onAddToCart={handleAddToCart}
            onToggleExploded={() => setExploded((v) => !v)}
            onLearnMore={() => setActiveSection('ingredients')}
            onOpenStory={() => handleOpenItemStory(flavor)}
            onOpenSkins={() => setSkinsOpen(true)}
          />
        </div>
      )}

      <SectionDrawer
        activeSection={activeSection}
        flavor={flavor}
        priceOverrides={dining.priceOverrides}
        spiritChoice={spiritChoice}
        iceCubes={iceCubes}
        onClose={() => setActiveSection('home')}
        onSelectSection={setActiveSection}
        onSelectFlavor={handleSelectFlavor}
        onAddToCart={handleAddToCart}
        onOpenCart={() => setShopOpen(true)}
      />

      {viewMode === 'showcase' &&
        flavor === CAMPA_ORANGE_FLAVOR_ID &&
        activeFlavorSkinId === NAGPUR_SUNRISE_SKIN_ID &&
        nagpurDuskTextAlpha > 0.01 && (
          <div
            aria-live="polite"
            data-testid="nagpur-dusk-message"
            className="pointer-events-none fixed inset-x-0 bottom-[26%] z-30 flex justify-center px-6"
            style={{ opacity: nagpurDuskTextAlpha }}
          >
            <p className="rounded-sm bg-black/72 px-6 py-2 font-serif text-sm tracking-[0.22em] text-[#FEF3C7]/95 uppercase drop-shadow-[0_2px_10px_rgba(11,13,28,0.85)] sm:text-base">
              Until the next sunrise.
            </p>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === COFFEE_FLAVOR_ID &&
        activeFlavorSkinId === ROAST_VORTEX_SKIN_ID &&
        roastDuskTextAlpha > 0.01 && (
          <div
            aria-live="polite"
            data-testid="roast-dusk-message"
            className="pointer-events-none fixed inset-x-0 bottom-[26%] z-30 flex justify-center px-6"
            style={{ opacity: roastDuskTextAlpha }}
          >
            <p className="rounded-sm bg-black/72 px-6 py-2 font-serif text-sm tracking-[0.22em] text-[#FDE6C4]/95 uppercase drop-shadow-[0_2px_12px_rgba(12,6,3,0.92)] sm:text-base">
              Roasted. Chilled. Sparkling.
            </p>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === COFFEE_FLAVOR_ID &&
        activeFlavorSkinId === MIDNIGHT_CAFE_SKIN_ID &&
        cafeStayTextAlpha > 0.01 && (
          <div
            aria-live="polite"
            data-testid="cafe-stay-message"
            className="pointer-events-none fixed inset-x-0 bottom-[26%] z-30 flex justify-center px-6"
            style={{ opacity: cafeStayTextAlpha }}
          >
            <p className="rounded-sm bg-black/72 px-6 py-2 font-serif text-sm tracking-[0.22em] text-[#FDEBD2]/95 uppercase drop-shadow-[0_2px_12px_rgba(9,9,18,0.92)] sm:text-base">
              Stay a little longer.
            </p>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === CAMPA_ORANGE_FLAVOR_ID &&
        activeFlavorSkinId === ORCHARD_STORM_SKIN_ID &&
        orchardSunsetTextAlpha > 0.01 && (
          <div
            aria-live="polite"
            data-testid="orchard-sunset-message"
            className="pointer-events-none fixed inset-x-0 top-[116px] z-30 flex justify-center px-6 sm:top-[126px]"
            style={{ opacity: orchardSunsetTextAlpha }}
          >
            <p className="rounded-sm bg-black/75 px-6 py-2 font-serif text-sm tracking-[0.22em] text-[#FEF3C7]/95 uppercase drop-shadow-[0_2px_10px_rgba(20,10,4,0.9)] sm:text-base">
              Picked in sunshine.
            </p>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === CAMPA_ORANGE_FLAVOR_ID &&
        activeFlavorSkinId === ORCHARD_STORM_SKIN_ID &&
        !overlayPaused && (
          <div className="fixed top-[106px] right-3 z-[70] flex items-center gap-2 sm:top-[78px] sm:right-6">
            <button
              type="button"
              data-testid="orchard-replay-btn"
              onClick={() => setOrchardApplyToken((n) => n + 1)}
              className="rounded-sm border border-amber-300/35 bg-black/75 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-100 uppercase transition-colors hover:border-amber-200 hover:bg-black/90"
            >
              Replay
            </button>
            <button
              type="button"
              data-testid="orchard-mute-btn"
              aria-pressed={!orchardMuted}
              onClick={() => {
                const nextMuted = orchardControllerRef.current?.toggleMute() ?? true;
                setOrchardMuted(nextMuted);
              }}
              className="rounded-sm border border-amber-300/35 bg-black/75 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-100 uppercase transition-colors hover:border-amber-200 hover:bg-black/90"
            >
              {orchardMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === BIRIYANI_FLAVOR_ID &&
        activeFlavorSkinId === DUM_REVEAL_SKIN_ID &&
        dumOutroTextAlpha > 0.01 && (
          <div
            aria-live="polite"
            data-testid="dum-outro-message"
            className="pointer-events-none fixed inset-x-0 bottom-[26%] z-30 flex justify-center px-6"
            style={{ opacity: dumOutroTextAlpha }}
          >
            <p className="rounded-sm bg-black/78 px-6 py-2 font-serif text-sm tracking-[0.22em] text-[#FEF3C7]/95 uppercase drop-shadow-[0_2px_10px_rgba(16,8,4,0.92)] sm:text-base">
              Slow cooked. Worth the wait.
            </p>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === BIRIYANI_FLAVOR_ID &&
        activeFlavorSkinId === DUM_REVEAL_SKIN_ID &&
        !overlayPaused && (
          <div className="fixed top-[106px] right-3 z-[70] flex items-center gap-2 sm:top-[78px] sm:right-6">
            <button
              type="button"
              data-testid="dum-replay-btn"
              onClick={() => setDumApplyToken((n) => n + 1)}
              className="rounded-sm border border-amber-300/35 bg-black/75 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-100 uppercase transition-colors hover:border-amber-200 hover:bg-black/90"
            >
              Replay
            </button>
            <button
              type="button"
              data-testid="dum-mute-btn"
              aria-pressed={!dumMuted}
              onClick={() => {
                const nextMuted = dumControllerRef.current?.toggleMute() ?? true;
                setDumMuted(nextMuted);
              }}
              className="rounded-sm border border-amber-300/35 bg-black/75 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-100 uppercase transition-colors hover:border-amber-200 hover:bg-black/90"
            >
              {dumMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === MOMOS_FLAVOR_ID &&
        activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID &&
        bambooOutroTextAlpha > 0.01 && (
          <div
            aria-live="polite"
            data-testid="bamboo-outro-message"
            className="pointer-events-none fixed inset-x-0 bottom-[26%] z-30 flex justify-center px-6"
            style={{ opacity: bambooOutroTextAlpha }}
          >
            <p className="rounded-sm bg-black/78 px-6 py-2 font-serif text-sm tracking-[0.22em] text-[#FEF3C7]/95 uppercase drop-shadow-[0_2px_10px_rgba(16,8,4,0.92)] sm:text-base">
              Steamed fresh. Best warm.
            </p>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === MOMOS_FLAVOR_ID &&
        activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID &&
        !overlayPaused && (
          <div className="fixed top-[106px] right-3 z-[70] flex items-center gap-2 sm:top-[78px] sm:right-6">
            <button
              type="button"
              data-testid="bamboo-replay-btn"
              onClick={() => setBambooApplyToken((n) => n + 1)}
              className="rounded-sm border border-amber-300/35 bg-black/75 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-100 uppercase transition-colors hover:border-amber-200 hover:bg-black/90"
            >
              Replay
            </button>
            <button
              type="button"
              data-testid="bamboo-mute-btn"
              aria-pressed={!bambooMuted}
              onClick={() => {
                const nextMuted = bambooControllerRef.current?.toggleMute() ?? true;
                setBambooMuted(nextMuted);
              }}
              className="rounded-sm border border-amber-300/35 bg-black/75 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-100 uppercase transition-colors hover:border-amber-200 hover:bg-black/90"
            >
              {bambooMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === MOMOS_FLAVOR_ID &&
        activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID &&
        dynastyOutroTextAlpha > 0.01 && (
          <div
            aria-live="polite"
            data-testid="dynasty-outro-message"
            className="pointer-events-none fixed inset-x-0 bottom-[26%] z-30 flex justify-center px-6"
            style={{ opacity: dynastyOutroTextAlpha }}
          >
            <p className="rounded-sm bg-black/78 px-6 py-2 font-serif text-sm tracking-[0.22em] text-[#F5DFA0]/95 uppercase drop-shadow-[0_2px_10px_rgba(16,8,4,0.92)] sm:text-base">
              Two empires. One warm table.
            </p>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === MOMOS_FLAVOR_ID &&
        activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID &&
        !overlayPaused && (
          <div className="fixed top-[106px] right-3 z-[70] flex items-center gap-2 sm:top-[78px] sm:right-6">
            <button
              type="button"
              data-testid="dynasty-replay-btn"
              onClick={() => setDynastyApplyToken((n) => n + 1)}
              className="rounded-sm border border-[#D4A843]/45 bg-black/75 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#F5DFA0] uppercase transition-colors hover:border-[#D4A843] hover:bg-black/90"
            >
              Replay
            </button>
            <button
              type="button"
              data-testid="dynasty-mute-btn"
              aria-pressed={!dynastyMuted}
              onClick={() => {
                const nextMuted = dynastyControllerRef.current?.toggleMute() ?? true;
                setDynastyMuted(nextMuted);
              }}
              className="rounded-sm border border-[#D4A843]/45 bg-black/75 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#F5DFA0] uppercase transition-colors hover:border-[#D4A843] hover:bg-black/90"
            >
              {dynastyMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
        activeFlavorSkinId === GLACIAL_SHATTER_SKIN_ID &&
        !overlayPaused && (
          <div className="fixed top-[106px] right-3 z-[70] flex items-center gap-2 sm:top-[78px] sm:right-6">
            <button
              type="button"
              data-testid="glacial-replay-btn"
              onClick={() => setGlacialApplyToken((n) => n + 1)}
              className="rounded-sm border border-sky-300/40 bg-[#0b1624]/85 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-sky-100 uppercase transition-colors hover:border-sky-200 hover:bg-[#0b1624]/95"
            >
              Replay
            </button>
            <button
              type="button"
              data-testid="glacial-mute-btn"
              aria-pressed={!glacialMuted}
              onClick={() => {
                const nextMuted = glacialControllerRef.current?.toggleMute() ?? true;
                setGlacialMuted(nextMuted);
              }}
              className="rounded-sm border border-sky-300/40 bg-[#0b1624]/85 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-sky-100 uppercase transition-colors hover:border-sky-200 hover:bg-[#0b1624]/95"
            >
              {glacialMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
        activeFlavorSkinId === EMERALD_SOVEREIGN_SKIN_ID &&
        !overlayPaused && (
          <div className="fixed top-[106px] right-3 z-[70] flex items-center gap-2 sm:top-[78px] sm:right-6">
            <button
              type="button"
              data-testid="emerald-replay-btn"
              onClick={() => setEmeraldApplyToken((n) => n + 1)}
              className="rounded-sm border border-emerald-400/45 bg-[#0b1413]/88 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-emerald-100 uppercase transition-colors hover:border-emerald-300 hover:bg-[#0b1413]/96"
            >
              Replay
            </button>
            <button
              type="button"
              data-testid="emerald-mute-btn"
              aria-pressed={!emeraldMuted}
              onClick={() => {
                const nextMuted = emeraldControllerRef.current?.toggleMute() ?? true;
                setEmeraldMuted(nextMuted);
              }}
              className="rounded-sm border border-emerald-400/45 bg-[#0b1413]/88 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-emerald-100 uppercase transition-colors hover:border-emerald-300 hover:bg-[#0b1413]/96"
            >
              {emeraldMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
        )}

      {viewMode === 'showcase' &&
        flavor === MOMO_FLAVOR_ID &&
        activeFlavorSkinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID &&
        !overlayPaused && (
          <div className="fixed top-[106px] right-3 z-[70] flex items-center gap-2 sm:top-[78px] sm:right-6">
            <button
              type="button"
              data-testid="momo-replay-btn"
              onClick={() => setMomoApplyToken((n) => n + 1)}
              className="rounded-sm border border-amber-400/45 bg-[#1b0806]/88 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-200 uppercase transition-colors hover:border-amber-300 hover:bg-[#1b0806]/96"
            >
              Replay
            </button>
            <button
              type="button"
              data-testid="momo-mute-btn"
              aria-pressed={!momoMuted}
              onClick={() => {
                const nextMuted = momoControllerRef.current?.toggleMute() ?? true;
                setMomoMuted(nextMuted);
              }}
              className="rounded-sm border border-amber-400/45 bg-[#1b0806]/88 px-3 py-1.5 text-[11px] font-semibold tracking-[0.14em] text-amber-200 uppercase transition-colors hover:border-amber-300 hover:bg-[#1b0806]/96"
            >
              {momoMuted ? 'Sound: Off' : 'Sound: On'}
            </button>
          </div>
        )}

      {!overlayPaused && (
        <div
          className={
            viewMode === 'showcase' &&
            ((flavor === CAMPA_ORANGE_FLAVOR_ID &&
              activeFlavorSkinId === ORCHARD_STORM_SKIN_ID &&
              orchardUiAlpha < 0.08) ||
              (flavor === BIRIYANI_FLAVOR_ID &&
                activeFlavorSkinId === DUM_REVEAL_SKIN_ID &&
                dumUiAlpha < 0.08) ||
              (flavor === MOMOS_FLAVOR_ID &&
                activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID &&
                bambooUiAlpha < 0.08) ||
              (flavor === MOMOS_FLAVOR_ID &&
                activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID &&
                dynastyUiAlpha < 0.08) ||
              (flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
                activeFlavorSkinId === GLACIAL_SHATTER_SKIN_ID &&
                glacialUiAlpha < 0.08) ||
              (flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
                activeFlavorSkinId === EMERALD_SOVEREIGN_SKIN_ID &&
                emeraldUiAlpha < 0.08) ||
              (flavor === MOMO_FLAVOR_ID &&
                activeFlavorSkinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID &&
                momoUiAlpha < 0.08))
              ? 'pointer-events-none select-none'
              : undefined
          }
          style={
            viewMode === 'showcase' &&
            flavor === CAMPA_ORANGE_FLAVOR_ID &&
            activeFlavorSkinId === ORCHARD_STORM_SKIN_ID
              ? { opacity: orchardUiAlpha, transition: 'opacity 120ms linear' }
              : viewMode === 'showcase' &&
                  flavor === BIRIYANI_FLAVOR_ID &&
                  activeFlavorSkinId === DUM_REVEAL_SKIN_ID
                ? { opacity: dumUiAlpha, transition: 'opacity 120ms linear' }
                : viewMode === 'showcase' &&
                    flavor === MOMOS_FLAVOR_ID &&
                    activeFlavorSkinId === BAMBOO_UNVEIL_SKIN_ID
                  ? { opacity: bambooUiAlpha, transition: 'opacity 120ms linear' }
                  : viewMode === 'showcase' &&
                      flavor === MOMOS_FLAVOR_ID &&
                      activeFlavorSkinId === DYNASTY_LANTERN_SKIN_ID
                    ? { opacity: dynastyUiAlpha, transition: 'opacity 120ms linear' }
                    : viewMode === 'showcase' &&
                        flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
                        activeFlavorSkinId === GLACIAL_SHATTER_SKIN_ID
                      ? { opacity: glacialUiAlpha, transition: 'opacity 120ms linear' }
                      : viewMode === 'showcase' &&
                          flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
                          activeFlavorSkinId === EMERALD_SOVEREIGN_SKIN_ID
                        ? { opacity: emeraldUiAlpha, transition: 'opacity 120ms linear' }
                        : viewMode === 'showcase' &&
                            flavor === MOMO_FLAVOR_ID &&
                            activeFlavorSkinId === MOMO_CHILLI_OIL_CASCADE_SKIN_ID
                          ? { opacity: momoUiAlpha, transition: 'opacity 120ms linear' }
                          : undefined
          }
        >
          <ControlsDock
            tableView={tableView}
            autoSpin={autoSpin}
            exploded={exploded}
            botanicalsEnabled={botanicalsEnabled}
            reduceEffects={reduceEffects}
            activeSkinCount={equippedSkinCount}
            showStudioExtras={
              flavor === CAMPA_COLA_CAN_FLAVOR_ID &&
              activeFlavorSkinId === CAMPA_VIOLET_BLOOM_SKIN_ID
            }
            cinematicEnabled={studioCinematic}
            audioFizzEnabled={audioFizzEnabled}
            qualityPref={studioQualityPref}
            onToggleTableView={() => setTableView((v) => !v)}
            onToggleAutoSpin={() => setAutoSpin((v) => !v)}
            onToggleExploded={() => setExploded((v) => !v)}
            onToggleBotanicals={() =>
              setBotanicalsEnabled((v) => {
                const next = !v;
                writeStoredBotanicals(next);
                return next;
              })
            }
            onToggleReduceEffects={() => setReduceEffects((v) => !v)}
            onToggleCinematic={() =>
              setStudioCinematic((v) => {
                const next = !v;
                studioControllerRef.current?.setTuning({ cinematicEnabled: next });
                return next;
              })
            }
            onToggleAudioFizz={() => setAudioFizzEnabled((v) => !v)}
            onSelectQuality={(tier) => {
              setStudioQualityPref(tier);
              studioControllerRef.current?.setQualityPreference(tier);
            }}
            onCapturePhoto={() => {
              void exportCanvasPhoto(webglCanvasRef.current, 'campa-cola-can.png');
            }}
            onOpenSkins={() => setSkinsOpen(true)}
            onResetCamera={() => setResetSignal((n) => n + 1)}
          />
        </div>
      )}

      {StudioDebugPanel && studioDebugOpen && (
        <Suspense fallback={null}>
          <StudioDebugPanel
            status={studioStatus}
            onChangeQuality={(tier) => {
              setStudioQualityPref(tier);
              studioControllerRef.current?.setQualityPreference(tier);
            }}
            onChangeTuning={(p) => studioControllerRef.current?.setTuning(p)}
            onTriggerGust={() => studioControllerRef.current?.triggerExplodeGust()}
            onClose={() => setStudioDebugOpen(false)}
          />
        </Suspense>
      )}

      {skinsOpen && (
        <Suspense fallback={null}>
          <SkinsPanel
            open={skinsOpen}
            flavor={flavor}
            activeSkinId={activeFlavorSkinId}
            portraits={skinPortraits}
            baseThumbnailSrc={baseSkinThumb}
            onSelectSkin={(skinId) => handleSelectSkin(flavor, skinId)}
            onClose={() => setSkinsOpen(false)}
            onOpenTurnaround={handleOpenTurnaround}
            qualityMode={qualityMode}
            onQualityModeChange={setQualityMode}
            reduceEffects={reduceEffects}
          />
        </Suspense>
      )}

      {SkinPerfOverlay &&
        viewMode === 'showcase' &&
        skinPerfStats?.activeSkinId &&
        typeof window !== 'undefined' &&
        window.location.hash.toLowerCase() === '#skin-debug' && (
          <Suspense fallback={null}>
            <SkinPerfOverlay stats={skinPerfStats} />
          </Suspense>
        )}

      <ShopModal
        open={shopOpen}
        flavor={flavor}
        cart={cart}
        cartLines={cartLines}
        priceOverrides={dining.priceOverrides}
        equippedSkins={equippedSkins}
        skinPortraits={skinPortraits}
        spiritChoice={spiritChoice}
        iceCubes={iceCubes}
        onClose={() => setShopOpen(false)}
        onSelectFlavor={handleSelectFlavor}
        onAddToCart={handleAddToCart}
        onUpdateCartQuantity={handleUpdateCartQuantity}
        onRemoveFromCart={handleRemoveFromCart}
        onClearCart={handleClearCart}
      />

      <LegalAgeGateModal
        open={Boolean(legalAgePendingAction)}
        onCancel={() => setLegalAgePendingAction(null)}
        onConfirm={() => {
          confirmLegalAgeSession();
          const fn = legalAgePendingAction;
          setLegalAgePendingAction(null);
          fn?.();
        }}
      />

      <ContactModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
      />

      <SakuraPetalOverlay
        active={
          viewMode === 'showcase' &&
          flavor === ZERO_LIME_FLAVOR_ID &&
          equippedSkins[ZERO_LIME_FLAVOR_ID] === 'zero-lime-sakura-bonsai' &&
          !overlayPaused
        }
        reduceEffects={reduceEffects}
      />

      {equippedSkins[COFFEE_FLAVOR_ID] === ROAST_VORTEX_SKIN_ID && (
        <Suspense fallback={null}>
          <RoastVortexOverlay
            active={
              (viewMode === 'showcase' || viewMode === 'story') &&
              flavor === COFFEE_FLAVOR_ID &&
              equippedSkins[COFFEE_FLAVOR_ID] === ROAST_VORTEX_SKIN_ID
            }
            applyToken={roastApplyToken}
            reduceEffects={reduceEffects}
            canAnchorRef={roastCanAnchorRef}
          />
        </Suspense>
      )}

      {equippedSkins[COFFEE_FLAVOR_ID] === MIDNIGHT_CAFE_SKIN_ID && (
        <Suspense fallback={null}>
          <CafeGlassOverlay
            active={
              (viewMode === 'showcase' || viewMode === 'story') &&
              flavor === COFFEE_FLAVOR_ID &&
              equippedSkins[COFFEE_FLAVOR_ID] === MIDNIGHT_CAFE_SKIN_ID
            }
            applyToken={cafeApplyToken}
            reduceEffects={reduceEffects}
            canAnchorRef={roastCanAnchorRef}
            onStayTextAlpha={setCafeStayTextAlpha}
          />
        </Suspense>
      )}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {cartAnnouncement}
      </div>
    </div>
  );
}
