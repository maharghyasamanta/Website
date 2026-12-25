import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId, type NavSectionId } from './data/flavors';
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

export default function App() {
  const [viewMode, setViewMode] = useState<'landing' | 'showcase'>('landing');
  const [flavor, setFlavor] = useState<FlavorId>('classic');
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

  const cartSummary = useMemo(() => computeCartSummary(cart, FLAVORS), [cart]);

  useEffect(() => {
    document.body.dataset.viewMode = viewMode;
    document.body.dataset.flavor = flavor;
    document.body.dataset.canExploded = String(exploded);
    document.body.dataset.tableView = String(tableView);
    document.body.dataset.cartCount = String(cartSummary.totalItems);
  }, [viewMode, flavor, exploded, tableView, cartSummary.totalItems]);

  const handleSelectFlavor = useCallback(
    (next: FlavorId, explicitDirection?: 1 | -1) => {
      if (next === flavor) return;
      const dir =
        explicitDirection ??
        computeDashDirection(FLAVOR_ORDER.indexOf(flavor), FLAVOR_ORDER.indexOf(next));
      setSlideDirection(dir);
      setFlavor(next);
    },
    [flavor]
  );

  const handleEnterShowcaseFromLanding = useCallback(
    (id: FlavorId) => {
      handleSelectFlavor(id);
      setActiveSection('home');
      setViewMode('showcase');
    },
    [handleSelectFlavor]
  );

  const handleReturnToLanding = useCallback(() => {
    setActiveSection('home');
    setShopOpen(false);
    setContactOpen(false);
    setViewMode('landing');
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
