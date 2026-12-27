import test from 'node:test';
import assert from 'node:assert/strict';
import { FLAVOR_ORDER, type FlavorId } from '../data/flavors';
import { CAMPA_BOTTLE_MODEL_SPEC } from './proceduralModels';
import {
  BOTANICAL_FLAVORS,
  BOTANICAL_FADE_OUT_SEC,
  BOTANICAL_GPU_DISPOSE_DELAY_SEC,
  BotanicalSystemController,
  computeAirflowWorldPoints,
  evaluateBottleSdfLocal,
  evaluateColliderProfileRadiusAtY,
  extractBottleColliderSpec,
  resolveBotanicalBudget,
  resolveBottleSphereCollision,
  type BottleModelProfileSpec,
  type BottleWorldPose,
} from './botanicals';

interface FakeGpuHandle {
  id: number;
  disposed: boolean;
}

function createFakeAdapter() {
  let nextId = 1;
  const allocated: FakeGpuHandle[] = [];
  return {
    allocated,
    adapter: {
      allocate: () => {
        const h: FakeGpuHandle = { id: nextId++, disposed: false };
        allocated.push(h);
        return h;
      },
      dispose: (h: FakeGpuHandle) => {
        h.disposed = true;
      },
    },
  };
}

const STANDARD_POSE: BottleWorldPose = {
  position: { x: 0, y: -0.1, z: 0 },
  quaternion: { x: 0, y: 0, z: 0, w: 1 },
  scale: 0.68,
  turntableCenter: { x: 0, y: -1.16, z: 0 },
};

test('BOTANICAL_FLAVORS includes only campa and all other flavors spawn 0 bodies with 0 cost', () => {
  assert.deepEqual(BOTANICAL_FLAVORS, ['campa']);

  const { adapter } = createFakeAdapter();
  const controller = new BotanicalSystemController(adapter);

  const nonCampaFlavors = FLAVOR_ORDER.filter((id) => id !== 'campa');
  assert.equal(nonCampaFlavors.length, FLAVOR_ORDER.length - 1);

  for (const flavor of nonCampaFlavors) {
    const budget = resolveBotanicalBudget({
      flavor,
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: true,
    });
    assert.equal(budget.totalCount, 0, `expected 0 bodies for ${flavor}`);

    controller.step(0.016, {
      flavor,
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: true,
      pose: STANDARD_POSE,
    });
    assert.equal(controller.activeBodyCount, 0);
    assert.equal(controller.gpuMeshAllocated, false);
    assert.equal(controller.allocationsCount, 0);
  }
});

test('Single species config counts for Campa Cola across desktop, mobile/low-quality, Reduce effects, and off switch', () => {
  assert.deepEqual(
    resolveBotanicalBudget({
      flavor: 'campa',
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: true,
    }),
    { cornflowerCount: 10, forgetMeNotCount: 24, totalCount: 34 }
  );

  assert.deepEqual(
    resolveBotanicalBudget({
      flavor: 'campa',
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: true,
      inEligibleView: true,
    }),
    { cornflowerCount: 4, forgetMeNotCount: 10, totalCount: 14 }
  );

  assert.equal(
    resolveBotanicalBudget({
      flavor: 'campa',
      botanicalsEnabled: false,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: true,
    }).totalCount,
    0
  );

  assert.equal(
    resolveBotanicalBudget({
      flavor: 'campa',
      botanicalsEnabled: true,
      reduceEffects: true,
      isCompactOrLowQuality: false,
      inEligibleView: true,
    }).totalCount,
    0
  );

  assert.equal(
    resolveBotanicalBudget({
      flavor: 'campa',
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: false,
    }).totalCount,
    0
  );
});

