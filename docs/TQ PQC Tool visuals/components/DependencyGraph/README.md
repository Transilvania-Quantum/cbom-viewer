# DependencyGraph

The main view of a CBOM tool: components as nodes, and the cryptographic channels between them as edges, each labelled with protocol and key exchange. It answers "what talks to what, protected by what".

**Consumer provides:** nodes `{id, label, posture, meta}`, edges `{from, to, label}`, a layout (left-to-right by call direction; layered/dagre style, not force-directed, so the picture is stable between scans) and the selection.

- Node: a `panel` rectangle, `radius-sm`, `line-strong` 1px border, a 3px left posture rule, a 12px posture glyph, the component id in mono 600 (`ink`) and one line of meta (`ink-muted`). Selected: a 2px `accent` border.
- Edge: a 1px `line-strong` orthogonal route (6px rounded elbows), with a 10px mono label naming the protocol and key exchange, set on the run into the target node with a `panel` halo. Selected or path-highlighted edges: 2px `accent`. No arrowheads unless direction matters to the finding; never animated flow.
- A node's posture is its worst asset. An edge carries no posture colour: the algorithm name already says it, and two colour systems on one graph would compete.
- Clicking a node opens the EvidenceDrawer. Above about 60 nodes, group by system and expand on demand. Don't shrink type below 10px.
