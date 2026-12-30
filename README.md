# tritandb.com

The TritanDB website uses Astro 7 and Starlight. It keeps the 2017 logo and skyline and
pulls the Rust reference from the engine at build time. The homepage and guides use the same inference traffic.

```sh
npm install
npm run dev      # http://localhost:4321, re-syncs when a source repository changes
npm run check    # build to dist/, then verify every link, image and anchor
npm run check:quickstart  # run the Rust example twice in a temporary project (requires Cargo)
```

Node 22.12 or newer. The output in `dist/` is static: no server, no client framework, no third-party
requests. The site self-hosts Saira for headings and uses system fonts for prose and code.
Astro renders the diagrams and syntax highlighting at build time.

## Where the content comes from

| Path | Source |
|---|---|
| `src/pages/index.astro` | The home page, written here. |
| `src/components/ClientTabs.astro` | The homepage shows the same inference query in Rust, planned Python and Node.js clients, and the development server. Only the Rust tab offers an installation command. |
| `src/data/clients.ts` | The four query snippets use one-minute sums of received and completed requests. |
| `src/data/inference.ts` | The homepage Server tab and server guide share the same SQL. The build expands the sample minute totals into per-second counts at `/examples/inference.txt`. |
| `src/components/HowItWorks.astro` | Diagrams of late writes, timestamp compression and summary reads. The timestamp size comes from the encoded vector in `tritan-codec/src/int.rs`, excluding block metadata. |
| `src/content/docs/docs/` | Guides and concepts written here. The server page describes work in development. |
| `src/data/quickstart.rs` | The Rust quickstart writes the 60 samples from 14:06 UTC. The page imports this program verbatim. Run `npm run check:quickstart` to check the published crate and the totals after a repeat run. |
| `/docs/reference/*` | Generated from [tritandb-kt](https://github.com/eugenesiow/tritandb-kt) at `rebuild/m0`: each crate's `//!` documentation. The site links to the inference quickstart in place of the embedded weather example. |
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

- **Releases.** The homepage and quickstart share the install command in `site.config.mjs`.
  Update the server page and sidebar label together when the server ships. Future benchmark
  results should link to a reproducible workload, hardware and durability settings.
- **Follow the engine.** The build clones `rebuild/m0` of tritandb-kt. Point `site.config.mjs` at
  `master` once the rebuild lands there.
- **Redeploy when the engine changes.** Create a deploy hook (Settings → Builds → Deploy Hooks) for
  `master`. Store its URL as a secret in tritandb-kt, and add a workflow that sends a POST to it on
  pushes to the synced branch. The URL is the credential: keep it secret.
- The 2017 site (GitHub Pages) is in the git history before the commit "Remove the old GitHub
  Pages site". Its images live on in `src/assets/`. GitHub Pages is off for this repository.
