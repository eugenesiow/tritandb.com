import test from 'node:test';
import assert from 'node:assert/strict';
import { compareTags, prepareRelease, updateVersions } from './prepare-release.mjs';

function fixture({ tag = 'v0.2.5', missing = '', prerelease = false, failed = '', comparison = 'ahead' } = {}) {
  const version = tag.slice(1);
  const calls = [];
  return {
    calls,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.includes(failed) && failed) return new Response('{}', { status: 503 });
      if (url.includes(missing) && missing) return new Response('{}', { status: 404 });
      let data;
      if (/\/releases\//.test(url)) data = { tag_name: tag, prerelease, draft: false, body: 'A new API.\n\nCheck the migration notes.', assets: [{ name: 'tritan-server-installer.sh' }, { name: 'sha256.sum' }] };
      else if (/crates.io/.test(url)) data = { version: { num: version, yanked: false } };
      else if (/pypi.org/.test(url)) data = { info: { version }, urls: [{ packagetype: 'bdist_wheel', yanked: false }] };
      else if (/registry.npmjs.org/.test(url)) data = { version, optionalDependencies: { '@tritandb/linux-x64-gnu': version } };
      else if (/homebrew-tap/.test(url)) return new Response(`class Tritandb < Formula\n  version "${version}"\nend`);
      else if (/Cargo.toml$/.test(url)) return new Response(`[workspace.package]\nversion = "${version}"`);
      else if (/ghcr.io\/token/.test(url)) data = { token: 'registry-token' };
      else if (/ghcr.io\/v2\//.test(url)) data = { manifests: ['amd64', 'arm64'].map(architecture => ({ platform: { os: 'linux', architecture } })) };
      else if (/\/compare\//.test(url)) data = { status: comparison, files: [{ filename: 'crates/tritan-node/index.d.ts' }, { filename: 'packaging/container/Dockerfile' }] };
      else throw new Error(`Unexpected URL: ${url}`);
      return Response.json(data);
    },
  };
}

test('stable versions compare numerically and reject unsupported refs', () => {
  assert.equal(compareTags('v0.2.10', 'v0.2.9'), 1);
  assert.equal(compareTags('v1.0.0', 'v0.99.99'), 1);
  assert.equal(compareTags('v0.2.4', 'v0.2.4'), 0);
  assert.throws(() => compareTags('v0.3.0-rc.1', 'v0.2.4'));
  assert.throws(() => updateVersions('', 'master'));
});

test('the approved release and older tags cause no package requests', async () => {
  for (const tag of ['v0.2.4', 'v0.2.3']) {
    const network = fixture({ tag });
    const result = await prepareRelease({ current: 'v0.2.4', ...network });
    assert.equal(result.status, 'up-to-date');
    assert.equal(network.calls.length, 1);
    assert.equal(result.report, undefined);
  }
});

test('draft/prerelease tags and invalid manual refs cannot prepare changes', async () => {
  const result = await prepareRelease({ current: 'v0.2.4', ...fixture({ prerelease: true }) });
  assert.equal(result.status, 'ignored');
  let called = false;
  await assert.rejects(prepareRelease({ tag: 'v0.2.5\nbranch=master', fetchImpl: () => { called = true; } }), /stable/);
  assert.equal(called, false);
});

test('partial publication defers without a report or version update', async () => {
  for (const missing of ['pypi.org', 'registry.npmjs.org', 'homebrew-tap', '/manifests/', '/crates/tritan-server/']) {
    const result = await prepareRelease({ current: 'v0.2.4', ...fixture({ missing }) });
    assert.equal(result.status, 'deferred', missing);
    assert.equal(result.report, undefined);
    assert.ok(result.checks.some(check => !check.ready));
  }
});

test('a fully published release produces a source-linked local review plan', async () => {
  const network = fixture();
  const result = await prepareRelease({ current: 'v0.2.4', githubToken: 'github-token', ...network });
  assert.equal(result.status, 'prepared');
  assert.equal(result.branch, 'automation/docs-v0.2.5');
  assert.match(result.report, /compare\/v0.2.4\.\.\.v0.2.5/);
  assert.match(result.report, /index\.d\.ts|Node.js/);
  assert.match(result.report, /git worktree add/);
  assert.match(result.report, /git -C ..\/tritandb-kt fetch origin tag v0.2.5/);
  assert.match(result.report, /Owner has reviewed the local preview/);
  assert.match(result.report, /> A new API\./);
  assert.ok(result.checks.every(check => check.ready));
  for (const { url, options } of network.calls) {
    if (new URL(url).hostname === 'api.github.com') assert.equal(options.headers.Authorization, 'Bearer github-token');
    else assert.notEqual(options.headers.Authorization, 'Bearer github-token', 'GitHub credential escaped to another service');
  }
});

test('registry failures and unrelated release history fail closed', async () => {
  await assert.rejects(prepareRelease({ current: 'v0.2.4', ...fixture({ failed: 'pypi.org' }) }), /HTTP 503/);
  await assert.rejects(prepareRelease({ current: 'v0.2.4', ...fixture({ comparison: 'diverged' }) }), /compare/);
});

test('version edits are limited to the three declared settings', () => {
  const before = "export const release = 'v0.2.4';\nexport const pythonRelease = '0.2.4';\nexport const nodeRelease = '0.2.4';\nexport const sources = { engine: { ref: release } };\n";
  const after = updateVersions(before, 'v0.2.5');
  assert.equal(after, before.replaceAll('0.2.4', '0.2.5'));
  assert.throws(() => updateVersions(before + "export const release = 'v0.2.4';", 'v0.2.5'), /exactly one release/);
});
