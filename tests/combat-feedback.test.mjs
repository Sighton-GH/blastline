import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCombatFeedback, feedbackText } from '../src/combat-feedback.mjs';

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
