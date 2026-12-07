# Interrupted numeric UI probe

The first probe used `#homePanel` instead of the actual `#menu` container and
stopped before completing any check. This is a harness selector error, not a
game failure or pass. Its original error and immutable runtime manifest remain
here. The corrected harness runs separately and does not overwrite this result.
