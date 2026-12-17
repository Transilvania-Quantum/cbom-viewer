# How a CBOM works: a walkthrough of the Bitcoin Core v32.1 CBOM

A section-by-section reading of a real CBOM, compacted from a
conversation in December 2026, kept because it shows what a CBOM can
and cannot say, and so what a viewer should show. Each section ends
with what it means for the viewer; [design.md](design.md) turns those
into a design.

The CBOM is bitcoin-core-cbom's `v32.1/cbom.cdx.json`: CycloneDX 1.7,
made with cbom-tools. Figures are those of the CBOM after the fixes the
walkthrough led to (serial `urn:uuid:2615ea6f-1ec6-5fb2-b7c1-7d5047d92ac7`,
version 1, dated 2026-12-16). Section 9 lists what was found and fixed.

## 1. The document at a glance

| part | what it holds | here |
|---|---|---|
| header | `bomFormat`, `specVersion`, `serialNumber`, `version` | CycloneDX 1.7 |
| `metadata` | the document itself: when, by whom, with what, about what | Bitcoin Core 32.1 |
| `components` | the things described | 98 cryptographic assets, 16 libraries |
| `dependencies` | who uses whom, who implements what | 17 entries |
| `compositions` | how complete those lists are | 3 |
| `citations` | who supplied each field (new in 1.7) | 15 sources, 10,843 pointers |

## 2. Components

### 2.1 `type`, `bom-ref`, `name`

- **`type`** is required and takes one of 13 values: application,
  framework, library, container, platform, operating-system, device,
  device-driver, firmware, file, machine-learning-model, data,
  cryptographic-asset. Only `cryptographic-asset` (since 1.6) can have
  `cryptoProperties`; it is what makes a BOM a CBOM. Ours uses
  `cryptographic-asset` (98), `library` (16) and `application` (Bitcoin
  Core itself, in `metadata.component`, not in `components`).
- **What kind of cryptography** is one level down, in
  `cryptoProperties.assetType`: `algorithm` (65 here),
  `related-crypto-material` (keys, seeds…; 16), `certificate` (9),
  `protocol` (8).
- **`bom-ref`** is the identity: unique in the file, the target of every
  link. Not meant for display. cbom-tools uses readable ones
  (`ecdsa-verify`); scanners often use UUIDs.
- **`name`** is for people and need not be unique. Three components are
  named ECDSA-secp256k1: `ecdsa-verify` (consensus checks every
  signature), `ecdsa-sign` (the wallet signs) and `message-signing`
  (`signmessage`/`verifymessage`, a different format). 14 are named
  SHA-256.

For the viewer: identify by `bom-ref`, never by name. Two views follow
from this: by name, "which algorithms are in here" (ECDSA-secp256k1,
three uses); by `bom-ref`, "which uses" (three assets).

### 2.2 What a component is: a decision, not a discovery

Tools produce findings: a call to `secp256k1_ecdsa_verify` in
`interpreter.cpp`, a `VerifyScript` symbol in `bitcoin-qt`, a string in
a binary, a spend accepted on regtest. That these four are one asset,
"consensus signature verification", takes understanding what the code
is for. An SBOM gets its units for free from package names and
lockfiles; cryptography has no natural unit.

In cbom-tools the decision is written in the project's `inventory.yaml`:
every component comes from one inventory entry, and `build.py` creates
none on its own. Each entry has `match` rules that assign findings to
it, applied mechanically. Findings that aren't cryptography are
dismissed with a reason; cryptography present but unused is recorded
with a reason. The gate (`check.py --strict`) fails when a finding is
left unassigned, a component has no evidence, or a build's binaries show
an asset its entry leaves out. So the tools decide what has to be
accounted for, and people decide how it is divided and what each part
means. Two analysts can divide the same findings differently and both
pass; the gate can't tell a finding assigned to the wrong component
(section 9, fix 1).

The rule used here: **one algorithm, with one set of parameters, in one
use**, where a use is defined by the migration question: what a quantum
computer changes, and who can change it. Hence three ECDSA components:
changing consensus verification takes the whole network, changing how
the wallet signs is the wallet's decision.

