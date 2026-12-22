import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCombatFeedback, feedbackText, combatBannerLayout, celebrationBannerLayout } from '../src/combat-feedback.mjs';
import { createProjection, roadHalfWidthAtRow } from '../src/projection.mjs';

test('landscape announcements remain outside the projected firing road and below their HUD', () => {
  for (const [width, height, top, bottom] of [
    [568, 320, 110, 193], [664, 390, 110, 193], [800, 360, 110, 193],
    [844, 390, 110, 193], [932, 430, 110, 193], [1024, 768, 124, 226],
    [1280, 720, 124, 226], [1365, 768, 76, 178], [1440, 900, 76, 178], [1920, 1080, 76, 178],
  ]) {
    const projection = createProjection(width, height);
    const bounds = combatBannerLayout(projection, { left: 18, right: 298, top, bottom });
    assert.ok(bounds.width >= 150, `${width}: readable card width`);
    assert.ok(bounds.left >= 8 && bounds.left + bounds.width <= width - 8);
    assert.ok(bounds.top >= 0 && bounds.top + bounds.height <= height);
    const half = roadHalfWidthAtRow(projection, bounds.top + bounds.height);
    if (height <= 560) assert.ok(bounds.left >= width / 2 + half + 10, `${width}: right water`);
    else {
      assert.ok(bounds.left + bounds.width <= width / 2 - half - 10, `${width}: left water`);
      assert.ok(bounds.top >= bottom + 8, `${width}: boss HUD gap`);
    }
  }
});

test('celebrations sit centred, on screen and below the HUD on every layout', () => {
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [844, 390], [1365, 768], [3840, 2160]]) {
    const box = celebrationBannerLayout(createProjection(width, height));
    assert.ok(Math.abs(box.left * 2 + box.width - width) < 1e-9);
    assert.ok(box.left >= 16 && box.top > 66 && box.top + box.height < height * .62, `${width}x${height}`);
  }
});

test('dense feedback retains the exact point and casualty totals without duplicate labels', () => {
  const points = { feedbackKey:'points:1', feedbackValue:18, mergeUntil:.24, life:.5 };
  const loss = { feedbackKey:'loss', feedbackValue:2, mergeUntil:.24, life:.5 };
  const list = [points, loss];
  for (const value of [12, 18, 26, 54]) assert.equal(mergeCombatFeedback(list, 'points:1', value, .1), points);
  mergeCombatFeedback(list, 'loss', 3, .2);
  assert.equal(feedbackText('points', points.feedbackValue), '+128 POINTS');
  assert.equal(feedbackText('loss', loss.feedbackValue), '−5 SQUAD');
  assert.equal(list.length, 2);
  assert.equal(feedbackText('plates', 7), 'PLATES −7');
  assert.equal(feedbackText('breach', 12), 'BREACH ×12');
});

test('new groups, expired bursts and reused dead floaters cannot absorb unrelated feedback', () => {
  const list = [{ feedbackKey:'points:1', feedbackValue:18, mergeUntil:.24, life:.5 },
    { feedbackKey:'loss', feedbackValue:90, mergeUntil:10, life:0 }];
  assert.equal(mergeCombatFeedback(list, 'points:0', 5, .1), null);
  assert.equal(mergeCombatFeedback(list, 'points:1', 5, .25), null);
  assert.equal(mergeCombatFeedback(list, 'loss', 5, .1), null);
  assert.equal(mergeCombatFeedback(list, 'points:1', NaN, .1), null);
  assert.equal(list[0].feedbackValue, 18);
});