test('Lazy allocation, 0.6s outward-gust fade, 10s GPU disposal, and clean rebuild without leaks', () => {
  const { adapter, allocated } = createFakeAdapter();
  const controller = new BotanicalSystemController(adapter);

  assert.equal(controller.allocationsCount, 0);
  assert.equal(controller.gpuMeshAllocated, false);

  // Browsing other items before Campa never allocates GPU resources
  for (const id of ['classic', 'blue', 'campaColaCan', 'biriyani'] as FlavorId[]) {
    controller.step(0.05, {
      flavor: id,
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: true,
      pose: STANDARD_POSE,
    });
  }
  assert.equal(controller.allocationsCount, 0);
  assert.equal(controller.disposalsCount, 0);

  // Entering Campa Cola lazily allocates once and spawns 34 desktop bodies (10 + 24)
  controller.step(0.016, {
    flavor: 'campa',
    botanicalsEnabled: true,
    reduceEffects: false,
    isCompactOrLowQuality: false,
    inEligibleView: true,
    pose: STANDARD_POSE,
  });
  assert.equal(controller.allocationsCount, 1);
  assert.equal(controller.gpuMeshAllocated, true);
  assert.equal(controller.activeBodyCount, 34);
  assert.equal(controller.fadeAlpha, 1);

  // Switching away fades out over 0.6s while applying outward radial gust
  const avgDistStart =
    controller.bodies.reduce((sum, b) => sum + Math.hypot(b.x, b.z), 0) /
    controller.bodies.length;

  controller.step(0.1, {
    flavor: 'campaLemon',
    botanicalsEnabled: true,
    reduceEffects: false,
    isCompactOrLowQuality: false,
    inEligibleView: true,
    pose: STANDARD_POSE,
  });
  assert.equal(controller.phase, 'fading_out');
  assert.ok(controller.fadeAlpha < 1 && controller.fadeAlpha > 0);

  // Step halfway through 0.6s fade and verify outward gust carried flowers radially outward
  for (let i = 0; i < 4; i++) {
    controller.step(0.05, {
      flavor: 'campaLemon',
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: true,
      pose: STANDARD_POSE,
    });
  }
  const avgDistDuringGust =
    controller.bodies.reduce((sum, b) => sum + Math.hypot(b.x, b.z), 0) /
    controller.bodies.length;
  assert.ok(avgDistDuringGust > avgDistStart, 'expected outward gust to carry flowers outward');

  // Finish the remaining fade duration
  for (let i = 0; i < 8; i++) {
    controller.step(0.05, {
      flavor: 'campaLemon',
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: true,
      pose: STANDARD_POSE,
    });
  }
  assert.equal(controller.phase, 'idle_waiting_disposal');
  assert.equal(controller.activeBodyCount, 0);
  assert.equal(controller.gpuMeshAllocated, true);

  // After 10s of inactivity, GPU resources are disposed
  controller.advanceIdleClock(BOTANICAL_GPU_DISPOSE_DELAY_SEC + 0.01);
  assert.equal(controller.phase, 'unallocated');
  assert.equal(controller.gpuMeshAllocated, false);
  assert.equal(controller.disposalsCount, 1);
  assert.equal(allocated[0].disposed, true);

  // Returning to Campa rebuilds cleanly and does not leak bodies across repeated switches
  for (let cycle = 0; cycle < 4; cycle++) {
    controller.step(0.016, {
      flavor: 'campa',
      botanicalsEnabled: true,
      reduceEffects: false,
      isCompactOrLowQuality: false,
      inEligibleView: true,
      pose: STANDARD_POSE,
    });
    assert.equal(controller.activeBodyCount, 34);
    assert.equal(controller.gpuMeshAllocated, true);

    // Leave for > 0.6s + 10s
    for (let t = 0; t < 15; t++) {
      controller.step(0.05, {
        flavor: 'coffee',
        botanicalsEnabled: true,
        reduceEffects: false,
        isCompactOrLowQuality: false,
        inEligibleView: true,
        pose: STANDARD_POSE,
      });
    }
    controller.advanceIdleClock(BOTANICAL_GPU_DISPOSE_DELAY_SEC);
    assert.equal(controller.gpuMeshAllocated, false);
  }

  assert.equal(controller.allocationsCount, 5);
  assert.equal(controller.disposalsCount, 5);
  assert.equal(controller.bodies.length, 0);
});

