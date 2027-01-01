# Documentation review for v0.2.5

Prepared from [v0.2.5](https://github.com/eugenesiow/tritandb-kt/releases/tag/v0.2.5), compared with [v0.2.4](https://github.com/eugenesiow/tritandb-kt/tree/v0.2.4).
[Review the complete source diff](https://github.com/eugenesiow/tritandb-kt/compare/v0.2.4...v0.2.5).

This draft updates release/package versions and pins the generated Rust reference to the new tag.
The consistency update adds Rust `query_map` documentation and corrects sharded-cache eviction details.
Performance comparisons are deferred until the full multi-engine benchmark results are available.
Nothing is merged or published by this workflow. Keep the PR in draft until the local preview is approved.

## Published artifacts

- Server installer and checksums: verified.
- Rust crate: verified.
- Server crate: verified.
- Python package: verified.
- Node.js package: verified.
- Homebrew formula: verified.
- Engine release source: verified.
- Container image (amd64 and arm64): verified.

## Guide review

- [x] Python: public API unchanged; pandas example passes against the published 0.2.5 wheel.
- [x] Node.js: public API unchanged; example and typed-column checks pass against npm 0.2.5.
- [x] Server and Container: endpoints/flags reviewed; the HTTP example passes against the checksum-verified 0.2.5 server binary.
- [x] Rust quickstart, guides and concepts: added `query_map`, parallel-query behavior and per-shard cache eviction.
- [x] Run changed examples against the published packages; the Rust quickstart and `query_map` example pass against exactly 0.2.5.
- [x] Check homepage tabs, installation commands, Markdown links and agent feeds locally; card height remains 325 px at the reviewed desktop viewport.
- [x] Owner has reviewed the local preview and explicitly approved publication, with benchmark comparisons deferred.

## Validation

- `npm run check`: 16 HTML pages, 14 Markdown exports and all 15 tests pass.
- `npm run check:dev-docs`: all 14 local Markdown pages and both feeds match the build.
- Rust, Python, Node.js and HTTP examples return the expected 720 received / 600 completed counts.
- Annotated engine tags are resolved to their underlying commit for accurate reference metadata.

## Local preview

Use a separate worktree to preserve existing working files:

```sh
git fetch origin automation/docs-v0.2.5
git worktree add ../tritandb-site-v0.2.5-review origin/automation/docs-v0.2.5
cd ../tritandb-site-v0.2.5-review
if [ -e ../tritandb-kt/.git ]; then
  git -C ../tritandb-kt fetch origin tag v0.2.5
fi
npm ci
npm run check
npm run dev -- --port 4330
```

Open http://localhost:4330. With the preview running, run `npm run check:dev-docs -- http://localhost:4330` in another terminal.
After approval, mark the PR ready and merge manually. Only a merge to `master` updates production; Context7 refresh follows the successful production deployment.

## Upstream release notes (quoted)

> ## Release Notes
> 
> ### Faster queries
> 
> - Queries read their series on all cores. PromQL converts and evaluates each series on the
>   thread that read it, and writes JSON results in parallel, with far fewer copies. On TSBS
>   devops (m6id.4xlarge) every query type is now faster than in 0.2.4, up to 8×:
>   double-groupby-all takes 10 ms instead of 81 ms. Every type is also at or ahead of
>   VictoriaMetrics' best run on the same machine (double-groupby-all 14 ms).
> - New `Db::query_map` runs a function on each series as a query reads it, in parallel, and
>   keeps only what it returns.
> - The block cache is sharded, so parallel scans do not wait on one lock.
> 
> ## Install tritan-server 0.2.5
> 
> ### Install prebuilt binaries via shell script
> 
> ```sh
> curl --proto '=https' --tlsv1.2 -LsSf https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-installer.sh | sh
> ```
> 
> ## Download tritan-server 0.2.5
> 
> |  File  | Platform | Checksum |
> |--------|----------|----------|
> | [tritan-server-aarch64-apple-darwin.tar.xz](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-aarch64-apple-darwin.tar.xz) | Apple Silicon macOS | [checksum](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-aarch64-apple-darwin.tar.xz.sha256) |
> | [tritan-server-x86_64-apple-darwin.tar.xz](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-x86_64-apple-darwin.tar.xz) | Intel macOS | [checksum](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-x86_64-apple-darwin.tar.xz.sha256) |
> | [tritan-server-aarch64-unknown-linux-musl.tar.xz](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-aarch64-unknown-linux-musl.tar.xz) | ARM64 MUSL Linux | [checksum](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-aarch64-unknown-linux-musl.tar.xz.sha256) |
> | [tritan-server-x86_64-unknown-linux-musl.tar.xz](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-x86_64-unknown-linux-musl.tar.xz) | x64 MUSL Linux | [checksum](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-x86_64-unknown-linux-musl.tar.xz.sha256) |
> | [tritan-server-armv7-unknown-linux-musleabihf.tar.xz](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-armv7-unknown-linux-musleabihf.tar.xz) | ARMv7 MUSL Linux | [checksum](https://github.com/eugenesiow/tritandb-kt/releases/download/v0.2.5/tritan-server-armv7-unknown-linux-musleabihf.tar.xz.sha256) |
> 
> ## Verifying GitHub Artifact Attestations
> 
> The artifacts in this release have attestations generated with GitHub Artifact Attestations. These can be verified by using the [GitHub CLI](https://cli.github.com/manual/gh_attestation_verify):
> ```sh
> gh attestation verify <file-path of downloaded artifact> --repo eugenesiow/tritandb-kt
> ```
> 
> You can also download the attestation from [GitHub](https://github.com/eugenesiow/tritandb-kt/attestations) and verify against that directly:
> ```sh
> gh attestation verify <file-path of downloaded artifact> --bundle <file-path of downloaded attestation> --repo eugenesiow/tritandb-kt
> ```
