import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SPIRIT_GLASS_DIMENSIONS_MM } from '../../data/spiritConfig';

/** Convert millimeters to scene units (100 mm = 1 scene unit). */
export const MM_TO_UNIT = 0.01;

function smoothLatheSeamNormals(
  geo: THREE.BufferGeometry,
  radialSegments: number,
  profileCount: number
) {
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  if (!norm) return;
  for (let p = 0; p < profileCount; p++) {
    const i0 = p;
    const i1 = radialSegments * profileCount + p;
    if (i1 >= norm.count) break;
    const nx = (norm.getX(i0) + norm.getX(i1)) * 0.5;
    const ny = (norm.getY(i0) + norm.getY(i1)) * 0.5;
    const nz = (norm.getZ(i0) + norm.getZ(i1)) * 0.5;
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
}

/**
 * Heavy-base rocks tumbler:
 * 95 mm tall, 75 mm rim OD, 62 mm base OD, 2.5 mm wall, 15 mm thick beveled crystal base.
 * Adds subtle 12-facet optical flutes along the lower crystal base so key/rim light refracts naturally.
 */
export function buildTumblerGlassGeometry(radialSegments: number = 72): THREE.BufferGeometry {
  const {
    outerHeight,
    rimOuterDiameter,
    baseOuterDiameter,
    baseThickness,
    cavityInnerBaseRadius,
    cavityInnerTopRadius,
  } = SPIRIT_GLASS_DIMENSIONS_MM;

  const H = outerHeight * MM_TO_UNIT; // 0.95
  const rBase = (baseOuterDiameter * 0.5) * MM_TO_UNIT; // 0.31
  const rRim = (rimOuterDiameter * 0.5) * MM_TO_UNIT; // 0.375
  const yBase = baseThickness * MM_TO_UNIT; // 0.15
  const rInBase = cavityInnerBaseRadius * MM_TO_UNIT; // 0.285
  const rInRim = cavityInnerTopRadius * MM_TO_UNIT; // 0.35

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.008), // slight center punt lift
    new THREE.Vector2(rBase * 0.72, 0.006),
    new THREE.Vector2(rBase * 0.92, 0.0), // resting foot contact ring
    new THREE.Vector2(rBase * 0.98, 0.012), // bottom bevel chamfer
    new THREE.Vector2(rBase * 1.005, 0.045),
    new THREE.Vector2(rBase + (rRim - rBase) * 0.18, yBase),
    new THREE.Vector2(rBase + (rRim - rBase) * 0.48, H * 0.48),
    new THREE.Vector2(rBase + (rRim - rBase) * 0.82, H * 0.82),
    new THREE.Vector2(rRim, H - 0.014),
    new THREE.Vector2(rRim - 0.006, H), // smooth rounded lip outer
    new THREE.Vector2((rRim + rInRim) * 0.5, H + 0.002),
    new THREE.Vector2(rInRim + 0.004, H), // smooth rounded lip inner
    new THREE.Vector2(rInRim, H - 0.014),
    new THREE.Vector2(rInBase + (rInRim - rInBase) * 0.55, yBase + (H - yBase) * 0.55),
    new THREE.Vector2(rInBase + 0.004, yBase + 0.018), // inner floor fillet
    new THREE.Vector2(rInBase * 0.84, yBase + 0.002),
    new THREE.Vector2(0.0, yBase),
  ];

  const geo = new THREE.LatheGeometry(pts, radialSegments, 0, Math.PI * 2);

  // Sculpt subtle 12-facet crystal prism flutes into the lower 30 mm outer glass wall
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.27 && y >= 0.015 && y <= 0.36) {
      const ang = Math.atan2(z, x);
      const fluteBlend = Math.sin(Math.min(1, (y - 0.015) / 0.345) * Math.PI);
      const facet = Math.cos(ang * 12) * 0.0042 * fluteBlend;
      const scale = (r + facet) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }

  smoothLatheSeamNormals(geo, radialSegments, pts.length);
  return geo;
}

export interface MorphableLiquidColumn {
  geometry: THREE.BufferGeometry;
  setLevelMm: (levelMm: number) => void;
}

/**
 * Creates a zero-allocation morphable liquid volume inside the tumbler cavity
 * with subtle capillary concave meniscus curl at the wall edge.
 */
