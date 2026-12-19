# cbom-viewer

A viewer for CycloneDX cryptography bills of materials (CBOMs), versions
1.6 and 1.7.

It must do a good job on any CBOM, whoever made it, and an excellent one
on the CBOMs that cbom-tools makes, from the CBOM file alone; with the
files cbom-tools writes beside the CBOM, it shows those too.

Status: all three stages built. It reads any CycloneDX 1.6 or 1.7 CBOM
and shows it in standard terms, gives their meaning to the properties
cbom-tools adds (`tq:cbom:` or `internal:cbom:`) when they are there, and
reads the deliverables beside the CBOM when a folder is opened. Other
namespaces are shown raw.

1. Any CBOM (CycloneDX 1.7 and later; 1.6 read too). **Built.**
2. The `tq:` properties cbom-tools adds, with their meaning. **Built.**
3. Our other deliverables beside the CBOM: migration.yaml, inventory.yaml
   with the findings, scope.yaml, and the documents. **Built.**

## Using it

The viewer is one HTML file. It makes no network requests: fonts and the
logo are inside it, and a CBOM is read in the browser and sent nowhere.

```sh
npm install
npm run build             # dist/index.html: open it, then Open CBOM (a file or a folder), or drop one
npm run embed -- cboms/v32.1/cbom.cdx.json
                          # dist/cbom.cdx.html: the viewer with that CBOM inside
npm run embed -- cboms/v32.1
                          # dist/v32.1.html: the viewer with the whole folder inside
```

Download saves what was opened: a CBOM opened alone as its own file, a
folder as a zip of the whole folder, each file exactly as it was. One file
of a folder, the CBOM included, or a folder inside it, is downloaded from
its page in Documents.

A page with an embedded CBOM opens straight on it, so a project can ship
one file next to its CBOM. Embedding a folder puts in every file of it,
gzipped (v32.1: 42 files, 16.5 MiB, make a 2.3 MB page); `--cbom <path>`
names the CBOM when the folder has more than one at its top, and
`--exclude builds/` leaves a part out. Files whose names start with a dot
are never embedded. When the viewer is served over http(s),
`index.html?cbom=path/to/cbom.json` opens a CBOM from the same server,
with the known files beside it. A server can't be asked what a folder
holds, so to show every file (the evidence, the CBOMs of the builds) put a
`files.json` beside the CBOM that lists them:

```json
{ "files": [{ "path": "evidence/SHA256SUMS", "size": 1234 }] }
```

Paths are relative to the CBOM's folder; `size`, in bytes, is optional.
Each file is fetched when it is first read.

The mark in the header links to transilvania-quantum.com/cbom/. Our website
builds the viewer with `VITE_SERVICE_URL=/cbom/#start`, which adds a link to
our service beside the CBOMs the website serves. Without it, as in any other
build, there is no such link.

The same file works on phones and tablets: the views fit the screen, and
filters and details open as sheets that Back closes. A phone can open a
CBOM file or, in a recent browser (Safari 18.4, Chrome for Android 132),
a folder. The easiest way to get the viewer onto a phone is to serve it
from a web address; a CBOM opened there still stays on the phone.

```sh
npm run dev               # development server
npm test                  # unit tests, and every CBOM in cboms/ and test/fixtures/
npm run typecheck
```

## Views

- **Overview:** what the document is, assets by posture and kind, what
  the CBOM states and leaves out, and checks on its consistency. With our
  properties: assets by category, how the analysis was done (surfaces,
  code scope, artifacts, runs, source commit), cryptography that is there
  but unused, and the known weaknesses.
- **Assets:** every cryptographic asset, filtered by posture, kind,
  primitive and provider (and, with our properties, by category, how it
  is known, build and known weakness), searched by name, description, OID
  or file path; a drawer for the selected one; a page per asset with its
  properties, posture and why, what the CBOM states about it, connections
  in both directions, occurrences by origin, file and line, and who said
  so.
- **Categories** (with our properties): the checklist of places to look,
  one section per category, with its question, its answer, its assets and
  its migration items.
- **Components:** the system and libraries, what each provides, and their
  dependencies.
- **Migration** (with migration.yaml): what to change, who can change it
  and what to move to, one item per use of cryptography, in the order of
  report.md, each with its status and assets. Items are also on the
  Overview, the asset page and each category, and a filter and grouping
  of Assets.
- **Findings** (with findings/*.json): every finding of each surface and
  what became of it (evidence, a counted catch-all hit, set aside by the
  inventory), the inventory's decisions with their matchers, what each
  run says about itself, and a check that the viewer's reading agrees
  with the CBOM.
- **Documents** (with a folder): every file of the folder; summary.md,
  report.md, provenance.md and README.md drawn as documents, with links
  between them and to the assets they name; the YAML and evidence as
  written; a build's CBOM opened in the viewer.
- **Methodology:** the posture rules, what the viewer reads from each
  file beside the CBOM, the reference date and its sources, the
  conventions.

## Documents

- [docs/cbom-walkthrough.md](docs/cbom-walkthrough.md): how a CBOM works,
  section by section, read on a real one, and what each part means for a
  viewer.
- [docs/design.md](docs/design.md): the ideas and the decisions.
- [docs/posture.md](docs/posture.md): how quantum posture is decided, and
  the choices made.
- [docs/tq-properties.md](docs/tq-properties.md): the properties
  cbom-tools adds, what the viewer does with each, and what it asks of
  cbom-tools.
- docs/TQ PQC Tool visuals: the visual system all TQ PQC tools follow. The
  viewer reads its tokens, component styles and logo from there at build
  time. One fix was made there (2026-12-18): in `components/bundle.css`,
  the gap after a Not assessed segment of a posture bar.

## Code

TypeScript and Preact, built by Vite into a single file. Two other
dependencies, both bundled: js-yaml and marked.

- `src/model/`: reading the file (`load.ts`), the model of nodes and links
  (`build.ts`), evidence, citations, connections; our properties (`tq.ts`);
  the files of a folder (`files.ts`), the YAML deliverables
  (`deliverables.ts`), findings and the inventory's matchers
  (`findings.ts`), and reading a folder (`folder.ts`)
- `src/posture/`: quantum posture
- `src/ui/`: the shell and the views; `src/ui/files.ts` takes the files
  given (picked, dropped, embedded or served); `src/ui/phone.tsx` has what
  CSS cannot do for narrow and touch screens; `src/styles/app.css` for
  layout, with tokens only
- `scripts/embed.mjs`: puts a CBOM, or a folder with it, inside a built
  viewer
- `scripts/favicon.py`: makes the favicons in `src/assets/` from the
  visual system's mark (needs Pillow)
- `test/fixtures/cyclonedx/`: test files from the CycloneDX project
  (Apache-2.0)

cbom-viewer and cbom-tools share no code. They meet at the CBOM file: a
public standard, plus the properties cbom-tools adds, which the viewer
reads when they are there.
