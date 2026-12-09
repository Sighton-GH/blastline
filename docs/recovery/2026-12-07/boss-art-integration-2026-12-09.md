# Boss Art Integration

Runtime candidate: `5a8eb4e68e0083fe03bea90b0e2ae2b279feb0a4`.

Bridge Reaper, Iron Marshal, and Scarlet Engine use three separate WebP sprites.
The renderer animates the boots, holds the upper armor together, and keeps each
boss's phase colors and pose through defeat. Shot origins and warning glows
follow the visible sockets. Projectile contact follows the moving solid
silhouette, including the gaps around arms and boots. Redline Juggernaut still
uses its original art and collision.

## Checks

- `npm test`: 352 passed, two existing vehicle-master checksum checks skipped.
- Chromium boss smoke: 84 checks passed across all four bosses in desktop,
  portrait-phone, and rotated-phone viewports. The run covered entry, walking,
  the first warning and real shell, player-shot damage, phase changes, and
  rewards. [Report and captures](../../visual-audit/recovery-2026-12-07/boss-rigs-2026-12-09T03-56-27-163Z-5a8eb4e68e00/).
- Chromium mechanics checks: 51 passed on the same runtime snapshot. Neither
  browser run reported console errors or changed runtime files during the run.

These checks do not replace natural playtesting, physical-device testing, or
dense late-game performance validation. No more art is needed for this boss pass.
If more is commissioned, matched attack and collapse poses would improve on the
current procedural movement. Unused detached parts and alternate effects stay
in the art handoff, outside the deployed game.
