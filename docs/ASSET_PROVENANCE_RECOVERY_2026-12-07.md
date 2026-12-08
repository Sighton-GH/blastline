# Recovery production artwork — December 7, 2026

## Heavy Ordnance icon

- Purpose: the Ordnance sidegrade reused the exact Damage illustration, obscuring
  the choice between sustained damage and slower, heavier kinetic rounds.
- Production master: `assets/source/blastline/recovery-2026-12-07/ordnance-icon.png`.
- Runtime: `assets/blastline/ui/upgrade-ordnance.webp`, 192×192, real alpha,
  WebP quality 88 / alpha quality 100. Source masters remain excluded from deploy.
- Provenance: original artwork generated for this project using the built-in
  image-generation tool, then inspected at full size and optimized with Sharp.
- Visual decision: solid steel/brass kinetic round with amber band. No explosion,
  rocket fins or grenade symbols; no claim of splash damage. Gameplay uses the
  actual projectile renderer, not this menu illustration.
- Acceptance: alpha channel and dimensions verified; final in-game card
  inspection is recorded with the current browser evidence.

### Exact generation prompt

Use case: stylized-concept. Asset type: production game upgrade icon for BLASTLINE,
a polished 2.5D arcade blue-squad versus red-army bridge shooter. Generate ONE
isolated large heavy kinetic ammunition round, brass and steel with a glowing
amber central band, viewed diagonally from lower left to upper right, tip pointing
upper right. This is the Heavy Ordnance upgrade: powerful slow solid metal round,
no explosive grenade, no rocket fins, no explosion or flames. Professional premium
stylized 3D mobile game icon with crisp readable silhouette, bevels and coherent
upper-left key lighting, deep navy shadow accents, warm gold highlights,
substantial material feel. Square canvas; centered object fills 75 percent of
canvas with clean generous padding. Real transparent alpha background, no tile,
no frame, no badge, no border, no text, no numbers, no watermark, no extra objects.
Must read at 48 pixels. Single cohesive asset, not a sheet or collage.

## Enemy animation cleanup

The running-art audit found a detached neighbouring leg in `enemy-special-3`
and baked muzzle flames in the fourth grunt, shield and heavy frames. The
flames appeared during walking even when no shot occurred. These four frames
were edited from their exact existing sprites with the built-in image tool,
inspected at master and runtime sizes, trimmed only at transparent margins,
and encoded as256px-high alpha WebP at quality92/alpha100 using Sharp. The
existing red armor, poses, role silhouettes and lighting remain the reference.
The final weapon anchors and animation motion require review against these
new pixels; a source-image cleanup alone does not establish muzzle alignment.

Source masters and the original before files live under
`assets/source/blastline/recovery-2026-12-07/`. The adjacent
`sprite-cleanup-manifest.json` records exact original/runtime dimensions,
runtime sizes and generated-source filenames. Source art is not fetched by
gameplay. Actual runtime dimensions were read from the resulting bytes,
avoiding stale same-path image-library metadata.

Common exact prompt prefix: “Production sprite cleanup for BLASTLINE. Edit this
exact supplied game sprite.” The per-frame instructions were:

- `enemy-special-3`: “Remove the detached clipped neighbouring soldier leg at
  the far right edge. Keep only the ONE complete red shield soldier on the
  left. Preserve his exact pose, shield shape, boots, gun, helmet, original
  worn red armor design, proportions and lighting. Center his complete
  silhouette on the transparent canvas, no clipped boots. This is one frame
  of an existing walking sprite cycle; do not redesign him.”
- `enemy-grunt-4`: “Remove the bright orange/yellow muzzle flash and sparks
  from the gun tip, restoring a clean dark unlit rifle muzzle. Preserve the
  exact soldier pose, proportions, gun length and angle, complete boots, red
  armor design, lighting and silhouette. This is a walking animation frame,
  not a firing pose. Do not redesign the soldier or move the weapon.”
- `enemy-special-4`: “Remove the bright orange/yellow muzzle flash and sparks
  covering the rifle tip and shield edge, restoring the clean dark unlit rifle
  muzzle and the intact red shield surface. Preserve the exact soldier pose,
  stride, proportions, gun length and angle, shield shape, complete boots,
  red armor design, lighting and silhouette. This is one walking animation
  frame. Do not redesign the soldier.”
- `enemy-elite-4`: “Remove the orange/yellow glow and muzzle flash from the
  rotary gun tip, restore clean dark unlit individual barrel openings.
  Preserve the exact heavy soldier pose, broad armor proportions, gun length
  and angle, helmet, boots, worn red armor design, lighting and silhouette.
  This is one walking animation frame. Do not redesign the soldier.”

Common exact suffix: “Fully transparent alpha background, no colored background,
no floor, no cast shadow outside the character, no text, no extra objects, no
flames or glow. Preserve the source's stylized3D game-art appearance and match
the existing animation cycle. One isolated complete figure only, close framing
with a small transparent margin. Sharpen the existing edges cleanly without
adding new equipment.”

## Restored enemy vehicles

The Technical and Transport use their recovered project-original alpha WebPs.
Exact hashes, optimized file sizes and the source provenance are stored in
`assets/source/blastline/vehicles/provenance.json`. The two original master PNG
files remain unavailable. The master checks explicitly skip absent files.
The runtime derivative and provenance checks are mandatory and passed.
