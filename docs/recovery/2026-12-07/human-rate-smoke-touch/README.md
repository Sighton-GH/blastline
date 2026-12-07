# Failed harness selector smoke

The first native-touch smoke stopped before deployment because the harness used
`[data-difficulty="veteran"]`, matching both the game canvas and the difficulty
button. Playwright correctly rejected the ambiguous selector. This was a harness
error, not a reproduced game defect. The selector was narrowed to
`button[data-difficulty="veteran"]` before the three successful technical input
smokes in `human-rate-input-smoke-7dfe1ed`. This failed attempt remains preserved
and its acceptance fields are false.