test('10,000 interior points report sdf < 0 and exterior points report sdf > 0 across 10-frustum contour', () => {
  const spec = extractBottleColliderSpec(CAMPA_BOTTLE_MODEL_SPEC);
  assert.ok(spec.frustums.length >= 8 && spec.frustums.length <= 12);

  let s = 918273;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // 10,000 random interior points strictly inside contour
  for (let i = 0; i < 10_000; i++) {
    const marginY = 0.002;
    const y = spec.minY + marginY + rand() * (spec.modelHeight - marginY * 2);
    const maxR = evaluateColliderProfileRadiusAtY(spec.frustums, y);
    const radialFrac = Math.sqrt(rand()) * 0.985;
    const angle = rand() * Math.PI * 2;
    const r = maxR * radialFrac;
    const px = Math.cos(angle) * r;
    const pz = Math.sin(angle) * r;

    const sample = evaluateBottleSdfLocal(spec, px, y, pz);
    assert.ok(sample.sdf < 0, `expected sdf < 0 at interior point (${px}, ${y}, ${pz}), got ${sample.sdf}`);
    assert.equal(sample.inside, true);
  }

  // Exterior samples along sides, waist, shoulder, above cap, and below base
  for (let i = 0; i < 1_000; i++) {
    const mode = i % 3;
    let px = 0;
    let py = 0;
    let pz = 0;
    if (mode === 0) {
      py = spec.minY + rand() * spec.modelHeight;
      const rWall = evaluateColliderProfileRadiusAtY(spec.frustums, py);
      const r = rWall + 0.015 + rand() * 0.6;
      const a = rand() * Math.PI * 2;
      px = Math.cos(a) * r;
      pz = Math.sin(a) * r;
    } else if (mode === 1) {
      py = spec.maxY + 0.01 + rand() * 0.8;
      const a = rand() * Math.PI * 2;
      const r = rand() * 0.4;
      px = Math.cos(a) * r;
      pz = Math.sin(a) * r;
    } else {
      py = spec.minY - 0.01 - rand() * 0.5;
      const a = rand() * Math.PI * 2;
      const r = rand() * 0.4;
      px = Math.cos(a) * r;
      pz = Math.sin(a) * r;
    }

    const sample = evaluateBottleSdfLocal(spec, px, py, pz);
    assert.ok(sample.sdf > 0, `expected sdf > 0 at exterior point (${px}, ${py}, ${pz}), got ${sample.sdf}`);
    assert.equal(sample.inside, false);
  }
});

test('Flower launched at bottle neck from 20 angles under world rotation never ends up inside bottle', () => {
  const spec = extractBottleColliderSpec(CAMPA_BOTTLE_MODEL_SPEC);
  // Tilted + yawed + scaled + translated bottle pose
  const yaw = 0.65;
  const pitch = 0.22;
  const cy = Math.cos(yaw * 0.5);
  const sy = Math.sin(yaw * 0.5);
  const cp = Math.cos(pitch * 0.5);
  const sp = Math.sin(pitch * 0.5);
  const rotatedPose: BottleWorldPose = {
    position: { x: 0.14, y: -0.08, z: -0.06 },
    quaternion: {
      x: cy * sp,
      y: sy * cp,
      z: -sy * sp,
      w: cy * cp,
    },
    scale: 0.72,
    turntableCenter: { x: 0.14, y: -1.16, z: -0.06 },
  };

  const flowerRadius = 0.095;
  for (let i = 0; i < 20; i++) {
    const az = (i / 20) * Math.PI * 2;
    const elev = ((i % 5) - 2) * 0.16;
    const neckWorldY = rotatedPose.position.y + spec.plumeOriginLocal.y * rotatedPose.scale;
    const startDist = 0.55;
    const pos = {
      x: rotatedPose.position.x + Math.cos(az) * Math.cos(elev) * startDist,
      y: neckWorldY + Math.sin(elev) * startDist,
      z: rotatedPose.position.z + Math.sin(az) * Math.cos(elev) * startDist,
    };
    const vel = {
      x: (rotatedPose.position.x - pos.x) * 3.8,
      y: (neckWorldY - pos.y) * 3.8,
      z: (rotatedPose.position.z - pos.z) * 3.8,
    };

    for (let step = 0; step < 30; step++) {
      const dt = 0.016;
      pos.x += vel.x * dt;
      pos.y += vel.y * dt;
      pos.z += vel.z * dt;
      resolveBottleSphereCollision(spec, rotatedPose, pos, vel, flowerRadius);
    }

    // Verify final point converted back into bottle local space is strictly outside SDF (sdf >= rLocal - eps)
    const invQ = {
      x: -rotatedPose.quaternion.x,
      y: -rotatedPose.quaternion.y,
      z: -rotatedPose.quaternion.z,
      w: rotatedPose.quaternion.w,
    };
    const dx = (pos.x - rotatedPose.position.x) / rotatedPose.scale;
    const dy = (pos.y - rotatedPose.position.y) / rotatedPose.scale;
    const dz = (pos.z - rotatedPose.position.z) / rotatedPose.scale;
    const ix = invQ.w * dx + invQ.y * dz - invQ.z * dy;
    const iy = invQ.w * dy + invQ.z * dx - invQ.x * dz;
    const iz = invQ.w * dz + invQ.x * dy - invQ.y * dx;
    const iw = -invQ.x * dx - invQ.y * dy - invQ.z * dz;
    const lx = ix * invQ.w + iw * -invQ.x + iy * -invQ.z - iz * -invQ.y;
    const ly = iy * invQ.w + iw * -invQ.y + iz * -invQ.x - ix * -invQ.z;
    const lz = iz * invQ.w + iw * -invQ.z + ix * -invQ.y - iy * -invQ.x;

    const finalSdf = evaluateBottleSdfLocal(spec, lx, ly, lz);
    const minAllowed = flowerRadius / rotatedPose.scale - 1e-3;
    assert.ok(
      finalSdf.sdf >= minAllowed,
      `angle ${i}: flower penetrated bottle (sdf=${finalSdf.sdf} < ${minAllowed})`
    );
  }
});

