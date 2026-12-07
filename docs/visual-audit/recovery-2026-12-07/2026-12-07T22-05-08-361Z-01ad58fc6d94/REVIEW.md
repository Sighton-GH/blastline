# Integrated functional replay

The immutable runtime is exact local commit `01ad58fc6d94930c134797beeaf1315deb114cdc`.
Chromium 156.0.8078.114 passed all **219 functional checks**, with no console,
JavaScript, failed-request or HTTP errors. Source hashes and complete assertions
are in `validation.json`; the working checkout advanced only through evidence
and harness commits while the frozen runtime was being served.

Coverage includes native keyboard/touch steering, paused shopping, paid and free
rewards, recovery/retry, 20 forced boss/progression transitions, the complete
catalog, eleven viewport sizes, focus controls, rotation and high-DPR checks.
The rotated 390×844 and 1365×768 captures were inspected at their actual pixels;
the controls, road and formation remain within their resized viewport.

This is `--functional-only`. It contains **no performance or soak result**,
despite retaining the full runner's default duration/threshold metadata. It is
not natural-play, balance or an independent visual scorecard. The report
correctly leaves `automatedFullMatrixPassed` false.

An earlier attempt started at 22:02 UTC but was interrupted by an execution
environment reset before writing a report. That attempt produced no result
and is not counted as either a game failure or a pass.
