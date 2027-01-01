import { useEffect, useRef } from 'react';
import { FLAVORS, type FlavorId } from '../data/flavors';
import {
  computeElbowCalloutGeometry,
  resolveStaggeredCalloutSlots,
} from '../utils/calloutLayout';

export interface ProjectedCalloutPoint {
  id: string;
  x: number;
  y: number;
}

export type CalloutFrameUpdater = (
  points: ProjectedCalloutPoint[],
  explodeAmount: number
) => void;

interface IngredientCalloutOverlayProps {
  flavor: FlavorId;
  exploded: boolean;
  registerUpdater: (fn: CalloutFrameUpdater | null) => void;
}

export default function IngredientCalloutOverlay({
  flavor,
  exploded,
  registerUpdater,
}: IngredientCalloutOverlayProps) {
  const specs = FLAVORS[flavor].anatomyCallouts;

  const groupRefs = useRef<Array<SVGGElement | null>>([]);
  const lineRefs = useRef<Array<SVGPolylineElement | null>>([]);
  const ringRefs = useRef<Array<SVGCircleElement | null>>([]);
  const dotRefs = useRef<Array<SVGCircleElement | null>>([]);
  const labelRefs = useRef<Array<SVGTextElement | null>>([]);
  const detailRefs = useRef<Array<SVGTextElement | null>>([]);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const updater: CalloutFrameUpdater = (points, explodeAmount) => {
      const svg = svgRef.current;
      if (!svg) return;

      const alpha = Math.max(0, Math.min(1, (explodeAmount - 0.12) / 0.55));
      svg.style.opacity = String(alpha);
      if (alpha <= 0.01 || points.length === 0) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const minY = 132;
      const maxY = Math.max(270, vh * 0.54);

      const paired = specs.map((spec, idx) => {
        const pt = points[idx] ?? { id: spec.id, x: vw * 0.5, y: vh * 0.3 };
        return { spec, pt };
      });

      const targetYs = resolveStaggeredCalloutSlots(
        paired.map((item) => ({ y: item.pt.y, side: item.spec.side })),
        minY,
        maxY,
        68
      );

      paired.forEach(({ spec, pt }, idx) => {
        const g = groupRefs.current[idx];
        const poly = lineRefs.current[idx];
        const ring = ringRefs.current[idx];
        const dot = dotRefs.current[idx];
        const labelEl = labelRefs.current[idx];
        const detailEl = detailRefs.current[idx];
        if (!g || !poly || !ring || !dot || !labelEl || !detailEl) return;

        const geom = computeElbowCalloutGeometry(
          pt.x,
          pt.y,
          targetYs[idx],
          spec.side,
          vw
        );

        poly.setAttribute(
          'points',
          `${geom.anchorX.toFixed(1)},${geom.anchorY.toFixed(1)} ${geom.kneeX.toFixed(
            1
          )},${geom.kneeY.toFixed(1)} ${geom.endX.toFixed(1)},${geom.endY.toFixed(1)}`
        );

        ring.setAttribute('cx', geom.anchorX.toFixed(1));
        ring.setAttribute('cy', geom.anchorY.toFixed(1));
        dot.setAttribute('cx', geom.anchorX.toFixed(1));
        dot.setAttribute('cy', geom.anchorY.toFixed(1));

        labelEl.setAttribute('x', geom.labelX.toFixed(1));
        labelEl.setAttribute('y', (geom.labelY - 2).toFixed(1));
        labelEl.setAttribute('text-anchor', geom.textAnchor);

        detailEl.setAttribute('x', geom.labelX.toFixed(1));
        detailEl.setAttribute('y', (geom.labelY + 15).toFixed(1));
        detailEl.setAttribute('text-anchor', geom.textAnchor);
      });
    };

    registerUpdater(updater);
    return () => registerUpdater(null);
  }, [specs, registerUpdater]);

  if (!exploded) return null;

  return (
    <>
      {/* Subtle side scrims keep desktop callout typography readable over bright wood planks or props */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-20 pointer-events-none hidden md:block"
        style={{
          background:
            'linear-gradient(90deg, rgba(6,9,14,0.62) 0%, rgba(6,9,14,0.22) 19%, rgba(6,9,14,0) 32%, rgba(6,9,14,0) 68%, rgba(6,9,14,0.22) 81%, rgba(6,9,14,0.62) 100%)',
        }}
      />

      {/* Desktop / Tablet: Live 3D-tracked architectural elbow leader lines with Newsreader italic labels */}
      <svg
        ref={svgRef}
        data-testid="ingredient-callouts-svg"
        aria-hidden="true"
        className="fixed inset-0 z-30 pointer-events-none hidden md:block transition-opacity duration-200"
        width="100%"
        height="100%"
        style={{ opacity: 0 }}
      >
        <defs>
          <filter id="callout-text-shadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="2" stdDeviation="3.5" floodColor="#000000" floodOpacity="0.95" />
          </filter>
        </defs>
        {specs.map((item, idx) => (
          <g
            key={item.id}
            ref={(el) => {
              groupRefs.current[idx] = el;
            }}
          >
            <polyline
              ref={(el) => {
                lineRefs.current[idx] = el;
              }}
              fill="none"
              stroke="#e8be84"
              strokeWidth="1.25"
              strokeOpacity="0.88"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              ref={(el) => {
                ringRefs.current[idx] = el;
              }}
              r="6"
              fill="none"
              stroke="#e8be84"
              strokeWidth="1"
              strokeOpacity="0.55"
            />
            <circle
              ref={(el) => {
                dotRefs.current[idx] = el;
              }}
              r="2.6"
              fill="#fbf7f1"
            />
            <text
              ref={(el) => {
                labelRefs.current[idx] = el;
              }}
              className="font-editorial-italic"
              fontSize="21"
              fill="#ffffff"
              filter="url(#callout-text-shadow)"
            >
              {item.label}
            </text>
            <text
              ref={(el) => {
                detailRefs.current[idx] = el;
              }}
              className="font-archivo"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="1.6"
              fill="#e8be84"
              filter="url(#callout-text-shadow)"
            >
              {item.detail.toUpperCase()}
            </text>
          </g>
        ))}
      </svg>

      {/* Mobile (<768px): Compact architectural 2x2 legend docked cleanly below the 3D centerpiece */}
      <div
        data-testid="ingredient-callouts-mobile"
        aria-label="Exploded component details"
        className="fixed inset-x-3 bottom-[316px] z-30 grid grid-cols-2 gap-x-3 gap-y-2 md:hidden pointer-events-none"
      >
        {specs.map((item) => (
          <div
            key={item.id}
            className="border-l border-[#e8be84]/80 pl-2.5 py-1 bg-black/65 rounded-r-md"
          >
            <div className="font-editorial-italic text-[13.5px] leading-tight text-white">
              {item.label}
            </div>
            <div className="font-archivo text-[8.5px] font-bold tracking-[0.11em] uppercase text-[#e8be84] mt-0.5">
              {item.detail}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