The schema forces many splits: every field of `algorithmProperties`
takes one value (one curve, one family, one level), so variants that
differ in any structured field can't share a component without one
value standing for all. Lumping has a cost: the I2P lease-set
encryption was one component for ECIES-X25519 and ElGamal-2048, and its
fields said "ECIES, 112 bits", true of neither (ECIES-X25519 is 128,
the 112 is ElGamal's). It is now two components. A reasonable rule:
split whenever variants would differ in a structured field.

A feature (BIP324, Tor) is usually several components: a protocol or
key component linked to the algorithms it uses. One algorithm can serve
several features: X25519 serves Tor, I2P and cjdns.

For the viewer: a CBOM's components reflect its maker's choices. A
scanner's CBOM usually has one component per detected algorithm; ours
has one per use. The viewer can't assume either, and should make the
difference visible (several assets with one name, an asset with
several algorithms).

### 2.3 `description`

Free text, no rules. In ours it is the inventory's `purpose`, and the
only place that says what the asset protects and how it is used ("Every
node runs it for every input of every block it validates"). No tool can
read it; anything a tool filters on must also be a structured field or a
property.

For the viewer: show it prominently; for ours it is what tells
same-named assets apart.

### 2.4 `cryptoProperties`

```
cryptoProperties
├─ assetType  (required)          algorithm | certificate | protocol | related-crypto-material
├─ algorithmProperties            when assetType = algorithm
├─ certificateProperties          … certificate
├─ relatedCryptoMaterialProperties … related-crypto-material
├─ protocolProperties             … protocol
└─ oid
```

Rules of the schema:

- Only `assetType` is required; every field inside is optional.
- Nothing ties `assetType` to its sub-object; matching them is a
  convention.
- No extra fields at any level. That is why makers put their own data
  in `properties` (2.5).
- Two closed lists in 1.7: `algorithmFamily` (77 families, from
  `cryptography-defs.schema.json`) and `ellipticCurve` (246 curves,
  written `namespace/name`, hence `secg/secp256k1`).
- Deprecated in 1.7: `curve`, `algorithmRef`, `signatureAlgorithmRef`,
  `subjectPublicKeyRef`, `cryptoRefArray`, `certificateExtension`;
  replaced by `ellipticCurve`, `relatedCryptographicAssets` and
  `certificateFileExtension`. 1.6 CBOMs still use the old ones.

`algorithmProperties`: `primitive` (drbg, mac, block-cipher,
stream-cipher, signature, hash, pke, xof, kdf, key-agree, kem, ae,
combiner, key-wrap, other, unknown), `algorithmFamily`, `ellipticCurve`,
`parameterSetIdentifier`, `cryptoFunctions` (generate, keygen, encrypt,
decrypt, digest, tag, keyderive, sign, verify, encapsulate, decapsulate,
other, unknown), `classicalSecurityLevel` (bits),
`nistQuantumSecurityLevel` (0–6; 0 means none of NIST's categories is
met), `mode`, `padding`, `executionEnvironment`,
`implementationPlatform`, `certificationLevel` (FIPS 140, Common
Criteria).

The other three: related material has `type` (private-key, public-key,
secret-key, seed, nonce, salt, signature, digest, password, token…),
`size`, `state` (SP 800-57 key states), `format`, dates, `securedBy`;
certificates have subject, issuer, validity dates, format, fingerprint,
state, extensions; protocols have `type` (tls, ssh, ipsec, ike, sstp,
wpa, dtls, quic, the AKA variants, other, unknown), `version`,
`cipherSuites`, `ikev2TransformTypes`.

**Links between assets:** `relatedCryptographicAssets`, a list of
`{type, ref}` (`type` free text: publicKey, privateKey, algorithm…). It
exists on keys, protocols and certificates, not on algorithms, so links
always point toward algorithms: `secp256k1-public-keys` names
`ecdsa-verify`, but `ecdsa-verify` has no list of its keys.

Where the schema doesn't fit Bitcoin Core, which explains most of our
properties:

1. `algorithmFamily` has no Schnorr, MuSig2, MuHash or BIP32, and no
   "other": 20 of our 65 algorithms leave it out.
2. No Bitcoin protocol is a protocol type: BIP324, v1 P2P, PSBT, Tor,
   I2P SAM, cjdns, ZMTP and HWI are all `other`.
3. A quantum level of 0 doesn't say why: ECDSA is 0 because Shor's
   algorithm breaks it, SHA-1 and RIPEMD-160 for classical weakness. Ours
   adds `tq:cbom:levels:shor` (21 algorithms).
4. No way to say "not rated": SipHash, CRC-32 and the random number
   generators leave both levels out and carry `tq:cbom:levels:unrated`
   with the reason (18).

For the viewer: render by asset type; show unfilled fields as "not
stated"; compute the back-links the schema lacks (an algorithm's keys,
protocols, certificates); read both the 1.6 and the 1.7 link fields;
don't treat level 0 as "broken by Shor" without the primitive (design.md
section 6).

