# Design notes

Ideas and decisions for the viewer. Started on 2026-12-17; stage 1 (any
CBOM) and stage 2 (our `tq:` properties) built on 2026-12-18, stage 3
(the deliverables beside the CBOM) on 2026-12-19, see sections 3.5 to
3.7. Numbers quoted as examples come from the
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
- Show the deliverables cbom-tools writes beside the CBOM when they are
  there: the migration items, the findings and what became of them, the
  documents (section 3.7). A CBOM opened alone loses nothing.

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
CycloneDX's. The viewer uses categories since Stage 2 (section 3.6) and
migration items since Stage 3 (section 3.7), from migration.yaml.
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

### 3.5 Stage 1: decided while building it

- **Form: one HTML file, offline.** Nothing to install, no network
  requests (a CBOM can be confidential). Fonts and logo are inside the
  file; the visual system's Google Fonts import is left out at build
  time. A CBOM can be embedded in the file (`npm run embed`). This
  settles the form question of section 9.
- **CycloneDX 1.6 and 1.7.** 1.6 is read with its field names
  (`curve`, `algorithmRef`, `cryptoRefArray`, `signatureAlgorithmRef`,
  `subjectPublicKeyRef`) into the same links as 1.7; a newer version is
  read as 1.7, with a notice.
- **Posture, not exposure.** Section 6's four buckets became the visual
  system's five postures; [posture.md](posture.md) has the rules and the
  choices made (accepted for now, 2026-12-19).
- **Generic first.** Stage 1 gives no meaning to any vendor property,
  ours included: they are shown raw, by namespace. Stage 2 reads `tq:`
  (section 3.6).
- **Views:** Overview, Assets (list, drawer, asset page), Components,
  Methodology.
- **No dates rail.** The visual system's AppShell has a timeline rail
  under the app bar; the viewer leaves it out (decided 2026-12-18): the
  dates are in the Methodology view, where they have their sources.

### 3.6 Stage 2: decided while building it

[tq-properties.md](tq-properties.md) lists every property and what the
viewer does with it.

