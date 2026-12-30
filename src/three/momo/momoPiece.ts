import * as THREE from 'three';

export function momoMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sample a Box-Muller log-normal scale multiplier clamped for believable food sizing. */
export function sampleLogNormal(
  rng: () => number,
  sigma: number,
  minVal: number,
  maxVal: number
): number {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(minVal, Math.min(maxVal, Math.exp(z * sigma)));
}

/**
 * Deterministic smooth value noise in [-1, 1] for organic vertex displacement.
 */
export function momoHash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}

export function momoSmoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = momoHash2(ix, iy, seed);
  const b = momoHash2(ix + 1, iy, seed);
  const c = momoHash2(ix, iy + 1, seed);
  const d = momoHash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function momoFbm2(x: number, y: number, seed: number): number {
  return (
    momoSmoothNoise(x, y, seed) * 0.54 +
    momoSmoothNoise(x * 2.13 + 7.1, y * 2.13 - 3.4, seed + 41) * 0.28 +
    momoSmoothNoise(x * 4.29 - 2.3, y * 4.29 + 5.7, seed + 97) * 0.18
  );
}

export type MomoPieceVariant =
  | 'plateCrescent'
  | 'platePurse'
  | 'darjeelingFried'
  | 'darjeelingSteamed';

export interface BuiltMomoGeometrySet {
  doughGeo: THREE.BufferGeometry;
  glazeGeo?: THREE.BufferGeometry;
}

/**
 * Evaluates a single pleated dumpling mesh for the original `momo` plate rig.
 * - 'crescent': plump half-moon pan-fried momo (~0.70 long × 0.44 wide × 0.30 tall)
 * - 'purse': rounder gathered dumpling with a tucked crown and spiral-leaning pleats
 */
