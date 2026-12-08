# Child birth and immediate death presentation

This presentation handles a real timing case: a Swarmer's two children or a transport's four passengers can be born and killed in separate fixed updates before the browser paints either one. The logical death is immediate. It remains a kill with zero live painted frames.

## Presentation contract

Each successfully spawned child receives scalar provenance: parent, family kind, actual child index, intended family size, birth position and birth animation frame. A child that already had a live paint uses the ordinary death animation. A child killed before its first live paint may create a separate visual record only when its exact death record is opaque, body-clear and eligible for damage.

The visual record shows an ejected body, an impact, then a collapse. It is never a live actor or target. It receives no health, collision, reward, threat, wave-clear role or random draws. It does not keep the original pooled corpse or its physical slot alive. The ordinary corpse lifetime stays unchanged, and the claimed corpse is not drawn a second time.

The birth and impact stages each require an actual submitted frame. The renderer advances at most one stage per callback, so two stages cannot disappear in a single slow frame. Stage time follows the paused simulation clock and its retained fractional step. A frozen or paused game holds the pose. Repeated renders of the same frame cannot increase the submitted-frame counters.

The queue is capped at twice the physical actor limit. Unpainted records expire after half a combat second; already painted records have a separate 1.2-second expiry bound. Expiry runs during simulation and rendering. Transitions clear the queue. If the queue refuses a new record, the original physical corpse render remains available. These are bounded decorative omissions, never fabricated child spawns.

Sibling bodies use two separate columns. A transport's pairs use two depth rows. Each family shares its parent's depth, the widest of the four loaded grunt-frame aspects at the selected detail level, and a constant worst-collapse envelope. Different frame widths and collapse progress therefore retain the same family origin at a rail. Full rotated rectangles fit on the bridge deck and viewport; HUD-occluded bodies do not claim a submission. Display records participate in the same ground-depth sort as enemies and the boss, without entering the simulation arrays. Reduced motion removes rotation and falling displacement. Missing sprite art retains the existing procedural grunt fallback.

## Evidence semantics

`killViz.neverDrawn`, `visibleDrawFrames`, `firstVisibleDrawAt` and the exact death audit retain their original meanings. A presentation is not proof that the child lived through a painted frame. The read-only `childPresentationAudit()` reports the separate decorative records and submitted body stages. A submitted body may still be partly covered by nearer actors; those counters are not a final pixel-visibility measurement. Records contain no pooled enemy references.

The frozen selected functions in `tests/fixtures/child-spawns-before-presentation.js.txt` come from commit `1f3604032fa484134265f7af3a047f3f6a9d6044`. They support differential checks of immediately admitted actors, rewards, effects, seeded draws and physical corpse lifetimes. R056 adds explicit future child intents when the original refused an actor; the comparison asserts those separately and does not claim whole-run balance or seeded-outcome parity. Browser inspection remains necessary to assess the actual images and motion.

## Separate child-capacity defect

The original death handler could attempt to spill children while the physical actor array was full, including still-retained corpses. `spawnEnemy` then refused the extra child. The presentation itself never manufactures a visual for a missing child. The separate R056 admission contract in `CHILD_ADMISSION_CONTRACT.md` retains the owed child until a real slot opens, with explicit effects on population, threat, rewards and seeded outcomes.
