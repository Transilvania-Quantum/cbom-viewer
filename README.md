# cbom-viewer

A viewer for CycloneDX cryptography bills of materials (CBOMs), versions
1.6 and 1.7.

It must do a good job on any CBOM, whoever made it, and an excellent one
on the CBOMs that cbom-tools makes, from the CBOM file alone.

Status: stages 1 and 2 of 3 built. It reads any CycloneDX 1.6 or 1.7
CBOM and shows it in standard terms, and gives their meaning to the
properties cbom-tools adds (`tq:cbom:` or `internal:cbom:`) when they are
there. Other namespaces are shown raw.

1. Any CBOM (CycloneDX 1.7 and later; 1.6 read too). **Built.**
2. The `tq:` properties cbom-tools adds, with their meaning. **Built.**
3. Our other deliverables beside the CBOM: inventory.yaml,
   migration.yaml, findings and the rest.

## Using it

The viewer is one HTML file. It makes no network requests: fonts and the
logo are inside it, and a CBOM is read in the browser and sent nowhere.

```sh
npm install
npm run build             # dist/index.html: open it, then Open CBOM or drop a file
npm run embed -- cboms/v32.1/cbom.cdx.json
                          # dist/cbom.cdx.html: the viewer with that CBOM inside
```

A page with an embedded CBOM opens straight on it, so a project can ship
one file next to its CBOM. When the viewer is served over http(s),
`index.html?cbom=path/to/cbom.json` opens a CBOM from the same server.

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
  one section per category, with its answer and its assets.
- **Components:** the system and libraries, what each provides, and their
  dependencies.
- **Methodology:** the posture rules, the reference date and its
  sources, the conventions.

## Documents

- [docs/cbom-walkthrough.md](docs/cbom-walkthrough.md): how a CBOM works,
  section by section, read on a real one, and what each part means for a
  viewer.
- [docs/design.md](docs/design.md): the ideas and the decisions.
- [docs/posture.md](docs/posture.md): how quantum posture is decided, and
  the choices to confirm.
- [docs/tq-properties.md](docs/tq-properties.md): the properties
  cbom-tools adds, what the viewer does with each, and what it asks of
  cbom-tools.
- docs/TQ PQC Tool visuals: the visual system all TQ PQC tools follow. The
  viewer reads its tokens, component styles and logo from there at build
  time. One fix was made there (2026-12-18): in `components/bundle.css`,
  the gap after a Not assessed segment of a posture bar.

## Code

TypeScript and Preact, built by Vite into a single file.

- `src/model/`: reading the file (`load.ts`), the model of nodes and links
  (`build.ts`), evidence, citations, connections; our properties (`tq.ts`)
- `src/posture/`: quantum posture
- `src/ui/`: the shell and the views; `src/styles/app.css` for layout,
  with tokens only
- `scripts/embed.mjs`: puts a CBOM inside a built viewer
- `scripts/favicon.py`: makes the favicons in `src/assets/` from the
  visual system's mark (needs Pillow)
- `test/fixtures/cyclonedx/`: test files from the CycloneDX project
  (Apache-2.0)

cbom-viewer and cbom-tools share no code. They meet at the CBOM file: a
public standard, plus the properties cbom-tools adds, which the viewer
reads when they are there.
