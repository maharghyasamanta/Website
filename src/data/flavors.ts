import type { AnatomyCalloutSpec } from '../utils/calloutLayout';

export type FlavorId =
  | 'classic'
  | 'blue'
  | 'campa'
  | 'campaLemon'
  | 'campaColaCan'
  | 'campaOrange'
  | 'coffee'
  | 'biriyani'
  | 'bengali'
  | 'momos'
  | 'momo';

export type FlavorCategory = 'all' | 'drinks' | 'biryani' | 'momos';

export type NavSectionId = 'home' | 'ingredients' | 'taste' | 'eco' | 'reviews';

export interface FlavorConfig {
  id: FlavorId;
  category: 'drinks' | 'biryani' | 'momos';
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
  anatomyCallouts: AnatomyCalloutSpec[];
  ingredients: Array<{ name: string; detail: string; amount: string }>;
  tasteProfile: Array<{ label: string; score: number }>;
  isVeg?: boolean;
}

export const FLAVOR_ORDER: readonly FlavorId[] = [
  'classic',
  'blue',
  'campa',
  'campaLemon',
  'campaColaCan',
  'campaOrange',
  'coffee',
  'biriyani',
  'bengali',
  'momos',
  'momo',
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
    heroLines: ['Diet', 'Classic'],
    heroDescription:
      'Bold botanical guaraná and wild tart cherry crafted for crisp zero-sugar refreshment. Zero calories. Pure bite.',
    sideLines: ['Refreshingly', 'Clean'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#0d7a64',
    bgMid: '#053b2e',
    bgOuter: '#03120f',
    fogHex: 0x03261e,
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
    anatomyCallouts: [
      {
        id: 'pull-tab',
        label: 'Easy-Open Pull Tab',
        detail: 'Pressure-sealed aluminum ring',
        side: 'right',
        localAnchor: [0.18, 1.24, 0.14],
        explodeLiftY: 0.72,
      },
      {
        id: 'cherry-essence',
        label: 'Tart Cherry & Guaraná',
        detail: '120mg botanical extract',
        side: 'left',
        localAnchor: [-0.56, 0.56, 0.34],
        explodeLiftY: 0.18,
      },
      {
        id: 'chime-shell',
        label: '13g Aluminum Shell',
        detail: 'Chilled micro-condensation',
        side: 'right',
        localAnchor: [0.64, -0.08, 0.2],
        explodeLiftY: 0.0,
      },
      {
        id: 'base-chime',
        label: 'Sparkling Core',
        detail: '98.4% triple-filtered water',
        side: 'left',
        localAnchor: [-0.46, -0.94, 0.26],
        explodeLiftY: -0.34,
      },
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
    heroLines: ['Zero', 'Lime'],
    heroDescription:
      'Cold-pressed key lime zest swirled with wild Nordic blueberry in ice-chilled mineral sparkle. Sharp, clean, zero sugar.',
    sideLines: ['Refreshingly', 'Clean'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#134c91',
    bgMid: '#08234a',
    bgOuter: '#04070e',
    fogHex: 0x051833,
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
    anatomyCallouts: [
      {
        id: 'crown-seal',
        label: 'Brushed Crown Seal',
        detail: 'Champagne-grade fizz lock',
        side: 'right',
        localAnchor: [0.22, 1.26, 0.12],
        explodeLiftY: 0.7,
      },
      {
        id: 'lime-oil',
        label: 'Key Lime Peel Oil',
        detail: '0.9% cold-pressed zest',
        side: 'left',
        localAnchor: [-0.58, 0.52, 0.32],
        explodeLiftY: 0.18,
      },
      {
        id: 'blueberry-infusion',
        label: 'Nordic Blueberry',
        detail: 'Zero-sugar wild berry',
        side: 'right',
        localAnchor: [0.62, -0.05, 0.24],
        explodeLiftY: 0.0,
      },
      {
        id: 'mineral-base',
        label: 'Ice-Mineral Base',
        detail: '45mg sea electrolytes',
        side: 'left',
        localAnchor: [-0.46, -0.92, 0.26],
        explodeLiftY: -0.34,
      },
    ],
  },
  biriyani: {
    id: 'biriyani',
    category: 'biryani',
    name: 'Chicken Biriyani',
    shortNote: 'Tandoori Dum',
    tagline: 'Tandoori Chicken Piece Dum & Toasted Whole Spices',
    price: 150,
    volumeLabel: '480g Handi',
    berryLabel: 'Chicken Tangdi, Saffron & Mint',
    heroLines: ['Chicken', 'Biriyani'],
    heroDescription:
      'Aged Himalayan basmati slow-steamed in a sealed copper handi with tandoori-glazed chicken leg and saffron. Smoky, spiced, aromatic.',
    sideLines: ['Aromatically', 'Spiced'],
    packSizes: [1, 2, 4, 6],
    bgInner: '#9e4410',
    bgMid: '#421705',
    bgOuter: '#0a0500',
    fogHex: 0x2b0e03,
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
    anatomyCallouts: [
      {
        id: 'copper-lid',
        label: 'Hammered Copper Lid',
        detail: 'Aroma-sealed slow dum',
        side: 'right',
        localAnchor: [0.35, 1.24, 0.08],
        explodeLiftY: 0.62,
      },
      {
        id: 'tandoori-leg',
        label: 'Tandoori Chicken Leg',
        detail: '165g ghee-roasted tangdi',
        side: 'left',
        localAnchor: [-0.26, 0.72, 0.28],
        explodeLiftY: 0.56,
      },
      {
        id: 'saffron-rice',
        label: 'Himalayan Basmati',
        detail: 'Kashmiri saffron threads',
        side: 'right',
        localAnchor: [0.64, 0.38, 0.3],
        explodeLiftY: 0.32,
      },
      {
        id: 'brass-handi',
        label: 'Cast Brass Handi',
        detail: 'Star anise & cardamom base',
        side: 'left',
        localAnchor: [-0.62, -0.25, 0.35],
        explodeLiftY: -0.26,
      },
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
      'Celebrating fifty years of iconic Indian caramelized cola spice in a chilled 200ml contour bottle. Bold fizz. Classic heritage.',
    sideLines: ['Boldly', 'Fizzy'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#7e2ce0',
    bgMid: '#2a094f',
    bgOuter: '#07010f',
    fogHex: 0x1b0536,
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
    anatomyCallouts: [
      {
        id: 'tamper-cap',
        label: 'Heritage Twist Cap',
        detail: 'Locks crisp micro-fizz',
        side: 'right',
        localAnchor: [0.16, 1.48, 0.1],
        explodeLiftY: 0.78,
      },
      {
        id: 'cola-label',
        label: '50-Year Emblem',
        detail: 'Classic Indian cola wrap',
        side: 'left',
        localAnchor: [-0.46, 0.42, 0.32],
        explodeLiftY: 0.22,
      },
      {
        id: 'caramel-core',
        label: 'Roasted Caramel Fizz',
        detail: 'Live-slosh cola extract',
        side: 'right',
        localAnchor: [0.46, -0.18, 0.32],
        explodeLiftY: -0.18,
      },
      {
        id: 'contour-base',
        label: 'Contour 200ml Grip',
        detail: 'Ice-chilled PET silhouette',
        side: 'left',
        localAnchor: [-0.44, -1.05, 0.28],
        explodeLiftY: -0.14,
      },
    ],
  },
  campaLemon: {
    id: 'campaLemon',
    category: 'drinks',
    name: 'Campa Lemon',
    shortNote: 'Zesty Citrus Can',
    tagline: 'Celebrating 50 Years · Crisp Lemon Flavoured Can',
    price: 40,
    volumeLabel: '250ml Can',
    berryLabel: 'Chilled Lemon Zest & Ice',
    heroLines: ['Campa', 'Lemon'],
    heroDescription:
      'Zesty lemon sparkle in a sleek chilled 250ml aluminum can. Bright citrus tang, crisp carbonation, and fifty years of heritage refreshment.',
    sideLines: ['Zesty', 'Crisp'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#b8c414',
    bgMid: '#3f4b04',
    bgOuter: '#0b0f01',
    fogHex: 0x202802,
    canPrimaryHex: '#d8de22',
    canSecondaryHex: '#128a3d',
    canAccentHex: '#147a37',
    notes: [
      'MRP ₹40 · Chilled 250ml Sleek Aluminum Can',
      'Celebrating 50 years of Campa lemon fizz',
      'Sharp lemon zest acidity balanced for ice-cold pours',
    ],
    ingredients: [
      {
        name: 'Carbonated Sparkling Water',
        detail: 'High-pressure micro-carbonation for a lively citrus sparkle',
        amount: '89.2%',
      },
      {
        name: 'Sugar & Natural Sweetness',
        detail: 'Clean crisp sweetness crafted to amplify lemon zest',
        amount: '10.1%',
      },
      {
        name: 'Lemon Flavoured Essence',
        detail: 'Bright pressed lemon aromatics and tangy citrus notes',
        amount: '0.5%',
      },
      {
        name: 'Sparkling Citric Tang',
        detail: 'Refreshing acidic finish that pairs with rich biryani',
        amount: '0.2%',
      },
    ],
    tasteProfile: [
      { label: 'Citrus Zest', score: 97 },
      { label: 'Carbonation Bite', score: 95 },
      { label: 'Crisp Finish', score: 96 },
      { label: 'Chilled Refresh', score: 98 },
    ],
    anatomyCallouts: [
      {
        id: 'lemon-lid',
        label: 'Sleek Pull-Tab Lid',
        detail: '202 brushed aluminum top',
        side: 'right',
        localAnchor: [0.16, 1.38, 0.12],
        explodeLiftY: 0.72,
      },
      {
        id: 'lemon-slash',
        label: '50-Year Green Slash',
        detail: 'Celebrating 50 years emblem',
        side: 'left',
        localAnchor: [-0.48, 0.62, 0.3],
        explodeLiftY: 0.2,
      },
      {
        id: 'lemon-shell',
        label: 'Chilled Sleek Can',
        detail: '250ml satin metallic wrap',
        side: 'right',
        localAnchor: [0.54, -0.02, 0.22],
        explodeLiftY: 0.0,
      },
      {
        id: 'lemon-base',
        label: 'Lemon Fizz Core',
        detail: 'Sharp ice-cold citrus',
        side: 'left',
        localAnchor: [-0.42, -1.0, 0.24],
        explodeLiftY: -0.34,
      },
    ],
  },
  campaColaCan: {
    id: 'campaColaCan',
    category: 'drinks',
    name: 'Campa Cola Can',
    shortNote: 'Classic Cola Can',
    tagline: 'Celebrating 50 Years · Bold Caramel Cola Can',
    price: 40,
    volumeLabel: '250ml Can',
    berryLabel: 'Caramel Cola & Ice',
    heroLines: ['Campa', 'Cola Can'],
    heroDescription:
      'The iconic purple-and-crimson Campa Cola poured into a sleek chilled 250ml aluminum can. Deep caramel spice and crisp lasting fizz.',
    sideLines: ['Boldly', 'Classic'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#9632dc',
    bgMid: '#340b68',
    bgOuter: '#0a0217',
    fogHex: 0x1d043c,
    canPrimaryHex: '#4b218e',
    canSecondaryHex: '#280c54',
    canAccentHex: '#df2b3f',
    notes: [
      'MRP ₹40 · Chilled 250ml Sleek Aluminum Can',
      'Celebrating 50 years of classic Indian cola heritage',
      'Crisp aluminum chill that locks in bold carbonation',
    ],
    ingredients: [
      {
        name: 'Carbonated Sparkling Water',
        detail: 'High-pressure carbonation for bold throat sparkle',
        amount: '88.6%',
      },
      {
        name: 'Caramelized Sugar & Syrup',
        detail: 'Rich roasted amber caramel body and classic cola taste',
        amount: '10.9%',
      },
      {
        name: 'Cola Nut & Spice Extract',
        detail: 'Traditional blend of kola nut, cinnamon, and citrus peel',
        amount: '0.4%',
      },
      {
        name: 'Crisp Cola Tang',
        detail: 'Balanced acidity that lifts spice and cuts richness',
        amount: '0.1%',
      },
    ],
    tasteProfile: [
      { label: 'Carbonation Bite', score: 97 },
      { label: 'Caramel Body', score: 94 },
      { label: 'Spice Kick', score: 90 },
      { label: 'Chilled Refresh', score: 96 },
    ],
    anatomyCallouts: [
      {
        id: 'colacan-lid',
        label: 'Sleek Pull-Tab Lid',
        detail: 'Locks crisp micro-fizz',
        side: 'right',
        localAnchor: [0.16, 1.38, 0.12],
        explodeLiftY: 0.72,
      },
      {
        id: 'colacan-slash',
        label: '50-Year Crimson Slash',
        detail: 'Royal purple heritage wrap',
        side: 'left',
        localAnchor: [-0.48, 0.62, 0.3],
        explodeLiftY: 0.2,
      },
      {
        id: 'colacan-shell',
        label: '250ml Sleek Shell',
        detail: 'Fast-chill metallic sleeve',
        side: 'right',
        localAnchor: [0.54, -0.02, 0.22],
        explodeLiftY: 0.0,
      },
      {
        id: 'colacan-base',
        label: 'Caramel Fizz Core',
        detail: 'Classic Indian cola blend',
        side: 'left',
        localAnchor: [-0.42, -1.0, 0.24],
        explodeLiftY: -0.34,
      },
    ],
  },
  campaOrange: {
    id: 'campaOrange',
    category: 'drinks',
    name: 'Campa Orange',
    shortNote: 'Orange Fizz Can',
    tagline: 'Celebrating 50 Years · Juicy Orange Flavoured Can',
    price: 40,
    volumeLabel: '250ml Can',
    berryLabel: 'Sweet Orange Zest & Ice',
    heroLines: ['Campa', 'Orange'],
    heroDescription:
      'Sun-bright orange fizz sealed in a sleek 250ml metallic can. Juicy citrus sweetness balanced with crisp sparkling lift.',
    sideLines: ['Juicy', 'Bright'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#e06e0d',
    bgMid: '#592003',
    bgOuter: '#0f0400',
    fogHex: 0x2d0f01,
    canPrimaryHex: '#eb8d1f',
    canSecondaryHex: '#9e2618',
    canAccentHex: '#f59e0b',
    notes: [
      'MRP ₹40 · Chilled 250ml Sleek Aluminum Can',
      'Celebrating 50 years of vibrant Campa orange soda',
      'Bright orange aroma crafted for ice-cold refreshment',
    ],
    ingredients: [
      {
        name: 'Carbonated Sparkling Water',
        detail: 'Fine sparkling bubbles for juicy citrus lift',
        amount: '88.8%',
      },
      {
        name: 'Sugar & Syrup Blend',
        detail: 'Balanced sweet body complementing ripe orange peel notes',
        amount: '10.6%',
      },
      {
        name: 'Orange Flavoured Essence',
        detail: 'Vibrant sweet orange citrus aroma and bright finish',
        amount: '0.4%',
      },
      {
        name: 'Sparkling Citric Balance',
        detail: 'Clean tang for refreshing hot-day pours',
        amount: '0.2%',
      },
    ],
    tasteProfile: [
      { label: 'Orange Juice Note', score: 96 },
      { label: 'Sweetness Balance', score: 92 },
      { label: 'Carbonation Bite', score: 94 },
      { label: 'Chilled Refresh', score: 97 },
    ],
    anatomyCallouts: [
      {
        id: 'orange-lid',
        label: 'Sleek Pull-Tab Lid',
        detail: '202 brushed aluminum top',
        side: 'right',
        localAnchor: [0.16, 1.38, 0.12],
        explodeLiftY: 0.72,
      },
      {
        id: 'orange-slash',
        label: '50-Year Crimson Slash',
        detail: 'Warm amber metallic wrap',
        side: 'left',
        localAnchor: [-0.48, 0.62, 0.3],
        explodeLiftY: 0.2,
      },
      {
        id: 'orange-shell',
        label: '250ml Sleek Shell',
        detail: 'Chilled micro-condensation',
        side: 'right',
        localAnchor: [0.54, -0.02, 0.22],
        explodeLiftY: 0.0,
      },
      {
        id: 'orange-base',
        label: 'Orange Fizz Core',
        detail: 'Crisp citrus sparkle',
        side: 'left',
        localAnchor: [-0.42, -1.0, 0.24],
        explodeLiftY: -0.34,
      },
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
      'Fragrant Kolkata dum basmati perfumed with kewra and meetha atar, plated with braised chicken, golden aloo, and egg. Royal, mellow, timeless.',
    sideLines: ['Kolkata', 'Classic'],
    packSizes: [1, 2, 4, 6],
    bgInner: '#a66f18',
    bgMid: '#4a2d08',
    bgOuter: '#100902',
    fogHex: 0x2e1b05,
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
    anatomyCallouts: [
      {
        id: 'boiled-egg',
        label: 'Farm-Fresh Boiled Egg',
        detail: '55g tender-yolk garnish',
        side: 'right',
        localAnchor: [0.34, 0.34, 0.24],
        explodeLiftY: 0.72,
      },
      {
        id: 'chicken-chaap',
        label: 'Braised Chicken Chaap',
        detail: '175g kewra & yogurt leg',
        side: 'left',
        localAnchor: [-0.36, 0.32, 0.24],
        explodeLiftY: 0.64,
      },
      {
        id: 'golden-aloo',
        label: 'Saffron Golden Aloo',
        detail: '125g chandramukhi potato',
        side: 'right',
        localAnchor: [0.22, 0.28, -0.12],
        explodeLiftY: 0.58,
      },
      {
        id: 'kewra-rice',
        label: 'Meetha Atar Basmati',
        detail: 'Two-tone Kolkata dum',
        side: 'left',
        localAnchor: [-0.62, 0.12, 0.36],
        explodeLiftY: 0.28,
      },
    ],
  },
  momos: {
    id: 'momos',
    category: 'biryani',
    name: 'Veg Steamed Momos',
    shortNote: 'Bamboo Steamed · Veg',
    tagline: 'Hand-Pleated Vegetable Dumplings & Chili Chutney',
    price: 140,
    volumeLabel: '6 pcs',
    berryLabel: 'Cabbage, Carrot, Spring Onion & Chili Dip',
    heroLines: ['Veg Steamed', 'Momos'],
    heroDescription:
      'Soft pleated vegetable dumplings steamed in a woven bamboo basket over crisp lettuce leaves, served hot with glossy dark-red chili chutney.',
    sideLines: ['Freshly', 'Steamed'],
    packSizes: [1, 2, 4, 6],
    bgInner: '#5d4438',
    bgMid: '#2a1f1a',
    bgOuter: '#120d0b',
    fogHex: 0x1e1511,
    canPrimaryHex: '#b88b52',
    canSecondaryHex: '#6a4824',
    canAccentHex: '#c83e2b',
    isVeg: true,
    notes: [
      '6 pcs · Served hot from a two-tier bamboo steamer',
      'Hand-pleated store-bought wrapper dough dusted with black pepper',
      'Savory cabbage, carrot, spring onion & ginger-garlic veg filling',
    ],
    ingredients: [
      {
        name: 'Shredded Cabbage & Carrot',
        detail: 'Finely chopped crisp cabbage and sweet carrot squeezed dry for clean bite',
        amount: '115g',
      },
      {
        name: 'Spring Onion & Ginger-Garlic',
        detail: 'Fresh chopped scallions sautéed lightly with minced ginger and garlic',
        amount: '32g',
      },
      {
        name: 'Store-Bought Wrapper Dough',
        detail: 'Thin wheat momo sheets hand-pleated into crescent seals with light pepper',
        amount: '6 pcs',
      },
      {
        name: 'Red Chili Chutney & Lettuce Bed',
        detail: 'Glossy dark-red chili-garlic dip alongside crisp steamed lettuce leaves',
        amount: '45g',
      },
    ],
    tasteProfile: [
      { label: 'Wrapper Softness', score: 94 },
      { label: 'Veg Crunch', score: 91 },
      { label: 'Chili Heat', score: 86 },
      { label: 'Garlic Aroma', score: 90 },
    ],
    anatomyCallouts: [
      {
        id: 'pleated-wrapper',
        label: 'Pleated Wrapper',
        detail: 'Hand-pinched seam · 6 pcs',
        side: 'right',
        localAnchor: [0.34, 0.24, 0.14],
        explodeLiftY: 0.62,
      },
      {
        id: 'veg-filling',
        label: 'Veg Filling',
        detail: 'Cabbage, carrot & ginger-garlic',
        side: 'left',
        localAnchor: [-0.28, 0.12, 0.24],
        explodeLiftY: 0.42,
      },
      {
        id: 'lettuce-bed',
        label: 'Lettuce Bed',
        detail: 'Steamed crisp green leaves',
        side: 'right',
        localAnchor: [0.56, -0.02, 0.22],
        explodeLiftY: 0.18,
      },
      {
        id: 'bamboo-basket',
        label: 'Bamboo Basket',
        detail: 'Woven two-tier steamer',
        side: 'left',
        localAnchor: [-0.72, -0.22, 0.26],
        explodeLiftY: -0.20,
      },
    ],
  },
  momo: {
    id: 'momo',
    category: 'momos',
    name: 'Chicken Pan Fried Momo',
    shortNote: 'Pan-Seared · Chilli Glaze',
    tagline: 'Six Crispy-Seared Chicken Dumplings & Chilli-Garlic Glaze',
    price: 130,
    volumeLabel: '6 pcs',
    berryLabel: 'Chilli Glaze, Spring Onion & Chilli Crisp',
    heroLines: ['Pan Fried', 'Momo'],
    heroDescription:
      'Six hand-pleated chicken dumplings seared golden on heavy cast iron, glossed in fiery dark-red chilli-garlic oil, finished with spring onion, coriander, and chunky chilli crisp.',
    sideLines: ['Seared &', 'Glazed'],
    packSizes: [1, 2, 4, 6],
    bgInner: '#7a1a10',
    bgMid: '#2e0a06',
    bgOuter: '#080303',
    fogHex: 0x1a0806,
    canPrimaryHex: '#8c1c0e',
    canSecondaryHex: '#23262b',
    canAccentHex: '#fbbf24',
    isVeg: false,
    notes: [
      '6 pcs · Served on rough-edged matte dark slate',
      'Golden pan-seared underside with charred blister spots',
      'Glossy chilli-garlic glaze pooled deep in every pleat ridge',
    ],
    ingredients: [
      {
        name: 'Seared Chicken Dumplings',
        detail: 'Hand-pleated half-moon wrappers filled with juicy minced chicken, ginger & garlic',
        amount: '6 pcs',
      },
      {
        name: 'Dark Red Chilli-Garlic Glaze',
        detail: 'Glossy oil-emulsified reduction of toasted red chilli, garlic & soy pooled in pleats',
        amount: '38g',
      },
      {
        name: 'Spring Onion & Torn Coriander',
        detail: 'Crisp hollow scallion rings and bright serrated coriander leaves scattered fresh',
        amount: '18g',
      },
      {
        name: 'Chunky Chilli-Crisp Dip',
        detail: 'Small teal-glazed terracotta bowl mounded with crushed fried chilli & aromatic oil',
        amount: '45g',
      },
    ],
    tasteProfile: [
      { label: 'Chilli Fire', score: 94 },
      { label: 'Pan Char', score: 91 },
      { label: 'Garlic Umami', score: 96 },
      { label: 'Crisp Contrast', score: 92 },
    ],
    anatomyCallouts: [
      {
        id: 'pleated-wrapper',
        label: 'Pleated Wrapper',
        detail: 'Golden seared · 9–12 ridges',
        side: 'right',
        localAnchor: [0.36, 0.24, 0.14],
        explodeLiftY: 0.56,
      },
      {
        id: 'chilli-glaze',
        label: 'Chilli Glaze',
        detail: 'Glossy garlic-chilli oil pool',
        side: 'left',
        localAnchor: [-0.14, 0.18, 0.34],
        explodeLiftY: 0.48,
      },
      {
        id: 'spring-onion',
        label: 'Spring Onion',
        detail: 'Hollow rings & torn coriander',
        side: 'right',
        localAnchor: [0.18, 0.32, -0.18],
        explodeLiftY: 0.84,
      },
      {
        id: 'dipping-sauce',
        label: 'Dipping Sauce',
        detail: 'Chunky chilli-crisp bowl',
        side: 'left',
        localAnchor: [-0.72, 0.12, 0.24],
        explodeLiftY: 0.12,
      },
    ],
  },
  coffee: {
    id: 'coffee',
    category: 'drinks',
    name: 'Sparkling Coffee',
    shortNote: 'Dark Roast · 75mg',
    tagline: 'Paper Boat Zero · Sparkling Dark Roast Coffee',
    price: 60,
    volumeLabel: '300ml Can',
    berryLabel: 'Dark Roast Beans & Fizz',
    heroLines: ['Sparkling', 'Coffee'],
    heroDescription:
      'Paper Boat Zero bold dark-roast sparkling coffee brewed for crisp mid-day lift with 75mg caffeine. No sugar. No calories.',
    sideLines: ['Boldly', 'Roasted'],
    packSizes: [1, 6, 12, 24],
    bgInner: '#5a3420',
    bgMid: '#27150c',
    bgOuter: '#0c0604',
    fogHex: 0x1a0d07,
    canPrimaryHex: '#2f1e15',
    canSecondaryHex: '#180f0a',
    canAccentHex: '#f4c830',
    notes: [
      '300ml Sleek Can · Zero Sugar & Zero Calories',
      '75mg natural caffeine per serve for crisp mid-day energy',
      'No aspartame · sweetened lightly with erythritol & sucralose',
    ],
    ingredients: [
      {
        name: 'Carbonated Sparkling Water',
        detail: 'Fine effervescent sparkle crafted to lift dark roast aromatics',
        amount: '96.8%',
      },
      {
        name: 'Dark Roast Coffee Extract',
        detail: 'Deeply roasted coffee bean decoction with smooth cocoa bitterness',
        amount: '75mg Caf.',
      },
      {
        name: 'Erythritol & Sucralose Blend',
        detail: 'Non-caloric sweetener system with zero aspartame and zero sugar',
        amount: '0g Sugar',
      },
      {
        name: 'Natural Coffee Aromatics',
        detail: 'Toasted nut and caramel crema finish, served chilled',
        amount: '0 kcal',
      },
    ],
    tasteProfile: [
      { label: 'Roast Depth', score: 97 },
      { label: 'Fizz Lift', score: 90 },
      { label: 'Caffeine Kick', score: 94 },
      { label: 'Clean Finish', score: 96 },
    ],
    anatomyCallouts: [
      {
        id: 'coffee-lid',
        label: 'Sleek Pull-Tab Lid',
        detail: '202 brushed aluminum top',
        side: 'right',
        localAnchor: [0.16, 1.38, 0.12],
        explodeLiftY: 0.72,
      },
      {
        id: 'coffee-beans',
        label: 'Dark Roast Beans',
        detail: '75mg caffeine per serve',
        side: 'left',
        localAnchor: [-0.48, 0.86, 0.3],
        explodeLiftY: 0.24,
      },
      {
        id: 'matte-sleeve',
        label: 'Matte Espresso Sleeve',
        detail: 'Paper Boat Zero 300ml',
        side: 'right',
        localAnchor: [0.54, 0.02, 0.22],
        explodeLiftY: 0.0,
      },
      {
        id: 'coffee-base',
        label: 'Zero-Cal Sparkling Base',
        detail: 'No sugar · No aspartame',
        side: 'left',
        localAnchor: [-0.4, -1.04, 0.24],
        explodeLiftY: -0.34,
      },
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
