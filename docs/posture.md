# Quantum posture

The one judgment the viewer makes of its own. Everything else it shows is
the CBOM's content. Code: `src/posture/` (`table.ts` identifies
algorithms, `classify.ts` judges one algorithm, `posture.ts` does keys,
certificates and protocols). Tests: `test/posture.test.ts`.

## The scale

The TQ visual system's five postures, with their fixed labels, in their
fixed order. They replace the four "exposure" buckets of
[design.md](design.md) section 6 (broken, weakened, post-quantum,
unknown): Grover's algorithm does not move a symmetric algorithm at 128
bits or more out of Quantum-safe, and Disallowed (below NIST's minimum
today) is a posture of its own.

| Posture | When | Basis |
|---|---|---|
| Not assessed | the CBOM doesn't say enough to identify the algorithm, or no published decision covers it | none |
| Disallowed | NIST no longer allows it today; strength below 112 bits; 112 bits after 2030; quantum-vulnerable after 2035 | SP 800-131A Rev. 2, SP 800-57 Part 1 Rev. 5, IR 8547 |
| Quantum-vulnerable | classical public-key cryptography, at any key size | IR 8547 |
| Hybrid | classical plus post-quantum, judged on the post-quantum part | IR 8547 |
| Quantum-safe | NIST post-quantum standards; symmetric algorithms and hashes at 128-bit strength or more | FIPS 203, 204, 205; SP 800-208; IR 8547 |

Missing data is never safe.

## Algorithms

In order:

1. **Identify** from, in turn: the name when it says hybrid
   (X25519MLKEM768, X-Wing, composite signatures), `algorithmFamily`
   (all 99 values of CycloneDX 1.7), the OID, the name, and finally the
   elliptic curve. The result records which field identified it.
2. **Hybrid** first.
3. **Disallowed** for SHA-1, MD2/4/5, DES, 3DES, RC2, RC4, Blowfish,
   CAST5, IDEA, Skipjack, A5/1, A5/2 and the like, and for anything whose
   classical strength is below 112 bits. Strength is the stated
   `classicalSecurityLevel`, or derived: RSA and finite-field from the key
   size (from the name, `parameterSetIdentifier`, or the size of the keys
   linked to it; SP 800-57 table), elliptic curves from the curve (half
   the bits; 25519 → 128, 448 → 224), hashes from the digest (half).
4. **Quantum-vulnerable** for RSA, finite-field and elliptic-curve
   cryptography, pairings and PAKEs.
5. **Quantum-safe** for NIST post-quantum standards and approved symmetric
   algorithms; other designs name their standing.
6. **Stated by the CBOM:** Quantum-vulnerable when none of the above
   applies and the CBOM is one of ours and states that Shor's algorithm
   breaks it (`tq:cbom:levels:shor`). See choice 8.
7. **Not assessed** otherwise.

`nistQuantumSecurityLevel` never decides a posture alone. Where it
contradicts the table, the table wins and the asset page notes it; the
same for `tq:cbom:levels:shor`. The CBOM's own levels, note, sources and
"unrated" reason are shown beside the viewer's posture, never in its
place ([tq-properties.md](tq-properties.md)).

## Keys, certificates, protocols

The worst posture of their parts, in the order Disallowed,
Quantum-vulnerable, Not assessed, Hybrid, Quantum-safe:

- material: the algorithms it is a key for or made with
  (`relatedCryptographicAssets`, `algorithmRef`); else what it relates to
- certificate: signature algorithm and certified key; else the
  certificates it relates to
- protocol: what it uses (references), plus cipher suite names whose
  references resolve to nothing, TLS groups, TLS signature schemes and
  IKEv2 transforms, classified by name

Each part is listed on the asset page, linked.

## Choices made

These go beyond, or differ from, the visual system's README and the
design notes. All eight are accepted for now (2026-12-19). Each is one
line in the code to change. The NSA's advisory of 2026-12-01 ("Immediate
Actions Push Toward PQC") may change some; it will be read later.

1. **RSA, DH or EC with no key size: Quantum-vulnerable,** with the note
   "Key size not stated". The visual system's example rule says
   "RSA key without size → Not assessed". We chose Quantum-vulnerable
   because it is true at every size; only the Disallowed boundary needs
   the size. *Where:* `classify.ts`, public-key branch.
2. **SHA-1 in any use: Disallowed.** SP 800-131A disallows SHA-1 for
   signatures and still allows it for some other uses (HMAC, KDFs, git
   object ids) until 2030. One rule is easier to read, and NIST retires
   SHA-1 entirely after 2030. *Where:* `table.ts`, `weak`.
3. **Symmetric algorithms NIST hasn't standardised (ChaCha20, Poly1305,
   BLAKE2, Camellia, SM4…): Quantum-safe,** with "not a NIST standard".
   A posture is about quantum computers; standing is said in words.
4. **Post-quantum designs NIST hasn't standardised (Falcon until FIPS
   206, HQC until its standard, Classic McEliece, FrodoKEM, BIKE, Kyber
   and Dilithium as submitted): Quantum-safe,** with their standing.
5. **Random number generators other than NIST's DRBGs: Not assessed.**
   NIST rates only its own (SP 800-90A).
6. **Handshake protocols (TLS, DTLS, QUIC, SSH, IPsec, IKE) whose key
   exchange isn't stated get a "key exchange (not stated)" part, Not
   assessed,** so a TLS 1.3 protocol listing only its cipher suites (which
   don't name the key exchange) never reads as Quantum-safe.
7. **An RSA or finite-field key below 112 bits of strength is Disallowed**
   even when its algorithm, sizeless, is Quantum-vulnerable.
8. **Our CBOM's `levels:shor` fills a gap in the table** (added in Stage
   2, 2026-12-18). Where TQ's table rates an algorithm Not assessed and
   the CBOM states, with its sources, that Shor's algorithm breaks it,
   the asset is Quantum-vulnerable, marked "stated by the CBOM". It never
   overrides the table, and no other vendor's property is read. In Bitcoin
   Core v32.1 it moves one asset: MuHash3072, whose collision resistance
   reduces to discrete logarithms modulo a 3072-bit prime. The
   alternative is to keep such assets Not assessed and only show the
   CBOM's statement. *Where:* `classify.ts`, `classifyAlgorithm`.

## The reference date

Today's local date where the viewer runs. Not the CBOM's timestamp: a
posture says what holds now. The transition dates, shown in the
Methodology view, are the general milestones (EU PQC roadmap, NIST IR
8547), with no sector obligations: the viewer is for anyone's CBOM.
