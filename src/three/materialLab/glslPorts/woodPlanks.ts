/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * Files: construction/lib/04_tongue_and_groove_boards.glsl,
 *        wear/lib/01_directional_scuff_scratches.glsl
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
  vec3 p3 = fract(vec3(p.xyx + uSeed * 23.4) * 0.1031);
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

float woodGrain(vec2 uv) {
  float wobble = vnoiseTile(vec2(uv.x, uv.y * 0.25), 6.0) * 0.35;
  float rings = 0.5 + 0.5 * sin((uv.x * 16.0 + wobble * 7.5) * 6.28318);
  float fiber = vnoiseTile(vec2(uv.x * 1.0, uv.y * 0.12), 64.0);
  float scuff = smoothstep(0.76, 0.96, vnoiseTile(vec2(uv.x * 0.25, uv.y * 2.0), 48.0));
  return clamp(rings * 0.42 + fiber * 0.48 - scuff * 0.10, 0.0, 1.0);
}
`;

export const woodPlanksPort: GlslMaterialPort = {
  id: 'woodPlanks',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: [
    'construction/lib/04_tongue_and_groove_boards.glsl',
    'wear/lib/01_directional_scuff_scratches.glsl',
  ],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 1.35,
  defaultRoughnessRange: [0.44, 0.78],
  metalness: 0.0,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float h = woodGrain(vUv);
  fragColor = vec4(h, h, h, 1.0);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float g = woodGrain(vUv);
  vec3 deepWalnut = vec3(0.14, 0.08, 0.045);
  vec3 oiledWalnut = vec3(0.32, 0.19, 0.10);
  vec3 col = mix(deepWalnut, oiledWalnut, g);
  float rough = clamp(0.46 + (1.0 - g) * 0.28, 0.44, 0.78);
  fragColor = vec4(col, rough);
}
`,
};
