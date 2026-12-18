# CycloneDX example BOMs

Copied unchanged from the CycloneDX project, under the Apache License 2.0:

- `valid-*-1.7.json`: the specification's test resources,
  https://github.com/CycloneDX/specification/tree/master/tools/src/test/resources/1.7
- `bom-examples-*.json`: https://github.com/CycloneDX/bom-examples/tree/master/CBOM
  (each folder's `bom.json`)

They exercise what a CBOM made by someone else can look like: components
without `bom-ref`, 1.6 field names, references that resolve to nothing,
combiners, certificates with every field, and post-quantum families.
