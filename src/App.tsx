import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FLAVORS,
  FLAVOR_ORDER,
  type FlavorCategory,
  type FlavorId,
  type NavSectionId,
} from './data/flavors';
import { filterFlavorIdsByCategory } from './three/sodaPhysics';
import { computeCartSummary, computeDashDirection } from './utils/sliderMotion';
import SodaSceneCanvas from './components/SodaSceneCanvas';
import Header from './components/Header';
import LandingView from './components/LandingView';
import HeroOverlay from './components/HeroOverlay';
import ControlsDock from './components/ControlsDock';
import IngredientCalloutOverlay, {
  type CalloutFrameUpdater,
} from './components/IngredientCalloutOverlay';
import { SectionDrawer, ShopModal, ContactModal } from './components/SectionDrawer';

function readInitialRoute(): { viewMode: 'landing' | 'showcase'; category: FlavorCategory } {
  if (typeof window === 'undefined') {
    return { viewMode: 'landing', category: 'all' };
  }
  const hash = window.location.hash.toLowerCase();
  if (hash === '#beverages' || hash === '#drinks') {
    return { viewMode: 'showcase', category: 'drinks' };
  }
  if (hash === '#food' || hash === '#biryani') {
    return { viewMode: 'showcase', category: 'biryani' };
  }
  return { viewMode: 'landing', category: 'all' };
}

function updateUrlHash(nextHash: string) {
  if (typeof window === 'undefined') return;
  try {
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash || window.location.pathname + window.location.search);
    }
  } catch {
    // Ignore history restrictions in sandboxed environments
  }
}

