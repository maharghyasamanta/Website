import type { NavSectionId } from '../data/flavors';

interface HeaderProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  onOpenContact: () => void;
}

const NAV_ITEMS: Array<{ id: NavSectionId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'ingredients', label: 'Ingredients' },
  { id: 'taste', label: 'Taste' },
  { id: 'eco', label: 'Eco' },
  { id: 'reviews', label: 'Reviews' },
];

export default function Header({
  activeSection,
  onSelectSection,
  onOpenContact,
}: HeaderProps) {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between gap-4 px-[4%] py-6 pointer-events-none">
      {/* Zone 1: Single clean wordmark + icon */}
      <a
        href="#home"
        onClick={(e) => {
          e.preventDefault();
          onSelectSection('home');
        }}
        className="pointer-events-auto flex items-center gap-2.5 text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#fbcfe8] rounded-full"
      >
        <svg
          width="30"
          height="30"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
          <path
            d="M12 8V16M8 12H16"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <span className="font-heading text-2xl leading-none pt-1">Soda</span>
      </a>

      {/* Zone 2: Glass navigation bar */}
      <nav
        aria-label="Primary"
        className="pointer-events-auto soda-glass-surface hidden md:flex items-center gap-1.5 rounded-full p-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`font-nav whitespace-nowrap shrink-0 rounded-full px-5 py-2 text-[13px] font-semibold transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbcfe8] ${
                isActive
                  ? 'bg-[#fbcfe8] text-[#011d17]'
                  : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Primary Contact CTA */}
      <button
        type="button"
        onClick={onOpenContact}
        className="pointer-events-auto whitespace-nowrap shrink-0 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 px-7 py-3 text-[13px] font-semibold text-white transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbcfe8]"
      >
        Contact Us
      </button>
    </header>
  );
}