export function createMorphableLiquidColumn(radialSegments: number = 64): MorphableLiquidColumn {
  const {
    baseThickness,
    cavityHeight,
    cavityInnerBaseRadius,
    cavityInnerTopRadius,
  } = SPIRIT_GLASS_DIMENSIONS_MM;

  const yFloor = baseThickness * MM_TO_UNIT + 0.0015;
  const maxCavH = cavityHeight * MM_TO_UNIT;
  const rBase = cavityInnerBaseRadius * MM_TO_UNIT - 0.0015;
  const rTopMax = cavityInnerTopRadius * MM_TO_UNIT - 0.0015;

  // Profile fractions along column height:
  // 0: center floor, 1: outer floor, 2: lower mid wall, 3: upper mid wall,
  // 4: meniscus outer lip, 5: meniscus inner curve, 6: center top surface
  const profileLen = 7;
  const dummyPts: THREE.Vector2[] = Array.from(
    { length: profileLen },
    (_, i) => new THREE.Vector2(i === 0 || i === 6 ? 0 : rBase, yFloor + i * 0.05)
  );
  const geometry = new THREE.LatheGeometry(dummyPts, radialSegments, 0, Math.PI * 2);
  const pos = geometry.attributes.position;

  const setLevelMm = (levelMm: number) => {
    const hUnit = Math.max(0.06, Math.min(maxCavH - 0.04, levelMm * MM_TO_UNIT));
    const rAtH = rBase + ((rTopMax - rBase) * hUnit) / maxCavH;
    const meniscusLift = 0.011;

    const pR = [
      0.0,
      rBase * 0.992,
      rBase + (rAtH - rBase) * 0.4,
      rBase + (rAtH - rBase) * 0.85,
      rAtH,
      rAtH * 0.88,
      0.0,
    ];
    const pY = [
      yFloor,
      yFloor + 0.002,
      yFloor + hUnit * 0.4,
      yFloor + hUnit * 0.85,
      yFloor + hUnit + meniscusLift,
      yFloor + hUnit + 0.001,
      yFloor + hUnit,
    ];

    for (let s = 0; s <= radialSegments; s++) {
      const ang = (s / radialSegments) * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      for (let p = 0; p < profileLen; p++) {
        const idx = s * profileLen + p;
        // LatheGeometry maps angle along +Z/+X -> x = r * sin(phi), z = r * cos(phi)
        pos.setXYZ(idx, pR[p] * sinA, pY[p], pR[p] * cosA);
      }
    }
    pos.needsUpdate = true;
    smoothLatheSeamNormals(geometry, radialSegments, profileLen);
  };

  setLevelMm(38);
  return { geometry, setLevelMm };
}

/**
 * Heavy-base craft spirit bottle (300 mm tall, 70 mm diameter, fluted bottom ribs,
 * sloped shoulder, slender neck & pouring collar).
 */
export function buildBottleGlassGeometry(radialSegments: number = 64): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.06), // deep crystal punt
    new THREE.Vector2(0.18, 0.04),
    new THREE.Vector2(0.28, 0.0), // heavy foot ring
    new THREE.Vector2(0.325, 0.018), // bottom chamfer
    new THREE.Vector2(0.345, 0.08),
    new THREE.Vector2(0.35, 0.25),
    new THREE.Vector2(0.35, 0.68), // top of lower fluted zone
    new THREE.Vector2(0.35, 1.62), // straight cylindrical body / label zone
    new THREE.Vector2(0.335, 1.78), // shoulder curve start
    new THREE.Vector2(0.265, 1.98),
    new THREE.Vector2(0.17, 2.16),
    new THREE.Vector2(0.132, 2.28), // neck base
    new THREE.Vector2(0.128, 2.74), // slender neck
    new THREE.Vector2(0.145, 2.81), // collar lip
    new THREE.Vector2(0.142, 2.94),
    new THREE.Vector2(0.128, 2.98),
    new THREE.Vector2(0.095, 2.98), // inner bore
    new THREE.Vector2(0.095, 2.24),
    new THREE.Vector2(0.28, 1.75),
    new THREE.Vector2(0.31, 0.24),
    new THREE.Vector2(0.26, 0.16),
    new THREE.Vector2(0.0, 0.16),
  ];

  const geo = new THREE.LatheGeometry(pts, radialSegments, 0, Math.PI * 2);

  // Subtle vertical fluting on lower bottle heel (y = 0.08 .. 0.62)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.31 && y >= 0.07 && y <= 0.64) {
      const ang = Math.atan2(z, x);
      const blend = Math.sin(((y - 0.07) / 0.57) * Math.PI);
      const rib = Math.cos(ang * 16) * 0.0055 * blend;
      const scale = (r + rib) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }

  smoothLatheSeamNormals(geo, radialSegments, pts.length);
  return geo;
}

/**
 * Bottle internal ~70% spirit fill volume with gentle convex shoulder glow & concave meniscus.
 */
export function buildBottleLiquidGeometry(radialSegments: number = 48): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.165),
    new THREE.Vector2(0.26, 0.168),
    new THREE.Vector2(0.306, 0.25),
    new THREE.Vector2(0.306, 1.62),
    new THREE.Vector2(0.282, 1.78),
    new THREE.Vector2(0.235, 1.92), // ~70% fill level at lower shoulder
    new THREE.Vector2(0.228, 1.934), // meniscus lip
    new THREE.Vector2(0.19, 1.92),
    new THREE.Vector2(0.0, 1.918),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegments, 0, Math.PI * 2);
  smoothLatheSeamNormals(geo, radialSegments, pts.length);
  return geo;
}

