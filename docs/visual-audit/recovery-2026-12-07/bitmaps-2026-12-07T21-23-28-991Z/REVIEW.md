# Immutable canvas-source experiment

Both variants are served from frozen bytes. The before runtime is `10f8ad1` (body-geometry repair plus the separately committed two-capsule swarmer/spent-reflector corrections). The after runtime changes only source-image storage and the corresponding loading/resize lifecycle. All runtime file hashes and the two before overrides are retained. No enemies, squad members, effects, collision rules or rendered frames are removed.

| Short 4x live sample | Canvas sources | Immutable bitmap sources |
| --- | ---: | ---: |
| Actual-draw p95 | 100.1 ms | 83.4 ms |
| Draw intervals strictly over 50 ms | 88.57% | 73.28% |
| Canvas source snapshots in separate trace | 8,036 | 1,070 |
| Source snapshot duration | 157.8 ms | 14.4 ms |
| Animation callback mean | 28.7 ms | 24.3 ms |
| Canvas finalization mean | 36.5 ms | 37.2 ms |
| Page-to-assets-ready time | 485 ms | 573 ms |

Both eight-second stress samples still **fail** the 33.3 ms / <1% gates. This is a targeted before/after experiment, not a full acceptance run or a claim of stable whole-frame gain across hardware. Raw frame arrays and separate raw Chrome traces are retained. The source-snapshot cost reduction is measured; the dominant remaining Canvas finalization cost does not improve in this trace pair.

All 647 actor/LOD/mask/identity/phase surfaces converted successfully. The original source canvases released 10,399,016 backing pixels after every live lookup was redirected. The environment keeps one immutable presentation image, closes superseded/stale snapshots, and uses the complete canvas while a replacement is pending. The fallback run disables `createImageBitmap` and preserves the full canvas path. No browser errors occurred.

## Actual pixels and lifecycle

The deterministic comparison uses the real browser renderer, with a constant animation timestamp **only for frozen screenshot fixtures**. Live timing contexts use ordinary timestamps, simulation and native Deploy (audio graphs included).

Every compared canvas pixel matches exactly (zero changed pixels, zero channel differences) for landscape horde, portrait horde, landscape phase-three boss and the unsupported-API fallback. The actual before/after PNGs were retained. The after boss and portrait-resize PNGs were opened and inspected; the bridge, actor lighting, projectiles and UI remain intact. Resizing creates a new background snapshot successfully. The portrait stress screenshot also exposes existing overlapping BREACH/PROTECTED labels across the squad; this was reported as a remaining feedback-layout weakness, not hidden by the cache.

A follow-up pixel-only run at `../bitmaps-2026-12-07T21-25-10-549Z/` additionally compares sprinter, active reflector, spent reflector and swarmer identities. All pixels match there as well. The identity image was opened and inspected: the active reflector has the bright silver plate; the spent reflector has the dark cracked plate, and the swarmer has two violet capsules.

Six focused tests cover depth ordering, derivative lookup transfer, shared conversion, source backing-store release, unsupported/failed conversion fallback, and stale resize disposal. Browser parity and timing evidence supplement those tests; they do not replace final integrated-candidate validation.