### 2.5 `properties`

CycloneDX's extension point: a list of `{name, value}`. Values are
always strings (`"46"`, `"true"`, comma-separated lists). Names may
repeat (the metadata has 28 `tq:cbom:release:artifact` entries) and
should carry a namespace; ours is `tq:cbom:`.

On our assets:

| property | on | meaning |
|---|---|---|
| `category` | 98 | the area it belongs to, one of the checklist's categories (decided) |
| `basis` | 98 | how it is known: measured (seen in a run, 23), observed (reported by the signed release, 5), inferred (code and binaries only, 70) (computed) |
| `builds` | 98 | which builds contain it (decided) |
| `builds:shown` | 98 | which builds' own binaries or runs show it (computed); macOS binaries are stripped, so symbols vanish there |
| `levels:shor` | 21 | Shor's algorithm breaks it |
| `levels:sources` | 47 | the citations behind the two levels |
| `levels:note` | 42 | why the level is what it is |
| `levels:unrated` | 18 | why no standard rates it |
| `weakness` | 13 | a known weakness, `id: explanation` |
| `catch-all-hits` | 45 | how many catch-all findings (crypto words, header names) count toward it; counted, not listed |

The metadata's properties record the analysis: source commit, release
and binary artifacts with hashes, code scope and file counts, runtime
runs and why some builds weren't run, which analyses ran, the checklist
answers, and the unused cryptography.

For the viewer: a generic tool can only show these as raw pairs, and
that is the catch. Show unknown namespaces raw and grouped; render ours
when present; parse values as strings.

### 2.6 `evidence`

Five optional parts: `occurrences`, `identity` (proof of name, version,
purl or hash, with technique and confidence), `callstack`, `licenses`,
`copyright`. Ours uses only `occurrences`. An occurrence has `location`
(required), `line`, `offset`, `symbol`, `additionalContext`, `bom-ref`;
ours fills `location` and `additionalContext` always, `line` for source
(1,566), never `offset`, `symbol` or `bom-ref`.

**Each occurrence is one finding** of the findings files: `location` is
its path, `line` its line, `additionalContext` is `<rule>: <params>`.
The rule's prefix tells the analysis:

| analysis | prefixes | occurrences | example |
|---|---|---|---|
| binaries | `bin-` | 7,553 | `bitcoin-32.1-aarch64-linux-gnu.tar.gz/bitcoin-32.1/bin/bitcoin-qt`, `bin-btc-function: … api=CheckSignatureEncoding … source=src/script/interpreter.cpp:211` |
| source and build | `cpp-`, `c-`, `mk-`, `trust-`, `cmake-`, `guix-`, `py-`, `sh-`, `nsis-` | 1,566 | `src/pubkey.cpp`, line 53, `c-secp256k1-call: fn=secp256k1_ecdsa_signature_parse_compact` |
| runtime | `rt-` | 107 | `rt-spend-verified: host=… output=p2wpkh scheme=ECDSA (DER) by_peer=yes` |
| release | `rel-` | 52 | `SHA256SUMS`, `rel-checksum-coverage: checked=28 missing=0` |

