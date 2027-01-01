/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * File: metals/lib/05_sand_cast_iron_stipple_and_parting_line.glsl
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
  vec3 p3 = fract(vec3(p.xyx + uSeed * 11.7) * 0.1031);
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

float castStipple(vec2 uv) {
  float a = vnoiseTile(uv, 24.0);
  float b = vnoiseTile(uv, 52.0);
  float c = vnoiseTile(uv, 108.0);
  return clamp(a * 0.28 + b * 0.42 + c * 0.30, 0.0, 1.0);
}
`;

export const castIronPort: GlslMaterialPort = {
  id: 'castIron',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: ['metals/lib/05_sand_cast_iron_stipple_and_parting_line.glsl'],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 1.9,
  defaultRoughnessRange: [0.55, 0.70],
  metalness: 0.9,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float h = castStipple(vUv);
  fragColor = vec4(h, h, h, 1.0);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float s = castStipple(vUv);
  float seasoning = vnoiseTile(vUv, 5.0);
  vec3 rawIron = vec3(0.11, 0.11, 0.12);
  vec3 oiledSeason = vec3(0.17, 0.14, 0.11);
  vec3 col = mix(rawIron, oiledSeason, seasoning * 0.52 + (1.0 - s) * 0.2);
  float rough = clamp(0.55 + (1.0 - s) * 0.11 + (seasoning - 0.5) * 0.06, 0.55, 0.70);
  fragColor = vec4(col, rough);
}
`,
};
