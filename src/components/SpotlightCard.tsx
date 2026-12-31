import { useCallback, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { computeSpotlightCoords } from './spotlightMath';

interface SpotlightCardProps {
  isLight: boolean;
  className: string;
  children: ReactNode;
}

/**
 * Cursor-tracking spotlight card with radial surface glow and
 * proximity-illuminated 1.5px perimeter border highlight.
 */
export default function SpotlightCard({
  isLight,
  className,
  children,
}: SpotlightCardProps) {
  const articleRef = useRef<HTMLElement | null>(null);
  const [active, setActive] = useState(false);

  const syncPointer = useCallback((clientX: number, clientY: number) => {
    const el = articleRef.current;
    if (!el) return;
    const coords = computeSpotlightCoords(clientX, clientY, el.getBoundingClientRect());
    el.style.setProperty('--spot-x', coords.cssX);
    el.style.setProperty('--spot-y', coords.cssY);
  }, []);

  const handlePointerEnter = (e: PointerEvent<HTMLElement>) => {
    syncPointer(e.clientX, e.clientY);
    setActive(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLElement>) => {
    syncPointer(e.clientX, e.clientY);
    if (!active) {
      setActive(true);
    }
  };

  const handlePointerLeave = () => {
    setActive(false);
  };

  const surfaceGradient = isLight
    ? 'radial-gradient(280px circle at var(--spot-x, -999px) var(--spot-y, -999px), rgba(208, 164, 115, 0.16), rgba(232, 190, 132, 0.05) 44%, transparent 76%)'
    : 'radial-gradient(280px circle at var(--spot-x, -999px) var(--spot-y, -999px), rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.045) 42%, transparent 74%)';

  const borderGradient = isLight
    ? 'radial-gradient(210px circle at var(--spot-x, -999px) var(--spot-y, -999px), rgba(166, 108, 42, 0.94), rgba(208, 164, 115, 0.45) 46%, transparent 78%)'
    : 'radial-gradient(210px circle at var(--spot-x, -999px) var(--spot-y, -999px), rgba(255, 255, 255, 0.92), rgba(232, 190, 132, 0.40) 45%, transparent 76%)';

  return (
    <article
      ref={articleRef}
      data-spotlight-card="true"
      data-spotlight-active={active ? 'true' : 'false'}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      className={`relative overflow-hidden ${className}`}
    >
      {/* Soft radial surface glow under content */}
      <span
        aria-hidden="true"
        style={{ background: surfaceGradient }}
        className={`pointer-events-none absolute inset-0 z-0 rounded-2xl transition-opacity duration-300 motion-reduce:transition-none ${
          active ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {children}

      {/* Masked 1.5px radial perimeter glow hugging the card border near the cursor */}
      <span
        aria-hidden="true"
        style={{ background: borderGradient }}
        className={`spotlight-border-ring pointer-events-none absolute inset-0 z-20 rounded-2xl transition-opacity duration-200 motion-reduce:transition-none ${
          active ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </article>
  );
}
