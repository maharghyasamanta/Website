/**
 * Lazy-loaded Three.js 3D rig for the "Midnight Café" Holo Skin (Skin 2):
 * - Night café window backdrop shader with soft amber, teal & rose bokeh discs
 * - Low dark varnished wooden counter reflecting the can, cup & lights
 *   (half-res Reflector skipped gracefully on software GL / mobile low tier)
 * - Small ceramic espresso cup + saucer + crema swirl + overhead double-spout
 *   espresso extractor pouring twin glossy golden-crema streams (Video 2)
 *   + buoyant curling steam
 * - Rich photoreal 3D coffee bean mound framing both sides of the can (Video 1)
 *   + dynamic dropping/bouncing stray beans clearing the can & label
 * - Warm glowing café table lamp beside the cup + neon line-art coffee cup on
 *   the back wall (flickers on once, stays steady, fades LAST in outro)
 * - Warm left lamp light + cool right teal/rose neon rim light
 * - Growing & sliding cold droplets mounted directly on the can + fine fizz
 */
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  createPhotorealCoffeeBeanGeometry,
  createPhotorealCoffeeBeanMaps,
  type PhotorealCoffeeBeanMaps,
} from '../roast/sceneRig';
import { CAFE_PALETTE, CAFE_PHYSICS } from './config';
import {
  GlassRainSimulation,
  RainHeightMap,
  type CafeHeroSimulation,
  type CafeTimelineState,
} from './simulation';
import {
  createContactShadowTexture,
  createDarkWoodCounterMaps,
  createEspressoCremaTexture,
  createSoftSteamTexture,
  type CounterWoodMaps,
} from './textures';

const CAN_BOTTOM_Y_SCENE = -1.3;
const CAN_HEIGHT_SCENE = 2.725;
const CAN_HEIGHT_M = 0.135;
const UNITS_PER_M = CAN_HEIGHT_SCENE / CAN_HEIGHT_M;
const CAN_BODY_RADIUS_SCENE = 0.566;

function mToScene(m: number): number {
  return m * UNITS_PER_M;
}

function canYMToSceneY(yM: number): number {
  return CAN_BOTTOM_Y_SCENE + yM * UNITS_PER_M;
}

