export type FlavorId = 'classic' | 'blue';

export type NavSectionId = 'home' | 'ingredients' | 'taste' | 'eco' | 'reviews';

export interface FlavorConfig {
  id: FlavorId;
  name: string;
  tagline: string;
  price: number;
  volumeLabel: string;
  berryLabel: string;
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

export const FLAVORS: Record<FlavorId, FlavorConfig> = {
  classic: {
    id: 'classic',
    name: 'Diet Classic',
    tagline: 'Crisp Botanical Guaraná & Tart Cherry',
    price: 2.99,
    volumeLabel: '350ml',
    berryLabel: 'Tart Cherry & Guaraná',
    bgInner: '#0b8a78',
    bgMid: '#044e3b',
    bgOuter: '#011411',
    fogHex: 0x022820,
    canPrimaryHex: '#0c7c59',
    canSecondaryHex: '#043828',
    canAccentHex: '#dc2626',
    notes: [
      'Zero Sugar · 0 kcal per 350ml can',
      'Cold-extracted Amazonian guaraná seed essence',
      'Bright orchard cherry finish with micro-effervescence',
    ],
    ingredients: [
      { name: 'Triple-Filtered Sparkling Water', detail: 'High-pressure carbonation for fine champagne-grade bubbles', amount: '98.4%' },
      { name: 'Guaraná Seed Extract', detail: 'Rainforest-sourced botanical extract for clean lift', amount: '120mg' },
      { name: 'Wild Tart Cherry Essence', detail: 'Steam-distilled natural fruit aromatics, zero artificial dyes', amount: '0.8%' },
      { name: 'Plant-Derived Erythritol & Stevia', detail: 'Zero-glycemic natural sweetness with zero bitter aftertaste', amount: '0g Sugar' },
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
    name: 'Zero Lime',
    tagline: 'Chilled Key Lime & Wild Blueberry',
    price: 2.99,
    volumeLabel: '350ml',
    berryLabel: 'Wild Blueberry & Lime',
    bgInner: '#0b4f8a',
    bgMid: '#04294e',
    bgOuter: '#010c14',
    fogHex: 0x021b33,
    canPrimaryHex: '#1d4ed8',
    canSecondaryHex: '#0c2461',
    canAccentHex: '#38bdf8',
    notes: [
      'Zero Sugar · 0 kcal per 350ml can',
      'Cold-pressed key lime zest oils with mountain blueberry',
      'Ice-filtered mineral balance for ultra-clean refreshment',
    ],
    ingredients: [
      { name: 'Triple-Filtered Sparkling Water', detail: 'Micro-pearled mineral water chilled to 3°C prior to canning', amount: '98.2%' },
      { name: 'Key Lime Peel Oil', detail: 'Cold-pressed citrus aromatics for sharp zesty brightness', amount: '0.9%' },
      { name: 'Nordic Blueberry Infusion', detail: 'Antioxidant-rich wild berry essence with crisp acidity', amount: '0.9%' },
      { name: 'Botanical Electrolyte Blend', detail: 'Trace sea minerals for balanced mouthfeel', amount: '45mg' },
    ],
    tasteProfile: [
      { label: 'Citrus Zest', score: 95 },
      { label: 'Berry Depth', score: 88 },
      { label: 'Carbonation Bite', score: 94 },
      { label: 'Clean Finish', score: 97 },
    ],
  },
};

export const ECO_METRICS = [
  { metric: '100%', title: 'Infinitely Recyclable Aluminum', detail: 'BPA-free liner and featherweight 13g aerospace-grade aluminum shell.' },
  { metric: '42%', title: 'Lower Carbon Canning', detail: 'Powered by 100% hydroelectric and solar microgrid bottling lines.' },
  { metric: '0g', title: 'Refined Sugar & Plastics', detail: 'Zero plastic six-pack rings—shipped exclusively in FSC-certified pulp sleeves.' },
];

export const CUSTOMER_REVIEWS = [
  {
    author: 'Camila Mendes',
    role: 'Beverage Sommelier · São Paulo',
    rating: 5,
    quote: 'Finally a zero-sugar soda with real botanical spine. The carbonation feels razor-sharp and never syrupy.',
  },
  {
    author: 'Marcus Vance',
    role: 'Industrial Designer · Portland',
    rating: 5,
    quote: 'Zero Lime hits like chilled sparkling mineral water dressed up with wild blueberry and crisp citrus oil.',
  },
  {
    author: 'Elena Rostova',
    role: 'Endurance Cyclist · Zurich',
    rating: 5,
    quote: 'Diet Classic gives a clean lift after long climbs without the heavy sweetener crash.',
  },
];
