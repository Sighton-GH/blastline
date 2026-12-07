# Opaque surface experiment — not adopted

Frozen source: `12d2622f089fff4b1699adbfd581eeb73e1d6e2e`. Browser:
Chromium 156 headless shell, software rendering on this host. The report stores
every runtime/source hash, all rAF/draw/wall timestamps and context attributes.

| Seven-second live 4× trial | Actual draw p95 | Frames >50ms | Draws/rAF |
| --- | ---: | ---: | ---: |
| Original alpha surface + clear | 83.4ms | 57.89% | 1 |
| Opaque surface + clear | 83.4ms | 65.69% | 1 |
| Opaque surface, no clear | 150.0ms | 70.00% | 1 |
| Repeated original control | 83.4ms | 78.65% | 1 |

All trials retain 60 individual squad members, 204 enemies and hundreds of
actual rounds with the phase-three boss. Simulation advances normally. This is
a short experiment, not the required 60-second stress test or five-minute soak.
Host variance is visible in the repeated control; no performance benefit was
demonstrated. Neither proposed production change was adopted.

Time-frozen pixel comparisons are separate from the live measurements. Horde,
dense combat, portrait/compact boss entrance, free rewards and fractional DPR
each have zero changed Canvas pixels. Genuine full screenshots are retained.
Root inspected the portrait/compact boss announcements and portrait reward:
the banner now clears the responsive HUD and the odd final free card is centered.
The drawImage-based probe counts real complete draws without relying on clears.
