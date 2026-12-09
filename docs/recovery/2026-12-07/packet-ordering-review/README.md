# Independent packet ordering review — blocking pre-integration findings

The first packet candidate was reviewed at detached integration snapshot
`61b876bb7afcd6153dd468dd0179ef7602580d3d` (packet change `2b2927e`). The evidence
contains source hashes and uses the existing isolated runtime helper to execute
the actual `collidePlayerBullets` function. Rendering/world side effects are
explicitly stubbed; this is a deterministic logic reproduction, not browser,
natural-play, performance or final acceptance evidence.

Reproduce against a checkout containing that candidate:

```sh
BLASTLINE_TEST_ROOT=/absolute/path/to/checkout node tools/packet-ordering-probe.mjs /new/output.json
```

Four independent comparisons fail in `before-61b876b.json`:

| Scenario | Two ordinary logical rounds | One packet carrying those two rounds |
|---|---|---|
| Front target dies | First 10-power hit kills front 10-HP enemy; second hits and kills rear 10-HP enemy | All 20 damage goes into front target; packet disappears and rear remains at 10 HP |
| First-hit taming succeeds | First target converts with 2 HP; second round passes the new ally and converts the rear target | Front converts, but the remaining logical round is discarded; rear remains hostile at 6 HP |
| Shock secondary dies | First arc kills closest secondary; next round's arc selects and kills the next live secondary | Both arcs hit the same secondary even after it would be dead; next secondary remains at 6 HP |
| Boss dies on first logical hit | Boss pays 2 hit points once; one logical hit lands | Packet pays 4 points and counts two logical hits after the first one already killed it; audit records one physical hit |

The packet's shield/critical/per-hit-cap arithmetic and queued cadence can be
locally correct while these target lifecycle effects remain wrong. In
particular, a stationary high-HP boss DPS comparison alone cannot prove that
extra Rate tiers deliver their intended crowd-clearing benefit. Remaining
logical rounds need real target/path continuation, and first-kill/first-convert
events must stop later logical effects on the now-dead or allied target.

The projectile reviewer and integration owner were notified before the full
balance matrix. The candidate is not accepted; a corrected implementation must
retain this failure record, add regression coverage for these cases and bounded
residual work, then repeat its browser proof and the combined balance pilot.

## Follow-up: reflection plus piercing

`extended-before-61b876b.json` retains the same four failures and adds a fifth:
with two 10-power rounds, one Pierce and a 30-HP front reflector, only the first
round should be returned. Both variants leave the reflector at 10 HP and emit
one returned shot, but separate rounds also kill the 10-HP rear target. The
packet discards the later round's remaining pierce path when it reflects the
first logical round. This occurs even though the primary target survives, so
handling primary death alone is insufficient.

The extended probe also records its own hash and compares remaining logical
rounds rather than physical object count. The original four-case JSON is kept
unchanged.

## Corrected candidate: independent recheck

The unchanged five-case probe passed against exact projectile candidate
`ffbe51f4bf772dc7877efb0eb295e7e990a94fd3`; `after-ffbe51f.json` records the
actual source and probe hashes. Front-target death, successful conversion,
nearest-live Shock retargeting, reflection with remaining Pierce, and boss
first-kill income now match separately resolved rounds in these fixtures.

The correction resolves each logical contact independently, then retains
surviving routes with their own immutable hit history and critical flags. Review
also confirmed that queued work snapshots Ordnance form as well as damage stats.
This closes the five reproduced local ordering failures. It does not establish
correct sustained delivery, browser frame pacing, natural combat, or final
balance: the candidate's bounded work/trajectory queues still require real
browser pressure evidence with delivery lag and debt retained.
