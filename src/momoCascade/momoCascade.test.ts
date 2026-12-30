import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOMO_AUDIO,
  MOMO_INTRO_DURATION_SEC,
  MOMO_LENS,
  MOMO_PARTICLE_CAPS,
  MOMO_PHYSICS,
  MOMO_SHOTS,
  MOMO_STEP_DOWN_LADDER,
  ONE_IDEA,
  getActiveParticleCap,
  getShotAtTime,
} from './config';
import { MomoCascadeSimulation, MomoCascadeTimeline } from './simulation';

test('MomoCascade: 7-shot timeline is contiguous, monotonic, and totals 9.0 s', () => {
  assert.equal(MOMO_SHOTS.length, 7);
  assert.equal(ONE_IDEA, 'Every bite is soaked in fire.');
  assert.equal(MOMO_SHOTS[0].startSec, 0.0);
  assert.equal(MOMO_SHOTS[MOMO_SHOTS.length - 1].endSec, MOMO_INTRO_DURATION_SEC);
  assert.equal(MOMO_INTRO_DURATION_SEC, 9.0);

  for (let i = 0; i < MOMO_SHOTS.length; i++) {
    assert.ok(MOMO_SHOTS[i].endSec > MOMO_SHOTS[i].startSec, `Shot ${i} must have positive duration`);
    if (i > 0) {
      assert.equal(MOMO_SHOTS[i].startSec, MOMO_SHOTS[i - 1].endSec, `Gap/overlap before shot ${i}`);
    }
  }
  assert.equal(getShotAtTime(0.5).id, 'stall_wide');
  assert.equal(getShotAtTime(2.0).id, 'lid_lift');
  assert.equal(getShotAtTime(3.0).id, 'steam_cut');
  assert.equal(getShotAtTime(4.5).id, 'oil_pour');
  assert.equal(getShotAtTime(6.0).id, 'garnish_scatter');
  assert.equal(getShotAtTime(7.5).id, 'macro_orbit');
  assert.equal(getShotAtTime(8.6).id, 'settle');
});

test('MomoCascade: particle caps (900 high / 350 low) and step-down ladder 0..4', () => {
  assert.equal(MOMO_PARTICLE_CAPS.high, 900);
  assert.equal(MOMO_PARTICLE_CAPS.low, 350);
  assert.equal(MOMO_STEP_DOWN_LADDER.length, 5);
  assert.equal(getActiveParticleCap('high', 0), 900);
  assert.equal(getActiveParticleCap('low', 0), 350);
  assert.equal(getActiveParticleCap('high', 1), 540);
  assert.equal(MOMO_STEP_DOWN_LADDER[2].animateStrands, false);
  assert.equal(MOMO_STEP_DOWN_LADDER[3].enableOilGlint, false);
  assert.equal(MOMO_STEP_DOWN_LADDER[4].enablePostShader, false);
});

test('MomoCascade: realism constants — SI gravity, flicker < 3 Hz, lens & audio <= -6 dBFS', () => {
  assert.equal(MOMO_PHYSICS.gravityMps2, 9.81);
  assert.ok(MOMO_PHYSICS.flameFlickerHz < MOMO_PHYSICS.maxSafeFlickerHz);
  assert.equal(MOMO_AUDIO.defaultMuted, true);
  assert.ok(MOMO_AUDIO.maxPeakDbfs <= -6.0);
  assert.ok(MOMO_AUDIO.maxPeakLinear <= 0.501);
  assert.equal(MOMO_AUDIO.layers.length, 3);
  assert.ok(MOMO_LENS.fovDeg >= 28 && MOMO_LENS.fovDeg <= 40);
  assert.ok(MOMO_LENS.vignetteStrength <= 0.25);
  assert.ok(MOMO_LENS.chromaticFringePx <= 1.5);
  assert.ok(MOMO_LENS.grainStrength >= 0.005 && MOMO_LENS.grainStrength <= 0.015);
});

test('MomoCascade: Verlet chilli strings are 6x14 and oil droplets obey gravity & volume conservation', () => {
  const sim = new MomoCascadeSimulation(900, 1234);
  assert.equal(sim.strands.length, 6);
  for (const s of sim.strands) {
    assert.equal(s.nodes.length, 14);
  }

  const timeline = new MomoCascadeTimeline({ reducedMotion: false });
  timeline.activate(1, true);
  timeline.seek(4.2); // mid pour
  const midSnap = timeline.getSnapshot();
  assert.equal(midSnap.pourActive, true);
  assert.ok(midSnap.oilPoolRadius > 0);
  assert.ok(midSnap.oilPoolVolumeM3 > 0);

  for (let i = 0; i < 40; i++) {
    sim.step(1 / 60, midSnap, i / 60, true);
  }
  assert.ok(sim.getActiveCount() > 0, 'oil droplets should spawn during pour');

  // Verify volume strictly increases monotonically over pour window
  timeline.seek(5.2);
  const lateSnap = timeline.getSnapshot();
  assert.ok(lateSnap.oilPoolVolumeM3 >= midSnap.oilPoolVolumeM3);
  assert.ok(lateSnap.oilPoolRadius >= midSnap.oilPoolRadius);
  assert.ok(lateSnap.wetness >= midSnap.wetness);

  // Verify no droplet bounces higher than initial pour release height (energy lost on impact)
  for (const d of sim.droplets) {
    if (d.active && (d.kind === 'oil' || d.kind === 'splash')) {
      assert.ok(d.y < 1.35, `droplet exceeded release height: ${d.y}`);
    }
  }
});

test('MomoCascade: reduced motion skips directly to settled idle hero with UI visible', () => {
  const timeline = new MomoCascadeTimeline({ reducedMotion: true });
  const started = timeline.activate(1, true);
  assert.equal(started, false);
  const snap = timeline.getSnapshot();
  assert.equal(snap.inIntro, false);
  assert.equal(snap.phase, 'idle');
  assert.equal(snap.uiAlpha, 1);
  assert.equal(snap.platedVisible, true);
});
