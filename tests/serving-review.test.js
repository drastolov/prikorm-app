import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateGuide, textFingerprint, buildSelected } from '../scripts/build-serving.mjs';

const rice = () => JSON.parse(readFileSync(new URL('../content/serving/guides/p84.json', import.meta.url), 'utf8'));
test('review gate accepts the reviewed rice and rejects stale text', () => {
  const g = rice();
  validateGuide(g);
  g.stages[0].summary += ' changed';
  assert.throws(() => validateGuide(g), /text changed since review/);
});
test('review gate rejects a replaced image even with unchanged dimensions', () => {
  const g = rice();
  const bytes = Buffer.from(readFileSync(new URL('../' + g.image, import.meta.url)));
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => validateGuide(g, () => bytes), /image changed since review/);
});
test('legacy approval and unsupported serving forms cannot pass the review gate', () => {
  const g = rice();
  g.releaseStatus = 'editorial-reviewed';
  assert.throws(() => validateGuide(g), /release not approved/);
  g.releaseStatus = 'ready-for-preview';
  g.stages[0].selectedImageForms.push('unsupported form');
  g.review.textHash = textFingerprint(g);
  assert.throws(() => validateGuide(g), /unsupported selected form/);
});
test('implicit full catalogue build is blocked without touching runtime data', () => {
  const file = new URL('../js/serving.js', import.meta.url);
  const before = readFileSync(file);
  assert.throws(() => buildSelected([]), /Specify unique reviewed product IDs/);
  assert.deepEqual(readFileSync(file), before);
});
