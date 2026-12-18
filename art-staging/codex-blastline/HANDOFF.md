# BLASTLINE replacement art handoff

The second raster pass starts with [hostile fire on the phone bridge](review/raster-hostile-fire-phone.webp) and [desktop](review/raster-hostile-fire-desktop.webp). These sheets distinguish the ordinary hostile round, suppression round and heavy shell by silhouette. The [raster candidate manifest](review/raster-candidate-manifest.json) carries dimensions, local pivots and frame order for the new files.

Staged in the existing checkout for Devin. Unedited ImageGen PNGs are in [masters](masters/). The alpha WebPs in [runtime](runtime/) are candidates. Chromium bridge captures use 390 × 844 and 1365 × 768 viewports. Each panel is cropped at 1 CSS pixel per output pixel. Candidate panels are composites. Recheck motion, clipping, contrast, hitbox alignment and native render cost after integration.

## Batch 1 · Reinforcement boats

**Ready to try.** The painted hull and separate ramp read as a landing craft on the water. The cyan rails are more subtle than the current cyan troop marks. Keep the same bow-down camera orientation in both channels to retain the upper-left light. Maintain the water mask and friendly arrival cue. The ramp layers share one hinge and follow the existing unload timer.

[Phone bridge comparison](review/boats-phone.webp) · [Desktop bridge comparison](review/boats-desktop.webp) · Opposite channels [phone](review/boats-swapped-phone.webp) and [desktop](review/boats-swapped-desktop.webp) · [Hull master](masters/boat-hull.png) · [Ramp master](masters/boat-ramp.png) · [Water layers master](masters/boat-water.png)

| Candidate | Dimensions | Replaces | Pivot and anchor | Order |
| --- | ---: | --- | --- | --- |
| [runtime/boat-hull.webp](runtime/boat-hull.webp) | 128 × 248 | Hull, deck and cabin in `drawBoat` | Center (64, 124), bow hinge (64, 221), stern wake origin (64, 25) | One pose for inbound, unloading and departing on either side |
| [runtime/boat-ramp-closed.webp](runtime/boat-ramp-closed.webp) | 96 × 96 | Bow ramp in `drawBoat` | Hinge (48, 4), match to hull hinge | Inbound and departing |
| [runtime/boat-ramp-down.webp](runtime/boat-ramp-down.webp) | 96 × 96 | Bow ramp in `drawBoat` | Same hinge (48, 4), landing lip about (48, 89) | Unloading. Closed → down → closed |
| [runtime/boat-wake.webp](runtime/boat-wake.webp) | 128 × 107 | `drawWake` | Apex (64, 101), broad end points toward horizon | Single pose. Shorten and fade while unloading |
| [runtime/boat-shadow.webp](runtime/boat-shadow.webp) | 64 × 111 | Water shadow ellipse in `drawBoat` | Center (32, 56) | Under hull, after wake |
| [runtime/boat-foam.webp](runtime/boat-foam.webp) | 112 × 33 | Bow waterline in `drawBoat` | Center (56, 16) | Over hull and ramp end. Fade as craft departs |

The review uses the existing channel-limited beam and a hull length of roughly 2.4 × beam. The same art fits either channel. The craft is unarmed.

## Batch 2 · Projectile cores, trails and impact effects

**Ready for staged tests.** Set each core to the real transverse collision diameter. All core pivots are geometric centers and all point up in the source. Rotate these to face their velocity. Each trail uses roughly the top-center 13% of its height as the projectile attachment and fades toward the bottom. Draw trail at lower opacity, then opaque core. Keep the native muzzle origin and established critical and elemental tints. At the smallest phone radii, retain the native fill for rifle and Ordnance if texture sampling softens the core.

[Phone projectile comparison](review/projectiles-phone.webp) · [Desktop projectile comparison](review/projectiles-desktop.webp) · [Core master](masters/projectile-cores.png) · [Trail master](masters/projectile-trails.png)

