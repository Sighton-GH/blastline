# Rejected lamp-cache experiment

This is historical experiment material, **not production code**. The live game keeps its vector lamp renderer. Do not import these fixtures from `src/` or describe their timing as a current release result.

The first pair preserved the lamp appearance but gave mixed timing. The alternating follow-up showed higher Canvas finalization cost for cached lamps: 43.923 ms pooled mean against 40.269 ms for the original vector artwork. The small and inconsistent submission saving did not justify adding 874,373 cached pixels. The complete raw evidence and reviewed screenshots are retained in:

- `docs/visual-audit/recovery-2026-12-07/lamps-2026-12-07T21-49-21-472Z/`
- `docs/visual-audit/recovery-2026-12-07/lamp-alternating-2026-12-07T21-54-06-356Z-6381904ccb91/`

## Exact replay without changing the live game

`experiment.json` records the baseline ancestor, prototype identity and expected byte hashes. `game.js.fixture` and `lamp-sprites.mjs.fixture` are the exact rejected prototype bytes. They are stored with a non-runtime extension and only served by the experiment harness.

`tools/lamp-experiment-fixture.mjs` loads the baseline runtime tree from the reachable ancestor `3237d9d00fd488c9b76b63f516ed9ee6b6c81b90` using `git cat-file`, then builds the prototype in memory by replacing its game module and adding the archived lamp module. It checks the entire resulting runtime manifest against the original recorded SHA-256. It does not read the current production assets or source as a substitute for the historical ones, alter the worktree, or depend on keeping the rejected branch alive. A clone must contain the stated baseline Git history.

After installing the declared Playwright dependency/browser, replay with:

```bash
node tools/lamp-render-validation.mjs
node tools/lamp-render-validation.mjs --pixels-only
node tools/lamp-alternating-diagnostic.mjs
```

`BLASTLINE_CHROMIUM_PATH` selects a separate supported Chromium executable. Run these browser jobs in isolation when comparing timing. Every replay creates a new dated evidence directory. The alternating harness visibly labels its frozen diagnostic scene and marks every case ineligible for acceptance. Historical reports are never overwritten.

The archival loader has been verified to reproduce the original prototype runtime hash exactly: `0f902f9fbe3f9430d0675f9e71f1539d9fec892fbd20c27be0765943737c9dae` across 114 files. Moving the fixtures did not require a second performance claim; byte identity is checked before any future browser opens.
