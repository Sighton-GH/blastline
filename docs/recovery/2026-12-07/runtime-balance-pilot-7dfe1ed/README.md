# Actual-runtime diagnostic — failed and incomplete

Clean source: `7dfe1ed133f5d9790c91a2c895647446180412e3`.
Requested: 20 seeds per difficulty, 900 combat-second observation limit,
two workers. Actual completion: **34 of 60 runs**. Same-seed reproducibility
after an intervening different pooled run passed. Completed runs had finite
state and no JavaScript errors.

Chromium reported `Target crashed` on Veteran seeds 14 and 16 while two worker
pages were active. Subsequent jobs on the crashed page also failed, leaving
Elite untested. Other native-input and visual-capture browser work overlapped
this diagnostic. The evidence does not distinguish host resource exhaustion,
browser failure, and an application leak; an isolated reproduction with memory
telemetry remains required. The technical acceptance field is correctly false.

The completed Veteran focused runs lasted 695–900+ combat seconds, mostly ending
at waves 18–22. Several were still alive at the 900-second observation limit.
This is sufficient evidence of a run-duration miss against the 300–600-second
target, but the incomplete, censored sample cannot establish final difficulty
ordering or dominance. The first 20 Recruit runs had an overall non-weak median
of 839.483 seconds and five censored runs; the 13 non-weak Veteran runs had a
median of 879.517 seconds and five censored runs. Those are raw sample medians,
not accepted balance conclusions.

This revision includes corrected visible-slot strength aggregation and firing
cadence. The subsequent ordinary-enemy body collision repair can change actual
damage again. Retain this failed diagnostic as before-tuning evidence and run
the full coverage gate on the final combined geometry and calibrated progression.
