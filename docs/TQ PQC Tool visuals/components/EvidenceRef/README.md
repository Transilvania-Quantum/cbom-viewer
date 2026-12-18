# EvidenceRef

The provenance of a finding or a claim: a source-type label and a location. It is what makes a TQ inventory auditable, so it appears on every finding and every regulatory date, in tables, drawers and exported reports.

**Consumer provides:** the source type (`Code`, `Config`, `Cert`, `Binary`, `Network`, `HSM`, `CBOM`, `Interview`, `Src` for a regulation or standard) and the location: path:line, certificate subject and fingerprint, CycloneDX `bom-ref`, or document and article.

- Set in `mono-sm`, `ink-muted`; linkable locations in `accent`. Truncate hashes in the middle (`9f3a…c21e`), never paths.
- Interview-sourced evidence names the role, not the person.
