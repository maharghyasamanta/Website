/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * File: metals/lib/01_radial_turned_brushed_aluminum.glsl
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
  vec3 p3 = fract(vec3(p.xyx + uSeed * 5.91) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float brushedBand(vec2 uv) {
  float yIdx = floor(uv.y * 180.0);
  float yFrac = fract(uv.y * 180.0);
  float grooveA = hash12Tile(vec2(floor(uv.x * 10.0), yIdx), 180.0);
  float grooveB = hash12Tile(vec2(floor(uv.x * 26.0), yIdx + 17.0), 180.0);
  float fine = sin((uv.y * 360.0 + grooveA * 3.14159) * 2.0) * 0.5 + 0.5;
  return clamp(mix(grooveA, grooveB, 0.45) * 0.72 + fine * 0.28 * smoothstep(0.0, 1.0, yFrac), 0.0, 1.0);
}
`;

export const brushedAluminumPort: GlslMaterialPort = {
  id: 'brushedAluminum',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: ['metals/lib/01_radial_turned_brushed_aluminum.glsl'],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 0.9,
  defaultRoughnessRange: [0.18, 0.34],
  metalness: 0.96,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float h = brushedBand(vUv);
  fragColor = vec4(h, h, h, 1.0);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float b = brushedBand(vUv);
  vec3 col = mix(vec3(0.76, 0.78, 0.81), vec3(0.90, 0.91, 0.93), b);
  float rough = clamp(0.18 + (1.0 - b) * 0.14, 0.18, 0.34);
  fragColor = vec4(col, rough);
}
`,
};
