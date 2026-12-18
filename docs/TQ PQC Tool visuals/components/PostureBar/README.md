# PostureBar

The tools' summary device: one stacked, full-width bar showing the share of assets in each posture, with a legend that gives glyph, word and count.

**Consumer provides:** counts per posture (a posture with zero assets is left out of both bar and legend), the total for the eyebrow, and an `aria-label` sentence with the percentages.

- Fixed order: **Not assessed** first, set apart by a 4px gap, then Disallowed → Quantum-vulnerable → Hybrid → Quantum-safe. Not assessed leads because coverage comes first: until an asset is discovered and parsed, nothing else about it is known. The rest reads from most work to least.
- The fills alternate dark and light, so adjacent segments differ in lightness by at least 2:1 in both themes, and the separated Not assessed segment differs by 2:1 from Disallowed. Every fill is at least 3:1 on `panel`. The bar still reads in greyscale print, and the legend is required anyway.
- 12px tall in panels, 8px inline in table cells (`.tq-pbar--inline`). Square ends (`radius-0`), with 1px `panel` gaps between segments.
- Do not sort by size, and do not draw it as a donut.