export default function App() {
  const initialRoute = useMemo(() => readInitialRoute(), []);
  const [viewMode, setViewMode] = useState<'landing' | 'showcase'>(initialRoute.viewMode);
  const [showcaseCategory, setShowcaseCategory] = useState<FlavorCategory>(initialRoute.category);
  const [flavor, setFlavor] = useState<FlavorId>(() =>
    initialRoute.category === 'biryani' ? 'biriyani' : 'classic'
  );
  const [entranceSignal, setEntranceSignal] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [activeSection, setActiveSection] = useState<NavSectionId>('home');
  const [, setIsSwitching] = useState(false);
  const [tableView, setTableView] = useState(true);
  const [autoSpin, setAutoSpin] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [shopOpen, setShopOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [cart, setCart] = useState<Partial<Record<FlavorId, number>>>({});

  const cartButtonRef = useRef<HTMLButtonElement | null>(null);
  const badgeRef = useRef<HTMLSpanElement | null>(null);
  const calloutUpdaterRef = useRef<CalloutFrameUpdater | null>(null);

  const registerCalloutUpdater = useCallback((fn: CalloutFrameUpdater | null) => {
    calloutUpdaterRef.current = fn;
  }, []);

  const activeOrder = useMemo(
    () => filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, showcaseCategory),
    [showcaseCategory]
  );

  const cartSummary = useMemo(() => computeCartSummary(cart, FLAVORS), [cart]);

  useEffect(() => {
    document.body.dataset.viewMode = viewMode;
    document.body.dataset.showcaseCategory = showcaseCategory;
    document.body.dataset.flavor = flavor;
    document.body.dataset.canExploded = String(exploded);
    document.body.dataset.tableView = String(tableView);
    document.body.dataset.cartCount = String(cartSummary.totalItems);
  }, [viewMode, showcaseCategory, flavor, exploded, tableView, cartSummary.totalItems]);

  // Keep browser Back/Forward and manual #beverages / #food hash links in sync
  useEffect(() => {
    const onHashOrPop = () => {
      const route = readInitialRoute();
      setShowcaseCategory(route.category);
      if (route.viewMode === 'showcase') {
        const order = filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, route.category);
        setFlavor(order[0] ?? 'classic');
        setActiveSection('home');
        setExploded(false);
        setEntranceSignal((n) => n + 1);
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

  const handleOpenCategoryShowcase = useCallback((category: 'drinks' | 'biryani') => {
    const order = filterFlavorIdsByCategory(FLAVOR_ORDER, FLAVORS, category);
    const firstItem = order[0] ?? (category === 'biryani' ? 'biriyani' : 'classic');
    setShowcaseCategory(category);
    setFlavor(firstItem);
    setSlideDirection(1);
    setActiveSection('home');
    setExploded(false);
    setShopOpen(false);
    setContactOpen(false);
    setEntranceSignal((n) => n + 1);
    setViewMode('showcase');
    updateUrlHash(category === 'drinks' ? '#beverages' : '#food');
  }, []);

  const handleReturnToLanding = useCallback(() => {
    setActiveSection('home');
    setShopOpen(false);
    setContactOpen(false);
    setExploded(false);
    setViewMode('landing');
    updateUrlHash('');
  }, []);

  const handleAddToCart = useCallback((id: FlavorId) => {
    setCart((prev) => ({
      ...prev,
      [id]: (prev[id] ?? 0) + 1,
    }));
  }, []);

  const handleUpdateCartQuantity = useCallback((id: FlavorId, delta: number) => {
    setCart((prev) => {
      const nextQty = (prev[id] ?? 0) + delta;
      if (nextQty <= 0) {
        const clone = { ...prev };
        delete clone[id];
        return clone;
      }
      return { ...prev, [id]: Math.min(99, nextQty) };
    });
  }, []);

  const handleRemoveFromCart = useCallback((id: FlavorId) => {
    setCart((prev) => {
      const clone = { ...prev };
      delete clone[id];
      return clone;
    });
  }, []);

  const handleClearCart = useCallback(() => {
    setCart({});
  }, []);

  const overlayPaused = viewMode === 'landing' || activeSection !== 'home' || shopOpen || contactOpen;

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <SodaSceneCanvas
        flavor={flavor}
        itemOrder={activeOrder}
        entranceSignal={entranceSignal}
        slideDirection={slideDirection}
        tableView={tableView}
        autoSpin={autoSpin}
        exploded={exploded}
        resetSignal={resetSignal}
        calloutUpdaterRef={calloutUpdaterRef}
        onSwitchingChange={setIsSwitching}
      />

      <Header
        activeSection={activeSection}
        cartCount={cartSummary.totalItems}
        cartButtonRef={cartButtonRef}
        badgeRef={badgeRef}
        viewMode={viewMode}
        onBackToLanding={handleReturnToLanding}
        onSelectSection={setActiveSection}
        onOpenContact={() => setContactOpen(true)}
        onOpenCart={() => setShopOpen(true)}
      />

      {viewMode === 'landing' && (
        <LandingView
          cart={cart}
          onSelectItem={handleEnterShowcaseFromLanding}
          onOpenCategory={handleOpenCategoryShowcase}
          onAddToCart={handleAddToCart}
        />
      )}

      {viewMode === 'showcase' && (
        <>
          <IngredientCalloutOverlay
            flavor={flavor}
            exploded={exploded && !overlayPaused}
            registerUpdater={registerCalloutUpdater}
          />

          <HeroOverlay
            flavor={flavor}
            itemOrder={activeOrder}
            slideDirection={slideDirection}
            paused={overlayPaused || exploded}
            exploded={exploded}
            cartButtonRef={cartButtonRef}
            badgeRef={badgeRef}
            onSelectFlavor={handleSelectFlavor}
            onAddToCart={handleAddToCart}
            onToggleExploded={() => setExploded((v) => !v)}
            onLearnMore={() => setActiveSection('ingredients')}
          />
        </>
      )}

      <SectionDrawer
        activeSection={activeSection}
        flavor={flavor}
        onClose={() => setActiveSection('home')}
        onSelectSection={setActiveSection}
        onSelectFlavor={handleSelectFlavor}
        onAddToCart={handleAddToCart}
        onOpenCart={() => setShopOpen(true)}
      />

      {!overlayPaused && (
        <ControlsDock
          tableView={tableView}
          autoSpin={autoSpin}
          exploded={exploded}
          onToggleTableView={() => setTableView((v) => !v)}
          onToggleAutoSpin={() => setAutoSpin((v) => !v)}
          onToggleExploded={() => setExploded((v) => !v)}
          onResetCamera={() => setResetSignal((n) => n + 1)}
        />
      )}

      <ShopModal
        open={shopOpen}
        flavor={flavor}
        cart={cart}
        onClose={() => setShopOpen(false)}
        onSelectFlavor={handleSelectFlavor}
        onAddToCart={handleAddToCart}
        onUpdateCartQuantity={handleUpdateCartQuantity}
        onRemoveFromCart={handleRemoveFromCart}
        onClearCart={handleClearCart}
      />

      <ContactModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
      />
    </div>
  );
}