| Candidate pair | Core / trail dimensions | Replaces | Order |
| --- | --- | --- | --- |
| [runtime/shot-rifle-core.webp](runtime/shot-rifle-core.webp) · [runtime/shot-rifle-trail.webp](runtime/shot-rifle-trail.webp) | 8 × 64 / 14 × 60 | Rifle core and streak in `drawPlayerBullets` | Static trail → core |
| [runtime/shot-ordnance-core.webp](runtime/shot-ordnance-core.webp) · [runtime/shot-ordnance-trail.webp](runtime/shot-ordnance-trail.webp) | 33 × 76 / 22 × 72 | Ordnance core and streak in `drawPlayerBullets` | Static trail → core |
| [runtime/shot-hostile-shell-core.webp](runtime/shot-hostile-shell-core.webp) · [runtime/shot-hostile-shell-trail.webp](runtime/shot-hostile-shell-trail.webp) | 38 × 70 / 22 × 68 | Hazard core/ring and exhaust in `drawEnemyBullets` | Static trail → core |
| [runtime/shot-reflected-shot-core.webp](runtime/shot-reflected-shot-core.webp) · [runtime/shot-reflected-shot-trail.webp](runtime/shot-reflected-shot-trail.webp) | 31 × 66 / 25 × 64 | Reflected core and streak in `drawEnemyBullets` | Static trail → core |

[Phone impact comparison](review/impacts-phone.webp) · [Desktop impact comparison](review/impacts-desktop.webp) · [Impact master](masters/combat-impacts.png)

The effects use 192 × 64 WebP atlases with three 64 × 64 frames and local anchors. Read left → center → right for onset → peak → fade, then clear. The sheets show peak art over the unchanged bridge and squad. Keep damage and armor feedback driven by the real result.

| Candidate | Replaces | Pivot and attachment | Suggested CSS footprint |
| --- | --- | --- | ---: |
| [runtime/fx-squad-hit.webp](runtime/fx-squad-hit.webp) | Damage sparks in `damageSquad` / `drawEffects` | Local (32, 32) at real intercept | 24 px |
| [runtime/fx-plate-block.webp](runtime/fx-plate-block.webp) | Blue burst in `damageSquad` / `drawEffects` | Local (32, 32) at blocked intercept | 28 px |
| [runtime/fx-muzzle-flash.webp](runtime/fx-muzzle-flash.webp) | Cached muzzle glow in `drawPlayer` | Local (32, 54) at the existing barrel mouth. Rotate with barrel aim | 18 px |
| [runtime/fx-shell-impact.webp](runtime/fx-shell-impact.webp) | Hostile shell burst from `explosionBurst` | Local (32, 32) at collision or cleanup impact point | 34 px |

## Generation

Used built-in ImageGen with the actual portrait and desktop bridge, the technical vehicle sprite, and `03-gameplay-squad-growth.png` as style references. Requested an elevated painted blue steel craft, shared-hinge ramps, separate wake/foam/contact shadow, four individually drawable projectile cores and trails, and three frames each for squad hit, plate block, muzzle flash, and shell impact. Source PNGs retain generated transparency.


## Batch 3 · Sea, bridge fixtures, gates and road actors

**Ready to try.** Use the fog, water ripple, lamp, gate frames and wrecks as staged tests. Keep native clipping, gate rules and text, dynamic lighting, shadow, wreck fade, and vehicle contact placement. The PNG master for bridge fixtures also contains a raised expansion plate. **Reject** the plate. It reads as a road obstacle at phone size and the existing painted seams preserve the flat deck.

