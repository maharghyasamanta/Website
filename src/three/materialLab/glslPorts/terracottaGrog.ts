/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * Files: ceramics/lib/05_unglazed_terracotta_with_grog.glsl,
 *        ceramics/lib/01_crazed_celadon_crackle_glaze.glsl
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
  vec3 p3 = fract(vec3(p.xyx + uSeed * 31.4) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoiseTile(vec2 uv, float period) {
  vec2 g = uv * period;
  vec2 i = floor(g);
  vec2 f = fract(g);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12Tile(i, period), hash12Tile(i + vec2(1.0, 0.0), period), f.x),
    mix(hash12Tile(i + vec2(0.0, 1.0), period), hash12Tile(i + vec2(1.0, 1.0), period), f.x),
    f.y
  );
}
`;

export const terracottaGrogPort: GlslMaterialPort = {
  id: 'terracottaGrog',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: [
    'ceramics/lib/05_unglazed_terracotta_with_grog.glsl',
    'ceramics/lib/01_crazed_celadon_crackle_glaze.glsl',
  ],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 1.5,
  defaultRoughnessRange: [0.68, 0.92],
  metalness: 0.0,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float pore = vnoiseTile(vUv, 64.0);
  float grog = smoothstep(0.76, 0.96, vnoiseTile(vUv, 36.0));
  float wheel = 0.5 + 0.5 * sin(vUv.y * 120.0);
  float h = clamp(0.45 + pore * 0.25 + grog * 0.20 + wheel * 0.08, 0.0, 1.0);
  fragColor = vec4(h, h, h, grog);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float macro = vnoiseTile(vUv, 8.0);
  float grog = smoothstep(0.76, 0.96, vnoiseTile(vUv, 36.0));
  vec3 clayBase = vec3(0.58, 0.27, 0.16);
  vec3 clayKiln = vec3(0.44, 0.19, 0.12);
  vec3 grit = vec3(0.70, 0.56, 0.42);
  vec3 col = mix(clayKiln, clayBase, macro);
  col = mix(col, grit, grog * 0.45);
  float rough = clamp(0.74 + grog * 0.16 - macro * 0.06, 0.68, 0.92);
  fragColor = vec4(col, rough);
}
`,
};
