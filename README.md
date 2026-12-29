# tritandb.com

The TritanDB website: the original 2017 design, rebuilt on Astro 7 and Starlight, with
documentation pulled at build time from the projects it documents.

```sh
npm install
npm run dev      # http://localhost:4321, re-syncs when a source repository changes
npm run check    # build to dist/, then verify every link, image and anchor
```

Node 22.12 or newer. The output in `dist/` is static: no server, no client framework, no third-party
requests. Fonts are self-hosted, icons inlined, math rendered to MathML and images converted to
AVIF/WebP at build time.

## Where the content comes from

| Path | Source |
|---|---|
| `src/pages/index.astro` | The home page, written here. |
| `src/data/clients.ts` | The hero's tabs: install and use TritanDB from Python, Node.js, the server and Rust. The Rust tab shows the first example in `crates/tritan/src/lib.rs` (compiled by `cargo test`). The other clients are not built yet, so their snippets are designs that mirror the Rust API. The build warns while any client has `available: false`. |
| `src/data/benchmarks.ts` | **Placeholder** benchmark figures for the home page, labelled on the page as sample data. The build warns until `placeholder` is `false`. Replace them with measured results, and name the real systems, before launch. |
| `src/content/docs/docs/` | The guides and concept pages, written here in ASD-STE100 style: short sentences, active voice, one topic per paragraph. They describe the released product, not the plan. |
| `/docs/quickstart/` | Its example is the first doctest of `crates/tritan/src/lib.rs`, with the hidden `fn main` shown, so it compiles as written. |
| `/docs/reference/*` | Generated from [tritandb-kt](https://github.com/eugenesiow/tritandb-kt) at `rebuild/m0`: each crate's `//!` documentation. |
| `/docs/v1/*` | Off (`legacyDocs = false` in `site.config.mjs`). When on: every page of [tritandb-docs](https://github.com/eugenesiow/tritandb-docs), in the order of its `SUMMARY.md`. |

`scripts/sync-content.mjs` runs from `astro.config.mjs` on every `dev` and `build`. It writes the
git-ignored `src/content/docs/docs/{reference,v1}/` and `src/generated/`. **Never edit those files:**
edit the source repository. Each generated page's *Edit page* link opens the source file on GitHub, and
its *Last updated* date comes from that file's git history. On the way through, the sync:

- rewrites links: to the site page when the target is synced, otherwise to the file on GitHub;
- resolves the wiki's `[[links]]`, GitBook `{#anchors}` and root-relative `/assets/` images;
- renders GitBook `$$…$$` math to MathML;
- fails the build if a configured file is missing, so a moved or renamed source file shows up at
  once instead of leaving a stale page online.

To add, remove or reorder generated pages, edit `site.config.mjs`. The original docs follow their own
`SUMMARY.md` and need no configuration.

Each source is read from, in order: the directory in `TRITAN_ENGINE_DIR` / `TRITAN_DOCS_DIR`; the
sibling checkout `../tritandb-kt` / `../tritandb-docs`; otherwise a fresh clone into `.cache/`. A
sibling is read in place only while it is on the configured branch. On any other branch the
configured ref is exported with `git archive`, and the checkout is left alone.
`TRITAN_ENGINE_REF` / `TRITAN_DOCS_REF` override the ref.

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

- **Before launch:** publish the crate (the quickstart says `cargo add tritan`), and remove the
  "Not yet released" note from `server.md` when the server ships. Update each client in
  `src/data/clients.ts` to its real API and package name when it ships.
- **Follow the engine.** The build clones `rebuild/m0` of tritandb-kt. Point `site.config.mjs` at
  `master` once the rebuild lands there.
- **Redeploy when the engine changes.** Create a deploy hook (Settings → Builds → Deploy Hooks) for
  `master`. Store its URL as a secret in tritandb-kt, and add a workflow that sends a POST to it on
  pushes to the synced branch. The URL is the credential: keep it secret.
- The root `index.html`, `css/`, `js/`, `img/` and `CNAME` are the old GitHub Pages site. Astro
  does not read them. Delete them, and turn off GitHub Pages for this repository, once Cloudflare
  serves tritandb.com. The images the new site uses are copied in `src/assets/`.
