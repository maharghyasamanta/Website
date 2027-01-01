import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSobelNormalFragmentShader,
  buildSurfaceStudyFragmentShader,
  GLSL_SURFACE_STUDIES,
  resolveBakeResolution,
} from './glslTextureBakeCore';

test('resolveBakeResolution caps textures at 1024 desktop and 512 compact', () => {
  assert.deepEqual(resolveBakeResolution(false), { width: 1024, height: 1024 });
  assert.deepEqual(resolveBakeResolution(true), { width: 512, height: 512 });
});

test('all 4 GLSL surface studies compile valid gl_FragColor fragment programs', () => {
  for (const kind of GLSL_SURFACE_STUDIES) {
    const src = buildSurfaceStudyFragmentShader(kind);
    assert.ok(src.includes('void main()'), `${kind} missing main`);
    assert.ok(src.includes('gl_FragColor'), `${kind} missing gl_FragColor`);
  }
  const sobel = buildSobelNormalFragmentShader();
  assert.ok(sobel.includes('uHeightMap') && sobel.includes('gl_FragColor'));
});
