# Our properties, as the viewer reads them

CycloneDX's extension point is `properties`, a list of `{name, value}`
with string values. cbom-tools writes Transilvania Quantum's under one
namespace: `tq:cbom:` in our CBOMs, or `internal:cbom:` when a project
sets none (cbom-tools' default). The viewer reads whichever of the two the
document uses (`src/model/tq.ts`); any other namespace is shown raw.

This is the reader's side of design.md section 8 ("one description of our
properties"). cbom-tools' METHOD.md describes how each value is made;
this says what each one means to a reader, and what the viewer does with
it. A property the viewer doesn't know stays in the raw list, so a new
one is never hidden.

Values are strings. A list is comma-separated; `none` is the empty list.

## On assets

| Property | Value | Meaning | In the viewer |
|---|---|---|---|
| `category` | one id, e.g. `consensus-signatures` | the place in the checklist the asset belongs to; one per asset, decided before the analysis | Categories view; Category filter and grouping; asset page header |
| `basis` | `measured`, `observed` or `inferred` | how it is known: seen in a run of the release, reported by the signed release, or from code and binaries only | "How it is known" filter; asset page; drawer |
| `builds` | list of build ids | the builds that contain it | "In build" filter; builds table on the asset page |
| `builds:shown` | list of build ids, or `none` | the builds whose own binaries or runs show it (stripped macOS binaries often don't) | builds table; drawer |
| `levels:shor` | `true` | Shor's algorithm breaks it | posture, see below |
| `levels:sources` | `Title, details, URL; Title, …` | the publications behind the two levels | the CBOM's rating, sources linked |
| `levels:note` | text | why the levels are what they are | the CBOM's rating |
| `levels:unrated` | text | why no standard rates it (SipHash, CRC-32C, RNGs); the levels are left out | the CBOM's rating; counted in the Not assessed figure |
| `weakness` | `id: explanation (CWE-n)` | a known weakness, apart from quantum posture; may repeat | Known weaknesses on the asset page and the Overview; a filter; a tag in the list; CWE linked |
| `catch-all-hits` | integer | catch-all findings (crypto words, header names) counted toward it but not listed as occurrences | beside the occurrence count |
| `evidence:outside-source` | text | in a 1.6 copy: how many occurrences it leaves out and why | a note on the evidence |

The same `builds` and `builds:shown` are on libraries; the component
drawer shows them.

`levels:sources` is split at each URL, not at `"; "`: a title can hold
`"; "` itself (IR 8547's does). A source without a URL is kept as text.

## On the metadata

| Property | Value | In the viewer |
|---|---|---|
| `builds` | list of every build the analysis covers | order of builds everywhere; the builds table lists them all, so a build that lacks an asset shows |
| `build`, `build:<field>` | a per-build CBOM's build, and its `arch`, `os`, `runtime`, `signing`, `artifact`, `debug`, `installer` | Overview, "This CBOM: one build" |
| `surface` | `code`, `binaries`, `release`, `runtime`; repeats | Overview: the analyses |
| `code:files-in-scope`, `code:files-scanned` | integers | Overview: "1,210 of 1,216 files in scope scanned" |
| `scope:code:include`, `scope:code:exclude` | `glob (why)`; repeat | Overview: the scope, folded |
| `release:artifact`, `binaries:artifact` | `name sha256:hex`; repeat | Overview: files read and scanned, with hashes, folded |
| `runtime:run` | `build: key=value; key=value` (a value may hold `;` in parentheses) | Overview: each build's run |
| `runtime:not-run` | `build: why` | Overview: builds not run, and why |
| `checklist:<category>` | the answer; `none, because …` when nothing was found | Categories view, with the bom-refs it names in parentheses linked |
| `checklist:<category>:later` | what isn't covered yet | Categories view, "Not covered yet" |
| `unused` | `what: explanation` | Overview: "There, but unused" |
| `source-commit` | a git commit | code links point at this commit rather than the purl's tag |

On a tool in `metadata.tools.components`, `image` is the container
image it ran in; the Overview lists it under the tool.

## What changes a posture

One property only, and only where TQ's table decides nothing: an
algorithm the table leaves Not assessed, with `levels:shor` = `true`, is
Quantum-vulnerable (Disallowed after 2035, like every quantum-vulnerable
algorithm), marked "stated by the CBOM". Keys, certificates and protocols
built on it inherit that as usual. Where the table says Quantum-safe and
the CBOM says Shor breaks it, the table wins and the asset page notes the
contradiction. See [posture.md](posture.md), choice 8.

In the Bitcoin Core v32.1 CBOM this moves one asset, MuHash3072, from Not
assessed to Quantum-vulnerable.

Everything else here is shown, not judged.

## Asks of cbom-tools

- **Ids in checklist answers.** The viewer links any token inside
  parentheses that exactly matches a bom-ref or a category. Keep naming
  assets that way; a bare id outside parentheses isn't linked, so that a
  word like `sha1` in prose doesn't become a link by accident.
- **`none, because`.** The TLS answer reads `none, because No part …`:
  the capital after the comma suggests a template. The viewer drops the
  prefix and shows "None found." before the reason.
- **One version for this description.** A `tq:cbom:schema` (or similar)
  on the metadata would let the viewer say which description a CBOM
  follows.
