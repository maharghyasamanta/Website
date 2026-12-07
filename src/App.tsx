import { useEffect, useState } from 'react';
import type { FlavorId, NavSectionId } from './data/flavors';
import SodaSceneCanvas from './components/SodaSceneCanvas';
import Header from './components/Header';
import HeroOverlay from './components/HeroOverlay';
import ControlsDock from './components/ControlsDock';
import { SectionDrawer, ShopModal, ContactModal } from './components/SectionDrawer';

export default function App() {
  const [flavor, setFlavor] = useState<FlavorId>('classic');
  const [activeSection, setActiveSection] = useState<NavSectionId>('home');
  const [isSwitching, setIsSwitching] = useState(false);
  const [tableView, setTableView] = useState(true);
  const [autoSpin, setAutoSpin] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [shopOpen, setShopOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  useEffect(() => {
    document.body.dataset.flavor = flavor;
    document.body.dataset.canExploded = String(exploded);
    document.body.dataset.tableView = String(tableView);
  }, [flavor, exploded, tableView]);

  const handleSelectFlavor = (next: FlavorId) => {
    if (isSwitching || next === flavor) return;
    setFlavor(next);
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <SodaSceneCanvas
        flavor={flavor}
        tableView={tableView}
        autoSpin={autoSpin}
        exploded={exploded}
        resetSignal={resetSignal}
        onSwitchingChange={setIsSwitching}
      />

      <Header
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenContact={() => setContactOpen(true)}
      />

      <HeroOverlay
        flavor={flavor}
        isSwitching={isSwitching}
        onSelectFlavor={handleSelectFlavor}
        onOpenShop={() => setShopOpen(true)}
      />

      <SectionDrawer
        activeSection={activeSection}
        flavor={flavor}
        onClose={() => setActiveSection('home')}
        onSelectFlavor={handleSelectFlavor}
        onOpenShop={() => setShopOpen(true)}
      />

      {activeSection === 'home' && !shopOpen && !contactOpen && (
        <ControlsDock
          flavor={flavor}
          tableView={tableView}
          autoSpin={autoSpin}
          exploded={exploded}
          isSwitching={isSwitching}
          onToggleTableView={() => setTableView((v) => !v)}
          onToggleAutoSpin={() => setAutoSpin((v) => !v)}
          onToggleExploded={() => setExploded((v) => !v)}
          onResetCamera={() => setResetSignal((n) => n + 1)}
          onSelectFlavor={handleSelectFlavor}
        />
      )}

      <ShopModal
        open={shopOpen}
        flavor={flavor}
        onClose={() => setShopOpen(false)}
        onSelectFlavor={handleSelectFlavor}
      />

      <ContactModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
      />
    </div>
  );
}
