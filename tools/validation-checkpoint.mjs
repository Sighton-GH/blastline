import fs from 'node:fs';
import path from 'node:path';

// This is recovery evidence, never a completed validation report. A process
// reset must not turn a partially finished run into an apparent release pass.
export function writeValidationCheckpoint(directory, state) {
  const target = path.join(directory, 'validation-partial.json');
  const temporary = `${target}.tmp`;
  const evidence = {
    ...state,
    updatedAt: new Date().toISOString(),
    incomplete: true,
    pass: null,
    automatedFullMatrixPassed: false,
  };
  fs.writeFileSync(temporary, `${JSON.stringify(evidence, null, 2)}\n`);
  fs.renameSync(temporary, target);
  return target;
}
