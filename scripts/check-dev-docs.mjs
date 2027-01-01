// Run against a running `npm run dev`, after `npm run check` has built the comparison files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { findAll } from './agent-docs.mjs';

const origin = process.argv[2] ?? 'http://localhost:4321';
const dist = new URL('../dist/', import.meta.url).pathname;
async function check(route) {
  const response = await fetch(new URL(route, origin), { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, `${route}: development endpoint failed`);
  assert.match(response.headers.get('content-type'), /^text\/markdown; charset=utf-8$/);
  assert.equal(response.headers.get('cache-control'), 'no-store', `${route}: edits could be cached`);
  const markdown = await response.text();
  assert.equal(markdown, readFileSync(join(dist, route), 'utf8'), `${route}: development and built Markdown differ`);
  return markdown;
}

const index = await check('/llms.txt');
const links = findAll(unified().use(remarkParse).parse(index), node => node.type === 'link');
assert.ok(links.length >= 15, 'Expected all current documentation pages, including OpenTelemetry');
for (const link of links) await check(new URL(link.url).pathname);
await check('/llms-full.txt');
const head = await fetch(new URL('/docs/container.md', origin), { method: 'HEAD' });
assert.equal(head.status, 200);
assert.equal(await head.text(), '', 'HEAD must not return the document body');
const missing = await fetch(new URL('/docs/does-not-exist.md', origin));
assert.equal(missing.status, 404, 'Unknown Markdown pages must return 404');
console.log(`Checked ${links.length} development Markdown pages and both feeds: HTTP 200, correct content type, no stale cache and exact build parity.`);
