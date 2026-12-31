import { useEffect, useState, type MutableRefObject } from 'react';
import { ArrowUpRight, Check, Plus } from 'lucide-react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { formatInr } from '../three/sodaPhysics';
import { getEffectivePrice } from '../dining/orders';
import type { StorySceneControl } from './SodaSceneCanvas';
import SpiritCustomizer from './SpiritCustomizer';
import { DEFAULT_ICE_CUBES, DEFAULT_SPIRIT_ID, type SpiritId } from '../data/spiritConfig';

type WorkspaceTab = 'ingredients' | 'taste' | 'specs';

interface DesktopStoryWorkspaceProps {
  activeFlavor: FlavorId;
  cart: Partial<Record<FlavorId, number>>;
  priceOverrides?: Partial<Record<FlavorId, number>>;
  justAdded: Partial<Record<FlavorId, boolean>>;
  spiritChoice?: SpiritId;
  iceCubes?: number;
  onChangeSpirit?: (spirit: SpiritId) => void;
  onChangeIce?: (iceCubes: number) => void;
  storyControlRef: MutableRefObject<StorySceneControl>;
  storyWakeRef: MutableRefObject<((durationMs?: number) => void) | null>;
  onSelectFlavor: (id: FlavorId, dir?: 1 | -1) => void;
  onAddToCart: (id: FlavorId) => void;
  onOpenInShowcase: (id: FlavorId) => void;
}

const TAB_SPIN_DEG: Record<WorkspaceTab, number> = {
  ingredients: 0,
  taste: 120,
  specs: 240,
};

function getRailBadgeLabel(id: FlavorId): string {
  if (id.startsWith('campa')) return '50 YRS';
  if (id === 'biriyani' || id === 'bengali') return 'DUM';
  if (id === 'momos') return 'VEG';
  if (id === 'momo') return 'PAN FRIED';
  if (id === 'darjeelingFried') return 'PANFRIED';
  if (id === 'darjeelingSteamed') return 'STEAMED';
  if (id === 'coffee') return '75 MG';
  if (id === 'spirit') return '60 ML';
  return 'ZERO';
}

