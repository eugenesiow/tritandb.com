# tritandb.com

The TritanDB website and documentation, built with Astro 7 and Starlight.

```sh
npm install
npm run dev      # http://localhost:4321, re-syncs when a source repository changes
npm run check    # build to dist/, then verify every link, image and anchor
npm run check:dev-docs   # with dev running: compare Markdown endpoints with the built exports
npm run check:quickstart  # run the Rust example twice in a temporary project (requires Cargo)
npm run check:otlp -- /path/to/tritan-server  # test the OTLP examples against the documented release
```

Requires Node 22.12 or newer. The build produces static files in `dist/`.

## Where the content comes from

| Path | Source |
|---|---|
| `src/pages/index.astro` | The home page, written here. |
| `src/components/ClientTabs.astro` | Rust, Python, Node.js, Container and Homebrew have copyable install commands. |
| `src/data/clients.ts` | Embedded query snippets and compact Container and Homebrew startup commands. |
| `src/data/inference.ts` | Shared examples and sample data for `/examples/inference.txt`. |
| `src/components/HowItWorks.astro` | Storage, compression and query diagrams. |
| `src/content/docs/docs/` | Guides and concepts written here, including Python, Node.js, containers and HTTP server setup with Homebrew or prebuilt binaries. |
| `src/data/quickstart.rs`, `src/data/query-map.rs` | Rust examples verified against the exact documentation release by `npm run check:quickstart`. |
| `scripts/agent-docs.mjs` | Exports rendered docs to Markdown after the Astro build and serves the same formats during development, including expanded MDX examples, tables and absolute links. |
| `/docs/reference/*` | Generated from crate documentation in [tritandb-kt](https://github.com/eugenesiow/tritandb-kt) at the approved release tag. |

`scripts/sync-content.mjs` runs from `astro.config.mjs` on every `dev` and `build`. It writes the
git-ignored `src/content/docs/docs/reference/` and `src/generated/`. Edit the engine source rather
than generated files. To add, remove or reorder reference pages, edit `site.config.mjs`.

The reference is pinned to `release`. The sync reads `TRITAN_ENGINE_DIR` when set; otherwise it
exports the release tag from `../tritandb-kt` without changing that checkout, or clones the tag
into `.cache/` when no sibling exists. Fetch new engine tags before reviewing a release locally.
`TRITAN_ENGINE_REF` can override the tag for local source review.

`check:otlp` starts the supplied server binary on an ephemeral loopback port with temporary
data. It checks the guide's downloadable counter and histogram payloads, SQL, PromQL and
partial-success handling against the documented release. The server binary is not required
by the static site build. Use a separate database directory for checks; 0.3.0 writes a block
format that 0.2.x cannot open.

## Release preparation and local review

**Prepare release documentation** checks upstream GitHub Releases hourly and can also run
manually with an optional stable tag. It waits for the matching crates, Python wheels, npm
package, Homebrew formula and multi-architecture container image, then opens a **draft PR** on
`automation/docs-vX.Y.Z`. No additional secret or upstream workflow is needed; the workflow uses
the repository's Actions token with contents and pull-request write permission.

The PR updates package versions and the release used by the generated reference. Its review
report includes upstream release notes, the source comparison, affected guides and commands to
open an isolated local worktree. Handwritten guides and examples still need review against API
changes. Existing or closed reviews are left alone, and branches are never force-pushed.

For a local dry run:

```sh
npm run prepare:release                  # inspect the latest release without editing files
npm run prepare:release -- --tag v0.2.4  # inspect a specific stable release
```

Add `--write` to prepare `site.config.mjs` and `.github/release-review.md` locally. The script
does not run Git mutations. Review the preview and explicitly approve it before marking the PR
ready and merging it manually to `master`. The automation never merges, deploys or refreshes
Context7 directly; Context7 refresh follows the approved production deployment.

## Markdown and agent access

Every production build creates the following from the rendered documentation:

| URL | Content |
|---|---|
| `/llms.txt` | A small index of the current guides and API reference, with package versions and the website revision. |
| `/docs/index.md` | The overview as Markdown. |
| `/docs/node.md`, `/docs/python.md`, `/docs/server.md`, etc. | Each page as Markdown, with the same expanded examples as the HTML page. |
| `/llms-full.txt` | All current documentation in one file. |

These are build outputs in `dist/`, not separate documentation to maintain. The HTML pages
advertise their Markdown alternative and `/llms.txt` in `<link>` tags and expose visible links
under their titles. Markdown links are absolute and point at other Markdown pages where possible.
The API reference identifies the engine tag, revision and workspace version.

`npm run check` validates complete page coverage, preserved code and table rows, expanded imports
and versions, internal links and fragments, discovery metadata, the full bundle and content-type
rules. During `npm run dev`, the Markdown endpoints render the current HTML on demand using the
same converter, so both format links work without a build and reflect local edits. After
`npm run check`, use `npm run check:dev-docs` with dev running to verify that all endpoints match
the built exports exactly. You can also browse the static exports with `npm run preview`.
Cloudflare serves them as `text/markdown; charset=utf-8` with revalidation enabled.

## Context7

Context7 reads the published `https://tritandb.com/llms.txt` feed, whose links lead to fully rendered
Markdown. Indexing the raw MDX repository would miss imported examples and generated reference pages.

1. Create a Context7 API key with **Write access** and save it as the repository Actions secret
   `CONTEXT7_API_KEY`. Do not put the key in a source file or repository variable.
2. If this feed already has a Context7 library, set the repository Actions variable
   `CONTEXT7_LIBRARY_ID` to its ID (for example, the `/llmstxt/...` path of its Context7 page).
   Leave it unset for the workflow to submit the feed and use the ID returned by Context7.
3. Run **Refresh Context7 documentation** manually once after setup, or wait for the next
   successful Cloudflare production deployment. The workflow ignores preview, failed and superseded
   deployments, and verifies that `/llms.txt` identifies the deployed commit before calling Context7.
4. Read the workflow summary for the library URL. Set `CONTEXT7_LIBRARY_ID` to that ID to refresh
   it directly on subsequent deployments. Context7 processes submissions and refreshes asynchronously.

Context7 can reject a refresh as `too-early` while a newly indexed library is in its cooldown
window. This is reported as deferred, with the existing index left available. A daily catch-up
run at 05:17 UTC retries deferred updates. It first asks Context7 for the indexed website revision
and skips refresh when that already matches production, avoiding repeated parsing of unchanged docs.

The workflow uses read-only repository permissions and commit-pinned official Actions. Without
the API key it reports that Context7 is not configured; it does not claim the library was indexed.
For a one-off local run with credentials provided through the environment, use
`node scripts/context7-sync.mjs`.

## Deploy (Cloudflare Workers)

The site is static files served by Workers static assets. `wrangler.jsonc` holds the settings:
the `dist` directory, the 404 page and the `tritandb.com` custom domain. `.node-version` pins Node.
`public/_headers` sets the security and cache headers.

Set up the build once, in the Cloudflare dashboard:

1. **Workers & Pages → Create → Import a repository.** Select `eugenesiow/tritandb.com`.
2. Set the project name to `tritandb-com` (the `name` in `wrangler.jsonc`).
3. Set the build command to `npm run check`. A broken link then stops the deploy.
   Keep the deploy command `npx wrangler deploy` and the production branch `master`.
4. Turn on builds for non-production branches. Each branch then gets a preview URL.

The first deploy from `master` attaches `tritandb.com` and creates its DNS record. Then, in the
`tritandb.com` zone:

- **www:** add a proxied `AAAA` record `www` → `100::`. Then add a Redirect Rule from the
  template "Redirect from WWW to root" (301, keeps the path and query).
- **SSL/TLS → Edge Certificates:** turn on "Always Use HTTPS".

- **Releases.** Set `release` in `site.config.mjs` to the latest published Rust tag for the
  changelog link, `pythonRelease` to the latest Python version on PyPI, and `nodeRelease` to
  the latest Node.js package on npm. Each registry can publish at a different time.
  The Rust, Python, Node.js, Container and Homebrew tabs share their install commands with the guides.
  The container image tag and binary installer URL follow `release`; verify the image and tap
  have been published before updating it.
  The reference follows the approved release tag; engine commits alone do not change the site.
