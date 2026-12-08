# Child admission under physical capacity

A defeated Swarmer owes two grunt children. A defeated transport owes four. A full physical actor array may delay their admission; it must not silently remove them.

Each intended child retains its parent identifier, family kind, exact index, intended family size, lane, original world position and its already-consumed march-phase random draw. The intent is a scalar record, not a visible body, collider or rewarded kill. A successful real spawn receives its provenance and actual `spawnedAt` time. Its original due time is reported separately as `splitDueAt`. Visibility starts unknown/ineligible and is measured by the ordinary runtime. A delay never creates fictitious live frames.

When capacity exists, initial children are admitted in the same loop order and consume the same speed/cadence draws as before. A refused first child is queued; subsequent siblings queue behind it. Retrying a full pool consumes no new random draw and emits no repeated effect, body, announcement or reward. The speed/cadence draws for a previously missing child happen only when that child actually enters the world.

## Priority and bound

At the start of each active combat update, pending children take the next free physical slots before normal formations, due elites or synthetic stress refills. All physical spawns pass through `spawnEnemy`, which refuses unrelated admission while child debt exists. The formation, elite and stress callers also reject before their own scheduling RNG or feedback.

The physical actor cap remains 220. No new parent enters while the queue is nonempty. Each of the at most 220 already admitted parents can owe at most four non-splitting grunts. Therefore the fixed pending bound is `MAX_PENDING_CHILDREN = 880`. Reclaiming a corpse admits an owed child instead of increasing the actor cap. The queue does not retain any pooled parent or child object.

Normal wave cleanup waits for every queued child to be admitted and for every remaining hostile to be defeated or to breach through the usual movement/contact path. Children below the engagement floor must actually march into play. Pause and recovery hold admission with the rest of combat.

Explicit run/reset transitions cancel remaining intents once. Boss defeat clears the complete escort field, including its outstanding child intents, just as it removes existing live escorts. Both cancellation reasons are counted. No canceled intent can reappear in a later wave or run.

## Observation and gameplay delta

`childSpawnAudit()` reports due intents, actual admission attempts, admitted actors, initially deferred intents, cancellation counts/reasons, peak backlog and maximum actual admission delay. Pending intent indices remain inspectable. `attempted` counts calls to the physical child admission function; a batch already known to be blocked is queued without pretending to make additional physical attempts.

This is a gameplay change. Actors that the old code discarded now contribute threat and can earn their normal reward when killed. Their newly executed admission RNG draws can change later seeded outcomes. Neither immediate-state parity nor the R038 visual comparison certifies final balance on this source. Fresh original-policy cohorts and natural gameplay are required after integration.
