/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * Files: food/lib/10_deep_fried_blistered_batter.glsl, wear/lib/15_charring_front.glsl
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
  vec3 p3 = fract(vec3(p.xyx + uSeed * 41.2) * 0.1031);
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

float blisterHeight(vec2 uv) {
  float a = vnoiseTile(uv, 12.0);
  float b = vnoiseTile(uv, 28.0);
  float c = vnoiseTile(uv, 56.0);
  return clamp(a * 0.45 + b * 0.35 + c * 0.20, 0.0, 1.0);
}
`;

export const searedDoughPort: GlslMaterialPort = {
  id: 'searedDough',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: [
    'food/lib/10_deep_fried_blistered_batter.glsl',
    'wear/lib/15_charring_front.glsl',
  ],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 1.4,
  defaultRoughnessRange: [0.46, 0.80],
  metalness: 0.0,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float h = blisterHeight(vUv);
  fragColor = vec4(h, h, h, 1.0);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float b = blisterHeight(vUv);
  float searMask = smoothstep(0.45, 0.85, b);
  float charMask = smoothstep(0.76, 0.96, b);
  vec3 rawDough = vec3(0.92, 0.86, 0.72);
  vec3 goldenSear = vec3(0.72, 0.45, 0.18);
  vec3 darkChar = vec3(0.24, 0.12, 0.05);
  vec3 col = mix(rawDough, goldenSear, searMask);
  col = mix(col, darkChar, charMask * 0.65);
  // Oil sheen on browned blisters, matte on pale dough
  float rough = clamp(0.76 - searMask * 0.26, 0.46, 0.80);
  fragColor = vec4(col, rough);
}
`,
};