| Candidate | Dimensions | Replaces or adds to | Pivot, attachment and order | Review |
| --- | ---: | --- | --- | --- |
| [runtime/sea-fog-far.webp](runtime/sea-fog-far.webp) | 152 × 44 | Sea-only layer in `drawStaticEnvironment` behind the native horizon fade | (76, 22). Far → mid → near in back-to-front order. Static with the environment cache | [Phone](review/water-phone.webp) · [Desktop](review/water-desktop.webp) |
| [runtime/sea-fog-mid.webp](runtime/sea-fog-mid.webp) | 131 × 44 | Mid-distance sea layer in `drawDynamicEnvironment` | (66, 22). Second depth band. Single pose, slow drift | [Phone](review/water-phone.webp) · [Desktop](review/water-desktop.webp) |
| [runtime/sea-fog-near.webp](runtime/sea-fog-near.webp) | 131 × 44 | Optional near-sea layer in `drawDynamicEnvironment` | (66, 22). Third depth band. Single pose, slow drift | [Phone](review/water-phone.webp) · [Desktop](review/water-desktop.webp) |
| [runtime/sea-ripple.webp](runtime/sea-ripple.webp) | 122 × 44 | Supplemental ripple in `drawDynamicEnvironment` alongside `ocean-whitecaps.webp` | (61, 22). Single pose, composite over water only | [Phone](review/water-phone.webp) · [Desktop](review/water-desktop.webp) |
| [runtime/bridge-lamp.webp](runtime/bridge-lamp.webp) | 70 × 120 | Lamp body in `drawBridgeFurniture` | Approximate pole base (17, 115), bulb center (54, 42). Single pose. Place on `bridgeLampPose`, keep the existing practical glow | [Phone](review/lamp-phone.webp) · [Desktop](review/lamp-desktop.webp) |
| [runtime/gate-frame-blue.webp](runtime/gate-frame-blue.webp) | 160 × 108 | Positive gate rails/posts in `drawGate` | Bottom center (80, 104). Map the two feet to the existing rail bases. Static around retained fill and label | [Phone](review/gates-phone.webp) · [Desktop](review/gates-desktop.webp) |
| [runtime/gate-frame-red.webp](runtime/gate-frame-red.webp) | 160 × 88 | Negative gate rails/posts in `drawGate` | Bottom center (80, 84). Map the two feet to matching rail bases. Static around retained fill and label | [Phone](review/gates-phone.webp) · [Desktop](review/gates-desktop.webp) |
| [runtime/technical-wreck.webp](runtime/technical-wreck.webp) | 176 × 163 | Darkened technical in `vehicleWreckSprites` / `drawVehicle` | Tire contact (88, 159). Live chassis → wreck → existing fade/removal. Wreck has no active muzzle | [Phone](review/wrecks-phone.webp) · [Desktop](review/wrecks-desktop.webp) |
| [runtime/transport-wreck.webp](runtime/transport-wreck.webp) | 169 × 176 | Darkened transport in `vehicleWreckSprites` / `drawVehicle` | Tire contact (85, 171). Live chassis → wreck → existing fade/removal. Keep live child-emergence sockets on the live transport | [Phone](review/wrecks-phone.webp) · [Desktop](review/wrecks-desktop.webp) |

**Needs alignment before integration.** Equipment is a single overlay frame per item. The current squad, shield bearer and warden bodies stay in service. These anchors are approximate art coordinates. Attach to the native actor transforms and check occlusion and aim at phone size.

| Candidate | Dimensions | Replaces or adds to | Pivot or attachment | Review |
| --- | ---: | --- | --- | --- |
| [runtime/veteran-twin-emitters.webp](runtime/veteran-twin-emitters.webp) | 96 × 94 | Veteran weapon-detail layer in `drawPlayer` | Root (48, 87). Visible nozzle centers about (28, 13), (66, 13). Align to both actual muzzle origins | [Phone](review/equipment-phone.webp) · [Desktop](review/equipment-desktop.webp) |
| [runtime/veteran-field-pack.webp](runtime/veteran-field-pack.webp) | 74 × 96 | Dedicated veteran backplate over the existing role sprite | Center (37, 48), upper back socket. Keep limb movement clear | [Phone](review/equipment-phone.webp) · [Desktop](review/equipment-desktop.webp) |
| [runtime/warden-chestpiece.webp](runtime/warden-chestpiece.webp) | 96 × 79 | Warden identifier over `enemySpecial*` in `drawEnemy` | Chest socket (48, 39), energy terminal near (48, 26). Keep its gameplay aura | [Phone](review/equipment-phone.webp) · [Desktop](review/equipment-desktop.webp) |
| [review/reject-enemy-shield-face.webp](review/reject-enemy-shield-face.webp) | 76 × 96 | Shield attachment study for `drawEnemy` | Inner grip (28, 46). **Reject as a drop-in.** The generated face overlaps the shield baked into the current enemy frames and adds little at phone size | [Phone](review/equipment-phone.webp) · [Desktop](review/equipment-desktop.webp) |

