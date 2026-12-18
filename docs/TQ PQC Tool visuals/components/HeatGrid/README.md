# HeatGrid

A matrix of counts (function × algorithm, component × protocol) on the single-hue `seq-1`…`seq-5` ramp. Posture is carried by the AlgoToken glyphs in the header, never by cell colour.

**Consumer provides:** row and column labels, the counts, and the bucketing into five quantiles.

- Zero is a different kind of cell: `panel` with a `line` outline and a centred `·`. It is never `seq-1`, so "none" and "a few" can't be confused. Numbers on `seq-1`–`seq-3` use `on-seq-light`, on `seq-4`–`seq-5` `on-seq-dark`.
- The two lowest steps are only about 1.35:1 apart, so counts are always printed on the cells; colour shows the shape of the matrix, the number gives the value.
- 2px cell gaps, `radius-xs`. Always show the legend, including the "none" swatch.
- Charts in general follow the same rule: navy/slate structure, one series may be `accent`, and posture colours appear only where the series *is* a posture.
