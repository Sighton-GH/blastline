// Collection rules for live native-play evidence; independent of the browser.
const DIFFICULTIES = ['recruit', 'veteran', 'elite'];
const INPUTS = ['keyboard', 'mouse', 'touch'];
const POLICIES = ['balanced', 'power', 'ordnance', 'spread', 'critPierce', 'defense', 'elemental', 'economy', 'elementalCounter', 'elementalPrepared', 'weak', 'random'];

export function validateHumanRateOptions({ difficulties, policies, inputs, maxWallSeconds }) {
  for (const [name, requested, allowed] of [['difficulties', difficulties, DIFFICULTIES], ['policies', policies, POLICIES], ['inputs', inputs, INPUTS]]) {
    if (!Array.isArray(requested) || !requested.length || requested.some(value => !allowed.includes(value))) {
      throw new Error(`Unknown or empty ${name}; choose from ${allowed.join(', ')}`);
    }
    if (new Set(requested).size !== requested.length) throw new Error(`Duplicate ${name} would misrepresent requested coverage`);
  }
  if (!Number.isFinite(maxWallSeconds) || maxWallSeconds < 30) throw new Error('--seconds must be a finite number of at least30');
}

export function assessHumanRateRuns({ complete, sourceMatchesRevision, toolIdentityUnchanged, results, errors, difficulties, policies, smoke }) {
  const finished = results.filter(run => run.censored === false && run.state === 'game-over');
  const coverageComplete = DIFFICULTIES.every(difficulty => new Set(finished.filter(run => run.difficulty === difficulty).map(run => run.policy)).size >= 3)
    && INPUTS.every(input => finished.some(run => run.input === input));
  const allRequestedFinished = results.length === difficulties.length * policies.length && finished.length === results.length;
  const technicalPass = complete && sourceMatchesRevision && toolIdentityUnchanged === true && results.length === difficulties.length * policies.length && !errors.length
    && results.every(run => Array.isArray(run.invalid) && !run.invalid.length && Array.isArray(run.errors) && !run.errors.length
      && Boolean(run.motion?.video) && (run.censored !== false || run.retry?.pass === true));
  return { technicalPass, coverageComplete, allRequestedFinished, pass: technicalPass && coverageComplete && allRequestedFinished && !smoke };
}
