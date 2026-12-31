import { useMemo, useState } from 'react';
import { Check, IndianRupee, RotateCcw } from 'lucide-react';
import { FLAVORS, FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { createCardCanThumbnailDataUrl } from '../three/proceduralTextures';
import { formatRupees, getEffectivePrice, MAX_MENU_PRICE_INR, MIN_MENU_PRICE_INR } from './orders';
import chickenBiriyaniPhoto from '../assets/images/chicken_biriyani_card_1798223839649.jpg';
import bengaliBiryaniPhoto from '../assets/images/bengali_biryani_card_1798223838676.jpg';

interface MenuPriceEditorProps {
  priceOverrides: Partial<Record<FlavorId, number>>;
  onUpdatePrice: (
    itemId: FlavorId,
    rawPrice: string
  ) => { ok: true; value: { itemId: FlavorId; price: number } } | { ok: false; error: string };
  onResetPrice: (itemId?: FlavorId) => void;
}

export default function MenuPriceEditor({
  priceOverrides,
  onUpdatePrice,
  onResetPrice,
}: MenuPriceEditorProps) {
  const [drafts, setDrafts] = useState<Partial<Record<FlavorId, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<FlavorId, string>>>({});
  const [savedIds, setSavedIds] = useState<Partial<Record<FlavorId, boolean>>>({});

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
      spirit: createCardCanThumbnailDataUrl('spirit'),
    }),
    []
  );

  const overrideCount = Object.keys(priceOverrides).length;

  const foodIds = useMemo(
    () => FLAVOR_ORDER.filter((id) => FLAVORS[id].category === 'biryani'),
    []
  );
  const momoIds = useMemo(
    () => FLAVOR_ORDER.filter((id) => FLAVORS[id].category === 'momos'),
    []
  );
  const drinkIds = useMemo(
    () => FLAVOR_ORDER.filter((id) => FLAVORS[id].category === 'drinks'),
    []
  );
  const spiritIds = useMemo(
    () => FLAVOR_ORDER.filter((id) => FLAVORS[id].category === 'spirits'),
    []
  );

  const handleSave = (id: FlavorId) => {
    const currentEffective = getEffectivePrice(id, priceOverrides);
    const raw = drafts[id] ?? String(currentEffective);
    const res = onUpdatePrice(id, raw);
    if (!res.ok) {
      setErrors((prev) => ({ ...prev, [id]: res.error }));
      return;
    }
    setErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setSavedIds((prev) => ({ ...prev, [id]: true }));
    window.setTimeout(() => {
      setSavedIds((prev) => ({ ...prev, [id]: false }));
    }, 1200);
  };

  const handleReset = (id: FlavorId) => {
    onResetPrice(id);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleResetAll = () => {
    onResetPrice();
    setDrafts({});
    setErrors({});
  };

  const renderGroup = (title: string, ids: FlavorId[]) => (
    <div className="space-y-3">
      <h3 className="font-manrope text-[13px] font-bold uppercase tracking-[0.08em] text-white/75">
        {title}
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {ids.map((id) => {
          const item = FLAVORS[id];
          const defaultPrice = Math.round(item.price);
          const effectivePrice = getEffectivePrice(id, priceOverrides);
          const isOverridden = priceOverrides[id] !== undefined;
          const draftValue = drafts[id] ?? String(effectivePrice);
          const isDirty = draftValue.trim() !== String(effectivePrice);
          const error = errors[id];
          const justSaved = Boolean(savedIds[id]);

          return (
            <div
              key={id}
              data-testid={`price-row-${id}`}
              className={`rounded-2xl border p-4 flex flex-col gap-3 transition-colors ${
                isOverridden
                  ? 'bg-[#171c28] border-[#d0a473]/55'
                  : 'bg-[#121620] border-white/[0.08]'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={
                    item.category === 'biryani' || item.category === 'momos'
                      ? 'h-14 w-16 shrink-0 rounded-xl bg-[#0e1118] border border-white/[0.08] overflow-hidden'
                      : 'h-14 w-14 shrink-0 rounded-xl bg-[#0c0f16] border border-white/[0.06] flex items-center justify-center p-1 overflow-hidden'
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
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-manrope text-[15px] font-bold text-white leading-tight">
                      {item.name}
                    </h4>
                    {isOverridden && (
                      <span className="rounded-full bg-[#d0a473]/18 border border-[#d0a473]/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#e8be84]">
                        Custom
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-white/55 tabular-nums">
                    {item.volumeLabel} · Default{' '}
                    <span className={isOverridden ? 'line-through text-white/40' : 'text-white/75'}>
                      {formatRupees(defaultPrice)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.07]">
                <label htmlFor={`price-input-${id}`} className="sr-only">
                  Price in rupees for {item.name}
                </label>
                <div className="relative flex-1 min-w-[120px]">
                  <IndianRupee
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#e8be84]"
                    aria-hidden="true"
                  />
                  <input
                    id={`price-input-${id}`}
                    data-testid={`price-input-${id}`}
                    type="number"
                    inputMode="numeric"
                    min={MIN_MENU_PRICE_INR}
                    max={MAX_MENU_PRICE_INR}
                    step={1}
                    value={draftValue}
                    onChange={(e) => {
                      setDrafts((prev) => ({ ...prev, [id]: e.target.value }));
                      if (errors[id]) {
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next[id];
                          return next;
                        });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSave(id);
                      }
                    }}
                    className="w-full min-h-[38px] rounded-lg bg-[#0b0e14] border border-white/15 pl-8 pr-3 py-1.5 text-sm font-bold text-white tabular-nums focus:border-[#d0a473] focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  data-testid={`price-save-${id}`}
                  disabled={!isDirty && !justSaved}
                  onClick={() => handleSave(id)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#d0a473] hover:bg-[#dbb283] px-4 py-1.5 text-xs font-bold text-[#14100a] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {justSaved ? (
                    <>
                      <Check className="h-3.5 w-3.5 stroke-[2.6]" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <span>Save</span>
                  )}
                </button>

                {isOverridden && (
                  <button
                    type="button"
                    data-testid={`price-reset-${id}`}
                    onClick={() => handleReset(id)}
                    aria-label={`Reset ${item.name} to default price ${formatRupees(defaultPrice)}`}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {error && (
                <p role="alert" className="text-xs text-red-300">
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      data-testid="menu-price-editor"
      aria-labelledby="menu-price-editor-heading"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="menu-price-editor-heading"
            className="font-archivo text-xl sm:text-2xl font-black uppercase tracking-tight text-white"
          >
            Menu Pricing
          </h2>
          <p className="mt-1 text-xs text-white/65">
            Changes update the live menu, cart, and future orders immediately. Existing order snapshots stay unchanged.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-white/60 tabular-nums">
            {overrideCount > 0 ? `${overrideCount} customized` : 'All default prices'}
          </span>
          {overrideCount > 0 && (
            <button
              type="button"
              data-testid="price-reset-all-btn"
              onClick={handleResetAll}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 px-3.5 py-1 text-xs font-semibold text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#e8be84]" aria-hidden="true" />
              <span>Reset all</span>
            </button>
          )}
        </div>
      </div>

      {renderGroup('Momos · Pan Fried', momoIds)}
      {renderGroup('Food · Dum Biryani', foodIds)}
      {renderGroup('Beverages · Chilled Craft & Campa', drinkIds)}
      {renderGroup('Spirits · Bar Pour', spiritIds)}
    </section>
  );
}
