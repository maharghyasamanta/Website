/**
 * CLI script for `npm run studio:budget` printing draw calls, triangles,
 * and estimated GPU memory per quality tier against target budgets.
 */

import { QUALITY_TIER_ORDER, TIER_SPECS } from './config';
import { estimateTierMemoryMB } from './qualityGovernor';

const TRIS_PER_BLOOM_LOD = { 0: 1560, 1: 980, 2: 460 } as const;

console.log('\nCAMPA COLA CAN — STUDIO BUDGET REPORT');
console.log('──────────────────────────────────────────────────────────────────────────');
console.log(
  'TIER     | FLOWERS | BOT.TRIS | BOT.DRAWS | LABEL   | ATLAS | EST.MB  | BUDGET'
);
console.log('──────────────────────────────────────────────────────────────────────────');

for (const tier of QUALITY_TIER_ORDER) {
  const s = TIER_SPECS[tier];
  const trisPer = TRIS_PER_BLOOM_LOD[s.bloomLOD];
  const botTris = s.flowerCount * trisPer;
  const botDraws = s.flowerCount === 0 ? 0 : Math.min(8, 5);
  const estMB = estimateTierMemoryMB(tier, tier === 'LOW' || tier === 'MINIMAL' ? 768 : 1440, 900);
  const status = estMB <= s.maxMemoryMB ? 'OK' : 'OVER';
  console.log(
    `${tier.padEnd(8)} | ${String(s.flowerCount).padStart(7)} | ${String(botTris).padStart(8)} | ${String(botDraws).padStart(9)} | ${String(s.labelResolution).padStart(4)}px  | ${String(s.hibiscusAtlasSize).padStart(4)}  | ${estMB.toFixed(1).padStart(6)}M | ${String(s.maxMemoryMB).padStart(4)}M ${status}`
  );
}
console.log('──────────────────────────────────────────────────────────────────────────\n');
