import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIAL_LAB_PORTS,
  bakeMaterial,
  disposeMaterialLabCache,
  getMaterialLabCacheSize,
  makeMaterialCacheKey,
  resolveMaterialLabSize,
  runTimeSlicedBakeQueue,
} from './index';

describe('materialLab', () => {
  it('builds deterministic cache keys and responsive resolutions', () => {
    assert.equal(makeMaterialCacheKey('copperHammered', 3, 1024), 'copperHammered:s3:1024');
    assert.notEqual(
      makeMaterialCacheKey('copperHammered', 1, 1024),
      makeMaterialCacheKey('copperHammered', 2, 1024)
    );
    assert.equal(resolveMaterialLabSize(false), 1024);
    assert.equal(resolveMaterialLabSize(true), 512);
  });

  it('registers all 9 MIT-credited GLSL ES 3.00 ports with valid roughness bounds', () => {
    const ids = Object.keys(MATERIAL_LAB_PORTS);
    assert.equal(ids.length, 9);
    for (const [id, port] of Object.entries(MATERIAL_LAB_PORTS)) {
      assert.equal(port.id, id);
      assert.equal(port.license, 'MIT');
      assert.ok(port.sourceFiles.length >= 1);
      assert.ok(port.defaultRoughnessRange[0] < port.defaultRoughnessRange[1]);
      assert.ok(port.heightFragmentShader.includes('fragColor'));
      assert.ok(port.albedoRoughnessFragmentShader.includes('fragColor'));
    }
  });

  it('falls back cleanly when renderer is null or isSoftwareGl is true', () => {
    assert.equal(bakeMaterial(null, 'copperHammered'), null);
    assert.equal(
      bakeMaterial({} as never, 'copperHammered', { isSoftwareGl: true }),
      null
    );
    assert.equal(getMaterialLabCacheSize(), 0);
    assert.equal(disposeMaterialLabCache(), 0);
  });

  it('respects the 8 ms time-sliced queue budget', () => {
    let clock = 0;
    const ran: number[] = [];
    const queue = [
      () => {
        ran.push(1);
        clock += 5;
      },
      () => {
        ran.push(2);
        clock += 4;
      },
      () => {
        ran.push(3);
        clock += 2;
      },
    ];
    const count = runTimeSlicedBakeQueue(queue, () => clock, 8);
    assert.equal(count, 2);
    assert.deepEqual(ran, [1, 2]);
    assert.equal(queue.length, 1);
  });
});
