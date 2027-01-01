/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * Files: sculpt/lib/09_strata.glsl, sculpt/lib/12_facetnoise.glsl,
 *        sculpt/lib/13_chiseledge.glsl, sculpt/lib/15_fracture.glsl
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
  vec3 p3 = fract(vec3(p.xyx + uSeed * 19.1) * 0.1031);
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

float slateHeight(vec2 uv) {
  float warp = vnoiseTile(uv, 4.0) * 0.35 + vnoiseTile(uv, 10.0) * 0.12;
  float strata = floor((uv.y * 8.0 + warp * 2.4)) / 8.0;
  float cleavage = smoothstep(0.15, 0.85, fract(uv.y * 8.0 + warp * 2.4));
  float micro = vnoiseTile(uv, 32.0) * 0.14 + vnoiseTile(uv, 64.0) * 0.07;
  return clamp(0.28 + strata * 0.34 + cleavage * 0.22 + micro, 0.0, 1.0);
}
`;

export const slateFracturePort: GlslMaterialPort = {
  id: 'slateFracture',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: [
    'sculpt/lib/09_strata.glsl',
    'sculpt/lib/12_facetnoise.glsl',
    'sculpt/lib/13_chiseledge.glsl',
    'sculpt/lib/15_fracture.glsl',
  ],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 2.0,
  defaultRoughnessRange: [0.58, 0.86],
  metalness: 0.04,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float h = slateHeight(vUv);
  fragColor = vec4(h, h, h, 1.0);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float h = slateHeight(vUv);
  float mica = smoothstep(0.84, 0.98, vnoiseTile(vUv, 90.0));
  vec3 darkSlate = vec3(0.09, 0.10, 0.12);
  vec3 lightSlate = vec3(0.20, 0.22, 0.25);
  vec3 col = mix(darkSlate, lightSlate, h) + vec3(0.08) * mica;
  float rough = clamp(0.84 - h * 0.22 - mica * 0.10, 0.58, 0.86);
  fragColor = vec4(col, rough);
}
`,
};
