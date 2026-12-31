import test from 'node:test';
import assert from 'node:assert/strict';
import { CIPHER_GLYPHS, evaluateScrambleFrame } from './scrambleTextMath';

test('evaluateScrambleFrame scrambles all non-space characters during initial burst', () => {
  const frames = evaluateScrambleFrame('Resutoran', 0.1, 2, 1);
  assert.equal(frames.length, 9);
  for (const cell of frames) {
    assert.equal(cell.scrambled, true);
    assert.ok((CIPHER_GLYPHS as readonly string[]).includes(cell.char));
  }
  const uniqueChars = new Set(frames.map((c) => c.char));
  assert.ok(uniqueChars.size >= 5);
});

test('evaluateScrambleFrame resolves characters left-to-right mid-decode', () => {
  const frames = evaluateScrambleFrame('Resutoran', 0.64, 5, 0);
  // (0.64 - 0.28) / 0.72 = 0.5 -> floor(0.5 * 9) = 4 locked chars ('R','e','s','u')
  assert.equal(frames.slice(0, 4).map((f) => f.char).join(''), 'Resu');
  assert.equal(frames.slice(0, 4).every((f) => !f.scrambled), true);
  assert.equal(frames.slice(4).every((f) => f.scrambled), true);
});

test('evaluateScrambleFrame settles cleanly to target text at progress=1', () => {
  const frames = evaluateScrambleFrame('Resutoran', 1, 9, 3);
  assert.equal(frames.map((f) => f.char).join(''), 'Resutoran');
  assert.equal(frames.every((f) => !f.scrambled), true);
});

test('evaluateScrambleFrame preserves spaces without scrambling', () => {
  const frames = evaluateScrambleFrame('A B', 0, 0, 0);
  assert.equal(frames[1].char, ' ');
  assert.equal(frames[1].scrambled, false);
  assert.equal(frames[0].scrambled, true);
  assert.equal(frames[2].scrambled, true);
});