**Binary findings.** A `bin-btc-function` finding says a function of
that name is compiled into that executable. The Linux executables are
stripped; the symbols come from the matching debug files. Whether a
function is Bitcoin Core's or a library's is built into the rules
(`bin-btc-*` match Bitcoin Core's names, `bin-secp256k1-*`
libsecp256k1's), with exceptions recorded in the inventory. Since the
fixes, the binaries collector also reads the debug files' line tables,
so 4,573 binary occurrences name their source line (`source=…`); macOS
ships no debug files, so its findings don't.

**What depends on the evidence:** `basis` (the 23 measured assets are
exactly those with a runtime occurrence) and the per-build CBOMs, each
of which keeps only its build's evidence plus the shared source
evidence, so one asset can be measured in one build and inferred in
another.

**What the evidence leaves out:** catch-all findings (counted in
`catch-all-hits`), dismissed and unused findings (in the inventory), and
why a finding was assigned to this component (the inventory's `match`
rules; no occurrence records it).

**How to read the counts:**

- Occurrence counts measure assignments, not importance: of the three
  ECDSA assets, `message-signing`, which matters least, has the most
  occurrences (211, against 154 for consensus verification), because a
  string and a module's symbols count toward it in every binary.
- One finding can count for an algorithm and also for the library,
  protocol, key or certificate built on it: 9,278 occurrences are 8,532
  distinct findings. Don't add counts across components.
- No finding counts for two algorithms (an inventory rule; checked on
  this CBOM).

For the viewer: never size or rank by occurrence count as if it were
importance; group occurrences by origin (source tree, each release
archive), then file, then line; de-duplicate when totalling across
components; show `additionalContext` as text; the source line of a
binary finding is ours (`source=`), not standard.

### 2.7 Libraries

Our 16 libraries carry `version` (15), `purl` (14: `pkg:github/…` for
GitHub sources, `pkg:generic/…` for `depends/` builds, which tools match
less reliably), `cpe` (1), `externalReferences` (14: subtree
repositories at their commit; source archives with SHA-256), and
`properties` (`builds`, `builds:shown`). UniValue has neither version
nor purl, and its inventory entry says why. Seven libraries have no
evidence: no cryptographic finding was assigned to them. They are listed
so the CBOM says what the binaries contain, including libraries with no
cryptography of their own (LevelDB uses CRC-32C through google-crc32c).

A component can have 36 fields, of which only `type` and `name` are
required. Two that a CBOM may leave out matter to readers:

- **`scope`**: required, optional or excluded; when missing, tools
  assume required (needed at runtime). Ours sets `excluded` on the two
  assets in no build, `commit-signatures` and `maintainer-pgp-keys`.
- **`hashes`** and external references: where SBOM tools look for a
  component's hashes and sources.

For the viewer: a library page shows identity (version, purl, CPE,
sources and hashes), builds, what it provides and depends on; excluded
assets go apart from the shipped ones.

## 3. `dependencies` and `compositions`

Each entry has `ref` (a `bom-ref`), `dependsOn` (what it uses) and
`provides` (what it implements; the schema's own example is a crypto
library implementing an algorithm, and implementing doesn't imply using).
The schema's reading rules: a component with no dependencies still gets
an entry with an empty list; a component missing from the graph has
**unknown** dependencies; `compositions` says outright how complete each
list is (complete, incomplete, unknown, …).

Ours, after the fixes:

```
system (Bitcoin Core 32.1)        provides 37 assets it implements itself
 └─ dependsOn 16 libraries
      libsecp256k1    provides 9 (ECDSA, Schnorr, MuSig2, ElligatorSwift, the keys…)
      qt              provides 2; dependsOn libxcb, libxkbcommon
      ctaes, google-crc32c, zeromq, sqlite, gcc-runtime   provide 1 each
      leveldb         dependsOn google-crc32c
      libxkbcommon    dependsOn libxcb
      libmultiprocess dependsOn capnp
compositions: complete 14, incomplete 2, unknown 1
```

Assets never get an entry of their own; asset-to-asset links live in
`relatedCryptographicAssets`. 53 of 98 assets have a provider; the other
45 are certificates, keys, release signatures and protocols run by other
software (Tor, I2P, cjdns routers, the operating system).

For migration this answers "whose code would have to change?":
libsecp256k1's nine assets belong upstream, Qt's to Qt, the 37 to Bitcoin
Core.

For the viewer: show "provided by" on every asset; treat a missing entry
as unknown, not as none, unless `compositions` says complete.

## 4. `citations`

New in 1.7: which fields (`pointers`, JSON Pointers like
`/components/12/description`, or `expressions`), who supplied them
(`attributedTo`, a `bom-ref` of a tool, component, organisation or
person, and/or `process`), when (`timestamp`, required), plus `note` and
`signature`.

Ours declares its sources in `metadata.tools` and credits every field:

| source | pointers | credited with |
|---|---|---|
| `tool:lief` | 7,213 | binary occurrences |
| `tool:semgrep` | 1,566 | source occurrences |
| `tool:asn1crypto` | 340 | occurrences from code signatures and certificates |
| `tool:regtest` | 107 | runtime occurrences |
| `tool:release-signatures` | 52 | release occurrences |
| `tool:build` | 258 | computed fields (basis, builds shown, catch-all hits, lifecycles) |
| `collector:*` (4) | 57 | each analysis's run data in the metadata |
| `data:inventory` | 762 | names, descriptions, asset types, categories, related assets, dependencies… |
| `data:levels` | 222 | security levels and the levels properties |
| `data:scope` | 173 | code scope, builds, the document's identity |
| `data:checklist` | 17 | checklist answers |
| `data:cryptography-registry` | 76 | families and primitives filled in from names |

This is where "tools find, people decide" becomes machine-readable: each
decided field points to the file it was decided in, whose note says how
it was reviewed. The registry citation explained an oddity: `build.py`
fills `algorithmFamily` by matching names against the CycloneDX
Cryptography Registry, so no person chose those values.

Limits: assigning an occurrence to a component is never credited (the
pointer covers the occurrence: "Semgrep found this", not "the inventory
put it here"); pointers depend on array positions, so they are valid for
that exact file only.

For the viewer: a small source mark beside each field, distinguishing
found by a tool, computed, and decided by people.

## 5. `metadata` and the header

- **`serialNumber` and `version`:** CycloneDX's model for a corrected BOM
  is the same serial with `version` + 1. Ours derives the serial from the
  system's identity (name, version, purl, spec version), so it stays the
  same across revisions, and counts `version` against the last commit.
  Before the fixes, every revision had a new serial and version 1, so
  revisions looked like unrelated BOMs.
- **`timestamp`:** when the BOM was made; ours is the analysis date,
  which the gate makes move when the CBOM changes.
- **`lifecycles`:** where the data comes from: `pre-build` (source and
  build files), `post-build` (release binaries and signed files),
  `operations` (regtest runs).
- **`tools`:** 17: cbom-tools' build and four collectors; LIEF,
  c++filt, addr2line, asn1crypto, Semgrep, the release-signature checker,
  regtest (Bitcoin Core itself on a private chain); and five data sources
  (the four decision files and the registry). The citations point here.
- **`manufacturer`, `authors`:** who made the BOM, not the software.
- **`component`:** what the BOM describes, the root of the dependency
  graph: Bitcoin Core 32.1, `pkg:github/bitcoin/bitcoin@v32.1`.
- **`licenses`:** the BOM's own licence, CC-BY-4.0.
- **`distributionConstraints.tlp`:** CLEAR (new in 1.7; the Traffic
  Light Protocol: CLEAR, GREEN, AMBER, AMBER_AND_STRICT, RED).

For the viewer: a header card (what, which version, when, by whom, from
which analyses, under which licence and TLP); serial and version are how
it recognises two revisions of one BOM, for comparing them.

## 6. What a CBOM does for a migration

Take `src/pubkey.cpp:53`, `c-secp256k1-call:
fn=secp256k1_ecdsa_signature_parse_compact`. The rule matched a call (not
a word), and the inventory sorted it under `ecdsa-verify` by the
function's name. The line is inside Bitcoin Core's lenient DER parser,
kept because pre-2015 signatures in the chain weren't strict DER. It
will never change: nodes verify the chain's history forever, and
post-quantum signatures come in beside ECDSA, by a soft fork, not by
editing this line.

So the action doesn't come from the evidence. It comes from the
migration item (here `consensus-signatures`, status soft fork, owned by
the whole network), which lives in migration.yaml and the report, not
in the CBOM. What the lines are for:

1. **Checking the CBOM:** anyone can confirm a claim in minutes.
2. **Catching new dependence between releases:** a new call site joins
   its asset; a new kind of call fails the gate until someone decides.
3. **Marking the work** where the change is in the project's own code:
   BIP324's key exchange, where `ellswift-ecdh`'s evidence is the code
   that changes.

What they can't say: for signatures, urgency comes from exposure (value
behind public keys visible on the chain), which is chain data, not code.

**The CBOM among the deliverables.** The analysis (the inventory, levels,
migration items) is most of the work and what is sold; the report is
what decision-makers read. The CBOM is the analysis in a standard form,
and does what the others can't: a client can use it without our tools,
it adds up across hundreds of systems ("where do we still use
RSA-2048?"), it composes along the supply chain, and it can be compared
release to release. Writing it also caught errors the YAML let through
(section 9, fixes 2–4).

For the viewer: lines serve verification and tracking; the decisions
(what to do, who) will come with the migration items, later.

## 7. What CBOMkit shows

See [design.md](design.md) section 2: CBOMkit lists occurrences, not
components, and its "Is used by" / "DependsOn" lists come from
`cryptoRefArray` and list occurrences of the linked assets.

## 8. What this means for the viewer, in short

- The unit is the asset (`bom-ref`), with its occurrences inside it.
- Names and descriptions tell assets apart; names alone don't.
- Show what the CBOM leaves unstated as "not stated", and missing
  dependencies as unknown.
- Compute what the schema only links one way (back-links to algorithms).
- Occurrence counts are not weights; don't add them across components.
- Provenance (citations) separates what tools found from what people
  decided.
- Our properties are rendered when present, raw otherwise.
- The header identifies revisions (serial + version) for comparison.

## 9. What the walkthrough found, and fixed

All made in cbom-tools `5e72449` and bitcoin-core-cbom `8529efa`:

1. `src/key.cpp:233`, the signer checking its own signature, counted as
   consensus verification; moved to `ecdsa-sign`.
2. I2P lease-set encryption mixed ECIES-X25519 and ElGamal-2048; split.
3. LevelDB "provided" CRC-32C; it depends on Google's library instead.
4. X25519 and Ed25519 lacked their curves (and X25519 its family).
5. The graph said libraries depend on nothing; now recorded, with
   `compositions`.
6. libmultiprocess and UniValue had no component.
7. Assets in no build read as runtime cryptography; now `scope:
   excluded`.
8. ctaes, LevelDB and the GCC runtime lacked identity.
9. Nothing said Bitcoin Core implements its own primitives; `system` now
   provides 37.
10. The `depends/` sources' hashes weren't on their components.
11. A new serial on every revision; now stable, with `version` counting.
12. The timestamp never moved; now the analysis date, enforced.
13. Computed fields had no citation.
14. The analyses' run data had no citation.
15. The file didn't carry its licence.
16. 47 findings appeared twice in one component; identical occurrences
    are now recorded once.
17. Binary findings had no source line; now from the debug files.
18. An undocumented evidence choice (`bin-secp256k1-core` under
    `ecdsa-verify`) now has its comment.
19. Our properties had no reference for outside readers; METHOD.md
    section 5 now has one.
