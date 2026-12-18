## Recovery scope

This branch carries the projectile, spawn, pacing, and rendering recovery. Due surges now wait for a real actor slot and only announce after admission. Swarmers and transports retain their promised children, including when the enemy pool is full. Boss armor keeps its red color during repeated hits through a warmer hit mask.

The independent refill, boss warning, resume clock, and storage access fixes are already on `main`. GitHub reports main at `1fffa89`, and the public game and profile modules were verified against the relevant main commits.

## December 8 validation

- The full Chromium run on `b89c2a4` completed all 738 checks. Input, responsive layouts, 60 accelerated waves, and 20 boss encounters passed. The run recorded no console, request, or HTTP errors.
- The five-minute soak passed with 3.46% post-GC heap growth and zero rendered intervals above 50 ms.
- The three 60-second throttled workloads failed the timing gates. Rendered p95 was 116.7 ms in standard dense combat, 216.7 ms for the legally purchased advanced build, and 683.3 ms for synthetic combined maxima. All three recorded 100% of rendered intervals above 50 ms.
- The scoped boss-impact browser observer passed 78 checks across the three tested layouts, including real projectile damage and unchanged base armor pixels, hit timing, and fade.

This PR remains a draft while dense-combat performance, balance, natural play, and visual acceptance remain open. The work log preserves the results and branch dispositions. [Recovery development log](https://github.com/Sighton-GH/blastline/blob/recovery/comprehensive-2026-12-07/docs/RECOVERY_DEVELOPMENT_LOG_2026-12-07.md) · [Owner recovery mandate](https://github.com/Sighton-GH/blastline/blob/main/docs/CODEX_BLASTLINE_RECOVERY_MANDATE.md)
