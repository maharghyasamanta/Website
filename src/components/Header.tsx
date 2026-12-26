import type { RefObject } from 'react';
import { ArrowLeft, LayoutGrid, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import type { NavSectionId } from '../data/flavors';

interface HeaderProps {
  activeSection: NavSectionId;
  cartCount: number;
  cartButtonRef: RefObject<HTMLButtonElement | null>;
  badgeRef: RefObject<HTMLSpanElement | null>;
  viewMode?: 'landing' | 'showcase' | 'dining' | 'story';
  diningUnreadCount?: number;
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
  viewMode = 'story',
  diningUnreadCount = 0,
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

  return (
    <header className="nocturne-top-veil fixed top-0 left-0 right-0 z-50 flex items-center justify-between gap-2 sm:gap-4 px-3.5 sm:px-5 md:px-10 py-4 md:py-6 pointer-events-none">
      {/* Zone 1: Editorial Newsreader wordmark & Menu hub action */}
      <div className="pointer-events-auto flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
        <a
          href="#story"
          aria-label="レストラン Resutoran Scroll Story"
          data-testid="brand-wordmark"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection('home');
            if (onOpenStory) onOpenStory();
            else onBackToLanding?.();
          }}
          className="flex flex-col items-start whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c] rounded-sm"
        >
          <span className="text-[10px] md:text-[11px] font-medium tracking-[0.22em] text-[#e8be84] leading-none mb-1">
            レストラン
          </span>
          <span className="font-editorial text-[21px] sm:text-[24px] md:text-[28px] font-semibold tracking-[-0.02em] leading-none text-white">
            Resutoran
          </span>
        </a>

        {(viewMode === 'showcase' || viewMode === 'story') && onBackToLanding && (
          <button
            type="button"
            onClick={onBackToLanding}
            data-testid="back-to-menu-btn"
            aria-label={viewMode === 'story' ? 'Open full menu and dining views' : 'Back to menu'}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full bg-black/55 hover:bg-black/80 border border-white/18 hover:border-[#d9a86c]/70 px-3 py-1.5 text-[12px] font-semibold text-white/90 hover:text-white transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d9a86c] motion-reduce:transition-none"
          >
            {viewMode === 'story' ? (
              <LayoutGrid className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
            ) : (
              <ArrowLeft className="w-3.5 h-3.5 text-[#e8be84]" aria-hidden="true" />
            )}
            <span>Menu</span>
          </button>
        )}
      </div>

      {/* Zone 2: Clean unboxed navigation links with Scroll Story featured first */}
      <nav
        aria-label="Primary"
        className="pointer-events-auto hidden md:flex items-center gap-6 lg:gap-8"
      >
        {onOpenStory && (
          <button
            type="button"
            onClick={onOpenStory}
            aria-current={viewMode === 'story' ? 'page' : undefined}
            data-testid="header-story-btn"
            className={`relative py-1 text-[13.5px] font-medium tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c] ${
              viewMode === 'story' ? 'text-[#d9a86c]' : 'text-white/85 hover:text-white'
            }`}
          >
            Scroll story
            <span
              aria-hidden="true"
              className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] rounded-full bg-[#d9a86c] transition-opacity duration-200 ${
                viewMode === 'story' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </button>
        )}

        {NAV_LINKS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-1 text-[13.5px] font-medium tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c] ${
                isActive ? 'text-[#d9a86c]' : 'text-white/85 hover:text-white'
              }`}
            >
              {item.label}
              <span
                aria-hidden="true"
                className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] rounded-full bg-[#d9a86c] transition-opacity duration-200 ${
                  isActive ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenContact}
          className="relative py-1 text-[13.5px] font-medium tracking-[0.01em] text-white/85 hover:text-white whitespace-nowrap shrink-0 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9a86c]"
        >
          Contact
        </button>
      </nav>

      {/* Zone 3: Order at Table CTA + Cart CTA */}
      <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 shrink-0">
        {onOpenDining && (
          <button
            type="button"
            onClick={onOpenDining}
            aria-label={diningAriaLabel}
            aria-current={viewMode === 'dining' ? 'page' : undefined}
            data-testid="header-dining-btn"
            className={`relative overflow-visible flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-full bg-[#d0a473] hover:bg-[#dbb283] text-[#15100a] px-3 sm:px-4 py-2 sm:py-2.5 text-[12px] sm:text-[13px] font-bold tracking-[0.01em] shadow-[0_8px_22px_rgba(0,0,0,0.3)] transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white ${
              viewMode === 'dining' ? 'ring-2 ring-white/85 ring-offset-2 ring-offset-[#120905]' : ''
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5 stroke-[2.4]" aria-hidden="true" />
            <span className="hidden sm:inline">Order at Table</span>
            <span className="sm:hidden">Table</span>
            {diningUnreadCount > 0 && (
              <span
                data-testid="header-dining-badge"
                className="absolute -top-1.5 -right-1.5 flex min-w-[20px] h-[20px] items-center justify-center rounded-full bg-[#B91C1C] text-white px-1 text-[11px] font-extrabold leading-none tabular-nums shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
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
          className="relative overflow-visible flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-full bg-[#cd9f6e] hover:bg-[#d8ad7d] text-[#16100a] px-3.5 sm:px-5 py-2 sm:py-2.5 text-[12px] sm:text-[13px] font-bold tracking-[0.01em] shadow-[0_8px_22px_rgba(0,0,0,0.3)] transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#ffffff]"
        >
          <ShoppingBag className="w-3.5 h-3.5 stroke-[2.3]" aria-hidden="true" />
          <span>Cart</span>
          {cartCount > 0 && (
            <span
              ref={badgeRef}
              data-testid="cart-badge"
              className="absolute -top-1.5 -right-1.5 flex min-w-[20px] h-[20px] items-center justify-center rounded-full bg-[#fbf7f1] text-[#16100a] px-1 text-[11px] font-extrabold leading-none tabular-nums shadow-[0_4px_12px_rgba(0,0,0,0.35)]"
            >
              {cartCount}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
