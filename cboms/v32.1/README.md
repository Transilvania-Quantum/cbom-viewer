# Bitcoin Core v32.1

- Tag: `v32.1`
- Commit: `f0de87f040621468b956f01f526a43a010310501`
- Builds: the eight release builds, `x86_64-linux-gnu`, `aarch64-linux-gnu`, `arm-linux-gnueabihf`,
  `riscv64-linux-gnu`, `powerpc64-linux-gnu`, `x86_64-w64-mingw32`, `x86_64-apple-darwin` and
  `arm64-apple-darwin` ([scope.yaml](scope.yaml))
- Provenance: [provenance.md](provenance.md)

| Deliverable | Status |
|---|---|
| Tag, source tarball and release files verified | Done, by a person ([provenance.md](provenance.md)) |
| Source and build files scanned (`findings/code.json`) | Done |
| Release executables and debug symbols scanned, per build (`findings/binaries.json`) | Done |
| Release checksums and signatures read (`findings/release.json`) | Done |
| Release binaries run on regtest (`findings/runtime.json`) | Done for 5 of 8 builds: x86_64, aarch64, ARM and RISC-V Linux, and Windows. POWER and macOS can't run here. |
| Decisions: [inventory.yaml](inventory.yaml), [checklist.yaml](checklist.yaml), [levels.yaml](levels.yaml), [migration.yaml](migration.yaml) | Drafted, for review |
| [cbom.cdx.json](cbom.cdx.json) and [builds/](builds/) | Generated; the completeness check passes |
| [report.md](report.md) | Generated, for review |
| UTXO exposure analysis ([scripts/utxo-exposure](../scripts/utxo-exposure/)) | To do |
| External review | To do |

The CBOM and the report are generated with Transilvania Quantum's own tools, which are not
published; [METHOD.md](../METHOD.md) describes the method, and [findings/](findings/) holds the raw
evidence the CBOM cites.
