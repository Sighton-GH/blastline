# Due surge delivery

A scheduled surge is consumed only after `spawnFormation` admits at least one real enemy. A full physical or active population cap, or outstanding child debt, retains the same due event. Repeated refusal emits no success announcement, sound or trauma and consumes no spawn/cadence random draws.

Already-due surges and elites receive the next free actor slots after pending child admission. Future events do not reserve slots. Retained spawning events may retry during cleanup, and the normal wave-clear condition waits for them. Other scheduled event kinds keep their existing timing rules. Explicit transition/reset cleanup discards old events as before.

A successful surge still uses the existing staggered formation, requested count, actor caps, six-second entry budget, composition, stats and positions. Its actual admitted count can be smaller than its requested count when only part of the bounded capacity is available. Feedback follows that real admission once. Optional wave telemetry records attempts, capacity deferrals, actual admitted count, actor identifiers and delivery time without additional RNG or actor changes.

This repairs an existing gameplay omission and misleading feedback. A formerly dropped event may now deliver later and hold cleanup open until its actors are resolved. Successful feedback now follows formation generation; any seeded effects that use the shared random stream can therefore change later outcomes. Prior cohorts cannot certify the corrected runtime; final original-policy and natural-play validation must include this change.
