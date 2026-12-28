/**
 * Dedicated Web Worker script running HibiscusSimulation off the main thread
 * using double-buffered transferable Float32Arrays (no SharedArrayBuffer).
 */

import { HibiscusSimulation, SNAPSHOT_STRIDE } from './hibiscusPhysics';
import type { QualityTier } from './config';

type WorkerInMessage =
  | { type: 'init'; itemId: string; tier: QualityTier; seed?: number; updraftW0?: number }
  | { type: 'step'; dtSec: number; canPos: [number, number, number]; canYaw: number; canPitch: number }
  | { type: 'setTier'; tier: QualityTier }
  | { type: 'setActiveItem'; itemId: string }
  | { type: 'clear' }
  | { type: 'setUpdraft'; w0: number }
  | { type: 'gust'; strength?: number }
  | { type: 'returnBuffer'; buffer: Float32Array };

let sim: HibiscusSimulation | null = null;
let spareBuffer: Float32Array | null = null;

function postSnapshot() {
  if (!sim) return;
  const count = sim.getBodies().length;
  const needed = Math.max(SNAPSHOT_STRIDE, count * SNAPSHOT_STRIDE);
  const out =
    spareBuffer && spareBuffer.length >= needed ? spareBuffer : new Float32Array(needed);
  spareBuffer = null;
  sim.writeSnapshot(out);
  (self as unknown as Worker).postMessage(
    {
      type: 'snapshot',
      count,
      simTimeSec: sim.getSimTimeSec(),
      gust: sim.getGustFactor(),
      buffer: out,
    },
    [out.buffer]
  );
}

self.addEventListener('message', (evt: MessageEvent<WorkerInMessage>) => {
  const msg = evt.data;
  if (!msg) return;
  switch (msg.type) {
    case 'init':
      sim = new HibiscusSimulation({
        itemId: msg.itemId,
        tier: msg.tier,
        seed: msg.seed,
        updraftW0: msg.updraftW0,
      });
      postSnapshot();
      break;
    case 'step':
      if (!sim) return;
      sim.canPose = {
        position: { x: msg.canPos[0], y: msg.canPos[1], z: msg.canPos[2] },
        yawRad: msg.canYaw,
        pitchRad: msg.canPitch,
      };
      sim.advance(msg.dtSec);
      postSnapshot();
      break;
    case 'setTier':
      sim?.setTier(msg.tier);
      postSnapshot();
      break;
    case 'setActiveItem':
      sim?.setActiveItem(msg.itemId);
      postSnapshot();
      break;
    case 'clear':
      sim?.clearBodies();
      postSnapshot();
      break;
    case 'setUpdraft':
      sim?.setUpdraftW0(msg.w0);
      break;
    case 'gust':
      sim?.triggerExplodeGust(msg.strength ?? 1.0);
      postSnapshot();
      break;
    case 'returnBuffer':
      spareBuffer = msg.buffer;
      break;
  }
});
