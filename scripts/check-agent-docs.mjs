// Validate the Markdown artifacts against independently parsed Markdown and rendered HTML.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { codeBlocks, findAll, hasClass, htmlFiles, markdownPath, parseHtml } from './agent-docs.mjs';
import { containerImage, installBinary, installContainer, installHomebrew, installNode, installPython, installServer, nodeRelease, pythonRelease, release, site } from '../site.config.mjs';

const dist = new URL('../dist/', import.meta.url).pathname;
const parser = unified().use(remarkParse).use(remarkGfm);
const read = route => readFileSync(join(dist, route), 'utf8');
const index = read('/llms.txt');
const bundle = read('/llms-full.txt');
const source = JSON.parse(readFileSync(new URL('../src/generated/sources.json', import.meta.url), 'utf8')).engine;
if (!process.env.TRITAN_ENGINE_REF && !process.env.TRITAN_ENGINE_DIR) {
  assert.equal(source.ref, release, 'Rust reference must use the approved release tag');
  assert.equal(source.version, release.slice(1), 'Rust reference source version differs from the approved release');
}
const indexLinks = findAll(parser.parse(index), node => node.type === 'link').map(node => node.url);
assert.ok(index.startsWith('# TritanDB\n'), 'llms.txt must start with the project heading');
assert.ok(index.includes(`Current release: ${release}`), 'Index release is stale');
assert.ok(Buffer.byteLength(index) < 64 * 1024, 'Keep the discovery index small');
assert.ok(!index.includes('/docs/v1/') && !index.includes('/wiki/'), 'Index contains historical or research docs');

