# BLASTLINE raster projectile and effect review

Placement and readability review on the current checkout. Chromium captured the actual canvas at 390 × 844 and 1365 × 768 with device scale 1. Review crops preserve CSS pixels. The projectile sequence uses positions sampled from the running game, with the raster art composited on the matching bridge scene and slowed for inspection. These are visual comparisons. The candidates still need a live integration pass for impact timing, color, scaling, reduced motion, and render cost.

| Area | What the current art does | Decision after comparison |
| --- | --- | --- |
| Standard rifle and Ordnance | Friendly rounds are thin and can fall to roughly a pixel at range. The present renderer separates projected cores and streaks. | Use the previously staged friendly sprites and the new generated-source 3 × 9 rifle micro sprite. The darker blue Ordnance jacket reads at larger sizes. Preserve its bright tip at distance. |
| Ordinary hostile fire, suppression, artillery, reflection | Ordinary enemy and lane shots share almost the same round-light shape. Heavy hazards gain a larger outline. | Trial the new coral rifle, orange suppression capsule, and plated artillery core. Keep the previously staged amber-violet reflection diamond. Keep visible width tied to the collision radius and put exhaust behind the moving core. |
| Special ammo in flight | Frost, Shock and Taming already have distinct tints, which become subtle at actual phone width. | Trial six colored raster cores at the real width. Rely on the impact cues for quick recognition. Keep pierce and ricochet as contact cues. |
| Contact results | Shock paths and cold or green actor tints already provide persistent feedback. Hit outcome and floating damage text are distinct. | Add short Critical, Pierce, Ricochet, Shock, Frost, and Taming accents. Attach Shock to both actual contact points and preserve the timed gameplay tints. |
| Fire, block, protection and ground strikes | Player muzzle glows, hostile launch lights and several bursts still use canvas geometry. Devin’s checkout already uses staged squad-hit and plate-block WebPs. Temporary protection has a separate result and simple arc. | Trial the ordinary and artillery muzzle atlases, protection glint and light ground impact. Use the existing squad-hit, plate-block, player muzzle and heavy shell assets where they already fit. Avoid overdraw that hides nearby actors. |
| Lane warning and artillery cue | The current bright yellow warning is legible even over blue helmets. Full lane bounds and the empty safe lane make the cue meaningful. | Raster strips and heavy marker are candidates. The original red chevron cut is a reject at phone size. The generated white-gold cut with dark edge is the staged alternative at the same projected width. Keep lane footprint, direction, readable safe gap, urgency, and reduced-motion timing. |
| Debris, smoke and defeat | The largest defeat payoff uses bright rays, a smooth ellipse, and a separate existing boss pose. Ordinary ground bursts can look like colored dots. | Trial the tight blast assets, short-duration scorch and smoke, red or steel fragments, and the three-frame ground wave and defeat shard sets. Keep the defeated boss pose separate. Simplify or cull decorative effects in a crowd without reducing true shot visibility. |
| Reserve, arrival and Frenzy | Reserve recovery and reinforcement arrival already have truthful triggers; Frenzy uses a warm screen overlay. | Add small localized reserve and arrival accents. Reject the gold Frenzy streak. At phone size it looks like a projectile. Keep existing Frenzy presentation and trial the dim bonus-round core only on real bonus rounds. |
| Individual squad and infantry roles | Existing blue and red silhouettes stay readable with current run cycles and palette. | Keep the actor sets and vehicle heads. Readability benefits more from controlled effects than extra replacement bodies. |
| Boss bodies and weapon sockets | Existing combat has a shared rig. Previous staged archetype sprites were single poses. | Added six detached Reaper assets as a rig study. Check assembled silhouette, limb coverage, motion, projected collision shape and muzzle origin before use. The Marshal and Engine still require compatible rigs. |
| Bridge, sea, landing craft, gates, wrecks, and UI | Earlier review covered all shipped WebP families and generated targeted additions. This checkout already shows the painted boat layers in its loader. | Keep the existing main bridge, asphalt, ocean base, logo and hero. Use the prior handoff for gate, sea, wreck, boat and UI candidates. |

## Review sheets

| Review | Phone | Desktop |
| --- | --- | --- |
| Projectile comparisons | [Still](raster-hostile-fire-phone.webp) · [Motion](raster-shot-motion-phone.webp) | [Still](raster-hostile-fire-desktop.webp) · [Motion](raster-shot-motion-desktop.webp) |
| Ammo in flight and on contact | [Flight](raster-special-ammo-cores-phone.webp) · [Contacts](raster-ammo-impacts-phone.webp) | [Flight](raster-special-ammo-cores-desktop.webp) · [Contacts](raster-ammo-impacts-desktop.webp) |
| Attack warnings | [Markers](raster-warning-phone.webp) · [Lane materials](raster-lanes-phone.webp) | [Markers](raster-warning-desktop.webp) · [Lane materials](raster-lanes-desktop.webp) |
| Launch and protection | [Launch](raster-launch-and-protection-phone.webp) · [Protected hit](raster-protection-phone.webp) | [Launch](raster-launch-and-protection-desktop.webp) · [Protected hit](raster-protection-desktop.webp) |
| Battlefield feedback | [Feedback](raster-battlefield-feedback-phone.webp) · [Boss defeat](raster-boss-defeat-phone.webp) | [Feedback](raster-battlefield-feedback-desktop.webp) · [Boss defeat](raster-boss-defeat-desktop.webp) |
| Reaper parts | [Socket study](raster-reaper-rig.webp) | [Socket study](raster-reaper-rig.webp) |

Use texture quads or atlases for the new projectile art and effects. Continue to set placement from actual projected shot, source, or contact coordinates. Static danger art is limited to existing lanes. Time-based effects follow the existing combat clock. Cache or batch sprites by kind where possible. Benchmark the dense shot workload in Chromium before adopting a full sprite render on the release branch.

## Generation notes

Built-in ImageGen used an image board with the actual phone and desktop bridge, a red technical vehicle, and `03-gameplay-squad-growth.png`. The masters preserve the tool’s alpha and layout. The runtime exports split cells, trim faint edges, size each piece to its gameplay role, and use stable 64 × 64 cells for animation.

- [Hostile rounds](../masters/p2-hostile-fire.png) requested three distinctly shaped cores with separately drawn exhaust.
- [Special ammo](../masters/p2-special-ammo.png) and [contact effects](../masters/p2-ammo-impact.png) requested separate, bright color cues with limited bloom.
- [Launch and protection](../masters/p2-hit-motion.png) requested onset, peak and fade frames for ordinary and artillery launches, protection and light ground strikes.
- [Warning marks](../masters/p2-warning-ground.png) and [lane materials](../masters/p2-lane-textures.png) requested open danger marks and narrow transparent fill bands.
- [Battlefield cues](../masters/p2-battlefield.png) and [defeat effects](../masters/p2-boss-defeat-fx.png) requested distinct localized feedback and a restrained boss death payoff.
- [Reaper parts](../masters/p2-reaper-rig.png) requested detached torso, arms, legs and a two-emitter mount in the existing camera angle.


- [Brighter chevrons](../masters/p2-warning-chevron-high-contrast.png) requested three separate enamel V symbols, with a cream center and hard dark edge for crowded phone combat. The middle version was selected.
