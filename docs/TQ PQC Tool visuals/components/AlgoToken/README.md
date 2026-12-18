# AlgoToken

One cryptographic identifier in mono, prefixed by its posture glyph (10px). Use it wherever an algorithm, curve, parameter set, cipher suite or OID appears in the UI.

**Consumer provides:** the family name, an optional parameter (`.tq-param`, in `ink-muted`) and the posture key for the glyph.

- Write names exactly as the standard does: `ML-KEM-768`, `SLH-DSA-SHA2-128s`, `secp256r1`, `TLS_AES_256_GCM_SHA384`. Never prettify or translate them.
- The token itself stays neutral (`panel`, `line`, `ink`). Only the glyph carries posture. `.tq-algo--sel` marks the active filter (`accent-soft` + `accent` border).
- In tables, one token per algorithm. When a cell would hold more than three, show three and a `+N` count.
