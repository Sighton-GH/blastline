# Live currency counter bounds

`before-after.json` executes the actual `awardPoints`, `formatCompact`, and
`awardEcoInterest` functions from the recorded baseline and changed production
source. It isolates counters and feedback; it does not claim that a natural run
reached these extreme values. The source hashes identify the tested bytes.

Before repair, an ordinary award near JavaScript's exact-integer limit produced
an unsafe bank and score. Logistics compounded past the same limit and reported
unrepresentable supply credits. An invalid award could turn both counters into
`NaN`. These arithmetic failures can corrupt the purchase and persistence
contracts, even though ordinary runs operate far below the boundary.

The repair uses the existing `Number.MAX_SAFE_INTEGER` rail already used by
purchases and profiles. Ordinary credit rounding and Logistics percentages stay
the same. The live award function, elite/combo score bonuses, supply ledger and
debug supply total now use the same bounded integer addition. Interest is limited
to available bank capacity before awarding score or displaying supply; a full
bank does not show another fictitious payout. Large supply labels use the
existing compact currency formatter.

The ordinary tier-five case remains exactly `1000 → 1200` bank,
`2000 → 2200` score, and `100 → 300` unspent supply. At a bank seven points below
the rail, exactly seven points are credited and reported, with no second payout.
Invalid `NaN` and infinite awards leave existing valid counters intact.

Reproduction, writing a new output path:

```sh
node tools/currency-counter-probe.mjs 20c4a57 /tmp/currency-counter-recheck.json
node --test tests/runtime-currency.test.mjs
npm test
```

The two production-function regressions and all 135 tests passed in the isolated
tuning worktree. This fix is independent of the unaccepted boss-health and
late-wave tuning on that branch. No balance, natural-play, frame-pacing or
browser-storage acceptance is claimed by this arithmetic evidence.

## Follow-up: returning cache

The startup claim also added salvage before normalizing only the saved copy. At
seven points below the integer rail, the old startup block left an unsafe
`9007199254741064` in memory, saved `9007199254740991`, and reported an 80-point
credit. The actual startup block now keeps the in-memory and saved profiles equal
and reports the seven points actually credited. Ordinary eight-hour cache income
and existing permanent tiers remain unchanged.

`startup-before-after.json` preserves that separate witness against `600c6b0`;
the earlier live-counter evidence remains intact. A third regression runs the
production startup block with ordinary, nearly full and full saved balances.
This remains an isolated storage-context check, not a browser refresh claim.
All 136 tests passed with this follow-up, including the three currency/startup
regressions; syntax and whitespace checks also passed.
