# PostureBadge

The quantum-posture verdict for one asset: a glyph plus a fixed word, on its soft ground. It is the only place the posture colours appear as fills behind text, and it is the system's security claim, so the labels follow NIST's own terms.

**Consumer provides:** `data-p` = `unknown` · `disallowed` · `vulnerable` · `hybrid` · `safe`, and the glyph SVG for that key (the shapes are in every preview's markup). The label text is fixed; do not invent synonyms.

| `data-p` | EN | RO | Glyph | Members |
|---|---|---|---|---|
| `unknown` | Not assessed | Neevaluat | dashed ring | unparsed, proprietary, parameters missing |
| `disallowed` | Disallowed | Interzis | filled square | NIST SP 800-131A disallowed today: MD5, SHA-1 signatures, DES/3DES, RC4, RSA/DH < 2048; after 2030 also 112-bit symmetric |
| `vulnerable` | Quantum-vulnerable | Vulnerabil cuantic | filled diamond | RSA, DSA, DH, ECDH, ECDSA, EdDSA at any size |
| `hybrid` | Hybrid | Hibrid | half-filled circle | X25519MLKEM768, composite ML-DSA |
| `safe` | Quantum-safe | Rezistent cuantic | filled circle | ML-KEM, ML-DSA, SLH-DSA, LMS/XMSS, AES-128/192/256, SHA-2, SHA-3 |

- The shape carries the meaning on its own: angular means action is needed, round means no quantum action is needed. Glyphs are 12px inline SVG (10px inside AlgoTokens), because CSS shapes under 10px blur together on a projector.
- **Policy flags are not postures.** When a client adopts a stricter policy than NIST (CNSA 2.0, BSI TR-02102, an internal standard), assets that are safe but below that policy get an outlined `.tq-policy` flag ("Below CNSA 2.0") next to their posture. The flag is neutral `policy` ink, never a posture colour.
- `.tq-posture--plain` drops the ground for dense tables where a whole column is posture.
- Never use posture colours for buttons, links or selection.
