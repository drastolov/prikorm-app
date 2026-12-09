import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateGuide, textFingerprint, buildSelected } from '../scripts/build-serving.mjs';
import { selectServingStage } from '../js/serving.js';

test('age selection keeps restrictions and does not extend finite age ranges', () => {
  const g = {stages:[{id:'restriction',minMonths:6,maxMonths:12,recommendationStatus:'withheld'},{id:'later',minMonths:12,maxMonths:24}]};
  assert.equal(selectServingStage(g,6).id,'restriction');
  assert.equal(selectServingStage(g,12).id,'later');
  assert.equal(selectServingStage(g,24).id,'later');
  assert.equal(selectServingStage(g,25),null);
  assert.equal(selectServingStage(g,5),null);
  assert.equal(selectServingStage(g,null).id,'restriction');
});

test('visual review can use a documented video but not an unviewed caption', () => {
  const g=rice();
  g.visualReferenceReview.imageUrls=[];
  g.visualReferenceReview.videos=[{pageUrl:g.source.url,caption:'Source clip',observedFrames:['00:01']}];
  validateGuide(g);
  g.visualReferenceReview.videos[0].observedFrames=[];
  assert.throws(()=>validateGuide(g),/missing visual source review/);
});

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
