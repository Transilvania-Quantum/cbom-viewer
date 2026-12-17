# Design notes

Ideas and decisions for the viewer, collected before any code is
written. Started on 2026-12-17. Numbers quoted as examples come from the
Bitcoin Core v32.1 CBOM made with cbom-tools (see the last section).
[cbom-walkthrough.md](cbom-walkthrough.md) explains the CBOM itself,
section by section; these notes build on it.

## 1. Goal

- Show a CycloneDX CBOM (1.6 or 1.7) so that a person can understand
  what cryptography a system uses, where, and what a quantum computer
  does to it.
- Do a decent or good job on any CBOM, whoever made it.
- Do an excellent job on the CBOMs cbom-tools makes, from the CBOM file
  alone. Where the file lacks something the viewer needs, the fix goes
  into the CBOM (section 7), not into a side channel.
- Later, and not designed yet: our other deliverables (inventory.yaml,
  levels.yaml, migration.yaml, checklist.yaml, scope.yaml).

## 2. What CBOMkit's viewer does, and what to do better

Seen by loading the Bitcoin Core v32.1 CBOM's 1.6 copy in CBOMkit
(Coeus):

- It lists occurrences, not components: an asset's name is repeated once
  per occurrence, and several assets share a name (14 of ours are named
  SHA-256), with nothing to tell them apart.
- Where an occurrence names a file in the repository, it shows the line
  of code. This works because Bitcoin Core is open source.
- Each occurrence's details have an "Is used by" list, and the items of
  that list a "DependsOn" list. The 1.6 copy has no `dependencies`
  section, so these lists most likely come from `cryptoRefArray`, where
  each protocol's related assets go: "Is used by" on SHA-256 names the
  protocols that reference it, "DependsOn" on a protocol everything it
  references. Because CBOMkit works in occurrences, "DependsOn" lists
  every occurrence of every referenced asset (SHA-256 alone has 51 in the
  1.6 copy). We inferred this from the data, not from CBOMkit's code.

To do better: show components, not occurrences; never use a name as an
identifier; label every link with what it means; link to assets, not to
their occurrences.

## 3. Decisions so far

### 3.1 A separate repository

The viewer reads CycloneDX and imports nothing from cbom-tools; cbom-tools
needs nothing from the viewer. They differ in audience (the viewer is for
anyone's CBOM and may go to clients or be published; cbom-tools is not
published), in stack (a web page against a Python pipeline) and in pace.
And cbom-tools hashes its top-level `*.py`, `collectors/`, `rules/` and
`schema/` into the tools version that every project's findings record: a
viewer inside it could make every project's findings stale.

What the two still share is a contract: the properties cbom-tools adds
and what they mean (section 7).

A project repository can carry a pinned build of the viewer next to its
CBOM, so a client opens one file.

### 3.2 The asset is the unit

An asset is a component of type `cryptographic-asset`. Everything about
an asset is on one page, and its occurrences are inside it, grouped.

### 3.3 Protocols are not the spine

Protocol components group the assets of a network protocol (BIP324, Tor,
I2P), and only those:

- Our 8 protocols reference 17 of the other 90 assets. The 73 they don't
  include most of what matters for Bitcoin: ECDSA and Schnorr
  verification, proof of work, Merkle roots, Taproot tagged hashes, the
  secp256k1 keys, wallet encryption, release and code signatures.
- CBOMs made by scanners are mostly algorithms, keys and other material,
  often with few protocols or none.

No relation in a CBOM covers every asset: in ours, protocols reach 17 of
90, `provides` 53 of 98, and the references from keys, certificates and
other material 24 assets. They make good lenses (section 5.4), not the
main structure.

### 3.4 Categories and migration items: ours, and later

cbom-tools gives every asset a category (`tq:cbom:category` in ours), and
migration.yaml groups assets into migration items. Both are ours, not
CycloneDX's, and the viewer will use them later to make grouping easier.
They are different things:

