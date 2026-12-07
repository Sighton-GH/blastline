# Harness pause and telemetry smoke

This diagnostic exercised one 30-combat-second seed per difficulty after the
same-seed reproducibility check. The worker entered the `paused` lifecycle state,
recorded in `pause-observation.json`, and was resumed by atomically replacing its
control file. It then completed all three runs with no errors or invalid state.
Each result includes actual Chromium heap and DOM counters. Technical smoke
passed; every run is censored and full balance coverage/acceptance is false.

This tests harness coordination and telemetry, not game balance or a production
performance window. The raw source revision/hashes are in `manifest.json`.
