export type FlavorId = 'classic' | 'blue' | 'campa' | 'biriyani' | 'bengali';

export type FlavorCategory = 'all' | 'drinks' | 'biryani';

export type NavSectionId = 'home' | 'ingredients' | 'taste' | 'eco' | 'reviews';

export interface FlavorConfig {
  id: FlavorId;
  category: 'drinks' | 'biryani';
  name: string;
  shortNote: string;
  tagline: string;
  price: number;
  volumeLabel: string;
  berryLabel: string;
  heroLines: [string, string];
  heroDescription: string;
  sideLines: [string, string];
  packSizes: readonly number[];
  bgInner: string;
  bgMid: string;
  bgOuter: string;
  fogHex: number;
  canPrimaryHex: string;
  canSecondaryHex: string;
  canAccentHex: string;
  notes: string[];
  ingredients: Array<{ name: string; detail: string; amount: string }>;
  tasteProfile: Array<{ label: string; score: number }>;
}

export const FLAVOR_ORDER: readonly FlavorId[] = [
  'classic',
  'blue',
  'campa',
  'biriyani',
  'bengali',
] as const;

export const FLAVORS: Record<FlavorId, FlavorConfig> = {
  classic: {
    id: 'classic',
    category: 'drinks',
    name: 'Diet Classic',
    shortNote: 'Zero Sugar',
    tagline: 'Crisp Botanical Guaraná & Tart Cherry',
    price: 60,
    volumeLabel: '350ml',
    berryLabel: 'Tart Cherry & Guaraná',
    heroLines: ['Zero', 'Sugar'],
    heroDescription:
      'Unleash the crisp taste of zero sugar. Refreshment redefined in every bubble — all in one sleek design.',
    sideLines: ['Refreshingly', 'Clean'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#10a892',
    bgMid: '#05634b',
    bgOuter: '#011c17',
    fogHex: 0x044032,
    canPrimaryHex: '#0c7c59',
    canSecondaryHex: '#043828',
    canAccentHex: '#dc2626',
    notes: [
      'Zero Sugar · 0 kcal per 350ml can',
      'Cold-extracted Amazonian guaraná seed essence',
      'Bright orchard cherry finish with micro-effervescence',
    ],
    ingredients: [
      {
        name: 'Triple-Filtered Sparkling Water',
        detail: 'High-pressure carbonation for fine champagne-grade bubbles',
        amount: '98.4%',
      },
      {
        name: 'Guaraná Seed Extract',
        detail: 'Rainforest-sourced botanical extract for clean lift',
        amount: '120mg',
      },
      {
        name: 'Wild Tart Cherry Essence',
        detail: 'Steam-distilled natural fruit aromatics, zero artificial dyes',
        amount: '0.8%',
      },
      {
        name: 'Plant-Derived Erythritol & Stevia',
        detail: 'Zero-glycemic natural sweetness with zero bitter aftertaste',
        amount: '0g Sugar',
      },
    ],
    tasteProfile: [
      { label: 'Crispness', score: 96 },
      { label: 'Tart Berry', score: 84 },
      { label: 'Carbonation Bite', score: 92 },
      { label: 'Clean Finish', score: 98 },
    ],
  },
  blue: {
    id: 'blue',
    category: 'drinks',
    name: 'Zero Lime',
    shortNote: 'Key Lime & Berry',
    tagline: 'Chilled Key Lime & Wild Blueberry',
    price: 60,
    volumeLabel: '350ml',
    berryLabel: 'Wild Blueberry & Lime',
    heroLines: ['Zero', 'Sugar'],
    heroDescription:
      'Unleash the crisp taste of zero sugar. Refreshment redefined in every bubble — all in one sleek design.',
    sideLines: ['Refreshingly', 'Clean'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#146bc2',
    bgMid: '#07396b',
    bgOuter: '#02121f',
    fogHex: 0x05284d,
    canPrimaryHex: '#1d4ed8',
    canSecondaryHex: '#0c2461',
    canAccentHex: '#38bdf8',
    notes: [
      'Zero Sugar · 0 kcal per 350ml can',
      'Cold-pressed key lime zest oils with mountain blueberry',
      'Ice-filtered mineral balance for ultra-clean refreshment',
    ],
    ingredients: [
      {
        name: 'Triple-Filtered Sparkling Water',
        detail: 'Micro-pearled mineral water chilled to 3°C prior to canning',
        amount: '98.2%',
      },
      {
        name: 'Key Lime Peel Oil',
        detail: 'Cold-pressed citrus aromatics for sharp zesty brightness',
        amount: '0.9%',
      },
      {
        name: 'Nordic Blueberry Infusion',
        detail: 'Antioxidant-rich wild berry essence with crisp acidity',
        amount: '0.9%',
      },
      {
        name: 'Botanical Electrolyte Blend',
        detail: 'Trace sea minerals for balanced mouthfeel',
        amount: '45mg',
      },
    ],
    tasteProfile: [
      { label: 'Citrus Zest', score: 95 },
      { label: 'Berry Depth', score: 88 },
      { label: 'Carbonation Bite', score: 94 },
      { label: 'Clean Finish', score: 97 },
    ],
  },
  biriyani: {
    id: 'biriyani',
    category: 'biryani',
    name: 'Chicken Biriyani',
    shortNote: 'Tandoori Dum',
    tagline: 'Tandoori Leg Piece Dum & Toasted Whole Spices',
    price: 150,
    volumeLabel: '480g Handi',
    berryLabel: 'Chicken Tangdi, Saffron & Mint',
    heroLines: ['Chicken', 'Biriyani'],
    heroDescription:
      'Aged long-grain basmati slow-steamed in a sealed copper handi crowned with a tandoori-glazed chicken leg piece, Kashmiri saffron, and garden mint.',
    sideLines: ['Aromatically', 'Spiced'],
    packSizes: [1, 2, 4, 6],
    bgInner: '#c76118',
    bgMid: '#6b2809',
    bgOuter: '#1c0a03',
    fogHex: 0x451805,
    canPrimaryHex: '#b45309',
    canSecondaryHex: '#5c2108',
    canAccentHex: '#fbbf24',
    notes: [
      '480g Copper Handi · Slow Chicken Dum Sealed',
      'Crowned with ghee-basted spiced chicken drumstick',
      '100% aged Himalayan basmati & Grade-A saffron masala',
    ],
    ingredients: [
      {
        name: 'Tandoori Spiced Chicken Tangdi',
        detail: 'Whole yogurt-marinated chicken leg slow-roasted in ghee & Kashmiri chili',
        amount: '165g',
      },
      {
        name: 'Aged Himalayan Basmati',
        detail: 'Two-year cured extra-long grain rice steamed to fluffy separation',
        amount: '52%',
      },
      {
        name: 'Kashmiri Saffron & Whole Masala',
        detail: 'Steeped saffron threads with toasted star anise, cardamom & cloves',
        amount: '24g',
      },
      {
        name: 'Crispy Shallots & Fresh Mint',
        detail: 'Golden caramelized birista onions layered with cool garden herbs',
        amount: '42g',
      },
    ],
    tasteProfile: [
      { label: 'Spice Aroma', score: 98 },
      { label: 'Smoky Roast', score: 95 },
      { label: 'Saffron Depth', score: 93 },
      { label: 'Grain Fluff', score: 96 },
    ],
  },
  campa: {
    id: 'campa',
    category: 'drinks',
    name: 'Campa Cola',
    shortNote: 'Caramel Fizz',
    tagline: 'Celebrating 50 Years · Classic Indian Caramel Cola',
    price: 20,
    volumeLabel: '200ml Bottle',
    berryLabel: 'Chilled Caramel Fizz & Ice',
    heroLines: ['Campa', 'Cola'],
    heroDescription:
      'Celebrating 50 years of the iconic purple-and-crimson fizz. Bold caramelized cola spice with crisp chilled carbonation in a 200ml PET bottle.',
    sideLines: ['Boldly', 'Fizzy'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#823cf0',
    bgMid: '#4c1182',
    bgOuter: '#17042b',
    fogHex: 0x320a59,
    canPrimaryHex: '#6b21a8',
    canSecondaryHex: '#3b0764',
    canAccentHex: '#ef4444',
    notes: [
      'MRP ₹20 · Chilled 200ml PET Bottle',
      'Celebrating 50 years of classic Indian cola heritage',
      'High-effervescence caramel sparkle crafted for ice-cold pours',
    ],
    ingredients: [
      {
        name: 'Carbonated Sparkling Water',
        detail: 'High-pressure micro-carbonation for a crisp throat bite',
        amount: '88.6%',
      },
      {
        name: 'Caramelized Sugar & Syrup',
        detail: 'Deep roasted amber caramel sweetness with classic cola body',
        amount: '10.9%',
      },
      {
        name: 'Cola Nut & Citrus Spice',
        detail: 'Proprietary blend of kola nut extract, cinnamon, and lime zest',
        amount: '0.4%',
      },
      {
        name: 'Sparkling Phosphoric Tang',
        detail: 'Crisp acidity that cuts richness and lifts aromatics',
        amount: '0.1%',
      },
    ],
    tasteProfile: [
      { label: 'Carbonation Bite', score: 97 },
      { label: 'Caramel Body', score: 93 },
      { label: 'Spice Kick', score: 89 },
      { label: 'Chilled Refresh', score: 95 },
    ],
  },
  bengali: {
    id: 'bengali',
    category: 'biryani',
    name: 'Bengali Biryani',
    shortNote: 'Aloo, Egg & Chicken',
    tagline: 'Kolkata Dum · Golden Aloo, Egg & Braised Chicken',
    price: 180,
    volumeLabel: '520g Plate',
    berryLabel: 'Golden Aloo, Boiled Egg & Chicken',
    heroLines: ['Bengali', 'Biryani'],
    heroDescription:
      'Fragrant Kolkata-style long-grain basmati infused with kewra and meetha atar, served on scalloped porcelain with braised chicken leg, golden aloo, and boiled egg.',
    sideLines: ['Kolkata', 'Classic'],
    packSizes: [1, 2, 4, 6],
    bgInner: '#d49428',
    bgMid: '#6e4512',
    bgOuter: '#1c1004',
    fogHex: 0x452b09,
    canPrimaryHex: '#ca8a04',
    canSecondaryHex: '#713f12',
    canAccentHex: '#fef08a',
    notes: [
      '520g Porcelain Platter · Authentic Kolkata Dum Style',
      'Includes signature saffron-braised potato & whole boiled egg',
      'Ghee-tenderized chicken leg piece & meetha atar basmati aroma',
    ],
    ingredients: [
      {
        name: 'Kolkata Braised Chicken Chaap',
        detail: 'Yogurt & kewra-braised chicken drumstick cooked until tender over dum steam',
        amount: '175g',
      },
      {
        name: 'Signature Saffron Golden Aloo',
        detail: 'Whole chandramukhi potato slow-steamed in turmeric, ghee, and saffron stock',
        amount: '125g',
      },
      {
        name: 'Farm-Fresh Boiled Egg',
        detail: 'Whole tender-yolk boiled egg nestled beside aromatic basmati pearls',
        amount: '55g',
      },
      {
        name: 'Meetha Atar & Kewra Basmati',
        detail: 'Fluffy two-tone ivory & saffron-gold basmati delicately perfumed',
        amount: '165g',
      },
    ],
    tasteProfile: [
      { label: 'Kewra Aroma', score: 99 },
      { label: 'Ghee Richness', score: 95 },
      { label: 'Tender Chicken', score: 96 },
      { label: 'Golden Aloo', score: 98 },
    ],
  },
};

export const ECO_METRICS = [
  {
    metric: '100%',
    title: 'Infinitely Recyclable Aluminum',
    detail: 'BPA-free liner and featherweight 13g aerospace-grade aluminum shell.',
  },
  {
    metric: '42%',
    title: 'Lower Carbon Canning',
    detail: 'Powered by 100% hydroelectric and solar microgrid bottling lines.',
  },
  {
    metric: '0g',
    title: 'Refined Sugar & Plastics',
    detail: 'Zero plastic six-pack rings—shipped exclusively in FSC-certified pulp sleeves.',
  },
];

export const CUSTOMER_REVIEWS = [
  {
    author: 'Camila Mendes',
    role: 'Beverage Sommelier · São Paulo',
    rating: 5,
    quote:
      'Finally a zero-sugar soda with real botanical spine. The carbonation feels razor-sharp and never syrupy.',
  },
  {
    author: 'Marcus Vance',
    role: 'Industrial Designer · Portland',
    rating: 5,
    quote:
      'Zero Lime hits like chilled sparkling mineral water dressed up with wild blueberry and crisp citrus oil.',
  },
  {
    author: 'Elena Rostova',
    role: 'Endurance Cyclist · Zurich',
    rating: 5,
    quote:
      'Diet Classic gives a clean lift after long climbs, and pairing it with the smoky Biriyani handi is unreal.',
  },
];