export function buildPlateMomoMeshData(
  style: 'crescent' | 'purse',
  pleatCount: number,
  charSeed: number,
  segU: number,
  segV: number,
  inflate: number,
  isGlaze: boolean
): THREE.BufferGeometry {
  const rng = momoMulberry32(charSeed + (isGlaze ? 9001 : 0));
  const paramRng = momoMulberry32(charSeed);

  const pleatWidths: number[] = [];
  let sumW = 0;
  for (let p = 0; p < pleatCount; p++) {
    const w = 0.72 + paramRng() * 0.58;
    pleatWidths.push(w);
    sumW += w;
  }
  const pleatEdges: number[] = [0];
  let acc = 0;
  for (let p = 0; p < pleatCount; p++) {
    acc += pleatWidths[p] / sumW;
    pleatEdges.push(acc);
  }
  const pleatAmps = Array.from({ length: pleatCount }, () => 0.75 + paramRng() * 0.52);
  const pleatLeans = Array.from({ length: pleatCount }, () => (paramRng() - 0.32) * 0.085);

  const bend = style === 'crescent' ? 0.14 + (paramRng() - 0.5) * 0.05 : 0.0;
  const puffW = 0.94 + paramRng() * 0.14;
  const puffH = 0.94 + paramRng() * 0.14;
  const asymX = (paramRng() - 0.5) * 0.04;
  const asymZ = (paramRng() - 0.5) * 0.04;
  const uOff = paramRng();
  const vOff = paramRng();

  const charSpots = Array.from({ length: 4 + Math.floor(paramRng() * 4) }, () => ({
    u: 0.12 + paramRng() * 0.76,
    v: 0.06 + paramRng() * 0.68,
    r: 0.07 + paramRng() * 0.10,
    s: 0.45 + paramRng() * 0.50,
  }));

  const evalPleat = (uRaw: number, leanScale: number): { val: number; valley: number } => {
    const u = Math.max(0, Math.min(0.9999, uRaw));
    let idx = 0;
    for (let p = 0; p < pleatCount; p++) {
      if (u <= pleatEdges[p + 1]) {
        idx = p;
        break;
      }
    }
    const u0 = pleatEdges[idx];
    const u1 = pleatEdges[idx + 1];
    const t = (u - u0) / Math.max(1e-5, u1 - u0);
    const skewed = Math.pow(t, 0.85 + leanScale * 0.15);
    const wave = Math.sin(skewed * Math.PI * 2 - 0.65);
    const fold = Math.abs(Math.sin(skewed * Math.PI));
    const amp = pleatAmps[idx];
    return {
      val: (wave * 0.65 + (fold - 0.5) * 0.55) * amp,
      valley: Math.max(0, -wave) * amp,
    };
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cDoughLight = new THREE.Color('#e8b878');
  const cDoughGold = new THREE.Color('#d9944a');
  const cSeared = new THREE.Color('#7a4a1e');
  const cChar = new THREE.Color('#2b1509');
  const cGlazeDeep = new THREE.Color('#7d1409');
  const cGlazeMid = new THREE.Color('#9e1e0e');
  const cGlazeBright = new THREE.Color('#b72a12');
  const tmp = new THREE.Color();

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      let lx = 0;
      let ly = 0;
      let lz = 0;
      let valley = 0;
      let ridgeEnv = 0;
      let bellyFactor = 0;

      if (style === 'crescent') {
        const arcAngle = (u - 0.5) * 1.44;
        const tailSin = Math.sin(Math.max(0.008, u * Math.PI));
        const bodyEnv = Math.pow(tailSin, 0.46);
        const endPinch = Math.pow(tailSin, 0.72);
        const arcX = Math.sin(arcAngle) * 0.42;
        const arcZ = (1 - Math.cos(arcAngle)) * -bend * 1.9;

        const phi = v * Math.PI;
        const sinP = Math.sin(phi);
        const cosP = Math.cos(phi);

        const lowerDist = Math.min(v, 1 - v);
        const bellySag = 1.0 + Math.exp(-Math.pow((lowerDist - 0.17) / 0.13, 2)) * 0.14;
        bellyFactor = Math.exp(-Math.pow((lowerDist - 0.14) / 0.18, 2));

        const crownMask = Math.exp(-Math.pow((v - 0.5) / 0.16, 2));
        const pleatMask =
          Math.sin(Math.pow(sinP, 0.75) * Math.PI * 0.5) *
          (0.28 + 0.72 * Math.exp(-Math.pow((v - 0.52) / 0.30, 2))) *
          endPinch;
        const pLean = pleatLeans[Math.min(pleatCount - 1, Math.floor(u * pleatCount))];
        const shiftedU = u + (0.5 - v) * pLean;
        const pl = evalPleat(shiftedU, 0.5);
        valley = pl.valley * pleatMask;
        ridgeEnv = crownMask * endPinch;

        const halfWidth = 0.255 * bodyEnv * puffW * bellySag;
        const height = 0.275 * Math.pow(tailSin, 0.40) * puffH;
        const lump =
          momoFbm2(u * 4.8 + asymX * 10, v * 3.6 + asymZ * 10, charSeed + 19) *
          0.022 *
          endPinch;
        const micro = momoFbm2(u * 11.5, v * 9.5, charSeed + 53) * 0.006 * endPinch;

        const seamSway = Math.sin(u * Math.PI * 2 + charSeed) * 0.022 * crownMask;
        lx = arcX + Math.sin(arcAngle) * cosP * 0.025 + asymX * sinP + pl.val * 0.007 * pleatMask;
        lz =
          arcZ +
          cosP * halfWidth +
          seamSway +
          Math.cos(arcAngle) * (pl.val * 0.028 * pleatMask + lump * 0.8);

        const yShape = Math.pow(sinP, 0.62);
        ly =
          yShape * height +
          pl.val * 0.015 * pleatMask +
          crownMask * 0.032 * endPinch +
          lump * 0.55 +
          micro;

        if (lowerDist < 0.075) {
          const ft = lowerDist / 0.075;
          ly *= ft * ft * (3 - 2 * ft) * 0.42;
        }
        const tailCurl = Math.pow(Math.max(0, 1 - tailSin * 2.2), 2);
        ly += tailCurl * 0.028;
        if (ly < 0.0) ly = 0.0;
      } else {
        const theta = u * Math.PI * 2;
        const phi = v * Math.PI * 0.985;
        const sinP = Math.sin(phi);
        const radProfile = Math.pow(Math.sin(Math.min(Math.PI, phi * 0.96 + 0.14)), 0.56);
        const bellySag = 1.0 + Math.exp(-Math.pow((v - 0.22) / 0.18, 2)) * 0.12;
        bellyFactor = Math.exp(-Math.pow((v - 0.16) / 0.22, 2));

        const spiralU = (u + (1 - v) * 0.075 + 1) % 1;
        const pl = evalPleat(spiralU, 0.6);
        const pleatMask = Math.sin(v * Math.PI * 0.92) * (0.28 + 0.72 * Math.pow(v, 0.7));
        valley = pl.valley * pleatMask;
        ridgeEnv = Math.pow(Math.max(0, v - 0.72) / 0.28, 1.4);

        const baseR = 0.305 * puffW * radProfile * bellySag;
        const lump =
          momoFbm2(Math.cos(theta) * 1.9 + 2, Math.sin(theta) * 1.9 + v * 2.2, charSeed + 31) *
          0.024;
        const r = Math.max(0.015, baseR + pl.val * 0.026 * pleatMask + lump * sinP);

        lx = Math.cos(theta) * r * (1.06 + asymX);
        lz = Math.sin(theta) * r * (0.94 - asymZ);

        const crownFlat = v > 0.84 ? 1 - Math.pow((v - 0.84) / 0.16, 2) * 0.18 : 1.0;
        const height = 0.295 * puffH;
        ly =
          Math.pow(Math.sin(v * Math.PI * 0.5), 0.76) * height * crownFlat +
          pl.val * 0.014 * pleatMask +
          lump * 0.5;
        if (v > 0.88) {
          ly += Math.sin(theta * 5 + charSeed) * 0.012 * ((v - 0.88) / 0.12);
        }
        if (v < 0.09) {
          const ft = v / 0.09;
          ly *= ft * ft * (3 - 2 * ft) * 0.35;
        }
        if (ly < 0.0) ly = 0.0;
      }

      positions.push(lx, ly, lz);
      uvs.push(u + uOff, v + vOff);

      const noiseVal = momoFbm2(u * 5.2 + 1.3, v * 4.4 - 0.7, charSeed + 71) * 0.5 + 0.5;

      if (!isGlaze) {
        const baseSeared = Math.max(0, 1 - ly / 0.085);
        tmp.copy(cDoughLight).lerp(cDoughGold, Math.min(1, 0.28 + noiseVal * 0.55 + bellyFactor * 0.25));
        tmp.lerp(cSeared, baseSeared * 0.78);
        tmp.lerp(cSeared, Math.min(0.7, valley * 0.45));
        for (let c = 0; c < charSpots.length; c++) {
          const sp = charSpots[c];
          const du =
            style === 'purse' ? Math.min(Math.abs(u - sp.u), 1 - Math.abs(u - sp.u)) : u - sp.u;
          const d = Math.hypot(du, v - sp.v);
          if (d < sp.r) {
            const w = 1 - d / sp.r;
            tmp.lerp(cChar, w * w * sp.s * 0.78);
          }
        }
        const ao = 0.72 + 0.28 * Math.min(1, ly / 0.09);
        tmp.multiplyScalar(ao);
      } else {
        const pool = Math.max(
          0,
          Math.min(1, valley * 0.75 + bellyFactor * 0.48 + (1 - noiseVal) * 0.22 - ridgeEnv * 0.35)
        );
        tmp.copy(cGlazeBright).lerp(cGlazeMid, 0.4 + noiseVal * 0.35);
        tmp.lerp(cGlazeDeep, pool * 0.85);
        const jitter = 0.94 + rng() * 0.12;
        tmp.multiplyScalar(jitter);
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const row = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * row + iv;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      if (style === 'purse') {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  if (!isGlaze) {
    const bottomCenterIdx = positions.length / 3;
    positions.push(0, 0.008, 0);
    uvs.push(0.5, 0.5);
    colors.push(cSeared.r * 0.74, cSeared.g * 0.70, cSeared.b * 0.65);
    if (style === 'crescent') {
      for (let iu = 0; iu < segU; iu++) {
        const p0 = iu * row;
        const p1 = (iu + 1) * row;
        const q0 = iu * row + segV;
        const q1 = (iu + 1) * row + segV;
        indices.push(bottomCenterIdx, p1, p0);
        indices.push(bottomCenterIdx, q0, q1);
      }
    } else {
      for (let iu = 0; iu < segU; iu++) {
        const p0 = iu * row;
        const p1 = (iu + 1) * row;
        indices.push(bottomCenterIdx, p0, p1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  if (isGlaze) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const offset = Math.max(0.003, (inflate - 1.0) * 0.42);
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const liftMask = Math.min(1, py / 0.04);
      const px = pos.getX(i) + norm.getX(i) * offset * liftMask;
      const ny = Math.max(0.003, py + norm.getY(i) * offset * liftMask);
      const pz = pos.getZ(i) + norm.getZ(i) * offset * liftMask;
      pos.setXYZ(i, px, ny, pz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return geo;
}

export function buildPlateMomoPair(
  style: 'crescent' | 'purse',
  pleatCount: number,
  charSeed: number,
  isSoftwareGl: boolean
): { doughGeo: THREE.BufferGeometry; glazeGeo: THREE.BufferGeometry } {
  const doughU = isSoftwareGl ? 64 : 128;
  const doughV = isSoftwareGl ? 48 : 96;
  const glazeU = isSoftwareGl ? 36 : 64;
  const glazeV = isSoftwareGl ? 24 : 48;
  return {
    doughGeo: buildPlateMomoMeshData(style, pleatCount, charSeed, doughU, doughV, 1.0, false),
    glazeGeo: buildPlateMomoMeshData(style, pleatCount, charSeed, glazeU, glazeV, 1.012, true),
  };
}

/**
 * Builds slim elongated Darjeeling pan-fried crescent (70 × 28 mm) lying slightly
 * on its side with flat golden-seared bottom at y = 0, ±8% length/slump/pleat variation,
 * and separate outer wet glossy red glaze shell pooled in pleats.
 */
function buildDarjeelingFriedGeo(
  pleatCount: number,
  seed: number,
  segU: number,
  segV: number,
  isGlaze: boolean
): THREE.BufferGeometry {
  const rng = momoMulberry32(seed + (isGlaze ? 8191 : 0));
  const paramRng = momoMulberry32(seed);

  const lenScale = 0.92 + paramRng() * 0.16; // ±8% length variation (~0.70 units = 70mm)
  const slumpBias = (paramRng() - 0.5) * 0.16; // side-slump asymmetry
  const bend = 0.15 + (paramRng() - 0.5) * 0.05;
  const puffW = 0.92 + paramRng() * 0.16;
  const puffH = 0.92 + paramRng() * 0.16;
  const asymX = (paramRng() - 0.5) * 0.032;
  const asymZ = (paramRng() - 0.5) * 0.032;
  const uOff = paramRng();
  const vOff = paramRng();

  const pleatWidths: number[] = [];
  let sumW = 0;
  for (let p = 0; p < pleatCount; p++) {
    const w = 0.78 + paramRng() * 0.48;
    pleatWidths.push(w);
    sumW += w;
  }
  const pleatEdges: number[] = [0];
  let acc = 0;
  for (let p = 0; p < pleatCount; p++) {
    acc += pleatWidths[p] / sumW;
    pleatEdges.push(acc);
  }
  const pleatAmps = Array.from({ length: pleatCount }, () => 0.76 + paramRng() * 0.48);
  const pleatLeans = Array.from({ length: pleatCount }, () => (paramRng() - 0.36) * 0.075);

  // Subtle dark sear specks on bottom flank & golden crust
  const charSpots = Array.from({ length: 4 + Math.floor(paramRng() * 4) }, () => ({
    u: 0.14 + paramRng() * 0.72,
    v: 0.06 + paramRng() * 0.65,
    r: 0.055 + paramRng() * 0.075,
    s: 0.40 + paramRng() * 0.45,
  }));

  const evalPleat = (uRaw: number): { val: number; valley: number } => {
    const u = Math.max(0, Math.min(0.9999, uRaw));
    let idx = 0;
    for (let p = 0; p < pleatCount; p++) {
      if (u <= pleatEdges[p + 1]) {
        idx = p;
        break;
      }
    }
    const u0 = pleatEdges[idx];
    const u1 = pleatEdges[idx + 1];
    const t = (u - u0) / Math.max(1e-5, u1 - u0);
    const skewed = Math.pow(t, 0.86);
    const wave = Math.sin(skewed * Math.PI * 2 - 0.58);
    const fold = Math.abs(Math.sin(skewed * Math.PI));
    const amp = pleatAmps[idx];
    return {
      val: (wave * 0.68 + (fold - 0.5) * 0.52) * amp,
      valley: Math.max(0, -wave) * amp,
    };
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cDoughWarm = new THREE.Color('#eac286');
  const cDoughGold = new THREE.Color('#c9803a');
  const cDoughSeared = new THREE.Color('#7a4a1e');
  const cChar = new THREE.Color('#30180b');
  const cGlazeDeep = new THREE.Color('#8e1a08');
  const cGlazeMid = new THREE.Color('#d2380f');
  const cGlazeBright = new THREE.Color('#e85a1a');
  const tmp = new THREE.Color();

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const tailSin = Math.sin(Math.max(0.01, u * Math.PI));
    const bodyEnv = Math.pow(tailSin, 0.44);
    const endPinch = Math.pow(tailSin, 0.72);
    const arcAngle = (u - 0.5) * 1.38;
    const arcX = Math.sin(arcAngle) * 0.44 * lenScale;
    const arcZ = (1 - Math.cos(arcAngle)) * -bend * 1.85;

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const phi = v * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);

      const lowerDist = Math.min(v, 1 - v);
      // Slim elongated proportions: ~70 mm long × ~28 mm wide (halfWidth ~ 0.145)
      const bellySag = 1.0 + Math.exp(-Math.pow((lowerDist - 0.18) / 0.14, 2)) * 0.14;
      const bellyFactor = Math.exp(-Math.pow((lowerDist - 0.16) / 0.19, 2));

      // Crest slumps slightly sideways along +Z so side profile looks hand-laid on board
      const crownMask = Math.exp(-Math.pow((v - 0.48) / 0.15, 2));
      const pleatMask =
        Math.sin(Math.pow(sinP, 0.76) * Math.PI * 0.5) *
        (0.24 + 0.76 * Math.exp(-Math.pow((v - 0.49) / 0.28, 2))) *
        endPinch;
      const pLean = pleatLeans[Math.min(pleatCount - 1, Math.floor(u * pleatCount))];
      const pl = evalPleat(u + (0.5 - v) * pLean);
      const valley = pl.valley * pleatMask;
      const ridgeEnv = crownMask * endPinch;

      const halfWidth = 0.148 * bodyEnv * puffW * bellySag;
      const height = 0.215 * Math.pow(tailSin, 0.38) * puffH;
      const lump =
        momoFbm2(u * 4.5 + asymX * 8, v * 3.5 + asymZ * 8, seed + 23) * 0.015 * endPinch;
      const micro = momoFbm2(u * 10.5, v * 9.0, seed + 61) * 0.004 * endPinch;

      const slumpLeanZ = (0.042 + slumpBias * 0.08) * Math.pow(sinP, 0.85) * endPinch;
      const seamSway = Math.sin(u * Math.PI * 2 + seed) * 0.014 * crownMask;

      const lx =
        arcX + Math.sin(arcAngle) * cosP * 0.018 + asymX * sinP + pl.val * 0.005 * pleatMask;
      const lz =
        arcZ +
        cosP * halfWidth +
        slumpLeanZ +
        seamSway +
        Math.cos(arcAngle) * (pl.val * 0.018 * pleatMask + lump * 0.75);

      let ly =
        Math.pow(sinP, 0.62) * height +
        pl.val * 0.012 * pleatMask +
        crownMask * 0.028 * endPinch +
        lump * 0.45 +
        micro;

      if (lowerDist < 0.085) {
        const ft = lowerDist / 0.085;
        ly *= ft * ft * (3 - 2 * ft) * 0.36;
      }
      const tailCurl = Math.pow(Math.max(0, 1 - tailSin * 2.2), 2);
      ly += tailCurl * 0.020;
      if (ly < 0.0) ly = 0.0;

      positions.push(lx, ly, lz);
      uvs.push(u + uOff, v + vOff);

      const noiseVal = momoFbm2(u * 5.0 + 1.1, v * 4.2 - 0.5, seed + 83) * 0.5 + 0.5;
      if (!isGlaze) {
        const baseSeared = Math.max(0, 1 - ly / 0.072);
        tmp
          .copy(cDoughWarm)
          .lerp(cDoughGold, Math.min(1, 0.34 + noiseVal * 0.48 + bellyFactor * 0.25));
        tmp.lerp(cDoughSeared, baseSeared * 0.85);
        tmp.lerp(cDoughSeared, Math.min(0.65, valley * 0.42));
        for (let c = 0; c < charSpots.length; c++) {
          const sp = charSpots[c];
          const d = Math.hypot(u - sp.u, v - sp.v);
          if (d < sp.r) {
            const w = 1 - d / sp.r;
            tmp.lerp(cChar, w * w * sp.s * 0.68);
          }
        }
        const ao = 0.74 + 0.26 * Math.min(1, ly / 0.075);
        tmp.multiplyScalar(ao);
      } else {
        // Rich liquid chilli glaze running down flanks & pooling into pleats, lighter over crispy ridge
        const streakNoise = momoFbm2(u * 8.5 + 2.7, v * 3.1 - 1.4, seed + 131) * 0.5 + 0.5;
        const pool = Math.max(
          0,
          Math.min(
            1,
            valley * 0.82 +
              bellyFactor * 0.55 +
              (1 - streakNoise) * 0.26 -
              ridgeEnv * 0.48
          )
        );
        tmp.copy(cGlazeBright).lerp(cGlazeMid, 0.35 + streakNoise * 0.42);
        tmp.lerp(cGlazeDeep, pool * 0.82);
        const jitter = 0.94 + rng() * 0.12;
        tmp.multiplyScalar(jitter);
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const row = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * row + iv;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  if (!isGlaze) {
    const bottomCenterIdx = positions.length / 3;
    positions.push(0, 0.007, slumpBias * 0.02);
    uvs.push(0.5, 0.5);
    colors.push(cDoughSeared.r * 0.72, cDoughSeared.g * 0.68, cDoughSeared.b * 0.62);
    for (let iu = 0; iu < segU; iu++) {
      const p0 = iu * row;
      const p1 = (iu + 1) * row;
      const q0 = iu * row + segV;
      const q1 = (iu + 1) * row + segV;
      indices.push(bottomCenterIdx, p1, p0);
      indices.push(bottomCenterIdx, q0, q1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  if (isGlaze) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const offset = 0.0045;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i);
      const liftMask = Math.min(1, py / 0.032);
      const px = pos.getX(i) + norm.getX(i) * offset * liftMask;
      const ny = Math.max(0.002, py + norm.getY(i) * offset * liftMask);
      const pz = pos.getZ(i) + norm.getZ(i) * offset * liftMask;
      pos.setXYZ(i, px, ny, pz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  return geo;
}

/**
 * Builds classic pale Darjeeling steamed crescent (~65 mm long × ~33 mm wide × ~25 mm tall)
 * with 12–16 fine delicate overlapping top-arc pleats converging to pinched tails, plump belly,
 * flat resting base at y = 0, and baked `aThinness` vertex attribute for wrapper subsurface translucency.
 */
function buildDarjeelingSteamedGeo(
  pleatCount: number,
  seed: number,
  segU: number,
  segV: number
): THREE.BufferGeometry {
  const paramRng = momoMulberry32(seed);
  const lenScale = 0.94 + paramRng() * 0.12; // ~0.65 units = 65 mm
  const puffW = 0.94 + paramRng() * 0.12;
  const puffH = 0.94 + paramRng() * 0.12;
  const bend = 0.17 + (paramRng() - 0.5) * 0.04;
  const asymX = (paramRng() - 0.5) * 0.025;
  const asymZ = (paramRng() - 0.5) * 0.025;
  const uOff = paramRng();
  const vOff = paramRng();

  const pleatWidths: number[] = [];
  let sumW = 0;
  for (let p = 0; p < pleatCount; p++) {
    const w = 0.82 + paramRng() * 0.36;
    pleatWidths.push(w);
    sumW += w;
  }
  const pleatEdges: number[] = [0];
  let acc = 0;
  for (let p = 0; p < pleatCount; p++) {
    acc += pleatWidths[p] / sumW;
    pleatEdges.push(acc);
  }
  const pleatAmps = Array.from({ length: pleatCount }, () => 0.80 + paramRng() * 0.38);

  const evalFinePleat = (uRaw: number): { val: number; valley: number } => {
    const u = Math.max(0, Math.min(0.9999, uRaw));
    let idx = 0;
    for (let p = 0; p < pleatCount; p++) {
      if (u <= pleatEdges[p + 1]) {
        idx = p;
        break;
      }
    }
    const u0 = pleatEdges[idx];
    const u1 = pleatEdges[idx + 1];
    const t = (u - u0) / Math.max(1e-5, u1 - u0);
    // Crisp delicate overlapping steamed fold converging smoothly
    const skewed = Math.pow(t, 0.78);
    const wave = Math.sin(skewed * Math.PI * 2 - 0.45);
    const fold = Math.abs(Math.sin(skewed * Math.PI));
    const amp = pleatAmps[idx];
    return {
      val: (wave * 0.62 + (fold - 0.5) * 0.48) * amp,
      valley: Math.max(0, -wave) * amp,
    };
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const thinnessAttr: number[] = [];
  const indices: number[] = [];

  const cSteamedCream = new THREE.Color('#f4ecdb');
  const cSteamedMid = new THREE.Color('#e9dec6');
  const cSteamedCrease = new THREE.Color('#d9cbb0');
  const tmp = new THREE.Color();

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const tailSin = Math.sin(Math.max(0.01, u * Math.PI));
    const bodyEnv = Math.pow(tailSin, 0.48);
    const endPinch = Math.pow(tailSin, 0.78);
    const arcAngle = (u - 0.5) * 1.48;
    const arcX = Math.sin(arcAngle) * 0.395 * lenScale;
    const arcZ = (1 - Math.cos(arcAngle)) * -bend * 1.9;

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const phi = v * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);

      const lowerDist = Math.min(v, 1 - v);
      const bellySag = 1.0 + Math.exp(-Math.pow((lowerDist - 0.20) / 0.14, 2)) * 0.13;
      const bellyWall = Math.exp(-Math.pow((lowerDist - 0.26) / 0.16, 2)) * endPinch;

      const crownMask = Math.exp(-Math.pow((v - 0.5) / 0.125, 2));
      const pleatMask =
        Math.sin(Math.pow(sinP, 0.75) * Math.PI * 0.5) *
        (0.22 + 0.78 * Math.exp(-Math.pow((v - 0.5) / 0.26, 2))) *
        endPinch;
      // Fine pleats lean gently inward toward top midpoint (converging toward center ridge)
      const convergeBias = (0.5 - u) * 0.08;
      const shiftedU = u + (0.5 - v) * convergeBias;
      const pl = evalFinePleat(shiftedU);

      const halfWidth = 0.168 * bodyEnv * puffW * bellySag;
      const height = 0.245 * Math.pow(tailSin, 0.40) * puffH;
      const lump = momoFbm2(u * 4.2 + 2.1, v * 3.2 - 1.4, seed + 17) * 0.011 * endPinch;

      const lx =
        arcX + Math.sin(arcAngle) * cosP * 0.018 + asymX * sinP + pl.val * 0.004 * pleatMask;
      const lz =
        arcZ +
        cosP * halfWidth +
        Math.cos(arcAngle) * (pl.val * 0.013 * pleatMask + lump * 0.65) +
        asymZ * sinP;

      let ly =
        Math.pow(sinP, 0.60) * height +
        pl.val * 0.011 * pleatMask +
        crownMask * 0.026 * endPinch +
        lump * 0.45;

      if (lowerDist < 0.075) {
        const ft = lowerDist / 0.075;
        ly *= ft * ft * (3 - 2 * ft) * 0.34;
      }
      const tailCurl = Math.pow(Math.max(0, 1 - tailSin * 2.2), 2);
      ly += tailCurl * 0.018;
      if (ly < 0.0) ly = 0.0;

      positions.push(lx, ly, lz);
      uvs.push(u + uOff, v + vOff);

      // Thinner stretched belly walls (0.65..1.0) vs thicker folded dorsal seam & pinched tail tips (0..0.18)
      const noiseVar = momoFbm2(u * 6.0 + 3.2, v * 5.0 - 2.1, seed + 97) * 0.5 + 0.5;
      const thinness = Math.max(
        0,
        Math.min(1, bellyWall * (0.78 + 0.22 * noiseVar) * (1 - crownMask * 0.85))
      );
      thinnessAttr.push(thinness);

      // Subtle warm cream albedo + delicate ambient shadow inside pleats + contact AO
      tmp.copy(cSteamedCream).lerp(cSteamedMid, (1 - crownMask) * 0.36 + noiseVar * 0.18);
      tmp.lerp(cSteamedCrease, Math.min(0.75, pl.valley * pleatMask * 0.42));
      const ao = 0.78 + 0.22 * Math.min(1, ly / 0.065);
      tmp.multiplyScalar(ao);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const row = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * row + iv;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const bottomCenterIdx = positions.length / 3;
  positions.push(0, 0.005, 0);
  uvs.push(0.5, 0.5);
  thinnessAttr.push(0.22);
  colors.push(cSteamedCrease.r * 0.86, cSteamedCrease.g * 0.84, cSteamedCrease.b * 0.80);
  for (let iu = 0; iu < segU; iu++) {
    const p0 = iu * row;
    const p1 = (iu + 1) * row;
    const q0 = iu * row + segV;
    const q1 = (iu + 1) * row + segV;
    indices.push(bottomCenterIdx, p1, p0);
    indices.push(bottomCenterIdx, q0, q1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aThinness', new THREE.Float32BufferAttribute(thinnessAttr, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createSteamedSssMaterial(opts: {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  tintScalar?: number;
}): THREE.MeshPhysicalMaterial {
  const s = opts.tintScalar ?? 1.0;
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(s, s * 0.99, s * 0.97),
    vertexColors: true,
    map: opts.map,
    normalMap: opts.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: opts.roughnessMap,
    roughness: 1.0, // roughnessMap modulates ~0.35–0.52 for damp steamed wrapper
    metalness: 0.0,
    sheen: 0.60,
    sheenRoughness: 0.56,
    sheenColor: new THREE.Color('#fff8ec'),
    clearcoat: 0.14,
    clearcoatRoughness: 0.36,
    envMapIntensity: 0.58,
  });

  mat.customProgramCacheKey = () => 'darjeeling-steamed-sss-v1';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aThinness;
        varying float vThinness;
        varying vec3 vWorldNormalSss;
        varying vec3 vWorldPosSss;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vThinness = aThinness;
        vec4 wpSss = modelMatrix * vec4(transformed, 1.0);
        vWorldPosSss = wpSss.xyz;
        vWorldNormalSss = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vThinness;
        varying vec3 vWorldNormalSss;
        varying vec3 vWorldPosSss;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Thin steamed belly lets warm pinkish-brown spiced chicken filling show subtly through
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.57, 0.49), clamp(vThinness, 0.0, 1.0) * 0.28);`
      )
      .replace(
        '#include <opaque_fragment>',
        `// Soft wrap-diffuse + backlit rim subsurface warmth for thin wheat momo wrapper
        vec3 nSss = normalize(vWorldNormalSss);
        vec3 lDirSss = normalize(vec3(-0.55, 0.72, 0.42));
        float wrapDiff = clamp((dot(nSss, lDirSss) + 0.55) / 1.55, 0.0, 1.0);
        vec3 vDirSss = normalize(cameraPosition - vWorldPosSss);
        float rimSss = pow(clamp(1.0 - max(0.0, dot(nSss, vDirSss)), 0.0, 1.0), 2.1);
        outgoingLight += vec3(0.98, 0.87, 0.73) * (wrapDiff * 0.065 + rimSss * 0.095) * (0.30 + 0.70 * vThinness);
        #include <opaque_fragment>`
      );
  };

  return mat;
}

/**
 * Shared parameterized momo geometry builder used by both the original slate `momo` plate
 * and the new `darjeelingFried` / `darjeelingSteamed` walnut-board dishes.
 */
export function createMomoPiece(
  variant: MomoPieceVariant,
  seed: number,
  options: { compact?: boolean; pleatCount?: number } = {}
): BuiltMomoGeometrySet {
  const compact = Boolean(options.compact);
  if (variant === 'plateCrescent') {
    return buildPlateMomoPair('crescent', options.pleatCount ?? 11, seed, compact);
  }
  if (variant === 'platePurse') {
    return buildPlateMomoPair('purse', options.pleatCount ?? 12, seed, compact);
  }
  if (variant === 'darjeelingFried') {
    const doughU = compact ? 48 : 88;
    const doughV = compact ? 32 : 58;
    const glazeU = compact ? 28 : 52;
    const glazeV = compact ? 20 : 34;
    const pleats = options.pleatCount ?? 9 + (Math.abs(seed) % 4); // 9–12 pleats
    return {
      doughGeo: buildDarjeelingFriedGeo(pleats, seed, doughU, doughV, false),
      glazeGeo: buildDarjeelingFriedGeo(pleats, seed, glazeU, glazeV, true),
    };
  }
  // darjeelingSteamed: 12–16 fine delicate pleats
  const doughU = compact ? 52 : 96;
  const doughV = compact ? 34 : 62;
  const pleats = options.pleatCount ?? 12 + (Math.abs(seed) % 5); // 12–16 pleats
  return {
    doughGeo: buildDarjeelingSteamedGeo(pleats, seed, doughU, doughV),
  };
}
