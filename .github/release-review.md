# Documentation review for v0.3.1

Prepared locally on `site/otlp-docs` from [v0.3.1](https://github.com/eugenesiow/tritandb-kt/releases/tag/v0.3.1).
[Changes since 0.3.0](https://github.com/eugenesiow/tritandb-kt/compare/v0.3.0...v0.3.1) and [the full update from the published 0.2.5 docs](https://github.com/eugenesiow/tritandb-kt/compare/v0.2.5...v0.3.1).

The reference is pinned to release commit `6220fecd7d699eb62fd557c604aba0ca6c190411`.
The existing OTLP and 0.3.0 draft is preserved and extended. The engine checkout is unchanged.
The owner approved publication after reviewing locally. Benchmark comparisons remain excluded.

## Documentation changes

- Update the Rust release, Python and Node versions to 0.3.1; container and installer commands follow the release setting.
- Document native histograms in Prometheus remote read on `POST /api/v1/read`, replacing the old limitation.
- Add executable Python and Node examples for object/dictionary and JSON histogram writes, columnar writes, and raw Arrow query-result copies.
- Explain pre-created histogram fields, JSON string columns, validation errors and preserving tag/temporality columns when copying results.
- Document Rust `ColumnSlice::Histogram`, the new non-exhaustive enum requirement, and the histogram JSON parser in `tritan-sql`.
- Update the OTLP, Server, Data model, Query, Write and Overview guides; include expanded examples in Markdown and agent exports.
- Retain the 0.3.x block-format warning for upgrades from 0.2.x and the existing tested counter/histogram query semantics.

## Published artifacts

The deterministic release-preparation checks verified the server installer and checksums, Rust and server crates, Python wheel, Node package with matching 0.3.1 native dependencies, Homebrew formula, source tag, and Linux amd64/arm64 container image.

## Validation

- [x] Site build, links/anchors, all 15 Markdown exports, preserved examples and release/Context7 unit tests.
- [x] Published Python and Node 0.3.1 examples: object/JSON, columnar and Arrow writes preserve counts 4/8/12; original and copied tables give 8 observations and mean 2.5; invalid values rejected.
- [x] Official macOS ARM64 server archive checksum verified; OTLP JSON/gzip on both paths, SQL counters/native histograms, PromQL counter/median and partial-success handling passed.
- [x] Release-tag tests for native histogram remote read, OTLP, Rust API/column writes and SQL/JSON parsing passed; benchmark measurement left ignored.
- [x] Published Rust 0.3.1 quickstart on fresh/reopened data and query_map example passed.
- [x] All 15 local Markdown endpoints and both agent feeds return HTTP 200 and match the built exports.
- [x] Owner has reviewed locally and explicitly approved publication.

## Local review

Open http://localhost:4321/docs/python/#write-native-histograms and http://localhost:4321/docs/node/#write-native-histograms.
Also review the OTLP, Server and Rust Write pages.

```sh
npm run check
npm run check:dev-docs
npm run check:quickstart
npm run check:otlp -- /path/to/tritan-server
```

Use the 0.3.1 binary for the OTLP check. It runs on an ephemeral loopback port with temporary data.
The standalone histogram examples require the 0.3.1 packages; the Python example also uses PyArrow.
Publication is approved; Context7 refresh follows the successful production deployment.