| | Category | Migration item |
|---|---|---|
| Answers | what kind of use is this? | what changes together, who changes it, when? |
| Decided | before the analysis: the checklist of places to look | after it, from what was found |
| Per asset | exactly one | usually one (3 of ours are in two) |
| In ours | 14 in use | 24 |
| Status | none | soft fork, to do, later, watch, theirs, done, note |
| In the CBOM | yes | no: only in migration.yaml |

They cut across each other: trust-anchors spans 6 items with 4 statuses;
the wallet-signing item spans 3 categories. Categories make a clean tree
to browse; the decisions (statuses) are per migration item.

## 4. The asset list (home screen)

One row per asset:

- **Name and what tells it apart.** Our assets all have a `description`.
  For CBOMs without, show what differs between assets of the same name:
  curve, size, mode, then the main location.
- **Type:** asset type and primitive or material type ("algorithm ·
  signature", "key · private-key", "certificate", "protocol").
- **Quantum exposure** (section 6).
- **Evidence** as counts, not occurrences: "592 occurrences in 78
  places" (our strong random number generator).
- **Provided by,** from `dependencies.provides`: a library, the system
  itself, or "none stated".

Grouped by exposure, then primitive. Assets with `scope: excluded` in a
folded group at the end. Search covers names, descriptions and file
paths, so that "what cryptography is in `src/key.cpp`?" has an answer.

## 5. The asset page

In the order of the questions a reader asks.

### 5.1 What is it

Name, description, type, bom-ref.

### 5.2 Its properties, in words

Rendered by asset type:

- algorithm: primitive, family, curve, parameter set, mode, padding,
  functions, execution environment, implementation platform
- related material (keys and the like): type, size, algorithm, state,
  format, dates
- certificate: subject, issuer, validity, signature algorithm, subject
  key, format
- protocol: type, version, cipher suites, related assets

A field the CBOM doesn't fill shows as "not stated": to anyone judging a
CBOM, an absence is information.

### 5.3 Quantum exposure

Stated or derived, and why (section 6).

### 5.4 Connections

Each link labelled by what its field means, in both directions, pointing
to an asset, never to its occurrences:

- protocol: "uses X25519"; on X25519, "part of protocol I2P SAM"
- key: "a key for ECDSA"; on ECDSA, "its keys"
- certificate: "signed with RSA-SHA384", "certifies key Y", "issued by
  DigiCert G4 CA"
- library: "provided by libsecp256k1"; on the library, "provides …"

In ours this makes the code-signing chains readable, from the leaf
certificate up to Apple's root and its RSA-SHA1-2048.

### 5.5 Where it is found

Occurrences grouped by origin (the source tree; each release archive or
binary), then file, then line. Code shown where the repository is known.
`additionalContext` shown as text. Never a flat list: one of our assets
has 592 occurrences.

### 5.6 Who said so

A small source mark beside each field, from `citations` (CycloneDX 1.7):
which tool or which reviewed file asserted it.

### 5.7 Other properties

Raw, grouped by namespace.

## 6. Quantum exposure: the one thing the viewer computes

Four buckets: broken (Shor's algorithm), weakened (Grover's algorithm),
post-quantum, not applicable or unknown.

- **Stated:** `nistQuantumSecurityLevel` when the CBOM gives it (47 of our
  65 algorithms). Level 0 means none of NIST's categories is met: for a
  public-key primitive that is Shor's algorithm breaking it; for a hash or
  cipher it means weak, not broken.
- **Derived** when it isn't, from the primitive and family, and marked as
  derived:
  - signature, public-key encryption, key agreement and KEM on RSA,
    elliptic curves, finite-field Diffie-Hellman, DSA, ElGamal: broken
  - hashes, MACs, block and stream ciphers, authenticated encryption,
    KDFs: weakened
  - ML-KEM, ML-DSA, SLH-DSA, LMS, XMSS and the like: post-quantum
  - random number generators and "other": not applicable or unknown
- **Inherited** by what isn't an algorithm: a key from its algorithm, a
  certificate from its signature algorithm and key, a protocol from the
  worst of its parts. Shown with where it came from ("via
  ECDSA-secp256k1").

## 7. Other components

In ours: 16 libraries, the system itself in `metadata.component` (the
root of the dependency graph, not in `components`), no services.

They answer "whose code is this?", which decides who has to change an
asset: Bitcoin Core provides 37 assets, libraries 16 (libsecp256k1 9),
and 45 come from no component: certificates, keys, release signatures,
and protocols run by other software (the Tor daemon, the I2P router, the
operating system's entropy). Whether those outside providers should
become components is open.

Other CBOMs vary: a CBOMkit scan is mostly cryptographic assets; a cdxgen
CBOM is a whole SBOM with cryptography added, hundreds of libraries most
of which no asset links to. Any CBOM may use the other component types
(application, framework, operating-system, container, file, firmware,
device …) and `services`.

In the viewer:

- on each asset, "provided by …" (or "no provider stated")
- a provider view: system, then libraries, then what each provides, with
  each library's identity (version, purl, CPE, source and hashes), builds
  and dependencies
- components linked to no asset folded into one line ("312 other
  components, no cryptography attributed"), there but out of the way

## 8. What the viewer asks of our CBOMs

Changes to cbom-tools, so the viewer can be excellent from the file alone:

- **A link to the code.** `metadata.component` has a purl but no `vcs`
  external reference with the repository and commit, so there is no
  standard way to link a line to the source.
- **Function names in `occurrence.symbol`.** Binary findings carry the
  function (`api=CheckSignatureEncoding`) only inside `additionalContext`;
  CycloneDX has a field for it.
- **Source lines of binary findings.** 1,455 of 8,910 occurrences have a
  `line`; most of the rest are in release archives and point back to the
  source only through our text (`source=src/script/interpreter.cpp:211`).
  There may be no standard field for this; if so, it stays ours, and the
  viewer reads it from our CBOMs only.
- **Migration items in the CBOM,** when we get to them (section 3.4).
- **One description of our properties.** Today the `tq:cbom` properties
  are described in the project's METHOD.md (section 5); the namespace is
  set per project (cbom-tools' default is `internal:cbom`). The viewer
  needs one canonical, versioned description, published wherever the
  viewer is.

## 9. Open questions

- Who is the main reader: an engineer doing the work, an analyst checking
  the CBOM, a manager? Assets first suits the first two; managers will
  want migration items.
- Comparing two CBOMs (one release against the next): in the first
  design, or later?
- Form: one file opened offline with nothing to install, or a hosted
  application? This bears on what we can promise about confidentiality.
- Public or private, and under what licence? This also decides where the
  property description (section 8) is published.
- Should the operating system, Tor and I2P be components, so that the 45
  assets without a provider get one (section 7)?

## 10. Reference: the Bitcoin Core v32.1 CBOM

The CBOM these notes quote, as of 2026-12-17
(bitcoin-core-cbom, v32.1/cbom.cdx.json, version 1):

| | |
|---|---|
| assets | 98: 65 algorithms, 16 related material, 9 certificates, 8 protocols |
| other components | 16 libraries; no services |
| descriptions | on all 98 assets |
| shared names | SHA-256 on 14 assets, ECDSA-secp256k1 on 3, six more names on 2 or 3 |
| `nistQuantumSecurityLevel` | on 47 of 65 algorithms |
| protocols' references | 17 of the 90 other assets |
| `provides` | 53 of 98 (the system 37, libraries 16); 45 none |
| occurrences | 8,910 on assets, 1,455 with a `line`; at most 592 on one asset, in at most 98 places |
| categories | on all 98 assets, 14 in use |
| 1.6 copy | only occurrences in files the repository tracks (1,455); no `dependencies`; protocols' related assets in `cryptoRefArray` |