**Bosses need rigging.** Keep the current Juggernaut and shared live rig until the candidates have aligned limb separators, per-archetype muzzle sockets, phase masks and visible hull contacts. These are one static source pose each. The animated phase order remains 1 → 2 → 3 in the game.

| Candidate | Dimensions | Replaces | Pivot and attachment | Review |
| --- | ---: | --- | --- | --- |
| [runtime/boss-bridge-reaper.webp](runtime/boss-bridge-reaper.webp) | 240 × 213 | Shared `boss.webp` for Bridge Reaper only | Foot midpoint (120, 208). Claw-end prospective sockets roughly (25, 196) and (214, 196). No verified muzzle | [Phone](review/boss-1-phone.webp) · [Desktop](review/boss-1-desktop.webp) |
| [runtime/boss-iron-marshal.webp](runtime/boss-iron-marshal.webp) | 230 × 260 | Shared `boss.webp` for Iron Marshal only | Foot midpoint (115, 254). Exterior arm sockets roughly (32, 159) and (198, 159). No verified muzzle | [Phone](review/boss-2-phone.webp) · [Desktop](review/boss-2-desktop.webp) |
| [runtime/boss-scarlet-engine.webp](runtime/boss-scarlet-engine.webp) | 240 × 246 | Shared `boss.webp` for Scarlet Engine only | Foot midpoint (120, 240). Forearm sockets roughly (36, 178) and (204, 178). The chest light is a design feature. No verified muzzle | [Phone](review/boss-3-phone.webp) · [Desktop](review/boss-3-desktop.webp) |

Batch masters [sea layers](masters/bridge-fog.png), [bridge and gates](masters/bridge-furniture-gates.png), [wrecks](masters/battlefield-wrecks.png), [equipment](masters/battlefield-equipment.png), and [boss silhouettes](masters/boss-silhouettes.png). ImageGen prompts requested sea-only depth bands, red steel fixtures, open colored gate frames, darkened wrecks, separate shoulder/back/chest equipment, and three readable boss silhouettes matching existing camera and team colors.

## Batch 4 · Armory icons

**Ready to try.** These nine centered 96 × 96 static icons use a (48, 48) pivot, with no sockets, muzzle or animation frames. They replace reused card artwork through the individual `SHOP_CATALOG` item's `asset` key. Preserve the existing shared art for the other card types.

[Phone 31 px comparison](review/armory-icons-phone.webp) · [Desktop 40 px comparison](review/armory-icons-desktop.webp) · [Generated 3 × 3 master](masters/armory-icons.png)

