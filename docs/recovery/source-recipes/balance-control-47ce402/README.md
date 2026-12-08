# Isolated control source recipe: 47ce402

This directory preserves the retained runtime edit operations used for isolated control `47ce402d85cd491d71c408196dd94fc962b5ff81`. It is diagnostic source material. The edits are not applied to the runtime in this branch.

The archive branch starts from `1db59a0a0f6dd79bbabca3a8d9d07a136fa6d62a`. Its commit identity is separate from the original control. This recipe is not a copy of that original Git tree and must not be represented as the original revision.

## Source provenance

- `isolated-control.apply-patch` is the exact retained `apply_patch` operation text for the control's runtime edits. Its original starting point was the reviewed integration `b280705` with the `2356fd2` harness changes. The patch uses the tool's patch format, not a numbered unified diff.
- `historical-balance-config.mjs` is the complete retained module text from `36f7cc8:src/historical-balance-config.mjs`. It preserves the historical `f213a7b865536c5a87d68ae894424de8d2d071de` wave/config contract. In a reconstructed isolated control it belongs at `src/historical-balance-config.mjs` and is imported only by the historical analytical models.
- The runtime recipe adds a 6,000 HP opening boss with 2.4 chapter growth, post-wave-four enemy growth offsets of 0.50/0.65/0.80 for Recruit/Veteran/Elite, finite enemy-stat bounds, and a first-contact audit field.

## Reconstruction boundary

Recover or create an isolated checkout before applying the recipe. Compare its current source with every patch context, resolve differences explicitly, and assign the reconstructed control its own commit and source identity. Keep the original ten policies and acceptance thresholds unchanged. The archived tuning has no release acceptance.

This source archive contains no outcome summaries, gameplay captures, test logs, or run reports. It does not authorize reusing a prior evidence cohort with a changed source or harness identity.