test('Plume and updraft fan positions derive dynamically from the bottle model profile without hardcoded heights', () => {
  const baseSpec = extractBottleColliderSpec(CAMPA_BOTTLE_MODEL_SPEC);
  const scaleFactor = 2.5;
  const scaledModelProfile: BottleModelProfileSpec = {
    physicalHeightM: CAMPA_BOTTLE_MODEL_SPEC.physicalHeightM * scaleFactor,
    petControlPoints: CAMPA_BOTTLE_MODEL_SPEC.petControlPoints.map((p) => ({
      r: p.r * scaleFactor,
      y: p.y * scaleFactor,
    })),
    labelPoints: CAMPA_BOTTLE_MODEL_SPEC.labelPoints.map((p) => ({
      r: p.r * scaleFactor,
      y: p.y * scaleFactor,
    })),
    labelEnvelope: {
      minY: CAMPA_BOTTLE_MODEL_SPEC.labelEnvelope.minY * scaleFactor,
      maxY: CAMPA_BOTTLE_MODEL_SPEC.labelEnvelope.maxY * scaleFactor,
      maxRadius: CAMPA_BOTTLE_MODEL_SPEC.labelEnvelope.maxRadius * scaleFactor,
    },
    cap: {
      tamperRingCenterY: CAMPA_BOTTLE_MODEL_SPEC.cap.tamperRingCenterY * scaleFactor,
      tamperRingMajorRadius: CAMPA_BOTTLE_MODEL_SPEC.cap.tamperRingMajorRadius * scaleFactor,
      tamperRingTubeRadius: CAMPA_BOTTLE_MODEL_SPEC.cap.tamperRingTubeRadius * scaleFactor,
      bodyCenterY: CAMPA_BOTTLE_MODEL_SPEC.cap.bodyCenterY * scaleFactor,
      bodyHeight: CAMPA_BOTTLE_MODEL_SPEC.cap.bodyHeight * scaleFactor,
      topRadius: CAMPA_BOTTLE_MODEL_SPEC.cap.topRadius * scaleFactor,
      bottomRadius: CAMPA_BOTTLE_MODEL_SPEC.cap.bottomRadius * scaleFactor,
      topChamferScale: CAMPA_BOTTLE_MODEL_SPEC.cap.topChamferScale,
      knurlScaleMax: CAMPA_BOTTLE_MODEL_SPEC.cap.knurlScaleMax,
    },
    mouthTopLocalY: CAMPA_BOTTLE_MODEL_SPEC.mouthTopLocalY * scaleFactor,
    neckRadiusLocal: CAMPA_BOTTLE_MODEL_SPEC.neckRadiusLocal * scaleFactor,
  };

  const scaledSpec = extractBottleColliderSpec(scaledModelProfile);
  assert.ok(Math.abs(scaledSpec.modelHeight - baseSpec.modelHeight * scaleFactor) < 1e-5);
  assert.ok(Math.abs(scaledSpec.plumeOriginLocal.y - baseSpec.plumeOriginLocal.y * scaleFactor) < 1e-5);
  assert.ok(Math.abs(scaledSpec.jetRadiusLocal - scaledModelProfile.neckRadiusLocal * 2) < 1e-6);

  const pose: BottleWorldPose = {
    position: { x: 1.25, y: 0.4, z: -0.3 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    scale: 1,
    turntableCenter: { x: 1.25, y: -3.5, z: -0.3 },
  };
  const airflow = computeAirflowWorldPoints(scaledSpec, pose);
  assert.ok(
    Math.abs(airflow.plumeOriginWorld.y - (pose.position.y + scaledSpec.plumeOriginLocal.y)) < 1e-5
  );
  assert.equal(airflow.updraftOriginWorld.x, pose.turntableCenter.x);
  assert.equal(airflow.updraftOriginWorld.z, pose.turntableCenter.z);
  assert.ok(airflow.updraftOriginWorld.y < pose.turntableCenter.y);
});
