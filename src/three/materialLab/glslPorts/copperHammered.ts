/**
 * Source repo: https://github.com/gokayfem/glsl-studies (MIT)
 * Files: sculpt/lib/05_hammered.glsl, wear/lib/05_copper_verdigris_runoff.glsl,
 *        wear/lib/08_greasy_fingerprint_ridges.glsl
 * Reference: gokayfem/caldera planished copper map structure (MIT)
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
  vec3 p3 = fract(vec3(p.xyx + uSeed * 17.31) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash12Tile(vec2 p, float period) {
  p = mod(p, period);
  vec3 p3 = fract(vec3(p.xyx + uSeed * 7.13) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoiseTile(vec2 uv, float period) {
  vec2 g = uv * period;
  vec2 i = floor(g);
  vec2 f = fract(g);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12Tile(i, period);
  float b = hash12Tile(i + vec2(1.0, 0.0), period);
  float c = hash12Tile(i + vec2(0.0, 1.0), period);
  float d = hash12Tile(i + vec2(1.0, 1.0), period);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / max(k, 1e-4);
  return min(a, b) - h * h * k * 0.25;
}

// Order-statistic Voronoi planished blow field (tileable, zero disc seams)
vec3 evalHammered(vec2 uv, float courses) {
  vec2 g = uv * courses;
  vec2 id = floor(g);
  vec2 gv = fract(g);
  float m1 = 10.0;
  float m2 = 10.0;
  float winId = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offs = vec2(float(x), float(y));
      // Brick course stagger
      float rowShift = mod(id.y + offs.y, 2.0) * 0.5;
      vec2 rnd = hash22Tile(id + offs, courses);
      vec2 pt = offs + vec2(fract(rowShift + 0.5 + (rnd.x - 0.5) * 0.42), 0.5 + (rnd.y - 0.5) * 0.42);
      vec2 diff = gv - pt;
      diff.x *= 1.0 + (rnd.x - 0.5) * 0.24;
      float d = length(diff);
      if (d < m1) {
        m2 = m1;
        m1 = d;
        winId = rnd.y;
      } else if (d < m2) {
        m2 = d;
      }
    }
  }
  float ridgeGap = max(0.0, m2 - m1);
  float crest = exp(-ridgeGap * 14.0);
  // Crowned flat planishing facet
  float facet = smoothstep(0.0, 0.72, m1);
  float h = clamp(0.55 - facet * 0.34 + crest * 0.14, 0.0, 1.0);
  return vec3(h, crest, winId);
}
`;

export const copperHammeredPort: GlslMaterialPort = {
  id: 'copperHammered',
  sourceRepo: 'https://github.com/gokayfem/glsl-studies',
  sourceFiles: [
    'sculpt/lib/05_hammered.glsl',
    'wear/lib/05_copper_verdigris_runoff.glsl',
    'wear/lib/08_greasy_fingerprint_ridges.glsl',
  ],
  license: 'MIT',
  portedDate: '2027-01-01',
  defaultNormalStrength: 1.65,
  defaultRoughnessRange: [0.22, 0.50],
  metalness: 1.0,
  heightFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  vec3 c1 = evalHammered(vUv, 14.0);
  vec3 c2 = evalHammered(vUv * 1.0 + vec2(0.17, 0.31), 22.0);
  float microScuff = vnoiseTile(vUv * vec2(1.0, 0.25), 48.0) * 0.04;
  float h = clamp(c1.x * 0.76 + c2.x * 0.24 + microScuff - 0.02, 0.0, 1.0);
  // Pack height in RGB for Sobel pass, ridge crest in A
  fragColor = vec4(h, h, h, c1.y);
}
`,
  albedoRoughnessFragmentShader: /* glsl */ `
${COMMON_GLSL}
void main() {
  vec3 c1 = evalHammered(vUv, 14.0);
  float nBroad = vnoiseTile(vUv, 6.0);
  float nFine = vnoiseTile(vUv, 24.0);
  // Base desaturated planished copper (#b87333 in linear-ish sRGB balance)
  vec3 baseCopper = vec3(0.72, 0.45, 0.20);
  vec3 warmFacet = vec3(0.80, 0.53, 0.27);
  vec3 darkPatina = vec3(0.30, 0.17, 0.09);
  vec3 verdigris = vec3(0.24, 0.42, 0.36);

  float crest = c1.y;
  float crevice = smoothstep(0.15, 0.65, crest) * (0.45 + 0.55 * nBroad);
  vec3 col = mix(baseCopper, warmFacet, (c1.z - 0.5) * 0.36 + 0.35);
  col = mix(col, darkPatina, crevice * 0.42);
  // Faint verdigris oxidation in deepest seams only
  float verdMask = smoothstep(0.62, 0.94, crest) * smoothstep(0.58, 0.88, nBroad);
  col = mix(col, verdigris, verdMask * 0.22);

  // Subtle concentric fingerprint smudge modulation (wear/08_greasy_fingerprint_ridges)
  vec2 fp = (fract(vUv * 3.0) - 0.5);
  float smudgeEnv = exp(-dot(fp, fp) * 26.0) * smoothstep(0.42, 0.72, nBroad);
  float ridges = 0.5 + 0.5 * sin(length(fp) * 145.0 + nFine * 4.0);
  float smudge = smudgeEnv * ridges * 0.09;

  // Roughness driven into [0.22, 0.50] range (S1 spec)
  float rough = clamp(0.28 + crevice * 0.16 + (nFine - 0.5) * 0.06 + smudge, 0.22, 0.50);
  fragColor = vec4(col, rough);
}
`,
};
