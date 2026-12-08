# Swept collision bounds must enclose the actual narrow phase

## Confirmed defect

The spatial index bounded each enemy endpoint using that endpoint's own projected radii. The swept collision function deliberately uses the larger of the current and previous radii at both endpoints. A growing or shrinking projected body could therefore extend slightly outside its indexed envelope. At a cell boundary, the broad phase returned no candidate even when the unchanged narrow phase reported a contact.

Four fixed reproductions use the real production projection and collision functions at 1365×768, 390×844, 320×568 and 844×390. A grunt advances by 0.002 world depth in a fixed step, and an ordinary radius-0.004 round travels upward by 0.02. Every body is fully eligible even with a conservative full-width 140px HUD and the ordinary 18px safety margin. The narrow-phase contact is `t=0`; the old grid returns no hit. Actual production `rebuildBuckets()` plus `collidePlayerBullets()` leave HP at 10 instead of applying the intended three damage.

`tests/fixtures/swept-boundary-cases.json` preserves the precise input values and original observed bounds. `swept-bounds-5b0e084deea9.json` is fresh failed evidence from exact archived recovered source `5b0e084deea9051cf8b0b7637bb35f9fdfe0bad8`; all four cases fail. All five new regressions also failed before the repair: four actual damage cases and the maximum-radius envelope invariant. The lost pre-rollback hypothesis is not used as evidence.

## Repair

The index now inverse-projects the screen rectangle spanning both centres, expanded by the maximum current/previous horizontal and vertical radii. It encloses the same swept shape that collision already tests. No narrow-phase hull, projectile radius, trajectory, damage, ordering or visual size changes. This is a correctness repair, separate from omitting damage-ineligible grid records.

The focused suite passed **34/34** after the repair, with no skips. It includes the five formerly failing cases, the existing exhaustive projected grid/contact comparison, and actual runtime projectile regressions. The exact committed-source after probe `swept-bounds-e1b77b080809.json` records all four indexed contacts matching the unchanged `t=0` narrow-phase result.

## Reproduction and limits

```sh
BLASTLINE_BOUNDS_REVISION=5b0e084 node tools/swept-bounds-probe.mjs
node --test tests/swept-bounds.test.mjs tests/enemy-hit-geometry.test.mjs tests/runtime-projectiles.test.mjs
```

The probe archives the exact requested Git revision, hashes its modules, and checks the same fixed fixtures. The first command must still fail on the old source. A candidate revision is tested with the same tool after committing it. These are pure production-geometry and actual-runtime regression checks, not browser, natural-play, frame-pacing or release acceptance evidence.