| Candidate | Catalog key | Current art |
| --- | --- | --- |
| [runtime/upgrade-reserve.webp](runtime/upgrade-reserve.webp) | `extraLife` | `assets/blastline/ui/upgrade-armor.webp` |
| [runtime/upgrade-pierce.webp](runtime/upgrade-pierce.webp) | `piercing` | `assets/blastline/ui/upgrade-spread.webp` |
| [runtime/upgrade-critical.webp](runtime/upgrade-critical.webp) | `criticalChance` | `assets/blastline/ui/upgrade-power.webp` |
| [runtime/upgrade-taming.webp](runtime/upgrade-taming.webp) | `taming` | `assets/blastline/ui/upgrade-spread.webp` |
| [runtime/upgrade-logistics.webp](runtime/upgrade-logistics.webp) | `logistics` | `assets/blastline/ui/upgrade-rate.webp` |
| [runtime/upgrade-veteranize.webp](runtime/upgrade-veteranize.webp) | `veteranTraining` | `assets/blastline/ui/upgrade-troops.webp` |
| [runtime/upgrade-ricochet.webp](runtime/upgrade-ricochet.webp) | `ricochet` | `assets/blastline/ui/upgrade-spread.webp` |
| [runtime/upgrade-shock.webp](runtime/upgrade-shock.webp) | `shock` | `assets/blastline/ui/upgrade-power.webp` |
| [runtime/upgrade-frost.webp](runtime/upgrade-frost.webp) | `frost` | `assets/blastline/ui/upgrade-rate.webp` |

ImageGen prompt specified nine painted metal symbols with clean alpha and distinct replacement semantics for these cards, without a shared badge or any text.

## Current art inventory

[Every distributed WebP family at representative draw sizes](review/current-art-inventory.webp). Procedural fixtures were reviewed on the additional bridge sheets.

| Family | Classification | Decision |
| --- | --- | --- |
| Blue standard and eight four-frame roles | Keep | The blue squads read at phone size. Preserve the run cycles and native color assignments. |
| Red basic, elite and special infantry | Keep | Preserve the current front-facing march, readable armor and shields. Add only targeted identifiers if alignment passes. |
| Veteran, warden and shield equipment detail | Missing | Trial veteran and warden sockets. Keep the existing baked shield art. |
| Live technical and carrier | Keep | Existing hulls already read and align to gameplay. |
| Death-state vehicle art | Replace | Existing tint shares the live silhouette. Trial dedicated wrecks over the same contact point. |
| Boss body, phase, hit and death rigs | Keep | Juggernaut remains. Existing contact/phase playback stays until compatible variants are rigged. |
| Reaper, Marshal and Engine visual identity | Missing | Distinct pose studies staged for adaptation. |
| Bridge projection, towers, asphalt, rails, hangers and road markings | Keep | Current scene perspective, occlusions and cable rhythm work. Keep older packaged surface variants unchanged. |
| Bridge lamps, gate fittings and flotation art | Replace | Painted lamp, gate frames and boat chassis target existing primitive forms. Preserve matching labels and cues. |
| Layered sea-only mist | Missing | Trial separate far/mid/near layers under the native water mask. |
| Ocean base, surface breakup, glints and whitecaps | Keep | Current blue-green sea anchors the art. Try the ripple as a supplemental variation. |
| Landing craft wake, waterline and shadow | Replace | Thin generated foam and a separate submerged shadow support depth and motion. |
| Projectile cores, trails and four impact families | Replace | Try the new sources under real radius and cadence with the smallest native fill fallback. |
| Other telegraphs, Shock arc, Frost/Taming tints, Frenzy, collapse, debris, reward and recovery overlays | Keep | Keep their real gameplay triggers and useful silhouettes. |
| Logo, hero, established armory icons, HUD, briefing panels and text | Keep | Current branding and usable information remain. |
| Unique Reserve, Pierce, Critical, Taming, Logistics, Veteranize, Ricochet, Shock and Frost icons | Missing | Trial the nine dedicated replacements in the existing card art slots. |


## Second raster pass · Projectiles, warnings and combat effects

[Full raster review](review/RASTER-REVIEW.md) · [Per-file manifest with dimensions, pivots, frame order and replacement points](review/raster-candidate-manifest.json). These candidates extend the first boats and projectile batch. The manifest uses coordinates in each image or animation cell and paths relative to this staging directory.

