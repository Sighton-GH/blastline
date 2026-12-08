# Historical branch content audit — December 7, 2026

Inspected remote refs fetched from `https://github.com/Sighton-GH/blastline.git`. Comparison baseline: `origin/main` at `f213a7b865536c5a87d68ae894424de8d2d071de`. The GitHub connector returned no open pull requests or issues at the beginning of this recovery. This document records content review and recommendations; **it does not claim branch deletion or archive-tag publication has happened**. The integrator must recheck remote heads and record actual mutations separately.

## Already integrated ancestors

`git merge-base --is-ancestor origin/<branch> origin/main` returned true for every row. `behind/ahead` uses `git rev-list --left-right --count origin/main...origin/<branch>`.

| Branch | Head | Behind/ahead | Disposition |
| --- | --- | --- | --- |
| `agent/gameplay-visual-fidelity` | `6ec98dc4e2ed29a13f607b8344b750eda086611d` |125/0| Obsolete ancestor; safe to remove inactive branch ref after final head check |
| `oc/blastline-identity` | `ff0f07c227f2828ad9520dbd831ef060e68f590d` |32/0| Ancestor; approved logo/favicons remain in main history |
| `oc/enemy-pressure` | `dab343acb7a60bda258fe7518cb117d2e2b295ea` |28/0| Ancestor; enemy/elite/event systems present in main |
| `oc/reinforcement-boats` | `20a1cc4db327ac6cab0db467fba8b591a337f86f` |26/0| Ancestor; boat implementation and later scale/performance repair present |
| `oc/seo-pass` | `119231b143fb12a1963d90516180df7d43b6078b` |30/0| Ancestor; metadata/share/favicons retained |
| `worktree-visual-overhaul` | `5acaa6bf3921bd028da3bd72ebb83fce0b806d3d` |116/0| Ancestor; later camera decisions supersede old renderer |

## Apparently divergent branches: exact squash integration found

All unique commits and aggregate changes were read. The aggregate branch diff has the **same stable patch ID** as a commit already on main. These branches contain no missing aggregate runtime change, despite commit ancestry appearing divergent. Do not merge the old renderers into the recovery. Preserve the original branch-head commits under archive tags before removing these refs, so their original commit breakdown remains reachable.

| Branch | Head | Behind/ahead | Exact main squash | Stable patch ID |
| --- | --- | --- | --- | --- |
| `agent/fog-and-bridge-depth` | `f1d25021a9a085f73ef961a7093217b355ebd974` |123/3| `542eb20` — Make the bridge disappear into atmospheric fog (#7) | `19238ae98de22c82fa6f68d851944a391463c3bf` |
| `agent/match-reference-perspective` | `a8334cc8ce0e8be2b165e8008e0fb51ad30e6540` |124/2| `81a8189` — Match gameplay framing to the bridge references | `123fcf9caad9dd1f283f87dc568fcec240999305` |
| `agent/top-down-bridge-projection` | `4d643c27831418ed4f0c1c20b7e097101504d2ce` |122/6| `173c22d` — Correct bridge camera and perspective motion | `8ee9a937611a28f354fcec42e888db434461c6ef` |

Verification method, executed for each row:

```bash
git diff origin/main...origin/agent/fog-and-bridge-depth | git patch-id --stable
git show --pretty=format: --binary 542eb20 | git patch-id --stable
```

Both commands returned the same patch ID shown above. Equivalent comparisons were executed for the other two rows. The standalone preview server from the top-down branch is also byte-for-byte identical to `origin/main:tools/static-preview-server.mjs` (empty `git diff` between blobs).

### Content disposition

- **Fog/depth:** old near-linear projection widths, bulkier tower/girder shapes, replaced ocean texture, large atmospheric veil and regression assertions. Integrated through `542eb20`, then evolved by later ocean/camera work. Current pinhole projection and current scene composition have newer authority.
- **Reference perspective:** removes a tiled asphalt grid/transverse seams, changes the depth gradient and asserts fixed camera anchors. Integrated through `81a8189`; later approved camera revisions changed these exact anchors. Reapplying its old hardcoded values would revert intentional work.
- **Top-down projection:** finite far clip, tuned tower/fascia shapes, fog, perspective-scaled sea/road motion, validator criteria and dependency-free server. Integrated through `173c22d`. The later 1/Z projection replaces its quadratic model; current tests retain shared-projection invariants. The dependency-free server already exists.
- **Owner camera history:** `5943ebf` adds the rotated-phone profile; `57a36cd` and `557894d` adjust portrait convergence. `bce3679` rebuilt the span, then `a07de57` explicitly reverted it. The recovery must preserve that final decision rather than restore rejected tower work from old branches.

Suggested archival tag names (verify publication before deletion):

| Tag | Exact target |
| --- | --- |
| `archive/2026-12-07/fog-and-bridge-depth` | `f1d25021a9a085f73ef961a7093217b355ebd974` |
| `archive/2026-12-07/match-reference-perspective` | `a8334cc8ce0e8be2b165e8008e0fb51ad30e6540` |
| `archive/2026-12-07/top-down-bridge-projection` | `4d643c27831418ed4f0c1c20b7e097101504d2ce` |

## Recovery candidate and working branches

`audit/stability-2026-12-07` at `efb7d9f127c6899f9b6201567e7dfead709d8c97` is part of the current independent review/integration. Keep it until its useful fixes and subsequent corrections are integrated on main and the actual candidate is validated; then its branch ref is redundant. Temporary recovery worktrees are active during this audit and must not be removed until their commits are integrated and their processes complete.

Final cleanup evidence must list the fetched-before head, archive verification where applicable, deletion result and fetched-after refs. No force push or history rewrite is needed.

## December 8 recovery branch disposition

The latest comprehensive work continues in draft PR #9. Main contains scoped
refill and timing repairs at `5b14714` and `913ee77`. The complete recovery
still fails the unchanged performance gates. No branch deletion occurred.

| Work | Reviewed disposition |
| --- | --- |
| Pacing `a755b5e` | Timing and encounter changes already selected into the current source. The old hybrid observer requires its original complete cohort and exact source hashes. It remains preserved for that specific comparison. |
| Contact history `920b652` | Source already present at `7f48e09`. Focused differential tests passed. Native A/B/B/A did not establish a repeatable gain. |
| Vehicle `1323b33` / local `869954a` | Original WebPs, scoped contact and art tooling restored with the optimized exact contour. Master PNGs remain unavailable. Optimized native 4× contact measurements matched the box comparator within repeat noise. |
| Veteran `b151ce80` / `f48970e` / local `9a992e0` | Art and 264 scoped alignment checks verified. The partial native report recorded a repeatable 1× cadence regression. Preserve in isolation for render-cost repair. |
| Child capacity `5680bb7` and surge `74a1907` | Equivalent bounded local delivery and scoped surge/refill checks integrated. The more elaborate independent staged child presentation remains isolated. |
| Boss impact `47cdca6` | Warm alpha mask selected into `ef41edc` with brief cubic fade. Actual paired visual test passed. |
| Packet component `9669891` and balance controls `e22e31e`, `3ab0e4b` | Preserve diagnostic and fixed historical control inputs. The corresponding full runtime revisions are unsuitable for reapplication. |
| Stable contact `bc74fed` | Isolated CPU experiment. Keep until an exact native comparison justifies selection. |
| Contact lighting `04874c9` and stability `efb7d9f` | Reviewed fixes are represented in later integrated branches. Preserve their history pending final content and ancestry audit. |
