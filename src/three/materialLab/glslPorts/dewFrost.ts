/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * Files: materials/lib/18_dew.glsl, materials/lib/09_frost.glsl
 * License: MIT
 * Ported: 2027-01-01
 */
import type { GlslMaterialPort } from './types';

const COMMON_GLSL = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uSeed;
out vec4 fragColor;

vec2 hash22Tile(vec2 p, float period) {
  p = mod(p, period);
  vec3 p3 = fract(vec3(p.xyx + uSeed * 29.7) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float evalDewLayer(vec2 uv, float gridN) {
  vec2 g = uv * gridN;
  vec2 id = floor(g);
  vec2 gv = fract(g) - 0.5;
  vec2 rnd = hash22Tile(id, gridN);
  vec2 center = (rnd - 0.5) * 0.42;
  float r = 0.08 + rnd.x * 0.19;
  float d = length(gv - center) / max(r, 0.01);
  // Smooth hemispherical droplet dome (never sharp boxy dots)
  return d < 1.0 ? sqrt(max(0.0, 1.0 - d * d)) : 0.0;
}
`;

export const dewFrostPort: GlslMaterialPort = {
  id: 'dewFrost',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: ['materials/lib/18_dew.glsl', 'materials/lib/09_frost.glsl'],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 2.2,
  defaultRoughnessRange: [0.06, 0.56],
  metalness: 0.0,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float d1 = evalDewLayer(vUv, 14.0);
  float d2 = evalDewLayer(vUv + vec2(0.37, 0.19), 28.0) * 0.65;
  float h = clamp(max(d1, d2), 0.0, 1.0);
  fragColor = vec4(h, h, h, h);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  float d1 = evalDewLayer(vUv, 14.0);
  float d2 = evalDewLayer(vUv + vec2(0.37, 0.19), 28.0) * 0.65;
  float bead = max(d1, d2);
  // Glossy liquid droplets (rough ~0.08) on frosted cold shell (rough ~0.52)
  float rough = mix(0.52, 0.08, smoothstep(0.05, 0.35, bead));
  fragColor = vec4(vec3(1.0), rough);
}
`,
};
