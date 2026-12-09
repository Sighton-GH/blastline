# Final rounded floating-text pixels

This pixel-only Chromium capture uses the exact cache helper hashes recorded in `measurements.json`. It performs no stress timing and makes no performance acceptance claim. The earlier paired run is retained separately with its own hashes.

`text-grid.png` was opened and inspected. Wording, colors, baseline/center placement, fades and descenders remain coherent. The old native outline has long miter spikes around the W in BOSS DOWN; the final cached outline uses round joins and stays close to the glyph. Small 10 px antialiasing differs from native hinting, as shown rather than hidden. No message is clipped or omitted. The minimum game floater size remains unchanged.
