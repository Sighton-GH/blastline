# Restored ordinary visibility and gate recovery

Base: `6770033cc14841563d5e989c01ed922362085eb9`.
Worktree: `blastline-visibility-restored`; branch: `recovery/visibility-restored`.

The executor rolled back to a snapshot preceding the former visibility/gate
implementation. Local objects `81f474b`, `fb16a54`, `8eb43ac`, `42c41cc`,
`035edf8` and `6fe29f4` were absent on inspection. The former after images and
gate/status failure report were also absent. Conversation history records those
observations, but they are **lost-artifact history, not evidence for this source**.
This is a new reconstruction, not a claim that missing commits were recovered
byte for byte. The old worktree and its interrupted sixteen-image baseline are
preserved untouched.

## Source reconstruction

- Ordinary entry reaches full opacity at the established `.04` engagement floor.
- Target acquisition, swept hits, elemental secondary hits, ricochets, charmed
  fire and ordinary hostile attacks share projected body/HUD eligibility. The
  camera, formation schedule, boss hittability and stats remain outside this
  repair's scope.
- Simulation exposure and actual render samples are separate. Exact death
  geometry is copied before corpse motion. Zero live-draw descendants remain
  explicit; telemetry does not introduce an artificial damage-immunity period.
- Gate decisions retain complete production effects and units. Lane-contained
  world signs show matching values, while the read-only panel shows full
  tradeoffs and the neutral lane. Portrait stats and the original Frenzy/combo
  elements share the compact status region during approach.
- HUD rectangles are cached by viewport/visibility and relevant stat text. Large
  number changes can therefore invalidate measured bounds instead of leaving
  a stale rectangle.

## Fresh validation status

`npm test`: **183/183 pass**, zero skipped. The first reconstruction run had ten
VM-fixture errors because the isolated scheduler helper did not stub the new UI
function, plus one strict decimal equality failure (`59.35999999999999` versus
`59.36`). The helper now explicitly stubs gate presentation, and the geometric
assertion uses a `1e-12` arithmetic tolerance. Timing/physics assertions and
acceptance thresholds were unchanged.

Fresh real-browser validation and screenshot inspection are pending at this
source checkpoint. Neither historical counts nor the passing unit suite close
the browser, visual, performance, natural-play or release gates. Every new
browser invocation must hold `/workspace/scratch/d24462a695cd/browser-validation.lock`
with `flock`; no evidence binaries are uploaded by this workstream.
