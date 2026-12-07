# Numeric boundary baseline — nine reproduced failures

The corrected browser probe serves exact immutable runtime `0a6236df61d5`.
It uses explicitly synthetic maximum-safe balances and saved records, native
Deploy/pause/shop navigation, and a real production kill award. These values
are boundary cases, not a claim about ordinary run earnings.

Nine of seventeen checks fail, with no browser errors:

- At 320px and 390px, `9007199.3B` overflows both HUD balance cells.
- At both narrow widths, the full bank value expands/clips the pause dashboard.
  The 320px dashboard reaches x=366px and its point text reaches x=406px;
  Resume and Restart are visibly cut off.
- At all three widths, the final score overflows its result cell.
- Saved strings `"Infinity"` and `"1e309"` load as nonfinite record values, shown
  as `InfinityB` and `∞`. JSON serialization represents those nonfinite values
  as null in the report, while the actual DOM text and screenshot retain the
  observable defect. Other valid record fields must survive sanitation.

The full-bank Game Over screenshots also show a nominal salvage award although
the persisted bank was already full. The adjacent end-of-run credit calculation
is being corrected to distinguish earned salvage from the amount actually
credited. Original screenshots and measurements remain unchanged.
