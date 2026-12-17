# cbom-viewer

A viewer for CycloneDX cryptography bills of materials (CBOMs), versions
1.6 and 1.7.

It must do a good job on any CBOM, whoever made it, and an excellent one
on the CBOMs that cbom-tools makes, from the CBOM file alone.

Status: design. There is no code yet.

- [docs/cbom-walkthrough.md](docs/cbom-walkthrough.md): how a CBOM works,
  section by section, read on a real one, and what each part means for a
  viewer.
- [docs/design.md](docs/design.md): the ideas and the decisions made so
  far.

cbom-viewer and cbom-tools share no code. They meet at the CBOM file: a
public standard, plus the properties cbom-tools adds, which the viewer
reads when they are there.