- **Read only when present.** The viewer reads `tq:cbom:` (or
  `internal:cbom:`, cbom-tools' default) when the document uses it. A
  CBOM without them looks as in Stage 1: no Categories tab, no extra
  filters, no extra panels. A property of ours the viewer doesn't know
  stays in the raw list.
- **Categories get a view of their own** (section 3.4): the checklist,
  one section per category, in the checklist's order, with its answer
  (the bom-refs it names linked), what isn't covered yet, a posture bar
  and its assets. Also a filter, a grouping of the asset list, and a
  table on the Overview. Migration items came with Stage 3: they are not
  in the CBOM.
- **Shown beside the posture, not in its place.** The CBOM's levels,
  note, sources and "unrated" reason appear under the viewer's posture as
  "What the CBOM states". One exception changes a posture, and only where
  the table decides nothing: `levels:shor` ([posture.md](posture.md),
  choice 8).
- **Weaknesses are not postures.** They get a neutral tag in the list, a
  panel on the asset page, a table on the Overview and a filter, with
  CWE linked; posture colours stay for posture.
- **How it is known** (basis, builds, builds shown, catch-all hits) has
  its own panel on the asset page, and filters for basis and build. The
  builds table lists every build, so a build that lacks the asset shows.
- **The analysis** (surfaces, code scope, artifacts, runs, unused
  cryptography, the source commit, a per-build CBOM's build) is on the
  Overview. Code links point at `source-commit` rather than the purl's
  tag.

### 3.7 Stage 3: decided while building it

- **A folder, not only a file.** Open offers a CBOM file or a folder;
  a folder can also be dropped. `npm run embed -- <folder>` puts the
  whole folder in one HTML file, each file gzipped (v32.1: 42 files,
  16.5 MiB, become a 2.3 MB page). Served with `?cbom=`, the viewer asks
  the same server for the known files beside the CBOM, never above its
  folder. In a folder the CBOM is `cbom.cdx.json` (then `bom.cdx.json`,
  `bom.json`, a lone top-level CycloneDX file). A CBOM opened alone looks
  as in Stage 2: nothing below appears.
- **Download saves what was opened:** the CBOM when it was opened alone,
  the whole folder when a folder was. A browser can't save a folder, so it
  is a zip with the folder inside, written by the viewer (`model/zip.ts`,
  no dependency), each file's bytes exactly as they were. A folder's page
  in Documents downloads that folder. Served with `?cbom=`, the viewer
  can't list the folder, so the button says Download files: the ones it
  found.
- **A served folder can say what it holds** (2026-12-19). With a
  `files.json` beside the CBOM, written by whoever publishes it, a served
  folder reads like one opened from disk: evidence and builds are listed,
  a build's CBOM opens in the viewer, and the download is the whole
  folder. Files are fetched when first read, so opening a CBOM costs one
  small request more. The list is the website's, not a deliverable, and
  does not appear in Documents.
- **Findings say first that they aren't problems** (2026-12-19). The tab
  has no count: 10,873 beside 98 assets read as 10,873 problems. The view
  opens with what they are, what became of them, where the decisions are
  (only with an inventory.yaml) and where to go for what needs attention.
- **One quiet link to our service, on our website only** (2026-12-19).
  `VITE_SERVICE_URL` is set by the website's build, so no other build has
  the link. It shows beside the CBOMs the website serves, never beside one
  the reader opened: the viewer stays neutral about their file. The page's
  Content-Security-Policy is unchanged, as it doesn't govern links.
- **Three views, named after what they show.** Migration
  (migration.yaml), Findings (findings/*.json read with inventory.yaml)
  and Documents (every file of the folder). Tabs: Overview, Assets,
  Categories, Components, Migration, Findings, Documents, Methodology:
  first what the CBOM holds, then what to do about it, then the evidence
  (Migration moved from second place on 2026-12-19).
- **Migration items in the report's order** (by group, then by status,
  as report.py), numbered as in report.md so the two read side by side.
  Each item: its status, what is known, who can fix it, what to move to,
  and its assets with the viewer's posture beside TQ's decision.
  Statuses are neutral tags, never posture colours: a status is TQ's
  judgement of what to do, not NIST's of the algorithm. The statuses the
  summary lists as the work (`act` in migration.yaml) carry the 3px
  status rule. migration.yaml's terms are marked where an item first uses
  them (dotted underline, meaning in the tooltip). Items also appear on
  the Overview (by status, and the work in order), on the asset page and
  in the drawer, under each category, and in Assets as a filter and a
  grouping (an asset in two items is listed under both).
- **Findings: what became of each one.** The inventory's matchers are
  written again in the viewer, as cbom-tools' README defines them; the
  viewer shares no code with cbom-tools. Each finding gets one fate:
  evidence (an occurrence of the CBOM), catch-all (counted toward a
  component, not listed), not cryptography, present but unused, not in
  this CBOM (claimed for an asset of another build, in a build's CBOM),
  or not accounted for. v32.1: 10,873 findings; 8,581 evidence, 1,612
  catch-all, 496 not cryptography, 184 present but unused, none
  unaccounted for. The asset page shows its matchers with their hits,
  and its catch-all hits.
- **A self-check, not a second opinion.** The viewer checks its reading
  against the CBOM: every occurrence names a finding, the matchers bind
  the same findings to the same assets, each asset's catch-all count is
  the one stated. It passes on v32.1 and its build CBOMs. If it fails,
  the CBOM is still shown as it is; the Findings view lists the
  differences.
- **A build's CBOM** (builds/*.cdx.json) opens from Documents with the
  same folder; its findings are those with no `host` or that host, as
  build.py chooses them. Items naming assets the build lacks say so; it
  is not an error.
- **Documents, shown safely.** Markdown is drawn by the viewer from
  marked's tokens, never inserted as HTML: HTML in a document shows as
  text, images are not loaded. Links inside the folder open in
  Documents; a code span that is a bom-ref links to the asset. YAML and
  scripts are shown as written, comments muted. Download gives the exact
  bytes. CBOMs and findings files are not shown as text (too large), but
  have their views.
- **Not read: levels.yaml and checklist.yaml.** They are shown as
  written; the CBOM carries what they say (`levels:*`, `checklist:*`),
  and the viewer reads it there, so the CBOM alone gives the same
  answer.
- **Two small dependencies,** both bundled: js-yaml (the YAML 1.2 core
  schema, so dates stay text) and marked (its tokens only).

### 3.8 Phones: decided while building it

- **One viewer, not two.** The same HTML file adapts to the screen, so a
  link or an embedded CBOM works on every device and no view is missing
  on one. The visual system says nothing about small screens; these rules
  are ours, made with its tokens.
- **Three separate questions,** asked in CSS, for screens only (print is
  unchanged):
  - *Is it narrow?* Up to 900px, a phone or a tablet held upright, there
    is one column. Up to 1100px the details lie over the asset list.
  - *Is it used by finger?* Then controls are at least 40px high, and
    text fields use 16px text, below which iPhones zoom in on them.
  - *Can it hover?* If not, tapping something that has a tooltip shows
    its words at the foot of the screen.
- **The page never scrolls sideways.** Tables become one block per row,
  each value with its label. Only the tabs, tables inside documents,
  hashes and code scroll sideways, each in its own box.
- **Sheets.** On a narrow screen, filters, an asset's details and a
  component's details cover the screen. The phone's Back closes the
  sheet, not the view.
- **What is folded or left out.** The asset list shows name, type and
  posture; occurrences, places and provider are in the details. In
  Migration each item's assets are folded under a line with their number,
  and in Documents the file list is folded above the document.

## 4. The asset list (home screen)

One row per asset:

- **Name and what tells it apart.** Our assets all have a `description`.
  For CBOMs without, show what differs between assets of the same name:
  curve, size, mode, then the main location.
- **Type:** asset type and primitive or material type ("algorithm ·
  signature", "key · private-key", "certificate", "protocol").
- **Quantum posture** (section 6).
- **Evidence** as counts, not occurrences: "592 occurrences in 78
  places" (our strong random number generator).
- **Provided by,** from `dependencies.provides`: a library, the system
  itself, or "none stated".

Grouped by posture, then primitive. Assets with `scope: excluded` in a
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

### 5.3 Quantum posture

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

## 6. Quantum posture: the one thing the viewer computes

Built as the visual system's five postures (Not assessed, Disallowed,
Quantum-vulnerable, Hybrid, Quantum-safe); [posture.md](posture.md) has
the rules as built. The first idea, kept for the record, was four
buckets: broken (Shor's algorithm), weakened (Grover's algorithm),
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
- **Migration items in the CBOM.** The viewer reads them from
  migration.yaml when the folder is open (section 3.7); a CBOM sent
  alone has none.
- **A library's catch-all hits.** build.py counts an asset's catch-all
  findings in `catch-all-hits` but drops a library's without a count
  (71 for libsecp256k1 in v32.1). Count them too, or say they are
  dropped.
- **One description of our properties.** Today the `tq:cbom` properties
  are described in the project's METHOD.md (section 5); the namespace is
  set per project (cbom-tools' default is `internal:cbom`). The viewer
  needs one canonical, versioned description, published wherever the
  viewer is. [tq-properties.md](tq-properties.md) describes what the
  viewer reads today, and what it asks of cbom-tools; it can be the start.

## 9. Open questions

- Who is the main reader: an engineer doing the work, an analyst checking
  the CBOM, a manager? Assets first suits the first two; managers will
  want migration items.
- Comparing two CBOMs (one release against the next): in the first
  design, or later?
- ~~Form: one file opened offline with nothing to install, or a hosted
  application?~~ One offline file (section 3.5).
- Public or private, and under what licence? This also decides where the
  property description (section 8) is published.
- Should the operating system, Tor and I2P be components, so that the 45
  assets without a provider get one (section 7)?
- Does the NSA's advisory of 2026-12-01 ("Immediate Actions Push Toward
  PQC") change any posture rule? Later (decided 2026-12-19); it needs the
  PDF saved in the repository first.
- A query syntax for the asset search (field and value terms, as
  proposed on 2026-12-18)? Not now (decided 2026-12-19); search stays
  plain text, and the filters do the rest.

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