| Batch | Candidate files and target | Comparison |
| --- | --- | --- |
| Hostile fire | `shot-enemy-rifle-{core,trail}`, `shot-suppression-{core,trail}`, `shot-artillery-{core,trail}` → `drawEnemyBullets`. Continue to use the earlier `shot-reflected-shot-*` art for return fire. Point up in the source and rotate toward velocity. Draw the trail below the core | [Phone still](review/raster-hostile-fire-phone.webp) · [Desktop still](review/raster-hostile-fire-desktop.webp) · [Phone motion](review/raster-shot-motion-phone.webp) · [Desktop motion](review/raster-shot-motion-desktop.webp) |
| Friendly size and upgrade variants | `shot-rifle-core-micro`, `shot-ordnance-core-micro`, `shot-mod-*-core` → `drawPlayerBullets`. Critical, Frost, Shock, Taming, combined Frost–Shock and Frenzy variants share flight geometry. Use micro art below the manifest’s stated widths | [Phone](review/raster-special-ammo-cores-phone.webp) · [Desktop](review/raster-special-ammo-cores-desktop.webp) |
| Ammo contact effects | `fx-ammo-*` → real contact, critical, pierce, bounce, shock-link, chill and conversion events. Each is a short single pose. The Shock link spans the actual paired contacts. Frost and Taming accents flash on the real result, alongside the existing timed actor effects | [Phone](review/raster-ammo-impacts-phone.webp) · [Desktop](review/raster-ammo-impacts-desktop.webp) |
| Enemy fire and squad protection | `fx-enemy-muzzle`, `fx-artillery-muzzle`, `fx-protection`, `fx-light-ground-hit` → hostile weapon tip or real ground/protected intercept. All use separated onset, peak and fade tiles. The native player muzzle, shell impact, squad-hit and plates paths can use the first batch | [Phone](review/raster-launch-and-protection-phone.webp) · [Desktop](review/raster-launch-and-protection-desktop.webp) |
| Lane warnings | `warn-suppression-lane`, `warn-artillery-lane`, `warn-suppression-chevron-bright`, `warn-artillery-ground`, `warn-strafe-mark` → `drawTelegraphs`. Maintain the real lane shape and safe gap. Place textures under actors. Keep bright marks foreground and above heads where readability requires it | [Phone](review/raster-lanes-phone.webp) · [Desktop](review/raster-lanes-desktop.webp) |
| Battlefield motion and debris | `fx-ground-scorch`, `fx-impact-smoke`, `fx-debris-spark`, `fx-debris-red-armor`, `fx-debris-steel`, `fx-boss-defeat-embers` → `drawDecals`, `drawEffects`, existing debris and boss-defeat event. Ownership stays with the original event. Short fades keep footprints clear | [Phone](review/raster-battlefield-feedback-phone.webp) · [Desktop](review/raster-battlefield-feedback-desktop.webp) |
| Reserve, boat delivery and boss defeat | `fx-reserve-redeploy`, `fx-arrival-reinforcement`, `fx-boss-defeat-wave`, `fx-boss-defeat-shards` → real recovery, delivery and defeat feedback. Ground wave and shards each animate across three cells. Anchor fade and timing to the existing defeat pose | [Phone defeat](review/raster-boss-defeat-phone.webp) · [Desktop defeat](review/raster-boss-defeat-desktop.webp) |
| Bridge Reaper | `rig-reaper-*` gives detached torso, arms, legs and emitter parts for the existing boss viewport. Use as source artwork for rigging. The assembled pose, gameplay muzzle sockets, and phase/death alignment still need authoring | [Art sockets](review/raster-reaper-rig.webp) |

**Reject** [the first narrow red chevron](review/reject-warn-suppression-chevron.webp) and [the gold Frenzy streak](review/reject-fx-frenzy-edge.webp). The first loses contrast on blue helmets. The second reads as a damaging projectile. Both are retained as review evidence.

The movement sheets pair real Chromium frame positions with the replacement art at the same scale. Integrate the themed art through raster textures and retain the actual projectile transforms and gameplay timing. Test normal and saturated combat before rolling out the dense-effect set.