export default function DesktopStoryWorkspace({
  activeFlavor,
  cart,
  priceOverrides,
  justAdded,
  spiritChoice = DEFAULT_SPIRIT_ID,
  iceCubes = DEFAULT_ICE_CUBES,
  onChangeSpirit,
  onChangeIce,
  storyControlRef,
  storyWakeRef,
  onSelectFlavor,
  onAddToCart,
  onOpenInShowcase,
}: DesktopStoryWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('ingredients');
  const activeIdx = Math.max(0, FLAVOR_ORDER.indexOf(activeFlavor));
  const item = FLAVORS[activeFlavor];
  const unitPrice = getEffectivePrice(activeFlavor, priceOverrides);
  const qty = cart[activeFlavor] ?? 0;
  const added = Boolean(justAdded[activeFlavor]);

  const chapterNum = String(activeIdx + 1).padStart(2, '0');
  const totalNum = String(FLAVOR_ORDER.length).padStart(2, '0');

  useEffect(() => {
    storyControlRef.current.active = true;
    storyControlRef.current.spinDeg = TAB_SPIN_DEG[activeTab];
    storyControlRef.current.explode = 0;
    storyWakeRef.current?.(1800);
  }, [activeFlavor, activeTab, storyControlRef, storyWakeRef]);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest('[data-testid="soda-3d-canvas"]')) return;
      if (Math.abs(e.deltaY) < 1 && Math.abs(e.deltaX) < 1) return;
      const delta = (e.deltaY + e.deltaX) * 0.28;
      storyControlRef.current.active = true;
      storyControlRef.current.spinDeg = (storyControlRef.current.spinDeg + delta + 360) % 360;
      storyWakeRef.current?.(700);
    };
    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      storyControlRef.current.active = false;
      storyControlRef.current.spinDeg = 0;
      storyControlRef.current.explode = 0;
      storyWakeRef.current?.(600);
    };
  }, [storyControlRef, storyWakeRef]);

  const handleSelectChapter = (id: FlavorId) => {
    const nextIdx = FLAVOR_ORDER.indexOf(id);
    const dir: 1 | -1 = nextIdx >= activeIdx ? 1 : -1;
    onSelectFlavor(id, dir);
    storyWakeRef.current?.(2200);
  };

  const tabIndex = activeTab === 'ingredients' ? 0 : activeTab === 'taste' ? 1 : 2;
  const packSummary = item.packSizes.join(' · ');

  return (
    <div
      data-testid="scroll-story-view"
      data-active-chapter={activeFlavor}
      data-active-beat={tabIndex}
      className="fixed inset-0 z-30 flex flex-col pt-[72px] text-[#f5f4ef] pointer-events-none"
    >
      {/* Atmospheric background layer behind side panes only, keeping center 3D slot completely transparent */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Column 1: Left Numbered Chapter Rail */}
        <aside
          aria-label="Scroll story chapters"
          data-testid="story-progress-rail"
          className="v2-workspace-bg pointer-events-auto w-[72px] min-[1400px]:w-[88px] shrink-0 border-r border-[#f5f4ef]/12 flex flex-col items-center justify-between py-6"
        >
          <span className="font-mono text-[10px] tracking-[0.2em] text-[#e5b378] [writing-mode:vertical-rl] rotate-180 select-none">
            CHAPTER {chapterNum} / {totalNum}
          </span>

          <div className="flex flex-col gap-3 items-center">
            {FLAVOR_ORDER.map((id, idx) => {
              const target = FLAVORS[id];
              const isActive = id === activeFlavor;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`story-rail-dot-${id}`}
                  aria-label={`Jump to chapter ${idx + 1}: ${target.name}`}
                  aria-current={isActive ? 'step' : undefined}
                  title={target.name}
                  onClick={() => handleSelectChapter(id)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-mono text-[10.5px] transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378] ${
                    isActive
                      ? 'bg-[#e5b378] text-[#090b10] font-bold shadow-[0_0_16px_rgba(229,179,120,0.45)]'
                      : 'text-[#f5f4ef]/60 border border-transparent hover:border-[#f5f4ef]/20 hover:text-[#f5f4ef]'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[10px] tracking-[0.14em] text-[#f5f4ef]/55 uppercase select-none">
            {getRailBadgeLabel(activeFlavor)}
          </span>
        </aside>

        {/* Column 2: Left Editorial Detail & Tabbed Specs Card */}
        <section
          aria-label={`Details for ${item.name}`}
          data-testid={`story-chapter-${activeFlavor}`}
          className="v2-workspace-bg pointer-events-auto w-[390px] min-[1400px]:w-[460px] shrink-0 border-r border-[#f5f4ef]/12 flex flex-col justify-between px-7 py-7 min-[1400px]:px-9 min-[1400px]:py-8 overflow-y-auto no-scrollbar"
        >
          <div data-testid={`story-heading-${activeFlavor}`}>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#e5b378] mb-2 tabular-nums">
              {chapterNum} / {totalNum} ·{' '}
              {item.category === 'biryani'
                ? 'FOOD'
                : item.category === 'momos'
                ? 'MOMOS'
                : item.category === 'spirits'
                ? 'SPIRITS'
                : 'BEVERAGE'}{' '}
              · {item.shortNote}
            </p>

            <div className="flex items-baseline justify-between gap-4 mb-2">
              <h1 className="font-editorial text-[2.65rem] min-[1400px]:text-[3.2rem] font-bold leading-[0.95] tracking-[-0.03em] text-[#f5f4ef] [text-wrap:balance]">
                {item.name}
              </h1>
              <span
                data-testid={`story-heading-price-${activeFlavor}`}
                className="font-editorial text-[2.1rem] min-[1400px]:text-[2.45rem] font-semibold text-[#e5b378] leading-none shrink-0 tabular-nums"
              >
                {formatInr(unitPrice)}
              </span>
            </div>

            <p className="font-editorial italic text-[17px] min-[1400px]:text-[18.5px] text-[#f5f4ef]/65 leading-snug mb-5">
              {item.tagline} · {item.volumeLabel}
            </p>

            {activeFlavor === 'spirit' && onChangeSpirit && onChangeIce && (
              <div className="mb-4">
                <SpiritCustomizer
                  spirit={spiritChoice}
                  iceCubes={iceCubes}
                  onChangeSpirit={onChangeSpirit}
                  onChangeIce={onChangeIce}
                  variant="story"
                />
              </div>
            )}

            {/* Elevated Story Tabs Card */}
            <div className="rounded-2xl bg-[#161b26]/78 border border-[#f5f4ef]/12 p-5 min-[1400px]:p-6 shadow-[0_20px_44px_rgba(0,0,0,0.42)] flex flex-col gap-5">
              <div
                role="tablist"
                aria-label={`${item.name} details`}
                className="flex items-center gap-1.5 border-b border-[#f5f4ef]/12 pb-3.5 overflow-x-auto no-scrollbar"
              >
                {(
                  [
                    { id: 'ingredients', label: '01 Ingredients' },
                    { id: 'taste', label: '02 Taste' },
                    { id: 'specs', label: '03 Specs & Price' },
                  ] as const
                ).map((tab) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      data-testid={`story-tab-${tab.id}`}
                      onClick={() => setActiveTab(tab.id)}
                      className={`font-mono text-[10.5px] tracking-[0.1em] uppercase px-2.5 py-1.5 rounded-full border whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378] ${
                        selected
                          ? 'text-[#e5b378] border-[#e5b378] bg-[#e5b378]/15'
                          : 'text-[#f5f4ef]/60 border-transparent hover:text-[#f5f4ef] hover:border-[#f5f4ef]/15'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {activeTab === 'ingredients' && (
                <div className="flex flex-col gap-3">
                  {item.ingredients.slice(0, 4).map((ing) => (
                    <div
                      key={ing.name}
                      className="flex items-start justify-between gap-3 pb-2.5 border-b border-dashed border-[#f5f4ef]/12 last:border-b-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-[#f5f4ef] leading-snug">
                          {ing.name}
                        </div>
                        <div className="text-[11.5px] text-[#f5f4ef]/60 mt-0.5 leading-snug">
                          {ing.detail}
                        </div>
                      </div>
                      <span className="font-mono text-[12px] font-semibold text-[#e5b378] whitespace-nowrap shrink-0 tabular-nums">
                        {ing.amount}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === 'taste' && (
                <div className="flex flex-col gap-3.5">
                  {item.tasteProfile.map((metric) => (
                    <div key={metric.label} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-[#f5f4ef]">{metric.label}</span>
                        <span className="font-mono text-[12px] font-semibold text-[#e5b378] tabular-nums">
                          {metric.score} / 100
                        </span>
                      </div>
                      <div className="h-[3px] w-full rounded-full bg-[#f5f4ef]/12 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#e5b378] transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(0, metric.score))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === 'specs' && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-dashed border-[#f5f4ef]/12">
                    <div>
                      <div className="text-[13.5px] font-semibold text-[#f5f4ef]">Serving Size</div>
                      <div className="text-[11.5px] text-[#f5f4ef]/60 mt-0.5">{item.shortNote}</div>
                    </div>
                    <span className="font-mono text-[12px] font-semibold text-[#e5b378] whitespace-nowrap tabular-nums">
                      {item.volumeLabel}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-dashed border-[#f5f4ef]/12">
                    <div>
                      <div className="text-[13.5px] font-semibold text-[#f5f4ef]">Unit Price</div>
                      <div className="text-[11.5px] text-[#f5f4ef]/60 mt-0.5">
                        Freshly prepared &amp; chilled
                      </div>
                    </div>
                    <span className="font-mono text-[12px] font-semibold text-[#e5b378] whitespace-nowrap tabular-nums">
                      {formatInr(unitPrice)}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[13.5px] font-semibold text-[#f5f4ef]">Key Note</div>
                      <div className="text-[11.5px] text-[#f5f4ef]/60 mt-0.5 leading-snug">
                        {item.notes[0] ?? item.tagline}
                      </div>
                    </div>
                    <span className="font-mono text-[12px] font-semibold text-[#e5b378] whitespace-nowrap">
                      {item.category === 'biryani' || item.category === 'momos' ? 'Kitchen' : 'Chilled'}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid={`story-add-${activeFlavor}`}
                  onClick={() => onAddToCart(activeFlavor)}
                  aria-label={`Add ${item.name} to cart`}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[40px] rounded-full bg-[#e5b378] hover:bg-[#ecc28f] text-[#120905] px-4 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f4ef]"
                >
                  {added ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                      <span>Added{qty > 0 ? ` (${qty})` : ''}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
                      <span>Add to Cart{qty > 0 ? ` (${qty})` : ''}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid={`story-open-3d-${activeFlavor}`}
                  onClick={() => onOpenInShowcase(activeFlavor)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-full border border-[#f5f4ef]/18 hover:border-[#e5b378]/70 hover:bg-white/[0.06] text-[#f5f4ef] px-4 py-2 text-[12.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378]"
                >
                  <span>3D Studio</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#e5b378]" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <p className="font-mono text-[11px] text-[#f5f4ef]/60 border-t border-[#f5f4ef]/12 pt-4 mt-5 tabular-nums">
            Packs available: {packSummary} · MRP {formatInr(unitPrice)} {item.volumeLabel}
          </p>
        </section>

        {/* Column 3: Transparent Center Frame overlaying the live Three.js SodaSceneCanvas */}
        <section
          aria-label={`Interactive 3D view of ${item.name}`}
          className="relative flex-1 min-w-0 flex items-center justify-center pointer-events-none"
        >
          {activeFlavor !== 'biriyani' &&
            activeFlavor !== 'momo' &&
            activeFlavor !== 'darjeelingFried' &&
            activeFlavor !== 'darjeelingSteamed' && (
            <div
              aria-hidden="true"
              className="w-[82%] max-w-[430px] h-[82%] max-h-[580px] rounded-[24px] border border-dashed border-[#e5b378]/28 pointer-events-none"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute bottom-6 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-[#090b10]/82 border border-[#f5f4ef]/14 font-mono text-[10.5px] tracking-[0.08em] uppercase text-[#f5f4ef]/75 whitespace-nowrap"
          >
            Drag or scroll to rotate 360°
          </div>
        </section>

        {/* Column 4: Right Curated Collection Menu Summary */}
        <aside
          aria-label="Menu Summary"
          data-testid="story-summary"
          className="v2-workspace-bg pointer-events-auto w-[290px] min-[1400px]:w-[340px] shrink-0 border-l border-[#f5f4ef]/12 px-5 py-7 min-[1400px]:px-6 min-[1400px]:py-8 flex flex-col overflow-y-auto no-scrollbar"
        >
          <div className="mb-5">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#e5b378] mb-1">
              Curated Collection
            </p>
            <h2 className="font-editorial text-[1.75rem] font-bold leading-tight text-[#f5f4ef]">
              Menu Summary
            </h2>
            <p className="text-[12px] text-[#f5f4ef]/60 mt-1 leading-relaxed">
              {FLAVOR_ORDER.length} items prepared to perfection. Pair craft fizzes with dum handis.
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {FLAVOR_ORDER.map((id) => {
              const cardItem = FLAVORS[id];
              const isSelected = id === activeFlavor;
              const cardPrice = getEffectivePrice(id, priceOverrides);
              const cardQty = cart[id] ?? 0;

              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`story-summary-item-${id}`}
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => handleSelectChapter(id)}
                  className={`w-full text-left rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378] ${
                    isSelected
                      ? 'border-[#e5b378] bg-[#e5b378]/15'
                      : 'border-[#f5f4ef]/12 bg-[#161b26]/80 hover:border-[#e5b378]/45'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`text-[13.5px] font-semibold truncate ${
                        isSelected ? 'text-[#e5b378]' : 'text-[#f5f4ef]'
                      }`}
                    >
                      {cardItem.name}
                    </div>
                    <div className="font-mono text-[10.5px] text-[#f5f4ef]/60 truncate">
                      {cardItem.shortNote} · {cardItem.volumeLabel}
                    </div>
                  </div>
                  <div className="flex flex-col items-end shrink-0 leading-tight">
                    <span className="font-mono text-[13px] font-bold text-[#e5b378] tabular-nums">
                      {formatInr(cardPrice)}
                    </span>
                    {cardQty > 0 && (
                      <span className="font-mono text-[9.5px] text-[#f5f4ef]/70 tabular-nums">
                        {cardQty} in bag
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Subtle Bottom Editorial Footer Bar */}
      <footer className="pointer-events-auto h-[48px] shrink-0 border-t border-[#f5f4ef]/12 bg-[#090b10]/92 px-8 min-[1400px]:px-10 flex items-center justify-between font-mono text-[10px] tracking-[0.12em] uppercase text-[#f5f4ef]/60">
        <span>レストラン RESUTORAN · ZERO-SUGAR CRAFT DRINKS &amp; AUTHENTIC DUM BIRYANI</span>
        <span>CURATED IN HYDERABAD · NATIVE CRAFT</span>
      </footer>
    </div>
  );
}
