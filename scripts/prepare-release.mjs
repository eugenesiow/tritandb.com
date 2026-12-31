// Prepare a reviewable release update. This script never pushes, merges or deploys.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { release } from '../site.config.mjs';

const upstream = 'eugenesiow/tritandb-kt';
const github = `https://github.com/${upstream}`;
const api = `https://api.github.com/repos/${upstream}`;
const image = 'ghcr.io/eugenesiow/tritandb';
export const stableTag = tag => /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag);
export function compareTags(a, b) {
  if (!stableTag(a) || !stableTag(b)) throw new Error('Expected stable release tags such as v0.2.4');
  const left = a.slice(1).split('.').map(BigInt);
  const right = b.slice(1).split('.').map(BigInt);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  return 0;
}

export function updateVersions(config, tag) {
  if (!stableTag(tag)) throw new Error('Invalid release tag');
  for (const [name, value] of [['release', tag], ['pythonRelease', tag.slice(1)], ['nodeRelease', tag.slice(1)]]) {
    const pattern = new RegExp(`^export const ${name} = '[^']+';`, 'gm');
    if ([...config.matchAll(pattern)].length !== 1) throw new Error(`Expected exactly one ${name} setting`);
    config = config.replace(pattern, `export const ${name} = '${value}';`);
  }
  return config;
}

