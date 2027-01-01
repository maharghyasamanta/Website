/**
 * Pure GLSL3 surface-study shader builders and bake configuration helpers.
 * Decoupled from WebGL contexts so logic and shader generation are unit-testable.
 *
 * Inspired by MIT-licensed procedural surface studies (gokayfem/glsl-studies & gokayfem/caldera):
 * - hammered (05_hammered): planished Voronoi/cellular facets + fine lathe spin rings
 * - weave (10_weave): interlaced warp & weft threads with twisted fiber roughness
 * - polish (02_polish): brushed directional micro-grooves + smudge sheen variation
 * - mudcrack (04_mudcrack): Voronoi crackle borders for natural ceramic/crust breakup
 */

export type GlslSurfaceStudyKind = 'hammered' | 'weave' | 'polish' | 'mudcrack';

export const GLSL_SURFACE_STUDIES: readonly GlslSurfaceStudyKind[] = [
  'hammered',
  'weave',
  'polish',
  'mudcrack',
] as const;

export function resolveBakeResolution(compact: boolean): { width: number; height: number } {
  return compact ? { width: 512, height: 512 } : { width: 1024, height: 1024 };
}

const GLSL_NOISE_HEADER = /* glsl */ `
precision highp float;
varying vec2 vUv;

vec2 hash22(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453123);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm4(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return s;
}

// Tileable cellular dimple field for seamless cylindrical/planar maps
vec2 tileVoronoi(vec2 uv, float cells) {
  vec2 p = uv * cells;
  vec2 ip = floor(p);
  vec2 fp = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 neighbor = vec2(float(x), float(y));
      vec2 wrapped = mod(ip + neighbor, cells);
      vec2 o = hash22(wrapped);
      vec2 diff = neighbor + o - fp;
      float d = dot(diff, diff);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return vec2(sqrt(d1), sqrt(d2));
}
`;

export function buildSurfaceStudyFragmentShader(kind: GlslSurfaceStudyKind): string {
  if (kind === 'hammered') {
    return /* glsl */ `
${GLSL_NOISE_HEADER}
void main() {
  // Multi-scale overlapping planished hammer dimples + rotary lathe micro-grooves
  vec2 c1 = tileVoronoi(vUv, 18.0);
  vec2 c2 = tileVoronoi(vUv + vec2(0.37, 0.61), 28.0);
  float dimple1 = smoothstep(0.0, 0.68, c1.x);
  float dimple2 = smoothstep(0.0, 0.62, c2.x);
  float lathe = sin(vUv.y * 280.0) * 0.018 + sin(vUv.y * 620.0) * 0.008;
  float height = clamp(0.68 - (1.0 - dimple1) * 0.24 - (1.0 - dimple2) * 0.14 + lathe, 0.0, 1.0);
  // Roughness modulated organically across facets & hand-smudge oil patina
  float smudge = fbm4(vUv * 6.0);
  float roughMod = clamp(0.24 + (1.0 - dimple1) * 0.14 + smudge * 0.12, 0.20, 0.52);
  // Lower hearth soot / rim crevice darkening encoded in B channel
  float crevice = smoothstep(0.18, 0.0, vUv.y) * 0.55 + smoothstep(0.92, 1.0, vUv.y) * 0.22;
  gl_FragColor = vec4(height, roughMod, clamp(crevice, 0.0, 1.0), 1.0);
}
`;
  }

  if (kind === 'weave') {
    return /* glsl */ `
${GLSL_NOISE_HEADER}
void main() {
  float freq = 36.0;
  vec2 p = vUv * freq;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float checker = mod(cell.x + cell.y, 2.0);
  float warpProfile = sin(f.y * 3.14159) * (1.0 - abs(f.x - 0.5) * 1.45);
  float weftProfile = sin(f.x * 3.14159) * (1.0 - abs(f.y - 0.5) * 1.45);
  float strand = mix(clamp(warpProfile, 0.0, 1.0), clamp(weftProfile, 0.0, 1.0), checker);
  float fiber = fbm4(vUv * vec2(120.0, 32.0)) * 0.16;
  float height = clamp(strand * 0.78 + fiber, 0.0, 1.0);
  float gap = smoothstep(0.08, 0.34, strand);
  gl_FragColor = vec4(height, checker * 0.5 + 0.25, gap, 1.0);
}
`;
  }

  if (kind === 'polish') {
    return /* glsl */ `
${GLSL_NOISE_HEADER}
void main() {
  float streak = fbm4(vec2(vUv.x * 6.0, vUv.y * 96.0));
  float smear = fbm4(vUv * 4.5 + vec2(3.1, 1.7));
  float height = clamp(0.45 + streak * 0.24, 0.0, 1.0);
  float roughMod = clamp(0.18 + streak * 0.14 + smear * 0.12, 0.12, 0.48);
  gl_FragColor = vec4(height, roughMod, smear, 1.0);
}
`;
  }

  // mudcrack
  return /* glsl */ `
${GLSL_NOISE_HEADER}
void main() {
  vec2 vor = tileVoronoi(vUv + vec2(fbm4(vUv * 8.0) * 0.02), 11.0);
  float border = vor.y - vor.x;
  float crackMask = 1.0 - smoothstep(0.025, 0.095, border);
  float micro = fbm4(vUv * 18.0);
  float height = clamp((1.0 - crackMask) * (0.65 + micro * 0.25), 0.0, 1.0);
  float rough = clamp(0.42 + crackMask * 0.42 + micro * 0.12, 0.30, 0.96);
  gl_FragColor = vec4(height, rough, crackMask, 1.0);
}
`;
}

export function buildSobelNormalFragmentShader(): string {
  return /* glsl */ `
precision highp float;
uniform sampler2D uHeightMap;
uniform vec2 uTexelSize;
uniform float uStrength;
varying vec2 vUv;

float sampleH(vec2 uv) {
  return texture2D(uHeightMap, fract(uv)).r;
}

void main() {
  float tl = sampleH(vUv + vec2(-uTexelSize.x, -uTexelSize.y));
  float t  = sampleH(vUv + vec2(0.0,           -uTexelSize.y));
  float tr = sampleH(vUv + vec2( uTexelSize.x, -uTexelSize.y));
  float l  = sampleH(vUv + vec2(-uTexelSize.x,  0.0));
  float r  = sampleH(vUv + vec2( uTexelSize.x,  0.0));
  float bl = sampleH(vUv + vec2(-uTexelSize.x,  uTexelSize.y));
  float b  = sampleH(vUv + vec2(0.0,            uTexelSize.y));
  float br = sampleH(vUv + vec2( uTexelSize.x,  uTexelSize.y));

  float dx = (tr + 2.0 * r + br - (tl + 2.0 * l + bl)) * 0.25 * uStrength;
  float dy = (bl + 2.0 * b + br - (tl + 2.0 * t + tr)) * 0.25 * uStrength;
  vec3 n = normalize(vec3(-dx, -dy, 1.0));
  gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
}
`;
}
