# EvidenceDrawer

The right-hand drawer (360px) that opens when a row or graph node is selected. It holds everything needed to defend one finding: what it is, where it was found, what NIST says, and what to do.

**Consumer provides:** the asset identity (eyebrow: type · component; title: the identifier in mono), its posture and any policy flags, a definition list of properties, and the evidence list.

- Fixed property order: Primitive · Used in · NIST status · Replace with · Migrate by. "NIST status" quotes the transition schedule in plain words; "Replace with" is an AlgoToken.
- Evidence is a list of EvidenceRefs, most specific first. The standard or regulation the verdict rests on is always the last line.
- The drawer pushes the workspace instead of covering it, so the selected row stays visible. Close with Esc.