/**
 * Curved cream paper bottle label patch with ~1.2 deg hand-applied tilt
 * and a subtle outward corner curl at the upper-right edge.
 */
export function buildBottleLabelGeometry(): THREE.BufferGeometry {
  const radius = 0.3525;
  const height = 0.84;
  const arcRad = Math.PI * 0.82; // ~148 degrees front wrap
  const segX = 28;
  const segY = 14;

  const geo = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    segX,
    segY,
    true,
    -arcRad * 0.5,
    arcRad
  );

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); // 0..1 left -> right
    const v = uv.getY(i); // 0..1 bottom -> top
    // Subtle corner curl at upper-right corner (u > 0.78, v > 0.72)
    const curlU = Math.max(0, (u - 0.74) / 0.26);
    const curlV = Math.max(0, (v - 0.68) / 0.32);
    const curlAmt = curlU * curlU * curlV * curlV * 0.011;
    if (curlAmt > 0) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z) || radius;
      const scale = (r + curlAmt) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Matte black ribbed screw cap + lower tamper-evident collar ring.
 */
export function buildBottleCapGeometry(radialSegments: number = 48): {
  capGeo: THREE.BufferGeometry;
  tamperRingGeo: THREE.BufferGeometry;
} {
  const capGeo = new THREE.CylinderGeometry(0.146, 0.148, 0.25, radialSegments, 8);
  const pos = capGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.12 && y < 0.10 && y > -0.105) {
      const ang = Math.atan2(z, x);
      const rib = Math.sin(ang * 36) * 0.0032;
      const scale = (r + rib) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  capGeo.computeVertexNormals();

  const tamperRingGeo = new THREE.CylinderGeometry(0.151, 0.153, 0.048, radialSegments, 1);
  return { capGeo, tamperRingGeo };
}

/**
 * 24 mm hand-cut crystal ice cube with gentle seeded organic melt irregularity.
 */
export function buildIceCubeGeometry(seedIndex: number): THREE.BufferGeometry {
  const side = SPIRIT_GLASS_DIMENSIONS_MM.iceCubeSideMm * MM_TO_UNIT; // 0.24
  const geo = new RoundedBoxGeometry(side, side, side, 3, 0.024);
  const pos = geo.attributes.position;
  const phase = seedIndex * 1.97;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const melt =
      Math.sin(x * 16 + phase) * 0.0045 +
      Math.cos(y * 14 - phase * 0.7) * 0.004 +
      Math.sin(z * 18 + phase * 1.3) * 0.004;
    // Slight concave melt dimple near faces
    const ax = Math.abs(x) / (side * 0.5);
    const ay = Math.abs(y) / (side * 0.5);
    const az = Math.abs(z) / (side * 0.5);
    const faceMelt = Math.max(0, 1 - (ax + ay + az - 1.0)) * 0.006;
    pos.setXYZ(i, x * (1 + melt) - Math.sign(x) * faceMelt, y * (1 + melt), z * (1 + melt));
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildIceFrostCoreGeometry(): THREE.BufferGeometry {
  const geo = new RoundedBoxGeometry(0.135, 0.135, 0.135, 2, 0.032);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const w = 1 + 0.14 * Math.sin(x * 24 + y * 19) * Math.cos(z * 21);
    pos.setXYZ(i, x * w, y * w, z * w);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lime wheel notched slice geometry + outer rind ring for Gin garnish.
 */
export function buildLimeWheelGeometries(): {
  pulpDiscGeo: THREE.BufferGeometry;
  rindGeo: THREE.BufferGeometry;
} {
  // Partial circle (330 degrees) so a crisp wedge notch straddles the glass rim
  const pulpDiscGeo = new THREE.CylinderGeometry(
    0.168,
    0.168,
    0.024,
    36,
    1,
    false,
    0.26,
    Math.PI * 2 - 0.52
  );
  // Outer green lime rind collar
  const rindGeo = new THREE.CylinderGeometry(
    0.175,
    0.175,
    0.027,
    36,
    1,
    true,
    0.26,
    Math.PI * 2 - 0.52
  );
  return { pulpDiscGeo, rindGeo };
}

export function buildJuniperBerryGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.038, 16, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    // Subtle 3-lobed juniper berry seam crown
    const lobe = 1 + 0.06 * Math.cos(ang * 3) * (1 - Math.abs(y) / 0.04);
    pos.setXYZ(i, x * lobe, y * 0.92, z * lobe);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildDryLeafGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.18, 0.36, 4, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / 0.09;
    const v = (pos.getY(i) + 0.18) / 0.36;
    const widthProfile = Math.sin(Math.pow(Math.max(0, Math.min(1, v)), 0.7) * Math.PI);
    const curl = Math.sin(v * Math.PI) * 0.028 + Math.abs(u) * 0.015;
    pos.setXYZ(i, u * 0.09 * widthProfile, pos.getY(i), curl);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}
