# Elemental identity versus early purchase timing

Snapshot `2fa21f54b0211ba0687d8deb9ec445daaaee6994`; exact immutable runtime/assets
match the recorded Git tree. All three runs use Veteran seed 7 and the same
observed-threat steering, starting profile, game update and 6,000-HP Juggernaut.
This snapshot also stages the second late-growth prototype, which leaves waves
1–4 unchanged and therefore cannot change the opening-boss comparison.

| Policy | Intended four lines | Purchases before boss 3 | Opening fight | Hits / real shots |
|---|---|---|---:|---:|
| Original elemental | Shock, Frost, Multishot, Damage | Shock, Frost, Shock, Multishot | 64.250 s | 24,022 / 38 |
| Prepared elemental | Shock, Frost, Multishot, Damage | Damage, Shock, Damage, Multishot | 15.733 s | 7,102 / 7 |
| Counter-aware elemental | Shock, Damage, Pierce, Frost | Shock, Damage, Pierce, Damage | 17.283 s | 4,003 / 8 |

The prepared policy preserves the original four-line plan, changes only its
first two armory visits, then returns to the original elemental priorities. Its
phase changes occur at 5.983 and 13.333 seconds. The original policy reproduces
the earlier 64.250-second fight exactly. This separates the effects of early
Damage investment from the prior comparison's Pierce substitution: the
Shock/Frost/Multishot identity itself does not require a minute-long opening
boss. No health/resistance nerf, hidden currency, protection, forced wave or
teleport was used.

The original poor-order witness remains a meaningful onboarding/UX concern.
Real players must see useful information before their purchases, understand the
round-damage tradeoffs, and make an informed choice. These observations support
the preceding-armory boss preview and a free reward option that preserves their
existing build. They do not establish that the explanation is adequate until it
is inspected in human-rate play, and do not justify dropping the original policy
from the full matrix.

All three 180-combat-second samples were technically valid, with deterministic
pooled replay and no runtime/network/nonfinite errors. They are explicitly
censored, so full balance acceptance remains false. The diagnostic took 9.981
wall seconds and is not a rendering/performance measurement or natural gameplay.
