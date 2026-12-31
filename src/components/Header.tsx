import { useState, type RefObject } from 'react';
import { ArrowLeft, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import type { NavSectionId } from '../data/flavors';
import ThemeDotToggle from './ThemeDotToggle';
import ScrambleText from './ScrambleText';
import type { HomeThemeMode, ThemeWipeOrigin } from './themeDotMath';

interface HeaderProps {
  activeSection: NavSectionId;
  cartCount: number;
  cartButtonRef: RefObject<HTMLButtonElement | null>;
  badgeRef: RefObject<HTMLSpanElement | null>;
  viewMode?: 'landing' | 'showcase' | 'dining' | 'story';
  diningUnreadCount?: number;
  homeTheme?: HomeThemeMode;
  onToggleHomeTheme?: (origin?: ThemeWipeOrigin) => void;
  onOpenDining?: () => void;
  onOpenStory?: () => void;
  onBackToLanding?: () => void;
  onSelectSection: (section: NavSectionId) => void;
  onOpenContact: () => void;
  onOpenCart: () => void;
}

const NAV_LINKS: Array<{ id: Exclude<NavSectionId, 'home'>; label: string }> = [
  { id: 'ingredients', label: 'Ingredients' },
  { id: 'taste', label: 'Taste' },
  { id: 'eco', label: 'Eco' },
  { id: 'reviews', label: 'Reviews' },
];

export default function Header({
  activeSection,
  cartCount,
  cartButtonRef,
  badgeRef,
  viewMode = 'landing',
  diningUnreadCount = 0,
  homeTheme = 'dark',
  onToggleHomeTheme,
  onOpenDining,
  onOpenStory,
  onBackToLanding,
  onSelectSection,
  onOpenContact,
  onOpenCart,
}: HeaderProps) {
  const cartAriaLabel =
    cartCount > 0
      ? `Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`
      : 'Cart';

  const diningAriaLabel =
    diningUnreadCount > 0
      ? `Order at Table, ${diningUnreadCount} unread`
      : 'Order at Table';

  const isBarMode = viewMode === 'story' || viewMode === 'landing' || viewMode === 'dining';
  const isLightHome = viewMode === 'landing' && homeTheme === 'light';
  const [wordmarkTrigger, setWordmarkTrigger] = useState(0);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 h-[72px] flex items-center justify-between gap-2 sm:gap-4 px-3.5 sm:px-5 md:px-10 pointer-events-none transition-colors duration-300 ${
        isBarMode
          ? isLightHome
            ? 'bg-[#f4f2ee]/92 border-b border-[#181614]/10 backdrop-blur-md'
            : 'bg-[#090b10]/95 border-b border-[#f5f4ef]/12'
          : 'nocturne-top-veil'
      }`}
    >
      {/* Zone 1: Editorial Cormorant Garamond wordmark & optional back-to-menu action in 3D/Story view */}
      <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 md:gap-5 shrink-0">
        <a
          href="#home"
          aria-label="レストラン Resutoran Home"
          data-testid="brand-wordmark"
          onMouseEnter={() => setWordmarkTrigger((n) => n + 1)}
          onClick={(e) => {
            e.preventDefault();
            setWordmarkTrigger((n) => n + 1);
            onSelectSection('home');
            onBackToLanding?.();
          }}
          className="flex flex-col items-start whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5b378] rounded-sm"
        >
          <span
            className={`font-mono text-[10px] font-medium tracking-[0.28em] uppercase leading-none mb-0.5 transition-colors duration-300 ${
              isLightHome ? 'text-[#9e6728]' : 'text-[#e5b378]'
            }`}
          >
            レストラン
          </span>
          <ScrambleText
            text="Resutoran"
            isLight={isLightHome}
            triggerSignal={wordmarkTrigger}
            className={`font-editorial text-[24px] sm:text-[27px] md:text-[30px] font-bold tracking-[-0.02em] leading-none transition-colors duration-300 ${
              isLightHome ? 'text-[#181614]' : 'text-[#f5f4ef]'
            }`}
          />
        </a>

        {(viewMode === 'showcase' || viewMode === 'story') && onBackToLanding && (
          <button
            type="button"
            onClick={onBackToLanding}
            data-testid="back-to-menu-btn"
            aria-label="Back to menu"
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-[#f5f4ef]/12 hover:border-[#e5b378]/60 px-3 sm:px-3.5 py-1.5 font-mono text-[11.5px] font-medium text-[#f5f4ef]/75 hover:text-[#f5f4ef] transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378] motion-reduce:transition-none"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#e5b378]" aria-hidden="true" />
            <span>Menu</span>
          </button>
        )}
      </div>

      {/* Zone 2: Clean Geist Mono uppercase navigation links */}
      <nav
        aria-label="Primary"
        className="pointer-events-auto hidden lg:flex items-center gap-6 xl:gap-8"
      >
        {NAV_LINKS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-1 font-mono text-[11.5px] uppercase tracking-[0.12em] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5b378] ${
                isActive
                  ? isLightHome
                    ? 'text-[#9e6728]'
                    : 'text-[#e5b378]'
                  : isLightHome
                  ? 'text-[#4e4840] hover:text-[#181614]'
                  : 'text-[#f5f4ef]/65 hover:text-[#f5f4ef]'
              }`}
            >
              {item.label}
              <span
                aria-hidden="true"
                className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#e5b378] transition-opacity duration-200 ${
                  isActive ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </button>
          );
        })}

        {onOpenStory && (
          <button
            type="button"
            onClick={onOpenStory}
            aria-current={viewMode === 'story' ? 'page' : undefined}
            data-testid="header-story-btn"
            className={`relative py-1 font-mono text-[11.5px] uppercase tracking-[0.12em] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5b378] ${
              viewMode === 'story'
                ? 'text-[#e5b378]'
                : isLightHome
                ? 'text-[#4e4840] hover:text-[#181614]'
                : 'text-[#f5f4ef]/65 hover:text-[#f5f4ef]'
            }`}
          >
            Scroll story
            <span
              aria-hidden="true"
              className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#e5b378] transition-opacity duration-200 ${
                viewMode === 'story' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenContact}
          className={`relative py-1 font-mono text-[11.5px] uppercase tracking-[0.12em] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e5b378] ${
            isLightHome ? 'text-[#4e4840] hover:text-[#181614]' : 'text-[#f5f4ef]/65 hover:text-[#f5f4ef]'
          }`}
        >
          Contact
        </button>
      </nav>

      {/* Zone 3: Home dot-matrix theme toggle (between Contact and Table) + Outline Table CTA + Accent Cart CTA */}
      <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 shrink-0">
        {viewMode === 'landing' && onToggleHomeTheme && (
          <ThemeDotToggle theme={homeTheme} onToggle={onToggleHomeTheme} className="mr-0.5 sm:mr-1" />
        )}

        {onOpenDining && (
          <button
            type="button"
            onClick={onOpenDining}
            aria-label={diningAriaLabel}
            aria-current={viewMode === 'dining' ? 'page' : undefined}
            data-testid="header-dining-btn"
            className={`relative overflow-visible flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-full border px-3 sm:px-4 py-1.5 sm:py-2 text-[12px] sm:text-[12.5px] font-semibold tracking-[0.01em] transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378] ${
              viewMode === 'dining'
                ? 'border-[#e5b378] bg-[#e5b378]/15 text-[#e5b378]'
                : isLightHome
                ? 'border-[#181614]/18 hover:border-[#b37b36] bg-white/60 hover:bg-white text-[#181614]'
                : 'border-[#f5f4ef]/18 hover:border-[#e5b378]/70 bg-transparent hover:bg-white/[0.06] text-[#f5f4ef]'
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5 stroke-[2]" aria-hidden="true" />
            <span className="hidden sm:inline">Table</span>
            <span className="sm:hidden">Table</span>
            {diningUnreadCount > 0 && (
              <span
                data-testid="header-dining-badge"
                className="absolute -top-1.5 -right-1.5 flex min-w-[19px] h-[19px] items-center justify-center rounded-full bg-[#B91C1C] text-white px-1 text-[10.5px] font-extrabold leading-none tabular-nums shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
              >
                {diningUnreadCount}
              </span>
            )}
          </button>
        )}

        <button
          ref={cartButtonRef}
          type="button"
          onClick={onOpenCart}
          aria-label={cartAriaLabel}
          data-testid="cart-button"
          className="relative overflow-visible flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-full bg-[#e5b378] hover:bg-[#ecc28f] text-[#120905] px-3.5 sm:px-4.5 py-1.5 sm:py-2 text-[12px] sm:text-[12.5px] font-semibold tracking-[0.01em] transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f4ef]"
        >
          <ShoppingBag className="w-3.5 h-3.5 stroke-[2.1]" aria-hidden="true" />
          <span>Cart</span>
          {cartCount > 0 && (
            <span
              ref={badgeRef}
              data-testid="cart-badge"
              className="absolute -top-1.5 -right-1.5 flex min-w-[19px] h-[19px] items-center justify-center rounded-full bg-[#f5f4ef] text-[#090b10] px-1 text-[10.5px] font-extrabold leading-none tabular-nums shadow-[0_4px_12px_rgba(0,0,0,0.35)]"
            >
              {cartCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