let pages = 0;
const markdownTrees = new Map();
for (const file of htmlFiles(join(dist, 'docs'))) {
  const html = parseHtml(readFileSync(file, 'utf8'));
  const content = findAll(html, node => hasClass(node, 'sl-markdown-content'))[0];
  if (!content) continue;
  const route = '/' + relative(dist, file).replaceAll('\\', '/').replace(/index\.html$/, '');
  const target = markdownPath(route);
  assert.ok(existsSync(join(dist, target)), `${route}: missing Markdown export`);
  const markdown = read(target);
  const tree = parser.parse(markdown);
  markdownTrees.set(target, tree);
  assert.ok(markdown.startsWith('# '), `${target}: missing title`);
  assert.ok(markdown.includes(`Source: ${new URL(route, site).href}`), `${target}: missing canonical source`);
  assert.ok(markdown.includes(`Documentation release: ${release}.`), `${target}: stale release`);
  assert.ok(!/<Code\b|code=\{|\{(?:pythonRelease|nodeRelease|installPython|installNode)\}|import.+(?:site\.config|data\/inference)|data-astro-cid/.test(markdown), `${target}: unexpanded MDX or markup`);
  const actualCode = findAll(tree, node => node.type === 'code').map(node => ({ lang: node.lang ?? '', value: node.value.trimEnd() }));
  const expectedCode = codeBlocks(content).map(node => ({ lang: node.lang, value: node.value.trimEnd() }));
  assert.deepEqual(actualCode, expectedCode, `${target}: code or line breaks changed during export`);
  const tables = findAll(tree, node => node.type === 'table');
  const htmlTables = findAll(content, node => node.tagName === 'table');
  assert.equal(tables.length, htmlTables.length, `${target}: missing table`);
  for (let i = 0; i < tables.length; i++) {
    assert.equal(tables[i].children.length, findAll(htmlTables[i], node => node.tagName === 'tr').length, `${target}: table rows changed`);
  }
  const url = new URL(target, site).href;
  assert.equal(indexLinks.filter(link => link === url).length, 1, `${target}: index entry missing or duplicated`);
  assert.ok(bundle.includes(markdown), `${target}: full bundle omits or changes this page`);
  assert.ok(findAll(html, node => node.tagName === 'link' && node.properties?.rel?.includes('alternate') && node.properties?.type === 'text/markdown').some(node => node.properties.href === url), `${route}: missing Markdown discovery link`);
  assert.ok(findAll(html, node => node.tagName === 'link' && node.properties?.rel?.includes('describedby')).some(node => node.properties.href === `${site}/llms.txt`), `${route}: missing index discovery link`);
  pages++;
}
assert.ok(pages >= 15, 'Expected all current documentation pages, including OpenTelemetry');
assert.equal(indexLinks.length, pages, 'Index has unexpected links or omits documentation');

// Validate all local links, including links rewritten to Markdown and heading fragments.
for (const [route, tree] of markdownTrees) {
  for (const node of findAll(tree, node => node.type === 'link' || node.type === 'image')) {
    assert.ok(/^[a-z][a-z\d+.-]*:/i.test(node.url), `${route}: link is not absolute: ${node.url}`);
    const url = new URL(node.url);
    if (url.origin !== new URL(site).origin) continue;
    let target = join(dist, decodeURIComponent(url.pathname));
    if (!existsSync(target) || url.pathname.endsWith('/')) target = join(target, 'index.html');
    assert.ok(existsSync(target), `${route}: broken link ${node.url}`);
    if (url.hash) {
      if (url.pathname.endsWith('.md')) {
        const htmlRoute = url.pathname.endsWith('/index.md') ? url.pathname.slice(0, -8) : url.pathname.slice(0, -3) + '/';
        target = join(dist, htmlRoute, 'index.html');
      }
      if (target.endsWith('.html')) {
        const ids = findAll(parseHtml(readFileSync(target, 'utf8')), item => item.properties?.id).map(item => item.properties.id);
        assert.ok(ids.includes(decodeURIComponent(url.hash.slice(1))), `${route}: broken fragment ${node.url}`);
      }
    }
  }
}

assert.ok(read('/docs/node.md').includes(`Version ${nodeRelease} is available on`), 'Node version is stale');
assert.ok(read('/docs/python.md').includes(`Version ${pythonRelease} is available on`), 'Python version is stale');
for (const command of [installNode, installPython, installServer, installBinary, installHomebrew, installContainer]) assert.ok(bundle.includes(command), `Missing expanded install command: ${command}`);
assert.ok(read('/docs/container.md').includes(containerImage), 'Container image version is stale');
assert.ok(indexLinks.includes(`${site}/docs/container.md`), 'Missing container discovery entry');
assert.ok(indexLinks.includes(`${site}/docs/guides/otlp.md`), 'Missing OTLP discovery entry');
const otlp = read('/docs/guides/otlp.md');
assert.ok(otlp.includes(`Documentation release: ${release}.`), 'OTLP release metadata is stale');
assert.ok(!/Unreleased|source preview|operations are pending|functions are still pending/.test(otlp), 'OTLP still describes the pre-release feature set');
const metricsExample = readFileSync(new URL('../public/examples/otlp-metrics.json', import.meta.url), 'utf8').trimEnd();
assert.ok(findAll(markdownTrees.get('/docs/guides/otlp.md'), node => node.type === 'code').some(node => node.value === metricsExample), 'OTLP payload differs from downloadable example');
const collectorConfig = readFileSync(new URL('../src/data/otel-collector.yaml', import.meta.url), 'utf8').trimEnd();
assert.ok(findAll(markdownTrees.get('/docs/guides/otlp.md'), node => node.type === 'code').some(node => node.value === collectorConfig), 'Collector configuration changed during export');
for (const [route, file] of [['/docs/python.md', 'otlp-python.py'], ['/docs/node.md', 'otlp-node.mjs'], ['/docs/python.md', 'histogram-python.py'], ['/docs/node.md', 'histogram-node.mjs']]) {
  const example = readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8').trimEnd();
  assert.ok(findAll(markdownTrees.get(route), node => node.type === 'code').some(node => node.value === example), `${route}: histogram example differs from its executable source`);
}
const homepage = parseHtml(read('/index.html'));
const tabs = findAll(homepage, node => node.properties?.role === 'tab');
assert.deepEqual(tabs.map(tab => tab.properties.id), ['tab-rust', 'tab-python', 'tab-node', 'tab-container', 'tab-homebrew'], 'Homepage installation tabs are incomplete');
for (const tab of tabs) {
  const panel = findAll(homepage, node => node.properties?.id === tab.properties.ariaControls?.[0])[0];
  assert.deepEqual(panel?.properties.ariaLabelledBy, [tab.properties.id], 'Homepage tab has no labelled panel');
}
assert.ok(read('/docs/python.md').includes('from pathlib import Path\nimport tritan'), 'Python imports lost their line break');
assert.ok(read('/docs/node.md').includes('import { open, Query, sum } from "tritandb";'), 'Missing expanded Node example');
assert.ok(read('/docs/node.md').includes('const result = await db.query(q);\n  const rows = result.getRows();'), 'Node statements lost their line break');
const rust = readFileSync(new URL('../src/data/quickstart.rs', import.meta.url), 'utf8').trimEnd();
assert.ok(findAll(markdownTrees.get('/docs/quickstart.md'), node => node.type === 'code').some(node => node.value === rust), 'Rust quickstart differs from its executable source');
const queryMap = readFileSync(new URL('../src/data/query-map.rs', import.meta.url), 'utf8').trimEnd();
assert.ok(findAll(markdownTrees.get('/docs/guides/query.md'), node => node.type === 'code').some(node => node.value === queryMap), 'query_map guide differs from its tested example');
assert.ok(read('/robots.txt').includes(`Sitemap: ${site}/sitemap-index.xml`), 'Missing sitemap discovery');
const headers = read('/_headers');
for (const pattern of ['/docs/*.md', '/llms.txt', '/llms-full.txt']) {
  assert.ok(headers.split(/\n\s*\n/).some(rule => rule.startsWith(pattern + '\n') && rule.includes('Content-Type: text/markdown; charset=utf-8')), `Missing Markdown content type for ${pattern}`);
}
console.log(`Checked ${pages} Markdown pages: complete index/bundle, resolved examples and versions, preserved code/tables, discovery metadata and valid links.`);