function reviewReport(current, next, checks, changedFiles) {
  const tag = next.tag_name;
  const branch = `automation/docs-${tag}`;
  const groups = [
    ['Python', 'src/content/docs/docs/python.mdx', /^crates\/tritan-py\//],
    ['Node.js', 'src/content/docs/docs/node.mdx', /^crates\/tritan-node\//],
    ['Server and Container', 'src/content/docs/docs/{server,container}.mdx', /^(crates\/tritan-server\/|packaging\/)/],
    ['Rust quickstart, guides and concepts', 'src/content/docs/docs/', /^crates\/(tritan|tritan-sql|tritan-storage|tritan-query|tritan-format|tritan-codec)\//],
  ];
  const affected = groups.map(([label, path, pattern]) => {
    const files = changedFiles.filter(file => pattern.test(file));
    return `- [ ] ${label}: review \`${path}\` (${files.length} changed source files).`;
  }).join('\n');
  return `# Documentation review for ${tag}

Prepared from [${tag}](${github}/releases/tag/${tag}), compared with [${current}](${github}/tree/${current}).
[Review the complete source diff](${github}/compare/${current}...${tag}).

This draft updates release/package versions and pins the generated Rust reference to the new tag.
Handwritten guides still need review against the source changes; preparation does not assert that every example remains valid.
Nothing is merged or published by this workflow. Keep the PR in draft until the local preview is approved.

## Published artifacts

${checks.map(check => `- ${check.name}: ${check.ready ? 'verified' : 'not yet available'}.`).join('\n')}

## Guide review

${affected}
- [ ] Run changed examples against the published packages.
- [ ] Check homepage tabs, installation commands, Markdown links and agent feeds locally.
- [ ] Owner has reviewed the local preview and explicitly approved publication.

## Local preview

Use a separate worktree to preserve existing working files:

\`\`\`sh
git fetch origin ${branch}
git worktree add ../tritandb-site-${tag}-review origin/${branch}
cd ../tritandb-site-${tag}-review
if [ -e ../tritandb-kt/.git ]; then
  git -C ../tritandb-kt fetch origin tag ${tag}
fi
npm ci
npm run check
npm run dev -- --port 4330
\`\`\`

Open http://localhost:4330. With the preview running, run \`npm run check:dev-docs -- http://localhost:4330\` in another terminal.
After approval, mark the PR ready and merge manually. Only a merge to \`master\` updates production; Context7 refresh follows the successful production deployment.

## Upstream release notes (quoted)

${(next.body?.trim() || 'No release notes provided.').split('\n').map(line => '> ' + line).join('\n')}
`;
}

export async function prepareRelease({ current = release, tag = '', fetchImpl = fetch, githubToken = '' } = {}) {
  if (tag && !stableTag(tag)) throw new Error('Only stable vMAJOR.MINOR.PATCH tags are supported');
  async function get(url, { text = false, headers = {} } = {}) {
    const auth = new URL(url).hostname === 'api.github.com' && githubToken ? { Authorization: `Bearer ${githubToken}` } : {};
    const response = await fetchImpl(url, { headers: { 'User-Agent': 'tritandb-docs-release-preparation', ...auth, ...headers }, signal: AbortSignal.timeout(30_000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`${new URL(url).hostname} returned HTTP ${response.status}; no update prepared`);
    return text ? response.text() : response.json();
  }
  const next = await get(`${api}/releases/${tag ? `tags/${tag}` : 'latest'}`);
  if (!next || next.draft || next.prerelease || !stableTag(next.tag_name)) return { status: 'ignored', message: 'No published stable release found.' };
  tag = next.tag_name;
  if (compareTags(tag, current) <= 0) return { status: 'up-to-date', tag, message: `${current} is already approved; no newer release to prepare.` };
  const version = tag.slice(1);
  const checks = [];
  const record = (name, ready) => checks.push({ name, ready: Boolean(ready) });
  const assets = new Set((next.assets ?? []).map(asset => asset.name));
  record('Server installer and checksums', assets.has('tritan-server-installer.sh') && assets.has('sha256.sum'));
  const [crate, server, python, node, formula, cargo] = await Promise.all([
    get(`https://crates.io/api/v1/crates/tritan/${version}`),
    get(`https://crates.io/api/v1/crates/tritan-server/${version}`),
    get(`https://pypi.org/pypi/tritandb/${version}/json`),
    get(`https://registry.npmjs.org/tritandb/${version}`),
    get('https://raw.githubusercontent.com/eugenesiow/homebrew-tap/HEAD/Formula/tritandb.rb', { text: true }),
    get(`https://raw.githubusercontent.com/${upstream}/${tag}/Cargo.toml`, { text: true }),
  ]);
  record('Rust crate', crate?.version?.num === version && !crate.version.yanked);
  record('Server crate', server?.version?.num === version && !server.version.yanked);
  record('Python package', python?.info?.version === version && python.urls?.some(file => file.packagetype === 'bdist_wheel' && !file.yanked));
  const nativeVersions = Object.entries(node?.optionalDependencies ?? {}).filter(([name]) => name.startsWith('@tritandb/')).map(([, value]) => value);
  record('Node.js package', node?.version === version && nativeVersions.length > 0 && nativeVersions.every(value => value === version));
  record('Homebrew formula', formula?.match(/^\s*version "([^"]+)"/m)?.[1] === version);
  record('Engine release source', cargo?.match(/^\[workspace\.package\][\s\S]*?^version\s*=\s*"([^"]+)"/m)?.[1] === version);
  const token = await get('https://ghcr.io/token?service=ghcr.io&scope=repository:eugenesiow/tritandb:pull');
  const manifest = token?.token ? await get(`https://ghcr.io/v2/eugenesiow/tritandb/manifests/${version}`, {
    headers: { Authorization: `Bearer ${token.token}`, Accept: 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json' },
  }) : null;
  record('Container image (amd64 and arm64)', ['amd64', 'arm64'].every(arch => manifest?.manifests?.some(item => item.platform?.os === 'linux' && item.platform.architecture === arch)));
  const missing = checks.filter(check => !check.ready).map(check => check.name);
  if (missing.length) return { status: 'deferred', tag, checks, message: `Waiting for ${tag}: ${missing.join(', ')}. The next scheduled run will retry.` };
  const comparison = await get(`${api}/compare/${current}...${tag}`);
  if (!comparison || !['ahead', 'identical'].includes(comparison.status)) throw new Error('Could not compare the approved release with the candidate');
  const changedFiles = (comparison.files ?? []).map(file => file.filename);
  return { status: 'prepared', tag, version, branch: `automation/docs-${tag}`, checks, report: reviewReport(current, next, checks, changedFiles), message: `${tag} is ready for a draft documentation review. No publication requested.` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    const tagIndex = args.indexOf('--tag');
    if (tagIndex >= 0 && !args[tagIndex + 1]) throw new Error('--tag requires a stable release tag');
    const result = await prepareRelease({ tag: tagIndex >= 0 ? args[tagIndex + 1] : process.env.RELEASE_TAG || '', githubToken: process.env.GH_TOKEN });
    if (result.status === 'prepared' && args.includes('--write')) {
      const config = new URL('../site.config.mjs', import.meta.url);
      const updated = updateVersions(readFileSync(config, 'utf8'), result.tag);
      writeFileSync(config, updated);
      writeFileSync(new URL('../.github/release-review.md', import.meta.url), result.report);
    }
    console.log(`${result.status}: ${result.message}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `prepared=${result.status === 'prepared'}\ntag=${result.tag ?? ''}\nbranch=${result.branch ?? ''}\n`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${result.message}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