const WINDOW_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WINDOW_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWindowLight;
  uniform float uWarmLight;
  uniform float uCoolLight;
  uniform float uNeonSignLight;
  uniform vec2 uNeonPosUv;
  uniform vec2 uMoonPosUv;
  uniform sampler2D uRainHeightMap;
  uniform vec2 uRainTexel;
  uniform float uRefractStrength;
  varying vec2 vUv;

  float hash12w(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec2 hash22w(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12w(i);
    float b = hash12w(i + vec2(1.0, 0.0));
    float c = hash12w(i + vec2(0.0, 1.0));
    float d = hash12w(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  vec3 starLayer(vec2 uv, vec2 grid, float density, float radius, float twinkleSpeed, float spikeStrength, float t) {
    vec2 g = uv * grid;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float rnd = hash12w(id);
    if (rnd > density) return vec3(0.0);

    // Keep jitter comfortably inside cell center so halo/spikes NEVER touch a cell edge
    vec2 jitter = (hash22w(id + vec2(17.3, 9.1)) - 0.5) * 0.44;
    vec2 d = f - jitter;
    float dist = length(d);

    float bright = pow(hash12w(id + vec2(4.7, 23.9)), 2.4);
    float twPhase = hash12w(id + vec2(31.2, 5.4)) * 6.2831853;
    float twinkle = 0.78 + 0.22 * sin(t * twinkleSpeed * (0.65 + bright * 0.85) + twPhase);

    // Crisp circular astrophotography pinpoint + tight soft halo guaranteed to hit 0 before cell edge
    float maxR = 0.48 - max(abs(jitter.x), abs(jitter.y));
    float cellMask = smoothstep(maxR, maxR * 0.35, dist);
    float r = radius * (0.55 + bright * 0.75);
    float core = smoothstep(r, r * 0.12, dist);
    float halo = exp(-(dist * dist) / max(0.00008, r * r * 2.2)) * (0.14 + bright * 0.22);

    // Delicate tight 4-point optical glint on brightest hero stars only (clipped softly inside cell)
    float spike = 0.0;
    if (spikeStrength > 0.0 && bright > 0.52) {
      float ax = exp(-abs(d.y) * 110.0) * exp(-abs(d.x) * 20.0);
      float ay = exp(-abs(d.x) * 110.0) * exp(-abs(d.y) * 20.0);
      spike = (ax + ay) * spikeStrength * bright;
    }

    // Authentic blackbody stellar colours (cool blue-white, pure white, subtle warm gold)
    float temp = hash12w(id + vec2(8.3, 41.7));
    vec3 starTint = temp < 0.34
      ? vec3(0.70, 0.85, 1.0)
      : (temp < 0.76 ? vec3(0.96, 0.98, 1.0) : vec3(1.0, 0.86, 0.66));

    return starTint * (core * 1.40 + halo + spike) * cellMask * (0.36 + bright * 1.25) * twinkle;
  }

  vec3 sampleNightSky(vec2 uv, float horizonY, vec2 moonPos, float t) {
    float skyT = clamp((uv.y - horizonY) / max(0.05, 0.90 - horizonY), 0.0, 1.0);
    // Rich dark midnight coastal indigo (stays genuinely dark & nocturnal after ACES/sRGB)
    vec3 zenithCol = vec3(0.0004, 0.0010, 0.0044);
    vec3 midSkyCol = vec3(0.0012, 0.0038, 0.0118);
    vec3 horizonHaze = vec3(0.0044, 0.0116, 0.0220);
    vec3 sky = mix(horizonHaze, midSkyCol, smoothstep(0.0, 0.36, skyT));
    sky = mix(sky, zenithCol, smoothstep(0.28, 0.95, skyT));

    // Aspect-corrected vector from moon (plane is 18 x 10.5 => aspect 1.7143)
    const float aspect = 1.7143;
    vec2 mDelta = (uv - moonPos) * vec2(aspect, 1.0);
    float mDist = length(mDelta);

    // Subtle organic Milky Way dust veil arching diagonally across the upper sky
    vec2 mwUv = (uv - vec2(0.46, 0.69)) * vec2(aspect, 1.0);
    float mwCoord = mwUv.x * 0.38 - mwUv.y * 0.92;
    float mwBand = exp(-mwCoord * mwCoord * 16.0) * smoothstep(0.08, 0.44, skyT);
    if (mwBand > 0.02) {
      float mwWisp = fbm3(uv * vec2(9.0, 5.8) + vec2(1.4, -0.8));
      float mwRift = vnoise(uv * vec2(15.0, 10.0) + vec2(5.2, 3.1));
      sky += vec3(0.0044, 0.0078, 0.0175) * mwBand * (0.35 + 0.85 * mwWisp) * (1.0 - mwRift * 0.50);
    }

    // Restrained, photographic atmospheric moon corona
    float wideCorona = exp(-mDist * 4.8) * 0.044;
    float midCorona = exp(-mDist * 14.5) * 0.13;
    float tightGlow = exp(-mDist * 34.0) * 0.22;
    sky += vec3(0.46, 0.66, 0.92) * (wideCorona + midCorona + tightGlow);

    // Subtle silver-teal glow on the horizon immediately beneath the moon
    float hGlowX = exp(-pow((uv.x - moonPos.x) * 3.1, 2.0));
    float hGlowY = exp(-max(0.0, skyT) * 9.5);
    sky += vec3(0.012, 0.024, 0.042) * hGlowX * hGlowY;

    // Delicate dark night clouds softly rim-lit only near the moon
    float cloudMask = 0.0;
    vec3 cloudCol = vec3(0.0);
    if (skyT > 0.03 && skyT < 0.94) {
      vec2 cloudUv = vec2(uv.x * 4.8 - t * 0.007, (uv.y - horizonY) * 11.5);
      float cNoise = fbm3(cloudUv) * 0.80 + vnoise(cloudUv * 2.4 + vec2(4.1, 1.3)) * 0.20;
      cloudMask = smoothstep(0.58, 0.85, cNoise) * smoothstep(0.03, 0.26, skyT) * smoothstep(0.94, 0.58, skyT);
      float cloudMoonLit = exp(-mDist * 3.8);
      cloudCol = mix(vec3(0.0012, 0.0028, 0.0064), vec3(0.036, 0.058, 0.098), cloudMoonLit);
    }

    // Four-layer crisp pinpoint starfield (zero cell clipping, authentic size distribution)
    float starVis = smoothstep(0.02, 0.22, skyT) * (1.0 - cloudMask * 0.78) * smoothstep(0.040, 0.13, mDist);
    if (starVis > 0.015) {
      vec2 starUv = vec2(uv.x * aspect, uv.y);
      vec3 stars = vec3(0.0);
      stars += starLayer(starUv + vec2(0.11, 0.63), vec2(128.0, 128.0), 0.38, 0.068, 1.3, 0.0, t) * (0.28 + 0.62 * mwBand);
      stars += starLayer(starUv, vec2(74.0, 74.0), 0.30, 0.062, 1.6, 0.0, t) * 0.65;
      stars += starLayer(starUv + vec2(0.37, 0.19), vec2(38.0, 38.0), 0.24, 0.056, 1.9, 0.0, t) * 0.95;
      stars += starLayer(starUv + vec2(0.71, 0.43), vec2(18.0, 18.0), 0.22, 0.052, 1.2, 0.75, t) * 1.35;
      sky += stars * starVis;
    }

    // Blend wispy night clouds gracefully in front of distant stars
    sky = mix(sky, cloudCol, cloudMask * 0.46);

    // Photoreal Moon disc (compact photographic scale, subtle lunar maria & gibbous terminator)
    float moonRad = 0.029;
    float moonEdge = smoothstep(moonRad + 0.0030, moonRad - 0.0018, mDist);
    if (moonEdge > 0.001) {
      vec2 mLocal = mDelta / moonRad;
      float nz = sqrt(max(0.0, 1.0 - dot(mLocal, mLocal)));
      vec3 mNorm = normalize(vec3(mLocal, nz));
      float maria = fbm3(mLocal * 2.5 + vec2(2.6, 1.1));
      float detail = vnoise(mLocal * 8.2 + vec2(5.1, 3.3));
      vec3 moonTex = mix(vec3(0.46, 0.53, 0.64), vec3(0.98, 0.99, 1.0), smoothstep(0.28, 0.74, maria * 0.78 + detail * 0.22));
      vec3 sunL = normalize(vec3(0.55, 0.30, 0.78));
      float ndl = smoothstep(-0.10, 0.62, dot(mNorm, sunL));
      vec3 earthshine = vec3(0.012, 0.022, 0.042);
      vec3 moonCol = mix(earthshine, moonTex * 1.25, ndl);
      sky = mix(sky, moonCol, moonEdge * (1.0 - cloudMask * 0.22));
    }

    return sky;
  }

  vec3 sampleNightOcean(vec2 uv, float horizonY, vec2 moonPos, float t) {
    float d = max(0.003, horizonY - uv.y);
    // Perspective plane projection from horizon down toward the café window sill
    float z = 0.085 / d;
    float xPersp = (uv.x - 0.5) * z * 1.7143;
    vec2 wp = vec2(xPersp, z);

    // Higher-frequency broken organic ripples for realistic liquid moonlight reflections
    mat2 rot1 = mat2(0.91, 0.41, -0.41, 0.91);
    mat2 rot2 = mat2(0.82, -0.57, 0.57, 0.82);
    vec2 q1 = rot1 * vec2(wp.x * 2.2 + t * 0.16, wp.y * 5.2 + t * 0.30);
    vec2 q2 = rot2 * vec2(wp.x * 4.8 - t * 0.22, wp.y * 10.5 + t * 0.48);
    float n1 = vnoise(q1) - 0.5;
    float n2 = vnoise(q2) - 0.5;
    float n3 = vnoise(vec2(wp.x * 11.5 + t * 0.28, wp.y * 22.0 + t * 0.70)) - 0.5;
    float swell = vnoise(vec2(wp.x * 0.65 - t * 0.08, wp.y * 2.1 + t * 0.18)) - 0.5;

    float distAtten = exp(-z * 0.068);
    float slopeFade = 0.32 + 0.68 * distAtten;
    float waveDx = (n1 * 0.95 + n2 * 0.85 + n3 * 0.70) * slopeFade;
    float waveDy = (swell * 0.85 + n1 * 1.35 + n2 * 1.30 + n3 * 1.10) * slopeFade;
    vec3 N = normalize(vec3(waveDx * 0.16, 1.0, waveDy * 0.22));

    // View vector from café window gazing gently downward across the dark midnight sea
    vec3 V = normalize(vec3((uv.x - 0.5) * 0.95, max(0.055, d * 2.2), 1.0));
    float cosTheta = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - cosTheta, 5.0);

    vec3 deepSea = vec3(0.0002, 0.0012, 0.0046);
    vec3 waveTroughTint = vec3(0.0010, 0.0054, 0.0115) * smoothstep(-0.22, 0.40, swell + n1 * 0.6) * distAtten;
    vec3 reflSky = mix(vec3(0.0038, 0.0102, 0.0195), vec3(0.0006, 0.0020, 0.0068), clamp(d * 3.0, 0.0, 1.0));

    // Shimmering broken silver-blue moonlight glitter trail directly under the moon
    float dxMoon = (uv.x - moonPos.x) * 1.7143;
    float spread = mix(0.020, 0.105, clamp(d * 4.5, 0.0, 1.0));
    float pathMask = exp(-(dxMoon * dxMoon) / max(0.00030, spread * spread));

    vec3 moonDir = normalize(vec3((moonPos.x - 0.5) * 0.72, 0.22 + (moonPos.y - horizonY) * 0.54, -1.0));
    vec3 R = reflect(-V, N);
    float glintBase = max(0.0, dot(normalize(vec3(R.x, max(0.02, R.y), R.z)), moonDir));
    float rippleBreak = smoothstep(0.06, 0.42, n1 * 0.55 + n2 * 0.85 + n3 * 0.95);
    float sharpSpark = pow(clamp(0.42 + n2 * 1.1 + n3 * 1.7, 0.0, 1.0), 10.0) * (0.45 + 0.55 * distAtten);
    float softGlint = pow(glintBase, 28.0) * rippleBreak * 0.85;
    vec3 moonPathCol = vec3(0.76, 0.88, 1.0) * (softGlint * pathMask + sharpSpark * pathMask * 1.45) +
                       vec3(0.09, 0.18, 0.32) * pathMask * exp(-d * 7.5) * (0.18 + 0.24 * rippleBreak);

    // Soft atmospheric blending along the distant ocean horizon seam
    float horizonMist = exp(-d * 68.0);
    vec3 seaCol = mix(deepSea + waveTroughTint, reflSky, clamp(fresnel * 1.12 + 0.07, 0.0, 0.72));
    seaCol += moonPathCol;
    seaCol = mix(seaCol, vec3(0.0044, 0.0116, 0.0220), horizonMist * 0.90);

    // Subtle soft dark-blue coastal surf foam far down near the window sill behind the counter
    if (uv.y < 0.315 && uv.y > 0.24) {
      float surfNoise = fbm3(vec2(uv.x * 16.0 + sin(t * 0.4) * 0.3, uv.y * 30.0 + t * 0.14));
      float surfBand = smoothstep(0.315, 0.265, uv.y) * smoothstep(0.50, 0.80, surfNoise);
      seaCol += vec3(0.045, 0.085, 0.125) * surfBand * 0.24;
    }

    return seaCol;
  }

  vec3 sampleOutsideWindow(vec2 uv) {
    if (uv.y < 0.22) {
      return vec3(0.0008, 0.0018, 0.0046) * (0.14 + 0.86 * uWindowLight);
    }
    float horizonY = 0.46;
    float t = uTime;
    vec2 moonPos = uMoonPosUv;

    vec3 col;
    if (uv.y >= horizonY) {
      col = sampleNightSky(uv, horizonY, moonPos, t);
    } else {
      col = sampleNightOcean(uv, horizonY, moonPos, t);
    }

    // Subtle distant coastal headland silhouette on the far left edge + single soft warm lighthouse blink
    float landShape = 0.022 * exp(-pow((uv.x - 0.13) * 6.0, 2.0)) +
                      0.011 * exp(-pow((uv.x - 0.21) * 9.5, 2.0)) +
                      0.004 * vnoise(vec2(uv.x * 28.0, 1.2));
    float landMask = smoothstep(horizonY + landShape + 0.003, horizonY + landShape - 0.002, uv.y) *
                     step(horizonY - 0.003, uv.y) *
                     smoothstep(0.31, 0.21, uv.x);
    col = mix(col, vec3(0.0008, 0.0016, 0.0038), landMask * 0.94);

    vec2 lhPos = vec2(0.175, horizonY + 0.020);
    float lhDist = length((uv - lhPos) * vec2(1.7143, 1.0));
    float lhPulse = pow(max(0.0, sin(t * 1.15) * 0.5 + 0.5), 6.0);
    col += vec3(1.0, 0.72, 0.30) * exp(-lhDist * lhDist * 28000.0) * (0.24 + 1.25 * lhPulse);

    // Restrained interior café glass reflections (warm left lamp glow & tight 1/d^2 synced neon sign halo)
    float warmWash = exp(-pow((uv.x - 0.12) * 3.0, 2.0) - pow((uv.y - 0.34) * 2.8, 2.0));
    float coolWash = exp(-pow((uv.x - 0.88) * 3.0, 2.0) - pow((uv.y - 0.40) * 2.8, 2.0));
    col += vec3(0.016, 0.007, 0.002) * warmWash * (0.18 + 0.82 * uWarmLight);
    col += vec3(0.002, 0.009, 0.012) * coolWash * (0.18 + 0.82 * uCoolLight);

    // Tight 1/d^2 glass halo right around the Neon Coffee Cup Sign (flickers in the same frame!)
    vec2 dNeon = (uv - uNeonPosUv) * vec2(1.7143, 1.0);
    float invSqNeon = 1.0 / (1.0 + dot(dNeon, dNeon) * 76.0);
    vec3 neonSpill = mix(vec3(0.95, 0.24, 0.60), vec3(0.14, 0.90, 0.82), smoothstep(0.0, 0.20, uv.y - uNeonPosUv.y));
    col += neonSpill * invSqNeon * 0.055 * uNeonSignLight;

    // Wide panoramic sea-facing window mullions (well clear of neon sign, can & moon)
    float mullionV1 = 1.0 - smoothstep(0.006, 0.015, abs(uv.x - 0.20));
    float mullionV2 = 1.0 - smoothstep(0.006, 0.015, abs(uv.x - 0.82));
    float frameMask = clamp(mullionV1 + mullionV2, 0.0, 1.0);

    col *= (0.14 + 0.86 * uWindowLight);
    col *= 1.0 - frameMask * 0.68;
    return col;
  }

  void main() {
    vec2 uv = vUv;

    // Rain height-map normals -> uv + normal.xy * strength + Fresnel F0 = 0.02
    float hC = texture2D(uRainHeightMap, uv).r;
    float hL = texture2D(uRainHeightMap, vec2(max(0.0, uv.x - uRainTexel.x), uv.y)).r;
    float hR = texture2D(uRainHeightMap, vec2(min(1.0, uv.x + uRainTexel.x), uv.y)).r;
    float hD = texture2D(uRainHeightMap, vec2(uv.x, max(0.0, uv.y - uRainTexel.y))).r;
    float hU = texture2D(uRainHeightMap, vec2(uv.x, min(1.0, uv.y + uRainTexel.y))).r;

    vec3 dropN = normalize(vec3((hL - hR) * 4.4, (hD - hU) * 4.4, 1.0));
    float dropMask = smoothstep(0.24, 0.46, hC);
    float trailMask = smoothstep(0.03, 0.16, hC) * (1.0 - dropMask);

    vec2 refractedUv = clamp(uv + dropN.xy * uRefractStrength * smoothstep(0.02, 0.28, hC), 0.001, 0.999);
    vec3 col = sampleOutsideWindow(refractedUv);

    // Subtle glass raindrop Fresnel: F = F0 + (1 - F0)(1 - cos theta)^5, F0 = 0.02
    float cosTheta = clamp(dropN.z, 0.0, 1.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - cosTheta, 5.0);
    vec3 reflSky = mix(
      vec3(0.20, 0.30, 0.48) * (0.35 + 0.65 * uWindowLight),
      vec3(0.08, 0.34, 0.38) * (0.28 + 0.72 * uCoolLight),
      smoothstep(0.22, 0.78, uv.x)
    );
    reflSky += vec3(0.85, 0.54, 0.20) * exp(-pow((uv.x - 0.16) * 2.5, 2.0)) * uWarmLight * 0.18;
    reflSky += vec3(0.82, 0.26, 0.54) * uNeonSignLight * 0.09;
    float edgeRing = smoothstep(0.26, 0.38, hC) * (1.0 - smoothstep(0.38, 0.56, hC));
    col *= 1.0 - edgeRing * 0.28;
    float glint = pow(max(0.0, dot(dropN, normalize(vec3(0.50, 0.66, 0.56)))), 36.0) * dropMask;
    col = mix(col, reflSky, clamp(fresnel * 0.85 * (dropMask + trailMask * 0.28), 0.0, 0.48));
    col += vec3(0.85, 0.94, 1.0) * glint * (0.32 + 0.68 * uWindowLight);
    col += reflSky * trailMask * 0.018;

    float edge = smoothstep(0.30, 1.0, length((uv - vec2(0.5, 0.52)) * vec2(1.12, 1.0)));
    col *= 1.0 - edge * 0.34;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const ESPRESSO_STREAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    // Physical gravity tapering: steady downward stream accelerates -> narrows cleanly
    float fallT = 1.0 - uv.y;
    float taper = mix(1.0, 0.68, smoothstep(0.0, 1.0, fallT));
    vec3 p = vec3(position.x * taper, position.y, position.z * taper);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const ESPRESSO_STREAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uFlowPhase;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    // Rich dark espresso core streaked with golden hazelnut tiger-crema
    float streak1 = sin(vUv.y * 22.0 + uFlowPhase * 5.2 + vUv.x * 12.56);
    float streak2 = cos(vUv.y * 37.0 + uFlowPhase * 8.4 - vUv.x * 6.28);
    float cremaMix = clamp(0.38 + 0.28 * streak1 + 0.20 * streak2, 0.0, 1.0);

    vec3 darkEspresso = vec3(0.14, 0.045, 0.012);
    vec3 honeyCrema = vec3(0.68, 0.38, 0.14);
    vec3 col = mix(darkEspresso, honeyCrema, cremaMix);

    // Subtle glossy liquid highlight
    float spec = pow(max(0.0, vNormal.z), 14.0) * 0.38;
    float rim = pow(1.0 - abs(vNormal.z), 2.5) * 0.18;
    col += vec3(0.95, 0.72, 0.44) * (spec + rim);

    // Soft top-nozzle exit and bottom crema plunge blend
    float ends = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
    gl_FragColor = vec4(col, uOpacity * (0.86 + 0.14 * ends));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const STEAM_VERTEX_SHADER = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  attribute float aRot;
  attribute float aNeonMix;
  varying float vAlpha;
  varying float vRot;
  varying float vNeonMix;
  void main() {
    vAlpha = aAlpha;
    vRot = aRot;
    vNeonMix = aNeonMix;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (680.0 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform vec3 uWarmSteam;
  uniform vec3 uTealNeonSteam;
  uniform vec3 uRoseNeonSteam;
  uniform float uNeonScale;
  varying float vAlpha;
  varying float vRot;
  varying float vNeonMix;
  void main() {
    vec2 centered = gl_PointCoord - 0.5;
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 rotUv = vec2(centered.x * c - centered.y * s, centered.x * s + centered.y * c) + 0.5;
    vec4 tex = texture2D(uMap, clamp(rotUv, 0.0, 1.0));
    vec3 neonCol = mix(uTealNeonSteam, uRoseNeonSteam, clamp(vNeonMix * 0.75, 0.0, 1.0));
    vec3 steamCol = mix(uWarmSteam, neonCol, clamp(vNeonMix * (0.35 + 0.65 * uNeonScale), 0.0, 0.88));
    gl_FragColor = vec4(steamCol * tex.rgb, tex.a * vAlpha * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const RESTING_BEANS: ReadonlyArray<{
  x: number;
  z: number;
  rotY: number;
  rotX: number;
  rotZ: number;
  scale: number;
  aspect: [number, number, number];
  tint: number;
}> = [
  // Left natural cluster beside the Sparkling Coffee can (clear of label & left lamp footprint)
  { x: -1.16, z: 0.44, rotY: 0.42, rotX: 1.56, rotZ: 0.12, scale: 0.148, aspect: [1.06, 0.96, 1.0], tint: 0x5c2b14 },
  { x: -1.42, z: 0.28, rotY: 2.12, rotX: -1.55, rotZ: -0.18, scale: 0.132, aspect: [0.94, 1.08, 0.95], tint: 0x45200e },
  { x: -1.02, z: 0.72, rotY: 1.15, rotX: 1.59, rotZ: 0.22, scale: 0.126, aspect: [1.02, 0.92, 1.04], tint: 0x6b3519 },
  { x: -1.62, z: 0.56, rotY: -0.72, rotX: 1.54, rotZ: 0.08, scale: 0.138, aspect: [0.96, 1.04, 0.92], tint: 0x3b1a0b },
  { x: -0.90, z: 0.20, rotY: 2.84, rotX: -1.57, rotZ: -0.14, scale: 0.118, aspect: [1.08, 0.95, 0.98], tint: 0x552711 },
  { x: -1.32, z: 0.68, rotY: 1.72, rotX: 1.53, rotZ: -0.12, scale: 0.142, aspect: [0.92, 1.05, 1.02], tint: 0x643016 },
  { x: -1.78, z: 0.36, rotY: 0.52, rotX: -1.58, rotZ: 0.16, scale: 0.128, aspect: [1.05, 0.94, 0.96], tint: 0x492210 },
  { x: -1.54, z: 0.10, rotY: 2.44, rotX: 1.60, rotZ: -0.10, scale: 0.122, aspect: [0.98, 1.06, 0.94], tint: 0x5a2b13 },
  { x: -0.82, z: 0.54, rotY: -1.25, rotX: -1.54, rotZ: 0.18, scale: 0.130, aspect: [1.04, 0.98, 1.02], tint: 0x401d0d },
  { x: -1.22, z: 0.86, rotY: 0.94, rotX: 1.55, rotZ: 0.08, scale: 0.136, aspect: [0.95, 1.02, 0.98], tint: 0x6e371a },
  { x: -1.94, z: 0.64, rotY: 1.40, rotX: 1.52, rotZ: -0.16, scale: 0.124, aspect: [1.07, 0.92, 1.0], tint: 0x4e2511 },
  { x: -0.76, z: -0.08, rotY: 2.15, rotX: -1.54, rotZ: 0.14, scale: 0.116, aspect: [0.93, 1.07, 0.95], tint: 0x5f2e15 },
  { x: -1.48, z: 0.46, rotY: -0.45, rotX: 1.52, rotZ: 0.20, scale: 0.140, aspect: [1.02, 0.96, 1.04], tint: 0x37180a },
  { x: -1.08, z: -0.14, rotY: 1.88, rotX: 1.61, rotZ: -0.15, scale: 0.126, aspect: [0.97, 1.03, 0.97], tint: 0x613016 },
  // Right natural cluster weaving cleanly outside espresso saucer
  { x: 0.90, z: 0.58, rotY: 0.85, rotX: 1.58, rotZ: -0.14, scale: 0.138, aspect: [1.05, 0.95, 1.02], tint: 0x622f15 },
  { x: 1.18, z: 0.78, rotY: 2.45, rotX: -1.55, rotZ: 0.18, scale: 0.126, aspect: [0.94, 1.06, 0.94], tint: 0x46200e },
  { x: 0.84, z: 0.24, rotY: -0.62, rotX: 1.54, rotZ: 0.16, scale: 0.120, aspect: [1.02, 0.94, 1.0], tint: 0x582912 },
  { x: 0.76, z: 0.42, rotY: 1.92, rotX: -1.58, rotZ: -0.12, scale: 0.132, aspect: [0.96, 1.04, 0.98], tint: 0x3d1c0c },
  { x: 1.44, z: 0.84, rotY: 0.35, rotX: 1.60, rotZ: 0.19, scale: 0.134, aspect: [1.06, 0.97, 0.96], tint: 0x6d3619 },
  { x: 2.34, z: 0.46, rotY: -1.10, rotX: 1.52, rotZ: 0.10, scale: 0.136, aspect: [0.93, 1.05, 1.02], tint: 0x5b2c14 },
  { x: 2.16, z: 0.68, rotY: 1.65, rotX: -1.59, rotZ: -0.16, scale: 0.122, aspect: [1.04, 0.93, 0.95], tint: 0x411e0d },
  { x: 2.50, z: 0.26, rotY: 2.55, rotX: 1.54, rotZ: 0.18, scale: 0.142, aspect: [0.98, 1.06, 1.01], tint: 0x663217 },
  { x: 2.28, z: 0.10, rotY: -0.38, rotX: -1.51, rotZ: -0.12, scale: 0.126, aspect: [1.05, 0.95, 0.97], tint: 0x4b2310 },
  { x: 1.96, z: 0.80, rotY: 1.18, rotX: 1.56, rotZ: 0.08, scale: 0.130, aspect: [0.95, 1.03, 0.99], tint: 0x5f2d14 },
  { x: 2.62, z: 0.58, rotY: 2.02, rotX: -1.59, rotZ: 0.16, scale: 0.120, aspect: [1.03, 0.96, 0.95], tint: 0x39190a },
  { x: 0.74, z: 0.76, rotY: -1.48, rotX: 1.53, rotZ: -0.18, scale: 0.128, aspect: [0.97, 1.05, 1.02], tint: 0x522611 },
  { x: 1.68, z: 0.86, rotY: 0.72, rotX: -1.54, rotZ: 0.14, scale: 0.124, aspect: [1.06, 0.94, 0.96], tint: 0x633016 },
  { x: 2.42, z: 0.74, rotY: 2.86, rotX: 1.52, rotZ: -0.20, scale: 0.129, aspect: [0.94, 1.02, 1.01], tint: 0x47210f },
];

const BlurredCafeReflectorShader = {
  uniforms: {
    color: { value: new THREE.Color(0xd2a886) },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    uResolution: { value: new THREE.Vector2(1024, 512) },
    uOpacity: { value: 0.34 },
    uLightScale: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUvRef;
    varying vec2 vPlaneUv;
    varying vec3 vWorldPos;
    void main() {
      vPlaneUv = uv;
      vUvRef = textureMatrix * vec4(position, 1.0);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uOpacity;
    uniform float uLightScale;
    varying vec4 vUvRef;
    varying vec2 vPlaneUv;
    varying vec3 vWorldPos;

    float ign(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }

    void main() {
      vec2 baseUv = vUvRef.xy / max(0.0001, vUvRef.w);
      vec2 centered = vPlaneUv - vec2(0.5, 0.42);
      float radial = length(centered * vec2(1.85, 1.95));
      float frontFade = smoothstep(0.02, 0.16, vPlaneUv.y) * smoothstep(1.0, 0.78, vPlaneUv.y);
      float distFade = (1.0 - smoothstep(0.24, 0.96, radial)) * frontFade;
      if (distFade <= 0.002) discard;

      // Varnished walnut lacquer Fresnel + blur widening away from contact seam
      vec3 V = normalize(cameraPosition - vWorldPos);
      float cosTheta = clamp(V.y, 0.0, 1.0);
      float fresnel = 0.04 + 0.42 * pow(1.0 - cosTheta, 3.0);

      float blurPx = mix(1.8, 9.2, smoothstep(0.04, 0.72, radial));
      vec2 texel = blurPx / max(vec2(1.0), uResolution);
      vec3 sum = texture2D(tDiffuse, baseUv).rgb * 0.24;
      sum += texture2D(tDiffuse, baseUv + vec2(texel.x, 0.0)).rgb * 0.12;
      sum += texture2D(tDiffuse, baseUv - vec2(texel.x, 0.0)).rgb * 0.12;
      sum += texture2D(tDiffuse, baseUv + vec2(0.0, texel.y)).rgb * 0.12;
      sum += texture2D(tDiffuse, baseUv - vec2(0.0, texel.y)).rgb * 0.12;
      sum += texture2D(tDiffuse, baseUv + texel).rgb * 0.07;
      sum += texture2D(tDiffuse, baseUv - texel).rgb * 0.07;
      sum += texture2D(tDiffuse, baseUv + vec2(texel.x, -texel.y)).rgb * 0.07;
      sum += texture2D(tDiffuse, baseUv + vec2(-texel.x, texel.y)).rgb * 0.07;

      float dither = (ign(gl_FragCoord.xy) - 0.5) / 255.0;
      vec3 refCol = max(vec3(0.0), sum * color * (0.28 + 0.72 * uLightScale) + dither);
      float alpha = clamp(distFade * uOpacity * (0.55 + fresnel * 1.45), 0.0, 0.62);
      gl_FragColor = vec4(refCol, alpha);
    }
  `,
};

const LOW_TIER_REFLECTION_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LOW_TIER_REFLECTION_FRAGMENT = /* glsl */ `
  uniform float uLightScale;
  uniform float uWarmLight;
  uniform float uCoolLight;
  uniform float uNeonScale;
  varying vec2 vUv;
  void main() {
    // Soft mirrored distance-fading reflection proxy on varnished wood counter
    float edgeFade = smoothstep(0.02, 0.22, vUv.y) * smoothstep(0.98, 0.48, vUv.y);
    float distFade = exp(-abs(vUv.y - 0.36) * 4.2);

    // Reflected silhouette + warm highlight under center can (u ~ 0.50)
    float canDist = length((vUv - vec2(0.50, 0.38)) * vec2(12.0, 2.2));
    float canRefl = exp(-canDist * canDist * 1.4);
    // Reflected cream porcelain cup silhouette on right third (u ~ 0.61)
    float cupDist = length((vUv - vec2(0.615, 0.40)) * vec2(14.0, 2.8));
    float cupRefl = exp(-cupDist * cupDist * 1.6);
    // Reflected warm amber lamp puddle on left (u ~ 0.35)
    float lampDist = length((vUv - vec2(0.345, 0.44)) * vec2(8.0, 2.4));
    float lampRefl = exp(-lampDist * lampDist * 1.1);
    // Reflected neon glow column on left-third back (u ~ 0.36)
    float neonDist = length((vUv - vec2(0.355, 0.56)) * vec2(6.5, 2.0));
    float neonRefl = exp(-neonDist * neonDist * 1.2);
    // Reflected cool teal rim streak on right (u ~ 0.68)
    float tealDist = length((vUv - vec2(0.68, 0.46)) * vec2(5.5, 2.0));
    float tealRefl = exp(-tealDist * tealDist * 1.2);
    // Reflected silver-blue ocean moonlight path across the varnished wood counter
    float moonDist = length((vUv - vec2(0.67, 0.72)) * vec2(6.5, 1.4));
    float moonRefl = exp(-moonDist * moonDist * 1.3);

    vec3 col = vec3(0.0);
    col += vec3(0.28, 0.16, 0.08) * canRefl * (0.35 + 0.65 * uLightScale);
    col += vec3(0.55, 0.48, 0.40) * cupRefl * (0.25 + 0.75 * uWarmLight);
    col += vec3(0.95, 0.58, 0.18) * lampRefl * 0.45 * uWarmLight;
    col += vec3(0.92, 0.28, 0.58) * neonRefl * 0.32 * uNeonScale;
    col += vec3(0.14, 0.82, 0.74) * tealRefl * 0.30 * uCoolLight;
    col += vec3(0.42, 0.62, 0.90) * moonRefl * 0.22 * uLightScale;

    float alpha = clamp((canRefl * 0.28 + cupRefl * 0.24 + lampRefl * 0.34 + neonRefl * 0.22 + tealRefl * 0.20 + moonRefl * 0.18) * edgeFade * distFade * (0.25 + 0.75 * uLightScale), 0.0, 0.46);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface CafeSceneRigOptions {
  canRoot?: THREE.Object3D;
  pivotRoot?: THREE.Object3D;
  lowTier?: boolean;
}

export class CafeSceneRig {
  readonly root = new THREE.Group();
  private readonly canOverlayGroup = new THREE.Group();
  private readonly windowMesh: THREE.Mesh;
  private readonly windowMat: THREE.ShaderMaterial;
  private readonly reflector: Reflector | null = null;
  private readonly lowTierReflMat: THREE.ShaderMaterial | null = null;
  private readonly counterGroup = new THREE.Group();
  private readonly cupAssembly = new THREE.Group();
  private readonly lampGroup = new THREE.Group();
  private readonly neonGroup = new THREE.Group();
  private readonly neonCupCoreMat: THREE.MeshBasicMaterial;
  private readonly neonCupGlowMat: THREE.MeshBasicMaterial;
  private readonly neonSteamCoreMat: THREE.MeshBasicMaterial;
  private readonly neonSteamGlowMat: THREE.MeshBasicMaterial;

  private readonly espressoStreamMat: THREE.ShaderMaterial;
  private readonly espressoStreamLeft: THREE.Mesh;
  private readonly espressoStreamRight: THREE.Mesh;
  private readonly coffeeTopMesh: THREE.Mesh;
  private readonly portafilterReservoirMesh: THREE.Mesh;
  private readonly cremaRippleMesh: THREE.Mesh;
  private readonly cremaRippleMat: THREE.MeshBasicMaterial;
  private readonly tableLampShadeMat: THREE.MeshStandardMaterial;

  private readonly heroBeanMesh: THREE.InstancedMesh;
  private readonly heroBeanBlurMesh: THREE.InstancedMesh;
  private readonly heroBeanBlurMat: THREE.MeshBasicMaterial;
  private readonly heroBeanTightShadowMesh: THREE.InstancedMesh;
  private readonly heroBeanWideShadowMesh: THREE.InstancedMesh;
  private readonly dropletMesh: THREE.InstancedMesh;
  private readonly dropletMat: THREE.MeshPhysicalMaterial;
  private readonly dropletShadowMesh: THREE.InstancedMesh;
  private readonly dropletShadowMat: THREE.MeshBasicMaterial;
  private readonly dropletStreakMesh: THREE.InstancedMesh;
  private readonly dropletStreakMat: THREE.MeshBasicMaterial;
  private readonly fizzMesh: THREE.InstancedMesh;
  private readonly fizzMat: THREE.MeshBasicMaterial;
  private readonly steamPoints: THREE.Points;
  private readonly steamMat: THREE.ShaderMaterial;
  private readonly steamPosAttr: THREE.BufferAttribute;
  private readonly steamAlphaAttr: THREE.BufferAttribute;
  private readonly steamSizeAttr: THREE.BufferAttribute;
  private readonly steamRotAttr: THREE.BufferAttribute;
  private readonly steamNeonMixAttr: THREE.BufferAttribute;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly warmLampDir: THREE.DirectionalLight;
  private readonly warmLampPoint: THREE.PointLight;
  private readonly coolNeonRim: THREE.DirectionalLight;
  private readonly coolNeonRightPoint: THREE.PointLight;
  private readonly roseNeonBack: THREE.DirectionalLight;
  private readonly neonSignLight: THREE.PointLight;
  private readonly counterApronLight: THREE.PointLight;
  private readonly counterApronCoolFill: THREE.PointLight;
  private readonly woodTopMat: THREE.MeshPhysicalMaterial;

  private readonly windowRainSim: GlassRainSimulation;
  private readonly rainHeightMap: RainHeightMap;
  private readonly rainHeightTex: THREE.DataTexture;
  private readonly lowTier: boolean;

  private readonly woodMaps: CounterWoodMaps;
  private readonly beanMaps: PhotorealCoffeeBeanMaps;
  private readonly cremaTex: THREE.CanvasTexture;
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly steamTex: THREE.CanvasTexture;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  private readonly _dummy = new THREE.Object3D();
  private readonly _color = new THREE.Color();
  private readonly _upVec = new THREE.Vector3(0, 1, 0);
  private readonly _velVec = new THREE.Vector3();
  private readonly _quat = new THREE.Quaternion();
  private timeSec = 0;

  constructor(options: CafeSceneRigOptions = {}) {
    this.root.name = 'MidnightCafeRig';
    this.canOverlayGroup.name = 'MidnightCafePivotRig';
    const lowTier = Boolean(options.lowTier);
    this.lowTier = lowTier;

    this.woodMaps = createDarkWoodCounterMaps();
    this.beanMaps = createPhotorealCoffeeBeanMaps();
    this.cremaTex = createEspressoCremaTexture();
    this.shadowTex = createContactShadowTexture();
    this.steamTex = createSoftSteamTexture();

    // Pooled window rain height map (128x72 single-channel buffer for shader refraction + F0=0.02 Fresnel)
    this.rainHeightMap = new RainHeightMap(128, 72);
    this.windowRainSim = new GlassRainSimulation(
      lowTier ? 34 : 68,
      lowTier ? 56 : 112,
      7319
    );
    for (let i = 0; i < 18; i++) {
      const fx = ((i * 37 + 13) % 92) / 100 + 0.04;
      const fy = ((i * 53 + 7) % 76) / 100 + 0.08;
      const r = i % 3 === 0 ? 0.0034 : 0.0018 + (i % 4) * 0.00028;
      this.windowRainSim.spawnDrop(fx, fy, r);
    }
    this.windowRainSim.step(0.35, 0);
    this.rainHeightMap.stampFromSim(this.windowRainSim, CAFE_PHYSICS.paneHeightM);

    this.rainHeightTex = new THREE.DataTexture(
      this.rainHeightMap.bytes,
      this.rainHeightMap.width,
      this.rainHeightMap.height,
      THREE.RedFormat,
      THREE.UnsignedByteType
    );
    this.rainHeightTex.minFilter = THREE.LinearFilter;
    this.rainHeightTex.magFilter = THREE.LinearFilter;
    this.rainHeightTex.wrapS = THREE.ClampToEdgeWrapping;
    this.rainHeightTex.wrapT = THREE.ClampToEdgeWrapping;
    this.rainHeightTex.flipY = true;
    this.rainHeightTex.generateMipmaps = false;
    this.rainHeightTex.needsUpdate = true;

    // 1. Night café lighting: warm amber lamp from LEFT, cool teal & rose neon from RIGHT + 1/d^2 neon sign + front apron wood glaze lights
    this.hemiLight = new THREE.HemisphereLight('#FFE6C4', '#161110', 0.48);
    this.warmLampDir = new THREE.DirectionalLight(CAFE_PALETTE.amberWarm, 2.95);
    this.warmLampDir.position.set(-4.2, 2.5, 3.2);
    this.warmLampPoint = new THREE.PointLight('#FFAE5C', 4.8, 14, 2.0);
    this.warmLampPoint.position.set(-2.22, CAN_BOTTOM_Y_SCENE + 0.72, -0.58);
    this.coolNeonRim = new THREE.DirectionalLight(CAFE_PALETTE.tealNeon, 2.85);
    this.coolNeonRim.position.set(4.6, 1.5, -1.2);
    this.coolNeonRightPoint = new THREE.PointLight(CAFE_PALETTE.tealNeon, 4.4, 14, 2.0);
    this.coolNeonRightPoint.position.set(2.45, -0.35, -1.65);
    this.roseNeonBack = new THREE.DirectionalLight(CAFE_PALETTE.roseNeon, 1.75);
    this.roseNeonBack.position.set(3.6, 2.3, -2.4);
    this.neonSignLight = new THREE.PointLight(CAFE_PALETTE.roseNeon, 3.8, 16, 2.0);
    this.neonSignLight.position.set(-2.05, 0.92, -2.75);
    this.counterApronLight = new THREE.PointLight('#D48446', 4.2, 13, 2.0);
    this.counterApronLight.position.set(-2.4, CAN_BOTTOM_Y_SCENE - 0.85, 3.9);
    this.counterApronCoolFill = new THREE.PointLight('#22D3C5', 2.0, 12, 2.0);
    this.counterApronCoolFill.position.set(2.9, CAN_BOTTOM_Y_SCENE - 0.95, 3.5);
    this.root.add(
      this.hemiLight,
      this.warmLampDir,
      this.warmLampPoint,
      this.coolNeonRim,
      this.coolNeonRightPoint,
      this.roseNeonBack,
      this.neonSignLight,
      this.counterApronLight,
      this.counterApronCoolFill
    );

    // 2. Night café window backdrop with height-map rain refraction + 1/d^2 neon spill + bokeh
    const windowGeo = new THREE.PlaneGeometry(18, 10.5);
    this.geometries.push(windowGeo);
    this.windowMat = new THREE.ShaderMaterial({
      vertexShader: WINDOW_VERTEX_SHADER,
      fragmentShader: WINDOW_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uWindowLight: { value: 1 },
        uWarmLight: { value: 1 },
        uCoolLight: { value: 1 },
        uNeonSignLight: { value: 1 },
        uNeonPosUv: { value: new THREE.Vector2(0.31, 0.58) },
        uMoonPosUv: { value: new THREE.Vector2(0.71, 0.68) },
        uRainHeightMap: { value: this.rainHeightTex },
        uRainTexel: {
          value: new THREE.Vector2(
            1 / this.rainHeightMap.width,
            1 / this.rainHeightMap.height
          ),
        },
        uRefractStrength: { value: 0.045 },
      },
      depthWrite: false,
    });
    this.materials.push(this.windowMat);
    this.windowMesh = new THREE.Mesh(windowGeo, this.windowMat);
    this.windowMesh.position.set(0, 0.55, -5.8);
    this.root.add(this.windowMesh);

    // 3. Thick varnished dark walnut counter with beveled front edge, deep front apron face,
    //    blurred distance-fading mirror reflector & dual contact+wide shadows
    this.counterGroup.position.set(0, CAN_BOTTOM_Y_SCENE, 0);

    const slabGeo = new THREE.BoxGeometry(14.8, 0.14, 3.2);
    this.geometries.push(slabGeo);
    this.woodTopMat = new THREE.MeshPhysicalMaterial({
      color: '#D49A74',
      map: this.woodMaps.map,
      bumpMap: this.woodMaps.bumpMap,
      bumpScale: 0.028,
      roughnessMap: this.woodMaps.roughnessMap,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.88,
      clearcoatRoughness: 0.16,
    });
    this.materials.push(this.woodTopMat);
    const slabMesh = new THREE.Mesh(slabGeo, this.woodTopMat);
    slabMesh.position.set(0, -0.070, -0.32);
    this.counterGroup.add(slabMesh);

    if (!lowTier) {
      const reflGeo = new THREE.PlaneGeometry(14.4, 3.0);
      this.geometries.push(reflGeo);
      const reflector = new Reflector(reflGeo, {
        clipBias: 0.004,
        textureWidth: 512,
        textureHeight: 256,
        color: 0xd2a886,
        shader: BlurredCafeReflectorShader,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(0, 0.0014, -0.24);
      const rMat = reflector.material as THREE.ShaderMaterial;
      rMat.transparent = true;
      rMat.depthWrite = false;
      rMat.polygonOffset = true;
      rMat.polygonOffsetFactor = -2;
      rMat.polygonOffsetUnits = -2;
      this.reflector = reflector;
      this.counterGroup.add(reflector);
    } else {
      const lowReflGeo = new THREE.PlaneGeometry(14.4, 3.0);
      this.geometries.push(lowReflGeo);
      this.lowTierReflMat = new THREE.ShaderMaterial({
        vertexShader: LOW_TIER_REFLECTION_VERTEX,
        fragmentShader: LOW_TIER_REFLECTION_FRAGMENT,
        uniforms: {
          uLightScale: { value: 1.0 },
          uWarmLight: { value: 1.0 },
          uCoolLight: { value: 1.0 },
          uNeonScale: { value: 1.0 },
        },
        transparent: true,
        depthWrite: false,
      });
      this.materials.push(this.lowTierReflMat);
      const lowReflMesh = new THREE.Mesh(lowReflGeo, this.lowTierReflMat);
      lowReflMesh.rotation.x = -Math.PI / 2;
      lowReflMesh.position.set(0, 0.0014, -0.24);
      this.counterGroup.add(lowReflMesh);
    }

    // Beveled bullnose front edge catching rim highlights + cove fillet + deep vertical front counter face
    const bullnoseShape = new THREE.Shape();
    bullnoseShape.moveTo(0, 0);
    bullnoseShape.lineTo(0.06, 0);
    bullnoseShape.quadraticCurveTo(0.115, -0.008, 0.118, -0.07);
    bullnoseShape.quadraticCurveTo(0.115, -0.132, 0.06, -0.14);
    bullnoseShape.lineTo(0, -0.14);
    bullnoseShape.closePath();
    const bullnoseGeo = new THREE.ExtrudeGeometry(bullnoseShape, {
      depth: 14.8,
      bevelEnabled: false,
      curveSegments: 8,
    });
    bullnoseGeo.rotateY(Math.PI / 2);
    bullnoseGeo.translate(-7.4, 0, 1.27);
    this.geometries.push(bullnoseGeo);
    const bullnoseMat = new THREE.MeshPhysicalMaterial({
      color: '#A57252',
      map: this.woodMaps.map,
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.90,
      clearcoatRoughness: 0.14,
    });
    this.materials.push(bullnoseMat);
    const bullnoseMesh = new THREE.Mesh(bullnoseGeo, bullnoseMat);
    this.counterGroup.add(bullnoseMesh);

    const lipGeo = new THREE.BoxGeometry(14.82, 0.022, 0.045);
    this.geometries.push(lipGeo);
    const lipMat = new THREE.MeshStandardMaterial({
      color: '#4E3424',
      roughness: 0.26,
      metalness: 0.38,
    });
    this.materials.push(lipMat);
    const lipMesh = new THREE.Mesh(lipGeo, lipMat);
    lipMesh.position.set(0, -0.146, 1.27);
    this.counterGroup.add(lipMesh);

    // Deep vertical walnut front counter face filling empty black lower viewport area with paneled molding
    const apronFaceGeo = new THREE.BoxGeometry(14.8, 4.4, 0.24);
    const apronCoveShadowGeo = new THREE.PlaneGeometry(14.8, 0.22);
    const apronMoldingGeo = new THREE.BoxGeometry(14.8, 0.06, 0.04);
    this.geometries.push(apronFaceGeo, apronCoveShadowGeo, apronMoldingGeo);
    const apronMat = new THREE.MeshPhysicalMaterial({
      color: '#915C3D',
      map: this.woodMaps.map,
      bumpMap: this.woodMaps.bumpMap,
      bumpScale: 0.032,
      roughnessMap: this.woodMaps.roughnessMap,
      roughness: 0.50,
      metalness: 0.03,
      clearcoat: 0.28,
      clearcoatRoughness: 0.35,
    });
    const apronMoldingMat = new THREE.MeshStandardMaterial({
      color: '#5C3824',
      roughness: 0.38,
      metalness: 0.14,
    });
    const apronShadowMat = new THREE.MeshBasicMaterial({
      color: '#070403',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.materials.push(apronMat, apronMoldingMat, apronShadowMat);
    const apronFaceMesh = new THREE.Mesh(apronFaceGeo, apronMat);
    apronFaceMesh.position.set(0, -2.35, 1.14);
    const apronCoveShadow = new THREE.Mesh(apronCoveShadowGeo, apronShadowMat);
    apronCoveShadow.position.set(0, -0.25, 1.265);
    const apronMoldingUpper = new THREE.Mesh(apronMoldingGeo, apronMoldingMat);
    apronMoldingUpper.position.set(0, -0.44, 1.268);
    const apronMoldingLower = new THREE.Mesh(apronMoldingGeo, apronMoldingMat);
    apronMoldingLower.position.set(0, -1.68, 1.268);
    this.counterGroup.add(apronFaceMesh, apronCoveShadow, apronMoldingUpper, apronMoldingLower);

    // Dual contact + wide directional shadow materials (left warm key -> shadows extend slightly right-back)
    const canShadowGeo = new THREE.PlaneGeometry(2.05, 1.55);
    const canTightShadowGeo = new THREE.PlaneGeometry(1.18, 1.02);
    this.geometries.push(canShadowGeo, canTightShadowGeo);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const tightShadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    });
    this.materials.push(shadowMat, tightShadowMat);
    const canShadow = new THREE.Mesh(canShadowGeo, shadowMat);
    canShadow.rotation.x = -Math.PI / 2;
    canShadow.position.set(0.22, 0.0022, -0.05);
    const canTightShadow = new THREE.Mesh(canTightShadowGeo, tightShadowMat);
    canTightShadow.rotation.x = -Math.PI / 2;
    canTightShadow.position.set(0, 0.0032, 0.0);
    this.counterGroup.add(canShadow, canTightShadow);

    // 4. Small ceramic espresso cup + saucer + rich crema swirl + Twin Espresso Pour (Video 2!)
    const cupAssembly = this.cupAssembly;
    cupAssembly.position.set(1.66, 0, 0.22);

    const cupShadowGeo = new THREE.PlaneGeometry(1.36, 1.12);
    const cupTightShadowGeo = new THREE.PlaneGeometry(0.68, 0.58);
    this.geometries.push(cupShadowGeo, cupTightShadowGeo);
    const cupShadow = new THREE.Mesh(cupShadowGeo, shadowMat);
    cupShadow.rotation.x = -Math.PI / 2;
    cupShadow.position.set(0.16, 0.0022, -0.04);
    const cupTightShadow = new THREE.Mesh(cupTightShadowGeo, tightShadowMat);
    cupTightShadow.rotation.x = -Math.PI / 2;
    cupTightShadow.position.set(0, 0.0032, 0);
    cupAssembly.add(cupShadow, cupTightShadow);

    // Glazed ceramic cup + saucer: richer porcelain glaze and specular highlight response
    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: '#F3ECE2',
      roughness: 0.12,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.35,
    });
    this.materials.push(ceramicMat);

    const goldRimMat = new THREE.MeshStandardMaterial({
      color: '#D9A85B',
      roughness: 0.25,
      metalness: 0.88,
    });
    this.materials.push(goldRimMat);

    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#D4DBE6',
      roughness: 0.18,
      metalness: 0.92,
    });
    this.materials.push(chromeMat);

    const saucerProfile = [
      new THREE.Vector2(0.0, 0.006),
      new THREE.Vector2(0.28, 0.006),
      new THREE.Vector2(0.45, 0.048),
      new THREE.Vector2(0.50, 0.064),
      new THREE.Vector2(0.49, 0.072),
      new THREE.Vector2(0.26, 0.026),
      new THREE.Vector2(0.0, 0.022),
    ];
    const saucerGeo = new THREE.LatheGeometry(saucerProfile, 28);
    this.geometries.push(saucerGeo);
    cupAssembly.add(new THREE.Mesh(saucerGeo, ceramicMat));

    const cupProfile = [
      new THREE.Vector2(0.0, 0.026),
      new THREE.Vector2(0.18, 0.026),
      new THREE.Vector2(0.24, 0.14),
      new THREE.Vector2(0.29, 0.42),
      new THREE.Vector2(0.305, 0.50),
      new THREE.Vector2(0.28, 0.50),
      new THREE.Vector2(0.265, 0.42),
      new THREE.Vector2(0.19, 0.08),
      new THREE.Vector2(0.0, 0.07),
    ];
    const cupGeo = new THREE.LatheGeometry(cupProfile, 28);
    this.geometries.push(cupGeo);
    cupAssembly.add(new THREE.Mesh(cupGeo, ceramicMat));

    const rimGeo = new THREE.TorusGeometry(0.293, 0.011, 8, 32);
    this.geometries.push(rimGeo);
    const rimMesh = new THREE.Mesh(rimGeo, goldRimMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 0.50;
    cupAssembly.add(rimMesh);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.27, 0.41, 0),
      new THREE.Vector3(0.43, 0.39, 0),
      new THREE.Vector3(0.45, 0.25, 0),
      new THREE.Vector3(0.36, 0.16, 0),
      new THREE.Vector3(0.22, 0.16, 0),
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 18, 0.028, 10, false);
    this.geometries.push(handleGeo);
    cupAssembly.add(new THREE.Mesh(handleGeo, ceramicMat));

    const coffeeTopGeo = new THREE.CircleGeometry(0.272, 28);
    this.geometries.push(coffeeTopGeo);
    const coffeeTopMat = new THREE.MeshPhysicalMaterial({
      map: this.cremaTex,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    });
    this.materials.push(coffeeTopMat);
    this.coffeeTopMesh = new THREE.Mesh(coffeeTopGeo, coffeeTopMat);
    this.coffeeTopMesh.rotation.x = -Math.PI / 2;
    this.coffeeTopMesh.position.y = 0.26;
    cupAssembly.add(this.coffeeTopMesh);

    // Expanding golden crema ripple ring where twin espresso streams enter the cup
    const cremaRippleGeo = new THREE.RingGeometry(0.06, 0.13, 28);
    this.geometries.push(cremaRippleGeo);
    this.cremaRippleMat = new THREE.MeshBasicMaterial({
      color: CAFE_PALETTE.cremaGold,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.materials.push(this.cremaRippleMat);
    this.cremaRippleMesh = new THREE.Mesh(cremaRippleGeo, this.cremaRippleMat);
    this.cremaRippleMesh.rotation.x = -Math.PI / 2;
    this.cremaRippleMesh.position.y = 0.445;
    cupAssembly.add(this.cremaRippleMesh);

    // Sleek overhead espresso grouphead collar + double spout + walnut portafilter handle (Video 2!)
    const spoutGroup = new THREE.Group();
    spoutGroup.position.set(0, 1.38, 0);
    const groupCapGeo = new THREE.CylinderGeometry(0.145, 0.125, 0.16, 20);
    const flangeGeo = new THREE.CylinderGeometry(0.168, 0.152, 0.05, 20);
    const blockGeo = new THREE.CylinderGeometry(0.11, 0.095, 0.14, 18);
    const armGeo = new THREE.CylinderGeometry(0.026, 0.022, 0.24, 12);
    const tipGeo = new THREE.CylinderGeometry(0.020, 0.015, 0.11, 10);
    const pfHandleGeo = new THREE.CylinderGeometry(0.032, 0.022, 0.44, 12);
    this.geometries.push(groupCapGeo, flangeGeo, blockGeo, armGeo, tipGeo, pfHandleGeo);

    const walnutMat = new THREE.MeshStandardMaterial({
      color: '#4E2C1B',
      roughness: 0.38,
      metalness: 0.08,
    });
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: '#6B7280',
      roughness: 0.24,
      metalness: 0.86,
    });
    this.materials.push(walnutMat, gunmetalMat);

    const groupCapMesh = new THREE.Mesh(groupCapGeo, gunmetalMat);
    groupCapMesh.position.y = 0.15;
    const flangeMesh = new THREE.Mesh(flangeGeo, chromeMat);
    flangeMesh.position.y = 0.06;
    const blockMesh = new THREE.Mesh(blockGeo, chromeMat);
    spoutGroup.add(groupCapMesh, flangeMesh, blockMesh);

    const pfHandle = new THREE.Mesh(pfHandleGeo, walnutMat);
    pfHandle.rotation.z = -Math.PI * 0.44;
    pfHandle.rotation.y = -0.35;
    pfHandle.position.set(0.26, 0.05, -0.06);
    spoutGroup.add(pfHandle);

    const crossBar = new THREE.Mesh(armGeo, chromeMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.y = -0.05;
    spoutGroup.add(crossBar);
    const tipL = new THREE.Mesh(tipGeo, chromeMat);
    tipL.position.set(-0.088, -0.095, 0);
    const tipR = new THREE.Mesh(tipGeo, chromeMat);
    tipR.position.set(0.088, -0.095, 0);
    spoutGroup.add(tipL, tipR);

    // Visible front brew sight-glass strip inside grouphead draining smoothly as cup fills
    const resGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.13, 10);
    const resMat = new THREE.MeshPhysicalMaterial({
      color: '#B66E2E',
      emissive: '#59280B',
      emissiveIntensity: 0.35,
      roughness: 0.18,
      clearcoat: 0.9,
    });
    this.geometries.push(resGeo);
    this.materials.push(resMat);
    this.portafilterReservoirMesh = new THREE.Mesh(resGeo, resMat);
    this.portafilterReservoirMesh.position.set(0, 0.08, 0.115);
    spoutGroup.add(this.portafilterReservoirMesh);

    // Grounded cantilevered espresso stand anchored to right-rear (x=0.28, z=-0.34) so pouring streams stay clear against bokeh
    const standBaseGeo = new THREE.BoxGeometry(0.32, 0.045, 0.28);
    const standColGeo = new THREE.CylinderGeometry(0.055, 0.068, 1.56, 14);
    const standNeckGeo = new THREE.BoxGeometry(0.36, 0.11, 0.14);
    const standBridgeGeo = new THREE.BoxGeometry(0.16, 0.11, 0.36);
    const standBrassTrimGeo = new THREE.BoxGeometry(0.33, 0.012, 0.29);
    const standShadowGeo = new THREE.PlaneGeometry(0.62, 0.56);
    const standTightGeo = new THREE.PlaneGeometry(0.42, 0.36);
    this.geometries.push(
      standBaseGeo,
      standColGeo,
      standNeckGeo,
      standBridgeGeo,
      standBrassTrimGeo,
      standShadowGeo,
      standTightGeo
    );

    const standBase = new THREE.Mesh(standBaseGeo, gunmetalMat);
    standBase.position.set(0.28, 0.0225, -0.34);
    const standBrassTrim = new THREE.Mesh(standBrassTrimGeo, chromeMat);
    standBrassTrim.position.set(0.28, 0.048, -0.34);
    const standCol = new THREE.Mesh(standColGeo, gunmetalMat);
    standCol.position.set(0.28, 0.80, -0.34);
    const standNeck = new THREE.Mesh(standNeckGeo, gunmetalMat);
    standNeck.position.set(0.14, 1.55, -0.34);
    const standBridge = new THREE.Mesh(standBridgeGeo, gunmetalMat);
    standBridge.position.set(0, 1.55, -0.18);
    const standShadow = new THREE.Mesh(standShadowGeo, shadowMat);
    standShadow.rotation.x = -Math.PI / 2;
    standShadow.position.set(0.36, 0.002, -0.30);
    const standTightShadow = new THREE.Mesh(standTightGeo, tightShadowMat);
    standTightShadow.rotation.x = -Math.PI / 2;
    standTightShadow.position.set(0.28, 0.003, -0.34);
    cupAssembly.add(
      standBase,
      standBrassTrim,
      standCol,
      standNeck,
      standBridge,
      standShadow,
      standTightShadow,
      spoutGroup
    );

    const streamHeight = 1.0; // dynamically scaled each frame between spout (y=1.265) and rising crema surface
    const streamGeo = new THREE.CylinderGeometry(0.015, 0.012, streamHeight, 12, 14, true);
    this.geometries.push(streamGeo);
    this.espressoStreamMat = new THREE.ShaderMaterial({
      vertexShader: ESPRESSO_STREAM_VERTEX_SHADER,
      fragmentShader: ESPRESSO_STREAM_FRAGMENT_SHADER,
      uniforms: {
        uFlowPhase: { value: 0 },
        uOpacity: { value: 1 },
      },
      transparent: true,
    });
    this.materials.push(this.espressoStreamMat);
    this.espressoStreamLeft = new THREE.Mesh(streamGeo, this.espressoStreamMat);
    this.espressoStreamLeft.position.set(-0.088, 0.845, 0);
    this.espressoStreamRight = new THREE.Mesh(streamGeo, this.espressoStreamMat);
    this.espressoStreamRight.position.set(0.088, 0.845, 0);
    cupAssembly.add(this.espressoStreamLeft, this.espressoStreamRight);

    // Buoyant curling & neon-tinted steam puffs rising from the espresso cup
    const steamCount = CAFE_PHYSICS.cupSteamCount;
    const steamGeo = new THREE.BufferGeometry();
    this.steamPosAttr = new THREE.BufferAttribute(new Float32Array(steamCount * 3), 3);
    this.steamAlphaAttr = new THREE.BufferAttribute(new Float32Array(steamCount), 1);
    this.steamSizeAttr = new THREE.BufferAttribute(new Float32Array(steamCount), 1);
    this.steamRotAttr = new THREE.BufferAttribute(new Float32Array(steamCount), 1);
    this.steamNeonMixAttr = new THREE.BufferAttribute(new Float32Array(steamCount), 1);
    steamGeo.setAttribute('position', this.steamPosAttr);
    steamGeo.setAttribute('aAlpha', this.steamAlphaAttr);
    steamGeo.setAttribute('aSize', this.steamSizeAttr);
    steamGeo.setAttribute('aRot', this.steamRotAttr);
    steamGeo.setAttribute('aNeonMix', this.steamNeonMixAttr);
    this.geometries.push(steamGeo);
    this.steamMat = new THREE.ShaderMaterial({
      vertexShader: STEAM_VERTEX_SHADER,
      fragmentShader: STEAM_FRAGMENT_SHADER,
      uniforms: {
        uMap: { value: this.steamTex },
        uOpacity: { value: 0.38 },
        uWarmSteam: { value: new THREE.Color('#FFD9B0') },
        uTealNeonSteam: { value: new THREE.Color('#5EF2E4') },
        uRoseNeonSteam: { value: new THREE.Color('#FF8BC4') },
        uNeonScale: { value: 1.0 },
      },
      transparent: true,
      depthWrite: false,
    });
    this.materials.push(this.steamMat);
    this.steamPoints = new THREE.Points(steamGeo, this.steamMat);
    this.steamPoints.position.y = 0.45;
    this.steamPoints.frustumCulled = false;
    cupAssembly.add(this.steamPoints);

    this.counterGroup.add(cupAssembly);

    // Warm glowing café table lamp placed cleanly on the LEFT (clear of front resting beans & back wall sign)
    const lampGroup = this.lampGroup;
    lampGroup.position.set(-2.22, 0, -0.74);
    const lampBaseGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.48, 18);
    const lampShadeGeo = new THREE.CylinderGeometry(0.24, 0.36, 0.38, 24, 1, false);
    this.geometries.push(lampBaseGeo, lampShadeGeo);
    const lampStemMat = new THREE.MeshStandardMaterial({
      color: '#4E3728',
      roughness: 0.32,
      metalness: 0.55,
    });
    this.tableLampShadeMat = new THREE.MeshStandardMaterial({
      color: '#F5E4C8',
      emissive: '#FFB35C',
      emissiveIntensity: 0.92,
      roughness: 0.72,
    });
    this.materials.push(lampStemMat, this.tableLampShadeMat);
    const lampBase = new THREE.Mesh(lampBaseGeo, lampStemMat);
    lampBase.position.y = 0.24;
    const lampShade = new THREE.Mesh(lampShadeGeo, this.tableLampShadeMat);
    lampShade.position.y = 0.66;
    const lampShadowGeo = new THREE.PlaneGeometry(0.95, 0.82);
    const lampTightShadowGeo = new THREE.PlaneGeometry(0.52, 0.48);
    this.geometries.push(lampShadowGeo, lampTightShadowGeo);
    const lampSoftShadow = new THREE.Mesh(lampShadowGeo, shadowMat);
    lampSoftShadow.rotation.x = -Math.PI / 2;
    lampSoftShadow.position.set(0.08, 0.002, -0.04);
    const lampTightShadow = new THREE.Mesh(lampTightShadowGeo, tightShadowMat);
    lampTightShadow.rotation.x = -Math.PI / 2;
    lampTightShadow.position.set(0, 0.003, 0);
    lampGroup.add(lampSoftShadow, lampTightShadow, lampBase, lampShade);
    this.counterGroup.add(lampGroup);

    // 5. Rich dark-brown oily coffee bean clusters framing the can & saucer with varied sizes/angles + dual shadows
    const beanGeo = createPhotorealCoffeeBeanGeometry();
    this.geometries.push(beanGeo);
    const beanMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.beanMaps.map,
      bumpMap: this.beanMaps.bumpMap,
      bumpScale: 0.040,
      roughnessMap: this.beanMaps.roughnessMap,
      roughness: 0.34,
      metalness: 0.02,
      clearcoat: 0.80,
      clearcoatRoughness: 0.18,
    });
    this.materials.push(beanMat);
    const beanMesh = new THREE.InstancedMesh(beanGeo, beanMat, RESTING_BEANS.length);
    const beanTightShadowGeo = new THREE.PlaneGeometry(0.24, 0.18);
    const beanWideShadowGeo = new THREE.PlaneGeometry(0.40, 0.29);
    this.geometries.push(beanTightShadowGeo, beanWideShadowGeo);
    const beanTightShadowMesh = new THREE.InstancedMesh(
      beanTightShadowGeo,
      tightShadowMat,
      RESTING_BEANS.length
    );
    const beanWideShadowMesh = new THREE.InstancedMesh(
      beanWideShadowGeo,
      shadowMat,
      RESTING_BEANS.length
    );

    RESTING_BEANS.forEach((b, i) => {
      // Exact flush vertical center based on belly half-thickness (z ~ 0.45 * scale * aspectZ)
      const flushY = b.scale * b.aspect[2] * 0.44;
      this._dummy.position.set(b.x, flushY, b.z);
      this._dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
      this._dummy.scale.set(
        b.scale * b.aspect[0],
        b.scale * b.aspect[1],
        b.scale * b.aspect[2]
      );
      this._dummy.updateMatrix();
      beanMesh.setMatrixAt(i, this._dummy.matrix);
      this._color.setHex(b.tint);
      beanMesh.setColorAt(i, this._color);

      this._dummy.position.set(b.x, 0.0028, b.z);
      this._dummy.rotation.set(-Math.PI / 2, b.rotY, 0);
      this._dummy.scale.set(b.aspect[0], b.aspect[1], 1.0);
      this._dummy.updateMatrix();
      beanTightShadowMesh.setMatrixAt(i, this._dummy.matrix);

      this._dummy.position.set(b.x + 0.045, 0.0020, b.z - 0.015);
      this._dummy.rotation.set(-Math.PI / 2, b.rotY, 0);
      this._dummy.scale.set(b.aspect[0] * 1.15, b.aspect[1] * 1.15, 1.0);
      this._dummy.updateMatrix();
      beanWideShadowMesh.setMatrixAt(i, this._dummy.matrix);
    });
    beanMesh.instanceMatrix.needsUpdate = true;
    if (beanMesh.instanceColor) beanMesh.instanceColor.needsUpdate = true;
    beanTightShadowMesh.instanceMatrix.needsUpdate = true;
    beanWideShadowMesh.instanceMatrix.needsUpdate = true;
    this.counterGroup.add(beanWideShadowMesh, beanTightShadowMesh, beanMesh);

    this.heroBeanMesh = new THREE.InstancedMesh(
      beanGeo,
      beanMat,
      CAFE_PHYSICS.heroDroppingBeanCount
    );
    this.heroBeanMesh.count = 0;
    this.heroBeanMesh.frustumCulled = false;
    for (let i = 0; i < CAFE_PHYSICS.heroDroppingBeanCount; i++) {
      this._color.setHex([0x5c2b14, 0x45200e, 0x6b3519, 0x3b1a0b][i % 4]);
      this.heroBeanMesh.setColorAt(i, this._color);
    }
    if (this.heroBeanMesh.instanceColor) this.heroBeanMesh.instanceColor.needsUpdate = true;

    this.heroBeanBlurMat = new THREE.MeshBasicMaterial({
      color: '#2A1208',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.materials.push(this.heroBeanBlurMat);
    this.heroBeanBlurMesh = new THREE.InstancedMesh(
      beanGeo,
      this.heroBeanBlurMat,
      CAFE_PHYSICS.heroDroppingBeanCount
    );
    this.heroBeanBlurMesh.count = 0;
    this.heroBeanBlurMesh.frustumCulled = false;

    this.heroBeanTightShadowMesh = new THREE.InstancedMesh(
      beanTightShadowGeo,
      tightShadowMat,
      CAFE_PHYSICS.heroDroppingBeanCount
    );
    this.heroBeanWideShadowMesh = new THREE.InstancedMesh(
      beanWideShadowGeo,
      shadowMat,
      CAFE_PHYSICS.heroDroppingBeanCount
    );
    this.heroBeanTightShadowMesh.count = 0;
    this.heroBeanWideShadowMesh.count = 0;
    this.heroBeanTightShadowMesh.frustumCulled = false;
    this.heroBeanWideShadowMesh.frustumCulled = false;
    this.counterGroup.add(
      this.heroBeanWideShadowMesh,
      this.heroBeanTightShadowMesh,
      this.heroBeanBlurMesh,
      this.heroBeanMesh
    );

    // 6. Neon line-art coffee cup in the left third: white-hot core, coloured halo, spherical end-caps & visible mounts
    this.neonCupCoreMat = new THREE.MeshBasicMaterial({
      color: '#FFF9FC',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.neonCupGlowMat = new THREE.MeshBasicMaterial({
      color: '#FF4B9D',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.neonSteamCoreMat = new THREE.MeshBasicMaterial({
      color: '#F2FFFF',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.neonSteamGlowMat = new THREE.MeshBasicMaterial({
      color: '#22F0DC',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mountMetalMat = new THREE.MeshStandardMaterial({
      color: '#525866',
      roughness: 0.28,
      metalness: 0.85,
    });
    this.materials.push(
      this.neonCupCoreMat,
      this.neonCupGlowMat,
      this.neonSteamCoreMat,
      this.neonSteamGlowMat,
      mountMetalMat
    );

    const endCapCoreGeo = new THREE.SphereGeometry(0.024, 10, 8);
    const endCapGlowGeo = new THREE.SphereGeometry(0.072, 10, 8);
    const mountStandoffGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.16, 8);
    const mountCollarGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.026, 10);
    const mountTopBarGeo = new THREE.BoxGeometry(1.16, 0.022, 0.022);
    const mountHangRodGeo = new THREE.CylinderGeometry(0.009, 0.009, 2.2, 8);
    this.geometries.push(
      endCapCoreGeo,
      endCapGlowGeo,
      mountStandoffGeo,
      mountCollarGeo,
      mountTopBarGeo,
      mountHangRodGeo
    );

    // Slim hanging sign crossbar + dual vertical window suspension rods anchoring the tubes from above
    const hangBar = new THREE.Mesh(mountTopBarGeo, mountMetalMat);
    hangBar.position.set(0.02, 0.34, -0.14);
    const hangRodL = new THREE.Mesh(mountHangRodGeo, mountMetalMat);
    hangRodL.position.set(-0.44, 1.44, -0.14);
    const hangRodR = new THREE.Mesh(mountHangRodGeo, mountMetalMat);
    hangRodR.position.set(0.48, 1.44, -0.14);
    this.neonGroup.add(hangBar, hangRodL, hangRodR);

    const addMount = (x: number, y: number) => {
      const standoff = new THREE.Mesh(mountStandoffGeo, mountMetalMat);
      standoff.rotation.x = Math.PI / 2;
      standoff.position.set(x, y, -0.08);
      const collar = new THREE.Mesh(mountCollarGeo, mountMetalMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(x, y, -0.014);
      this.neonGroup.add(standoff, collar);
    };

    const addNeonTube = (
      pts: THREE.Vector3[],
      isSteam: boolean,
      closed: boolean = false
    ) => {
      const curve = new THREE.CatmullRomCurve3(pts, closed);
      const coreGeo = new THREE.TubeGeometry(curve, 32, 0.020, 10, closed);
      const glowGeo = new THREE.TubeGeometry(curve, 32, 0.068, 10, closed);
      this.geometries.push(coreGeo, glowGeo);
      const coreMat = isSteam ? this.neonSteamCoreMat : this.neonCupCoreMat;
      const glowMat = isSteam ? this.neonSteamGlowMat : this.neonCupGlowMat;
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      this.neonGroup.add(glowMesh, coreMesh);

      if (!closed) {
        const ends = [pts[0], pts[pts.length - 1]];
        for (const ep of ends) {
          const cCap = new THREE.Mesh(endCapCoreGeo, coreMat);
          cCap.position.copy(ep);
          const gCap = new THREE.Mesh(endCapGlowGeo, glowMat);
          gCap.position.copy(ep);
          this.neonGroup.add(gCap, cCap);
        }
      }
    };

    addNeonTube(
      [
        new THREE.Vector3(-0.56, 0.24, 0),
        new THREE.Vector3(-0.50, -0.18, 0),
        new THREE.Vector3(-0.28, -0.44, 0),
        new THREE.Vector3(0.0, -0.48, 0),
        new THREE.Vector3(0.28, -0.44, 0),
        new THREE.Vector3(0.50, -0.18, 0),
        new THREE.Vector3(0.56, 0.24, 0),
        new THREE.Vector3(0.0, 0.24, 0),
      ],
      false,
      true
    );
    addNeonTube([
      new THREE.Vector3(0.54, 0.14, 0),
      new THREE.Vector3(0.84, 0.10, 0),
      new THREE.Vector3(0.84, -0.20, 0),
      new THREE.Vector3(0.47, -0.26, 0),
    ], false);
    addNeonTube([
      new THREE.Vector3(-0.78, -0.58, 0),
      new THREE.Vector3(-0.34, -0.66, 0),
      new THREE.Vector3(0.34, -0.66, 0),
      new THREE.Vector3(0.78, -0.58, 0),
    ], false);
    addNeonTube([
      new THREE.Vector3(-0.18, 0.38, 0),
      new THREE.Vector3(-0.28, 0.62, 0),
      new THREE.Vector3(-0.12, 0.84, 0),
      new THREE.Vector3(-0.22, 1.06, 0),
    ], true);
    addNeonTube([
      new THREE.Vector3(0.18, 0.38, 0),
      new THREE.Vector3(0.08, 0.60, 0),
      new THREE.Vector3(0.26, 0.82, 0),
      new THREE.Vector3(0.14, 1.04, 0),
    ], true);

    // Visible glass-tube standoff mounts anchoring every tube segment
    addMount(-0.48, -0.18);
    addMount(0.48, -0.18);
    addMount(0.0, -0.48);
    addMount(0.0, 0.24);
    addMount(0.84, -0.05);
    addMount(-0.56, -0.62);
    addMount(0.56, -0.62);
    addMount(-0.20, 0.72);
    addMount(0.18, 0.72);

    this.neonGroup.position.set(-1.52, 0.78, -3.15);
    this.neonGroup.rotation.y = 0.20;
    this.neonGroup.scale.setScalar(0.88);
    this.root.add(this.neonGroup);

    // 7. Cold condensation droplets mounted directly on the coffee can surface + contact shadow + wet slide streaks
    const dropGeo = new THREE.SphereGeometry(1, 10, 8);
    const dropStreakGeo = new THREE.PlaneGeometry(1, 1);
    this.geometries.push(dropGeo, dropStreakGeo);
    this.dropletMat = new THREE.MeshPhysicalMaterial({
      color: '#EAF4FF',
      roughness: 0.02,
      metalness: 0.04,
      ior: 1.333,
      reflectivity: 0.98,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      envMapIntensity: 2.4,
      transparent: true,
      opacity: 0.58,
    });
    this.dropletShadowMat = new THREE.MeshBasicMaterial({
      color: '#080402',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.dropletStreakMat = new THREE.MeshBasicMaterial({
      color: '#D8ECFF',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.materials.push(this.dropletMat, this.dropletShadowMat, this.dropletStreakMat);
    this.dropletMesh = new THREE.InstancedMesh(
      dropGeo,
      this.dropletMat,
      CAFE_PHYSICS.canDropletCount
    );
    this.dropletShadowMesh = new THREE.InstancedMesh(
      dropGeo,
      this.dropletShadowMat,
      CAFE_PHYSICS.canDropletCount
    );
    this.dropletStreakMesh = new THREE.InstancedMesh(
      dropStreakGeo,
      this.dropletStreakMat,
      CAFE_PHYSICS.canDropletCount
    );
    this.dropletMesh.count = 0;
    this.dropletShadowMesh.count = 0;
    this.dropletStreakMesh.count = 0;
    this.dropletMesh.frustumCulled = false;
    this.dropletShadowMesh.frustumCulled = false;
    this.dropletStreakMesh.frustumCulled = false;
    const dropHost = options.canRoot ?? this.canOverlayGroup;
    dropHost.add(this.dropletStreakMesh, this.dropletShadowMesh, this.dropletMesh);

    // 8. Fine sparkling fizz rising above the can top aperture
    const fizzGeo = new THREE.SphereGeometry(0.0062, 6, 5);
    this.geometries.push(fizzGeo);
    this.fizzMat = new THREE.MeshBasicMaterial({
      color: '#FFDFA8',
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(this.fizzMat);
    this.fizzMesh = new THREE.InstancedMesh(
      fizzGeo,
      this.fizzMat,
      CAFE_PHYSICS.canFizzCount
    );
    this.fizzMesh.count = 0;
    this.fizzMesh.frustumCulled = false;
    this.canOverlayGroup.add(this.fizzMesh);

    if (options.pivotRoot) {
      options.pivotRoot.add(this.counterGroup);
      options.pivotRoot.add(this.canOverlayGroup);
    } else {
      this.root.add(this.counterGroup);
      this.root.add(this.canOverlayGroup);
    }
  }

  setResolution(width: number, height: number, dpr: number): void {
    if (this.reflector) {
      const rMat = this.reflector.material as THREE.ShaderMaterial;
      if (rMat.uniforms?.uResolution) {
        (rMat.uniforms.uResolution.value as THREE.Vector2).set(
          Math.max(256, Math.round(width * dpr * 0.5)),
          Math.max(128, Math.round(height * dpr * 0.5))
        );
      }
    }
  }

  sync(
    sim: CafeHeroSimulation,
    state: CafeTimelineState,
    dtSec: number,
    _stepDownLevel: number = 0,
    reducedMotion: boolean = false
  ): void {
    this.timeSec += dtSec;

    if (!reducedMotion && dtSec > 0) {
      const rate =
        state.phase === 'hero'
          ? this.lowTier
            ? 2.2
            : 4.5
          : this.lowTier
          ? 5.0
          : 9.0;
      this.windowRainSim.step(dtSec, rate);
      this.rainHeightMap.stampFromSim(this.windowRainSim, CAFE_PHYSICS.paneHeightM);
      this.rainHeightTex.needsUpdate = true;
    }

    if (this.reflector) {
      const rMat = this.reflector.material as THREE.ShaderMaterial;
      if (rMat.uniforms?.uLightScale) {
        rMat.uniforms.uLightScale.value = Math.max(
          state.warmLampLight,
          state.coolRimLight,
          state.neonCupLight
        );
      }
    }
    if (this.lowTierReflMat) {
      this.lowTierReflMat.uniforms.uLightScale.value = Math.max(
        state.warmLampLight,
        state.coolRimLight
      );
      this.lowTierReflMat.uniforms.uWarmLight.value = state.warmLampLight;
      this.lowTierReflMat.uniforms.uCoolLight.value = state.coolRimLight;
      this.lowTierReflMat.uniforms.uNeonScale.value = state.neonCupLight;
    }

    // Responsive placement: neon cup in left third (clear of can silhouette), warm lamp on left, espresso cup on right third
    const vw = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 800 : 800;
    const isNarrowPortrait = vw < 768 && vw < vh;
    if (isNarrowPortrait) {
      this.neonGroup.position.set(-1.08, 1.82, -3.15);
      this.neonGroup.scale.setScalar(0.50);
      this.cupAssembly.position.set(1.24, 0, 0.16);
      this.cupAssembly.scale.setScalar(0.78);
      this.lampGroup.position.set(-1.42, 0, -0.92);
      this.lampGroup.scale.setScalar(0.82);
      this.warmLampPoint.position.set(-1.36, CAN_BOTTOM_Y_SCENE + 0.60, -0.74);
      this.neonSignLight.position.set(-1.08, 1.82, -2.55);
      (this.windowMat.uniforms.uNeonPosUv.value as THREE.Vector2).set(0.30, 0.72);
      (this.windowMat.uniforms.uMoonPosUv.value as THREE.Vector2).set(0.58, 0.65);
    } else {
      this.neonGroup.position.set(-2.05, 0.92, -3.20);
      this.neonGroup.scale.setScalar(0.84);
      this.cupAssembly.position.set(1.74, 0, 0.28);
      this.cupAssembly.scale.setScalar(1.0);
      this.lampGroup.position.set(-2.22, 0, -0.74);
      this.lampGroup.scale.setScalar(1.0);
      this.warmLampPoint.position.set(-2.12, CAN_BOTTOM_Y_SCENE + 0.72, -0.56);
      this.neonSignLight.position.set(-2.05, 0.92, -2.75);
      (this.windowMat.uniforms.uNeonPosUv.value as THREE.Vector2).set(0.31, 0.58);
      (this.windowMat.uniforms.uMoonPosUv.value as THREE.Vector2).set(0.71, 0.66);
    }

    // All lit surfaces share the exact same frame values when neon flickers or lamps dim
    const neonScale = state.neonCupLight;
    this.windowMat.uniforms.uTime.value = this.timeSec;
    this.windowMat.uniforms.uWindowLight.value = state.windowBokehLight;
    this.windowMat.uniforms.uWarmLight.value = state.warmLampLight;
    this.windowMat.uniforms.uCoolLight.value = state.coolRimLight;
    this.windowMat.uniforms.uNeonSignLight.value = neonScale;

    this.hemiLight.intensity = 0.26 + 0.26 * Math.max(state.warmLampLight, state.coolRimLight);
    this.warmLampDir.intensity = 2.95 * state.warmLampLight;
    this.warmLampPoint.intensity = 4.8 * state.warmLampLight;
    this.tableLampShadeMat.emissiveIntensity = 0.14 + 0.92 * state.warmLampLight;
    this.coolNeonRim.intensity = 2.85 * state.coolRimLight;
    this.coolNeonRightPoint.intensity = 4.4 * state.coolRimLight;
    this.roseNeonBack.intensity = 1.75 * Math.max(state.coolRimLight * 0.7, neonScale * 0.9);
    this.neonSignLight.intensity = 3.8 * neonScale;
    this.counterApronLight.intensity = 4.2 * (0.20 + 0.80 * state.warmLampLight);
    this.counterApronCoolFill.intensity = 2.0 * (0.20 + 0.80 * state.coolRimLight);

    // Neon line-art coffee cup (white-hot core + rose/teal halo, flickers on in same frame as every lit surface)
    this.neonCupCoreMat.opacity = Math.min(1, 0.08 + neonScale * 0.92);
    this.neonCupGlowMat.opacity = Math.min(1, 0.05 + neonScale * 0.65);
    this.neonSteamCoreMat.opacity = Math.min(1, 0.08 + neonScale * 0.92);
    this.neonSteamGlowMat.opacity = Math.min(1, 0.05 + neonScale * 0.62);

    // Poured liquid conservation: portafilter sight reservoir drains as cup fill meniscus rises
    const fillY = 0.19 + sim.cupFillLevel * 0.255;
    const cupMeniscusRadiusScale = 0.72 + sim.cupFillLevel * 0.28;
    this.coffeeTopMesh.position.y = fillY;
    this.coffeeTopMesh.scale.setScalar(cupMeniscusRadiusScale);
    this.cremaRippleMesh.position.y = fillY + 0.005;
    this.steamPoints.position.y = fillY + 0.01;

    const resScale = Math.max(0.06, sim.reservoirLevel);
    this.portafilterReservoirMesh.scale.set(1, resScale, 1);
    this.portafilterReservoirMesh.position.y = 0.015 + resScale * 0.065;

    // Twin espresso streams bridge nozzle (y=1.265) down to exact rising crema surface fillY
    const pour = state.espressoPourIntensity;
    const pourVisible = pour > 0.02 && sim.reservoirLevel > 0.01;
    this.espressoStreamLeft.visible = pourVisible;
    this.espressoStreamRight.visible = pourVisible;
    this.cremaRippleMesh.visible = pourVisible;
    if (pourVisible) {
      const nozzleY = 1.265;
      const streamLen = Math.max(0.12, nozzleY - fillY);
      const midY = fillY + streamLen * 0.5;
      this.espressoStreamLeft.scale.set(1, streamLen, 1);
      this.espressoStreamLeft.position.set(-0.088, midY, 0);
      this.espressoStreamRight.scale.set(1, streamLen, 1);
      this.espressoStreamRight.position.set(0.088, midY, 0);

      this.espressoStreamMat.uniforms.uFlowPhase.value = sim.pourFlowPhase;
      this.espressoStreamMat.uniforms.uOpacity.value = pour * 0.94;
      const pulse = (sim.pourFlowPhase * 0.65) % 1;
      this.cremaRippleMesh.scale.setScalar((0.62 + pulse * 0.85) * cupMeniscusRadiusScale);
      this.cremaRippleMat.opacity = pour * (1 - pulse) * 0.48;
    }

    // Dynamic hero beans dropping onto counter bed flush at floor + dual contact & wide shadows + path motion blur
    let hbCount = 0;
    let hbBlurCount = 0;
    for (let i = 0; i < sim.heroBeans.length && hbCount < this.heroBeanMesh.instanceMatrix.count; i++) {
      const b = sim.heroBeans[i];
      if (b.cooldownSec > 0) continue;
      const bx = mToScene(b.xM);
      const bz = mToScene(b.zM);
      const flushBase = b.scale * 0.44;
      const heightAboveFloor = Math.max(0, mToScene(b.yM - 0.005));
      const by = flushBase + heightAboveFloor;

      this._dummy.position.set(bx, by, bz);
      this._dummy.rotation.set(b.rotX, b.rotY, b.rotZ);
      this._dummy.scale.setScalar(b.scale);
      this._dummy.updateMatrix();
      this.heroBeanMesh.setMatrixAt(hbCount, this._dummy.matrix);

      // Velocity-aligned motion blur streak behind fast-moving beans (follows path & speed)
      const speed = Math.hypot(b.vxM, b.vyM);
      if (!reducedMotion && speed > 0.16 && heightAboveFloor > 0.025) {
        const stretch = Math.min(2.6, 1.0 + speed * 1.15);
        const nx = b.vxM / speed;
        const ny = b.vyM / speed;
        this._velVec.set(nx, ny, 0);
        this._quat.setFromUnitVectors(this._upVec, this._velVec);
        const lag = b.scale * 0.14 * stretch;
        this._dummy.position.set(bx - nx * lag, by - ny * lag, bz - 0.01);
        this._dummy.quaternion.copy(this._quat);
        this._dummy.scale.set(b.scale * 0.88, b.scale * stretch, b.scale * 0.88);
        this._dummy.updateMatrix();
        this.heroBeanBlurMesh.setMatrixAt(hbBlurCount++, this._dummy.matrix);
      }

      const heightAtten = Math.max(0.18, 1 - heightAboveFloor * 0.55);
      this._dummy.position.set(bx, 0.0029, bz);
      this._dummy.rotation.set(-Math.PI / 2, b.rotY, 0);
      this._dummy.scale.setScalar(heightAtten);
      this._dummy.updateMatrix();
      this.heroBeanTightShadowMesh.setMatrixAt(hbCount, this._dummy.matrix);

      this._dummy.position.set(bx + 0.045 + heightAboveFloor * 0.14, 0.0020, bz - 0.015);
      this._dummy.rotation.set(-Math.PI / 2, b.rotY, 0);
      this._dummy.scale.setScalar((1.15 + heightAboveFloor * 0.35) * heightAtten);
      this._dummy.updateMatrix();
      this.heroBeanWideShadowMesh.setMatrixAt(hbCount, this._dummy.matrix);

      hbCount++;
    }
    this.heroBeanMesh.count = hbCount;
    this.heroBeanBlurMesh.count = hbBlurCount;
    this.heroBeanTightShadowMesh.count = hbCount;
    this.heroBeanWideShadowMesh.count = hbCount;
    this.heroBeanMesh.instanceMatrix.needsUpdate = true;
    this.heroBeanBlurMesh.instanceMatrix.needsUpdate = true;
    this.heroBeanTightShadowMesh.instanceMatrix.needsUpdate = true;
    this.heroBeanWideShadowMesh.instanceMatrix.needsUpdate = true;
    this.heroBeanBlurMat.opacity = 0.24 * Math.max(state.warmLampLight, state.coolRimLight);

    // Buoyant curling steam puffs above the small ceramic cup (twists with curl noise, picks up teal/rose neon + warm amber)
    for (let i = 0; i < sim.steam.length && i < this.steamPosAttr.count; i++) {
      const s = sim.steam[i];
      const riseT = 1 - s.temp;
      this.steamPosAttr.setXYZ(i, mToScene(s.x) * 1.45, mToScene(s.y) * 0.85, mToScene(s.z) + 0.14);
      const fadeIn = Math.min(1, s.age / 0.30);
      const fadeOut = Math.pow(s.temp, 1.15);
      this.steamAlphaAttr.setX(i, fadeIn * fadeOut);
      this.steamSizeAttr.setX(i, 0.48 + riseT * 1.18);
      this.steamRotAttr.setX(i, s.seed + riseT * 2.4 + Math.sin(this.timeSec * 0.8 + s.seed) * 0.4);
      this.steamNeonMixAttr.setX(i, Math.min(1, riseT * 1.35));
    }
    this.steamPosAttr.needsUpdate = true;
    this.steamAlphaAttr.needsUpdate = true;
    this.steamSizeAttr.needsUpdate = true;
    this.steamRotAttr.needsUpdate = true;
    this.steamNeonMixAttr.needsUpdate = true;
    this.steamMat.uniforms.uOpacity.value =
      0.72 * (0.28 + 0.72 * Math.max(state.warmLampLight, state.coolRimLight));
    this.steamMat.uniforms.uNeonScale.value = Math.max(state.coolRimLight, neonScale);

    // Cold droplets growing & sliding down the can surface (radial-normal aligned + shadow + wet trail)
    let dCount = 0;
    let streakCount = 0;
    for (let i = 0; i < sim.droplets.length && dCount < this.dropletMesh.instanceMatrix.count; i++) {
      const d = sim.droplets[i];
      const sinA = Math.sin(d.angle);
      const cosA = Math.cos(d.angle);
      const dropY = canYMToSceneY(d.yM);
      const rs = mToScene(d.radiusM) * 0.84;

      this._dummy.position.set(
        sinA * (CAN_BODY_RADIUS_SCENE - 0.004),
        dropY,
        cosA * (CAN_BODY_RADIUS_SCENE - 0.004)
      );
      this._dummy.rotation.set(0, d.angle, 0);
      this._dummy.scale.set(
        rs * (d.sliding ? 0.36 : 0.44),
        rs * (d.sliding ? 0.88 : 0.50),
        rs * 0.16
      );
      this._dummy.updateMatrix();
      this.dropletMesh.setMatrixAt(dCount, this._dummy.matrix);

      // Subtle underside dark shadow beneath/slightly down-right from left warm key
      this._dummy.position.set(
        sinA * (CAN_BODY_RADIUS_SCENE - 0.002) + cosA * rs * 0.14,
        dropY - rs * 0.18,
        cosA * (CAN_BODY_RADIUS_SCENE - 0.002) - sinA * rs * 0.14
      );
      this._dummy.rotation.set(0, d.angle, 0);
      this._dummy.scale.set(rs * 0.44, rs * (d.sliding ? 0.86 : 0.48), rs * 0.16);
      this._dummy.updateMatrix();
      this.dropletShadowMesh.setMatrixAt(dCount, this._dummy.matrix);

      if (d.sliding) {
        const streakLen = Math.min(0.46, Math.max(0.08, d.vy * 11.0));
        this._dummy.position.set(
          sinA * (CAN_BODY_RADIUS_SCENE + 0.0015),
          dropY + streakLen * 0.5 + rs * 0.4,
          cosA * (CAN_BODY_RADIUS_SCENE + 0.0015)
        );
        this._dummy.rotation.set(0, d.angle, 0);
        this._dummy.scale.set(rs * 0.42, streakLen, 1);
        this._dummy.updateMatrix();
        this.dropletStreakMesh.setMatrixAt(streakCount++, this._dummy.matrix);
      }

      dCount++;
    }
    this.dropletMesh.count = dCount;
    this.dropletShadowMesh.count = dCount;
    this.dropletStreakMesh.count = streakCount;
    this.dropletMesh.instanceMatrix.needsUpdate = true;
    this.dropletShadowMesh.instanceMatrix.needsUpdate = true;
    this.dropletStreakMesh.instanceMatrix.needsUpdate = true;
    const canLight = Math.max(state.warmLampLight, state.coolRimLight);
    this.dropletMat.opacity = 0.64 * (0.35 + 0.65 * canLight);
    this.dropletShadowMat.opacity = 0.32 * (0.35 + 0.65 * canLight);
    this.dropletStreakMat.opacity = 0.20 * (0.25 + 0.75 * canLight);

    // Fine sparkling fizz rising from the top of the can
    let fCount = 0;
    for (let i = 0; i < sim.fizz.length && fCount < this.fizzMesh.instanceMatrix.count; i++) {
      const f = sim.fizz[i];
      const u = f.life / Math.max(0.01, f.maxLife);
      const alpha = Math.sin(Math.min(1, u) * Math.PI);
      if (alpha <= 0.03) continue;
      this._dummy.position.set(mToScene(f.x), canYMToSceneY(f.y), mToScene(f.z));
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.setScalar(f.scale * (0.5 + alpha * 0.6));
      this._dummy.updateMatrix();
      this.fizzMesh.setMatrixAt(fCount++, this._dummy.matrix);
    }
    this.fizzMesh.count = fCount;
    this.fizzMesh.instanceMatrix.needsUpdate = true;
    this.fizzMat.opacity = 0.52 * (0.25 + 0.75 * Math.max(state.warmLampLight, state.coolRimLight));
  }

  dispose(): void {
    this.dropletMesh.removeFromParent();
    this.dropletShadowMesh.removeFromParent();
    this.dropletStreakMesh.removeFromParent();
    this.canOverlayGroup.removeFromParent();
    this.counterGroup.removeFromParent();
    this.root.removeFromParent();
    this.dropletMesh.count = 0;
    this.dropletShadowMesh.count = 0;
    this.dropletStreakMesh.count = 0;
    this.fizzMesh.count = 0;
    this.heroBeanMesh.count = 0;
    this.heroBeanBlurMesh.count = 0;
    this.heroBeanTightShadowMesh.count = 0;
    this.heroBeanWideShadowMesh.count = 0;
    if (this.reflector) {
      this.reflector.dispose?.();
    }
    this.windowRainSim.clear();
    this.rainHeightMap.clear();
    this.rainHeightTex.dispose();
    this.woodMaps.dispose();
    this.beanMaps.dispose();
    this.cremaTex.dispose();
    this.shadowTex.dispose();
    this.steamTex.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
  }
}
