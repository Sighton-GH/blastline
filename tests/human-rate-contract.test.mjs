import test from 'node:test';
import assert from 'node:assert/strict';
import { validateHumanRateOptions, assessHumanRateRuns } from '../tools/human-rate-contract.mjs';

const options = { difficulties: ['recruit', 'veteran', 'elite'], policies: ['balanced', 'ordnance', 'elemental'], inputs: ['keyboard', 'mouse', 'touch'], maxWallSeconds: 1200 };
function finishedRuns(policies = options.policies) {
  return options.difficulties.flatMap(difficulty => policies.map((policy, index) => ({ difficulty, policy, input: options.inputs[index % 3],
    censored: false, state: 'game-over', invalid: [], errors: [], motion: { video: 'full-run.mp4' }, retry: { pass: true } })));
}
const evaluate = overrides => assessHumanRateRuns({ ...options, complete: true, sourceMatchesRevision: true, toolIdentityUnchanged: true, results: finishedRuns(), errors: [], smoke: false, ...overrides });

test('full native-play acceptance requires every requested run to finish, even when minimum coverage is present', () => {
  assert.equal(evaluate({}).pass, true);
  const policies = [...options.policies, 'power'], results = finishedRuns(policies);
  results.at(-1).censored = true; results.at(-1).state = 'boss'; results.at(-1).retry = null;
  const partial = evaluate({ policies, results });
  assert.equal(partial.technicalPass, true, 'an observed timeout can remain a valid technical collection');
  assert.equal(partial.coverageComplete, true, 'the original nine complete runs satisfy minimum coverage');
  assert.equal(partial.allRequestedFinished, false);
  assert.equal(partial.pass, false, 'the extra unfinished run must not be hidden by minimum coverage');
  assert.equal(evaluate({ smoke: true }).pass, false, 'smoke never certifies a full run matrix');
  assert.equal(evaluate({ smoke: true }).technicalPass, true);
  assert.equal(evaluate({ complete: false }).pass, false);
  assert.equal(evaluate({ sourceMatchesRevision: false }).pass, false);
  assert.equal(evaluate({ toolIdentityUnchanged: false }).technicalPass, false);
  const noRetry = finishedRuns(); noRetry[0].retry = null;
  assert.equal(evaluate({ results: noRetry }).technicalPass, false);
  const aborted = finishedRuns(); aborted[0].errors.push({ kind: 'network', message: 'net::ERR_ABORTED' });
  assert.equal(evaluate({ results: aborted }).technicalPass, false);
  const duplicateBuilds = finishedRuns(); duplicateBuilds.forEach(run => { run.policy = 'balanced'; });
  assert.equal(evaluate({ results: duplicateBuilds }).coverageComplete, false);
});

test('native-play CLI rejects unknown controls and nonfinite durations before collecting gameplay', () => {
  assert.doesNotThrow(() => validateHumanRateOptions(options));
  for (const maxWallSeconds of [NaN, Infinity, -Infinity, 0, 29.9]) assert.throws(() => validateHumanRateOptions({ ...options, maxWallSeconds }), /finite/);
  for (const [key, value] of [['inputs', ['trackpad']], ['policies', ['typo']], ['difficulties', ['legendary']], ['inputs', []], ['policies', ['balanced', 'balanced']]]) {
    assert.throws(() => validateHumanRateOptions({ ...options, [key]: value }));
  }
});
