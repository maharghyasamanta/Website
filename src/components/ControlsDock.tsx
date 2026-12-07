import { useState } from 'react';
import { ChevronUp, ChevronDown, RotateCcw, Layers, RefreshCw, Camera } from 'lucide-react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { getNextFlavorId } from '../three/sodaPhysics';

interface ControlsDockProps {
  flavor: FlavorId;
  tableView: boolean;
  autoSpin: boolean;
  exploded: boolean;
  isSwitching: boolean;
  onToggleTableView: () => void;
  onToggleAutoSpin: () => void;
  onToggleExploded: () => void;
  onResetCamera: () => void;
  onSelectFlavor: (flavor: FlavorId) => void;
}

export default function ControlsDock({
  flavor,
  tableView,
  autoSpin,
  exploded,
  isSwitching,
  onToggleTableView,
  onToggleAutoSpin,
  onToggleExploded,
  onResetCamera,
  onSelectFlavor,
}: ControlsDockProps) {
  const [expanded, setExpanded] = useState(false);
  const nextFlavor = getNextFlavorId(FLAVOR_ORDER, flavor, 1);

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleTableView}
          aria-pressed={tableView}
          className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fbcfe8] ${
            tableView
              ? 'bg-[#fbcfe8] text-[#011d17] border-[#fbcfe8]'
              : 'bg-black/65 hover:bg-black/80 text-white/85 hover:text-white border-white/15'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          <span className="whitespace-nowrap">
            {tableView ? 'Table Camera' : 'Studio View'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex items-center gap-1.5 rounded-full bg-black/65 hover:bg-black/80 border border-white/15 px-3.5 py-1.5 text-[12px] font-medium text-white/85 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fbcfe8]"
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span className="whitespace-nowrap">
            {expanded ? 'Hide 3D Controls' : '3D Controls'}
          </span>
        </button>
      </div>

      {expanded && (
        <div
          role="region"
          aria-label="3D Studio Controls"
          className="pointer-events-auto mt-2 soda-glass-surface flex flex-wrap items-center justify-center gap-2 rounded-2xl px-3.5 py-2.5 max-w-[92vw]"
        >
          <button
            type="button"
            onClick={() => onSelectFlavor(nextFlavor)}
            disabled={isSwitching}
            className="whitespace-nowrap rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Switch to {FLAVORS[nextFlavor].name}
          </button>

          <button
            type="button"
            onClick={onToggleAutoSpin}
            aria-pressed={autoSpin}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              autoSpin
                ? 'bg-[#fbcfe8] text-[#011d17]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Auto-Spin</span>
          </button>

          <button
            type="button"
            onClick={onToggleExploded}
            aria-pressed={exploded}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              exploded
                ? 'bg-[#fbcfe8] text-[#011d17]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Exploded View</span>
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset View</span>
          </button>
        </div>
      )}
    </div>
  );
}
