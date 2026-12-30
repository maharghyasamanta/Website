import { useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';
import { ORDER_LIMITS } from './config';
import { formatRupees, getEffectivePrice, type DraftLine } from './orders';
import chickenBiriyaniPhoto from '../assets/images/chicken_biriyani_card_1798223839649.jpg';
import bengaliBiryaniPhoto from '../assets/images/bengali_biryani_card_1798223838676.jpg';
import VegMark from '../components/VegMark';

type MenuCategoryFilter = 'all' | 'drinks' | 'biryani' | 'momos';

interface MenuBrowserProps {
  draft: DraftLine[];
  priceOverrides?: Partial<Record<FlavorId, number>>;
  itemNoteErrors?: Record<string, string>;
  onSetQty: (itemId: FlavorId, qty: number) => void;
  onSetNote: (itemId: FlavorId, note: string) => void;
}

const FILTER_CHIPS: Array<{ id: MenuCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'drinks', label: 'Drinks' },
  { id: 'biryani', label: 'Food' },
  { id: 'momos', label: 'Momos' },
];

export default function MenuBrowser({
  draft,
  priceOverrides,
  itemNoteErrors,
  onSetQty,
  onSetNote,
}: MenuBrowserProps) {
  const [filter, setFilter] = useState<MenuCategoryFilter>('all');

  const thumbnails = useMemo<Record<FlavorId, string>>(
    () => ({
      classic: createCardCanThumbnailDataUrl('classic'),
      blue: createCardCanThumbnailDataUrl('blue'),
      campa: createCardCanThumbnailDataUrl('campa'),
      campaLemon: createCardCanThumbnailDataUrl('campaLemon'),
      campaColaCan: createCardCanThumbnailDataUrl('campaColaCan'),
      campaOrange: createCardCanThumbnailDataUrl('campaOrange'),
      coffee: createCardCanThumbnailDataUrl('coffee'),
      biriyani: chickenBiriyaniPhoto,
      bengali: bengaliBiryaniPhoto,
      momos: '/assets/aistudio/image_2f586e9b.png',
      momo: createCardCanThumbnailDataUrl('momo'),
      darjeelingFried: createCardCanThumbnailDataUrl('darjeelingFried'),
      darjeelingSteamed: createCardCanThumbnailDataUrl('darjeelingSteamed'),
    }),
    []
  );

  const visibleIds = useMemo(
    () =>
      filter === 'all'
        ? FLAVOR_ORDER
        : FLAVOR_ORDER.filter((id) => FLAVORS[id].category === filter),
    [filter]
  );

  const draftById = useMemo(() => {
    const map = new Map<FlavorId, DraftLine>();
    draft.forEach((line) => map.set(line.itemId, line));
    return map;
  }, [draft]);

  return (
    <section aria-labelledby="menu-browser-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="menu-browser-heading"
          className="font-archivo text-xl sm:text-2xl font-black uppercase tracking-tight text-white"
        >
          Menu
        </h2>

        <div role="tablist" aria-label="Menu categories" className="flex flex-wrap gap-2">
          {FILTER_CHIPS.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`menu-filter-${chip.id}`}
                onClick={() => setFilter(chip.id)}
                className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473] ${
                  active
                    ? 'bg-[#d0a473] text-[#15100a]'
                    : 'bg-white/10 text-white/85 hover:bg-white/16 border border-white/15'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {visibleIds.map((id, idx) => {
          const item = FLAVORS[id];
          const line = draftById.get(id);
          const qty = line?.qty ?? 0;
          const note = line?.note ?? '';
          const noteError = itemNoteErrors?.[id];

          return (
            <motion.article
              key={id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.03 }}
              data-testid={`menu-item-${id}`}
              className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                qty > 0
                  ? 'bg-[#1a110a]/95 border-[#d0a473]/70'
                  : 'soda-glass-surface border-white/12'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={
                    item.category === 'biryani' || item.category === 'momos'
                      ? 'h-20 w-24 shrink-0 rounded-xl bg-[#120e0b] border border-[#cf9e61]/22 flex items-center justify-center overflow-hidden'
                      : 'h-20 w-20 shrink-0 rounded-xl bg-black/35 flex items-center justify-center overflow-hidden p-1'
                  }
                >
                  <img
                    src={thumbnails[id]}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className={
                      item.category === 'biryani' || item.category === 'momos'
                        ? 'h-full w-full object-cover object-center'
                        : 'h-full w-full object-contain'
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-editorial text-xl font-semibold leading-tight text-white">
                      {item.name}
                    </h3>
                    {item.isVeg && <VegMark size="sm" className="mt-1" />}
                  </div>
                  <p className="mt-1 text-xs text-white/72 leading-snug">
                    {item.tagline}
                  </p>
                  <div className="mt-2 flex items-baseline gap-2 text-xs text-white/60">
                    <span className="text-base font-extrabold text-[#f3cfa5] tabular-nums">
                      {formatRupees(getEffectivePrice(id, priceOverrides))}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.volumeLabel}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  {qty === 0 ? (
                    <button
                      type="button"
                      data-testid={`menu-add-${id}`}
                      onClick={() => onSetQty(id, 1)}
                      className="nocturne-btn-fill ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                  ) : (
                    <div className="ml-auto inline-flex items-center gap-2 rounded-full bg-black/45 border border-[#d0a473]/55 p-1">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        data-testid={`menu-dec-${id}`}
                        onClick={() => onSetQty(id, qty - 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span
                        data-testid={`menu-qty-${id}`}
                        className="min-w-[24px] text-center text-sm font-extrabold tabular-nums text-white"
                      >
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        data-testid={`menu-inc-${id}`}
                        disabled={qty >= ORDER_LIMITS.MAX_ITEM_QTY}
                        onClick={() => onSetQty(id, Math.min(ORDER_LIMITS.MAX_ITEM_QTY, qty + 1))}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#d0a473] hover:bg-[#dbb283] text-[#15100a] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {qty > 0 && (
                  <div>
                    <label
                      htmlFor={`note-${id}`}
                      className="sr-only"
                    >
                      Note for {item.name}
                    </label>
                    <input
                      id={`note-${id}`}
                      type="text"
                      maxLength={ORDER_LIMITS.MAX_ITEM_NOTE_LEN}
                      value={note}
                      aria-invalid={Boolean(noteError)}
                      aria-describedby={noteError ? `note-error-${id}` : undefined}
                      onChange={(e) => onSetNote(id, e.target.value)}
                      placeholder="Add note (e.g. less spicy, no ice)"
                      className="w-full rounded-xl bg-black/45 border border-white/18 px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#d0a473] focus:outline-none"
                    />
                    {noteError && (
                      <p id={`note-error-${id}`} className="mt-1 text-xs text-red-300">
                        {noteError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
