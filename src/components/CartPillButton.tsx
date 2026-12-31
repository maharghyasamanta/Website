import { useEffect, useRef, useState } from 'react';

interface CartPillButtonProps {
  testId: string;
  ariaLabel: string;
  isLight: boolean;
  onAdd: () => boolean | void;
}

const ANIM_DURATION_MS = 2650;

export default function CartPillButton({
  testId,
  ariaLabel,
  isLight,
  onAdd,
}: CartPillButtonProps) {
  const [animCycle, setAnimCycle] = useState(0);
  const [animating, setAnimating] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleClick = () => {
    const result = onAdd();
    if (result === false) {
      return;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setAnimating(true);
    setAnimCycle((c) => c + 1);
    timerRef.current = window.setTimeout(() => {
      setAnimating(false);
      timerRef.current = null;
    }, ANIM_DURATION_MS);
  };

  return (
    <button
      type="button"
      data-testid={testId}
      onClick={handleClick}
      aria-label={ariaLabel}
      data-pill-state={animating ? 'animating' : 'idle'}
      className={`relative inline-flex items-center justify-center min-w-[96px] h-[38px] px-4 rounded-full border-2 overflow-hidden select-none whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#df6a39] motion-reduce:transition-none ${
        animating ? 'cart-pill-press-active' : 'hover:scale-[1.02] active:scale-[0.96] transition-transform'
      } ${
        isLight
          ? 'bg-[#fbf9f5] hover:bg-[#f3efe5] border-[#141210] text-[#141210]'
          : 'bg-[#171b26] hover:bg-[#1f2534] border-[#f4efe6] text-[#f4efe6]'
      }`}
    >
      {/* Idle & returning "Add" label */}
      <span
        key={`add-${animCycle}`}
        className={`relative z-10 text-[13px] font-extrabold tracking-[-0.01em] ${
          animating ? 'cart-pill-add-active' : ''
        }`}
      >
        Add
      </span>

      {/* Rolling cart + dropping terracotta-orange parcel */}
      {animating && (
        <span
          key={`cart-${animCycle}`}
          aria-hidden="true"
          className="cart-pill-cart-active pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <span className="relative inline-flex items-center justify-center w-[28px] h-[24px]">
            {/* Dropping rounded parcel box nestled into cart basket */}
            <span
              className={`cart-pill-box-active absolute left-[9.5px] top-[3.5px] w-[9.5px] h-[9px] rounded-[2px] ${
                isLight ? 'bg-[#df6a39]' : 'bg-[#e67342]'
              }`}
            />
            {/* Crisp shopping cart SVG over the bottom edge of the parcel */}
            <svg
              viewBox="0 0 28 24"
              className="relative z-10 w-[28px] h-[24px]"
              fill="none"
            >
              <path
                d="M2.5 4.2H5.6L8.3 15.2H20.4L22.6 7.5H7.2"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M8.4 15.2L9.2 17.5H19.6"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="10.4" cy="20.4" r="1.75" fill="currentColor" />
              <circle cx="18.6" cy="20.4" r="1.75" fill="currentColor" />
            </svg>
          </span>
        </span>
      )}

      {/* Terracotta-orange "Added" confirmation label */}
      {animating && (
        <span
          key={`added-${animCycle}`}
          aria-hidden="true"
          className={`cart-pill-added-active pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-[13.5px] font-extrabold tracking-[-0.01em] ${
            isLight ? 'text-[#df6a39]' : 'text-[#e67342]'
          }`}
        >
          Added
        </span>
      )}
    </button>
  );
}
