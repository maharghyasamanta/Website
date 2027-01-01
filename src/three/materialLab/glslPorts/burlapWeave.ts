/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * Files: sculpt/lib/10_weave.glsl, textiles/lib/10_woven_selvedge.glsl
 * License: MIT
 * Ported: 2027-01-01
 */
import type { GlslMaterialPort } from './types';

const COMMON_GLSL = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uSeed;
out vec4 fragColor;

float hash12Tile(vec2 p, float period) {
  p = mod(p, period);
  vec3 p3 = fract(vec3(p.xyx + uSeed * 13.73) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Plain weave continuous warp/weft tube field (no disc cliffs)
vec2 evalBurlapWeave(vec2 uv) {
  float nThreads = 24.0;
  vec2 g = uv * nThreads;
  vec2 cell = floor(g);
  vec2 f = fract(g) - 0.5;
  float warpOver = mod(cell.x + cell.y, 2.0);
  float warpW = 0.38 + (hash12Tile(vec2(cell.x, 0.0), nThreads) - 0.5) * 0.06;
  float weftW = 0.38 + (hash12Tile(vec2(0.0, cell.y), nThreads) - 0.5) * 0.06;
  float warpProfile = sqrt(max(0.0, 1.0 - pow(clamp(abs(f.x) / warpW, 0.0, 1.0), 2.0)));
  float weftProfile = sqrt(max(0.0, 1.0 - pow(clamp(abs(f.y) / weftW, 0.0, 1.0), 2.0)));
  float warpTwist = 0.90 + 0.10 * sin(g.y * 12.566 + g.x * 3.0);
  float weftTwist = 0.90 + 0.10 * sin(g.x * 12.566 + g.y * 3.0);
  float warpH = warpProfile * warpTwist * mix(0.68, 1.0, warpOver);
  float weftH = weftProfile * weftTwist * mix(1.0, 0.68, warpOver);
  float h = max(warpH, weftH);
  float occ = smoothstep(0.08, 0.65, h);
  return vec2(h, occ);
}
`;

export const burlapWeavePort: GlslMaterialPort = {
  id: 'burlapWeave',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: ['sculpt/lib/10_weave.glsl', 'textiles/lib/10_woven_selvedge.glsl'],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 2.1,
  defaultRoughnessRange: [0.78, 0.95],
  metalness: 0.0,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  vec2 w = evalBurlapWeave(vUv);
  fragColor = vec4(w.x, w.x, w.x, w.y);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  vec2 w = evalBurlapWeave(vUv);
  float strandVar = hash12Tile(floor(vUv * 24.0), 24.0);
  vec3 juteLight = vec3(0.56, 0.43, 0.27);
  vec3 juteDark = vec3(0.24, 0.17, 0.10);
  vec3 col = mix(juteDark, juteLight, w.y * (0.82 + strandVar * 0.26));
  float rough = clamp(0.80 + (1.0 - w.x) * 0.15, 0.78, 0.95);
  fragColor = vec4(col, rough);
}
`,
};
