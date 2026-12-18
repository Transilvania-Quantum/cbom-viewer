# FilterChip

Toggle filters above a table or graph, and a segmented control for mutually exclusive views (group by, density, theme).

**Consumer provides:** a label, an optional posture glyph, and a live count in mono.

- Pressed: `accent-soft` ground, `accent` border, `ink` 600 text. A posture glyph may appear inside a chip; the chip itself never takes a posture colour.
- Counts update with every other active filter, so the user always sees what a click will leave.
- Segmented control: the pressed segment gets a 2px `accent` bottom rule.
