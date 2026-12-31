// The one file to edit when the documentation sources change.
//
// `scripts/sync-content.mjs` regenerates src/content/docs/docs/reference from the approved
// release on every dev/build. Release preparation changes these versions only on a review branch.

export const site = 'https://tritandb.com';
export const github = 'https://github.com/eugenesiow/tritandb-kt';
export const paper = 'https://arxiv.org/abs/1801.07947';
export const release = 'v0.2.5';

// Where each source comes from, in order of preference:
//   1. the directory in the environment variable `env`,
//   2. the sibling checkout at `local` (relative to this file),
//   3. a fresh clone of `repo` at `ref` into `.cache/sources/` (CI, e.g. Cloudflare Pages).
// TRITAN_ENGINE_REF overrides `ref` for local source review.
export const sources = {
  engine: {
    repo: 'https://github.com/eugenesiow/tritandb-kt',
    ref: release,
    local: '../tritandb-kt',
    env: 'TRITAN_ENGINE_DIR',
  },
};

export const engineRef = process.env.TRITAN_ENGINE_REF ?? sources.engine.ref;
export const engineUrl = `${github}/tree/${engineRef}`;
export const originalEngineUrl = `${github}/tree/6632262b4b88cab4e1bb1d71653da284a7b59a5e`;

// Reference pages generated from the engine repository, in sidebar order, under /docs/reference/.
// `file` is a Markdown file in the repository; `crates` builds one page from every crate's `//!`
// documentation (doc-tested by `cargo test`). Crates not listed in `order` are appended.
// The guides and concept pages are written in src/content/docs/docs/.
export const enginePages = [
  {
    crates: 'crates',
    slug: 'crates',
    title: 'Crates',
    description: 'The crates of the TritanDB workspace, from their own documentation.',
    order: ['tritan', 'tritan-server', 'tritan-sql', 'tritan-py', 'tritan-node', 'tritan-query', 'tritan-storage', 'tritan-format', 'tritan-codec', 'tritan-sim'],
  },
];

export const changelog = `${github}/blob/${release}/CHANGELOG.md`;
export const pythonRelease = '0.2.5';
export const pythonPackage = `https://pypi.org/project/tritandb/${pythonRelease}/`;
export const installPython = "pip install 'tritandb[pandas]'";
export const nodeRelease = '0.2.5';
export const nodePackage = `https://www.npmjs.com/package/tritandb/v/${nodeRelease}`;
export const installNode = 'npm install tritandb';
export const installServer = 'cargo install tritan-server';
export const serverRelease = release.slice(1);
export const serverDownload = `${github}/releases/tag/${release}`;
export const installBinary = `curl --proto '=https' --tlsv1.2 -LsSf ${github}/releases/download/${release}/tritan-server-installer.sh | sh`;
export const installHomebrew = 'brew install eugenesiow/tap/tritandb';
export const containerImage = `ghcr.io/eugenesiow/tritandb:${serverRelease}`;
export const pullContainer = `docker pull ${containerImage}`;
export const installContainer = `docker run -d --name tritandb -p 127.0.0.1:8086:8086 -v tritandb:/data ${containerImage}`;
export const addCrate = 'cargo add tritan';
