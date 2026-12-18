## Recovery status

This draft carries the endless-game recovery, including projectile contacts and queued fire, boss timing, truthful child and surge delivery, restored vehicle artwork and silhouette collisions, and a lower-cost projectile drawing path.

Exact Chromium validation at `b89c2a4` ran all 738 checks, including 20 accelerated boss encounters, three 60-second throttled cases and a five-minute soak. The post-GC heap increase was 3.46%. The three 4× workloads recorded rendered p95 of 116.7 ms in ordinary stress, 216.7 ms in the legally purchased build and 683.3 ms in synthetic maxima. All three missed the unchanged release gate.

The newer `2b96d10` integrated short run completed without browser or request errors and still failed dense performance. The vehicle replay passed 42 checks in four layouts. Keep this PR in draft while dense frame pacing, natural gameplay, the full balance matrix, and integrated visual review remain open.

Main includes separately verified refill, boss timing, and storage fixes at `1fffa89`. [Recovery checkpoint](https://github.com/Sighton-GH/blastline/blob/recovery/comprehensive-2026-12-07/docs/recovery/2026-12-07/RESUME_SOURCE_CHECKPOINT.md)

- The joint vehicle and shock revision `b023b32` passed all 219 functional browser checks and 328 Node cases, with two checks skipped for the missing original vehicle art masters.
