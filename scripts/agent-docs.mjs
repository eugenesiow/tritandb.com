// Export the built documentation, after Astro has expanded MDX components and imports.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unified } from 'unified';
import rehypeParse from 'rehype-parse';
import rehypeRemark from 'rehype-remark';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { engineUrl, nodeRelease, pythonRelease, release, site } from '../site.config.mjs';

const parser = unified().use(rehypeParse);
const converter = unified().use(rehypeRemark).use(remarkGfm).use(remarkStringify, {
  bullet: '-', fences: true, listItemIndent: 'one',
});

export const parseHtml = html => parser.parse(html);
export const textOf = node => node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join('');
export const hasClass = (node, name) => (node.properties?.className ?? []).includes(name);
export function findAll(node, predicate) {
  return [...(predicate(node) ? [node] : []), ...(node.children ?? []).flatMap(child => findAll(child, predicate))];
}
export const markdownPath = route => route === '/docs/' ? '/docs/index.md' : route.replace(/\/$/, '') + '.md';

export function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = join(dir, entry.name);
    return entry.isDirectory() ? htmlFiles(file) : entry.name.endsWith('.html') ? [file] : [];
  });
}

// Expressive Code renders lines as divs; textContent alone would concatenate statements.
export function codeBlocks(tree) {
  return findAll(tree, node => node.tagName === 'pre').map(pre => {
    const lines = findAll(pre, node => hasClass(node, 'ec-line'));
    const code = findAll(pre, node => node.tagName === 'code')[0];
    return {
      lang: pre.properties?.dataLanguage ?? code?.properties?.className?.find(name => name.startsWith('language-'))?.slice(9) ?? '',
      value: lines.length
        ? lines.map(line => textOf(findAll(line, node => hasClass(node, 'code'))[0] ?? line).replace(/\n$/, '')).join('\n')
        : textOf(code ?? pre),
    };
  });
}

function clean(node, canonical, routes) {
  if (node.type === 'comment' || ['script', 'style', 'button', 'svg', 'nav'].includes(node.tagName)) return null;
  if (hasClass(node, 'sl-anchor-link') || hasClass(node, 'sr-only')) return null;
  if (node.tagName === 'pre') {
    const { lang, value } = codeBlocks(node)[0];
    return { type: 'element', tagName: 'pre', properties: {}, children: [{
      type: 'element', tagName: 'code', properties: { className: lang ? [`language-${lang}`] : [] },
      children: [{ type: 'text', value }],
    }] };
  }
  const result = { ...node, properties: { ...node.properties } };
  for (const key of ['href', 'src']) {
    if (!result.properties[key]) continue;
    const url = new URL(result.properties[key], canonical);
    if (key === 'href' && url.origin === new URL(site).origin && routes.has(url.pathname)) {
      url.pathname = markdownPath(url.pathname);
    }
    result.properties[key] = url.href;
  }
  if (node.children) result.children = node.children.map(child => clean(child, canonical, routes)).filter(Boolean);
  return result;
}

function group(route) {
  if (route.startsWith('/docs/guides/')) return 'Guides';
  if (route.startsWith('/docs/concepts/')) return 'Concepts';
  if (route.startsWith('/docs/reference/')) return 'API reference';
  return 'Start here';
}

function readPage(html, route) {
  const tree = parseHtml(html);
  const content = findAll(tree, node => hasClass(node, 'sl-markdown-content'))[0];
  if (!content) throw new Error(`[agent-docs] Missing documentation content for ${route}`);
  const title = textOf(findAll(tree, node => node.tagName === 'h1')[0]).trim();
  const description = findAll(tree, node => node.tagName === 'meta' && node.properties?.name === 'description')[0]?.properties.content ?? '';
  return { html, content, route, title, description, canonical: new URL(route, site).href };
}

async function renderPages(pages, routes = new Set(pages.map(page => page.route))) {
  const priority = ['/docs/', '/docs/quickstart/', '/docs/python/', '/docs/node/', '/docs/container/', '/docs/server/'];
  pages.sort((a, b) => {
    const rank = route => priority.includes(route) ? priority.indexOf(route) : priority.length;
    return rank(a.route) - rank(b.route) || a.route.localeCompare(b.route);
  });
  const source = JSON.parse(readFileSync(new URL('../src/generated/sources.json', import.meta.url), 'utf8')).engine;
  let websiteRevision = 'unknown';
  try { websiteRevision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }).trim(); } catch { /* A source archive can still build. */ }
  for (const page of pages) {
    const root = { type: 'root', children: page.content.children.map(node => clean(node, page.canonical, routes)).filter(Boolean) };
    const body = converter.stringify(await converter.run(root)).trim();
    const reference = page.route.startsWith('/docs/reference/')
      ? `\n\nAPI reference source: [${source.ref}](${engineUrl}), commit ${source.sha}, workspace version ${source.version}. This reference can differ from the published release.`
      : '';
    page.markdown = `# ${page.title}\n\nSource: ${page.canonical}\n\nDocumentation release: ${release}.${reference}\n\n${body}\n`;
    page.markdownUrl = new URL(markdownPath(page.route), site).href;
  }
  const introduction = `# TritanDB\n\n> An embedded time-series database in Rust, with Python and Node.js bindings and an HTTP server. Current release: ${release}.\n\nRust crate: \`tritan\`. PyPI: \`tritandb\` ${pythonRelease}, imported as \`tritan\`. npm: \`tritandb\` ${nodeRelease}. The guides document the published release; the Rust API reference follows the engine's \`${source.ref}\` branch and identifies its source revision.\n\nEach link below serves rendered Markdown with fully expanded, runnable examples. Historical Kotlin documentation and research proposals are excluded.\n`;
  const index = ['Start here', 'Guides', 'Concepts', 'API reference'].map(name => {
    const entries = pages.filter(page => group(page.route) === name);
    return entries.length ? `\n## ${name}\n\n${entries.map(page => `- [${page.title}](${page.markdownUrl}): ${page.description}`).join('\n')}\n` : '';
  }).join('');
  return {
    pages,
    index: introduction + `\nWebsite revision: \`${websiteRevision}\`.\n` + index,
    bundle: `# TritanDB documentation\n\nPublished release: ${release}. Python package: ${pythonRelease}. Node.js package: ${nodeRelease}.\n\nIndex: ${site}/llms.txt\n\n` + pages.map(page => page.markdown).join('\n---\n\n'),
  };
}

export async function exportAgentDocs(outDir) {
  const input = htmlFiles(join(outDir, 'docs')).filter(file => !relative(outDir, file).startsWith('docs/v1/')).map(file => {
    const route = '/' + relative(outDir, file).replaceAll('\\', '/').replace(/index\.html$/, '');
    return { file, ...readPage(readFileSync(file, 'utf8'), route) };
  });
  const { pages, index, bundle } = await renderPages(input);
  for (const page of pages) {
    const target = join(outDir, markdownPath(page.route));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, page.markdown);
    const discovery = `<link rel="alternate" type="text/markdown" href="${page.markdownUrl}"><link rel="describedby" type="text/markdown" href="${site}/llms.txt">`;
    writeFileSync(page.file, page.html.replace('</head>', discovery + '</head>'));
  }
  writeFileSync(join(outDir, 'llms.txt'), index);
  writeFileSync(join(outDir, 'llms-full.txt'), bundle);
  console.log(`[agent-docs] Exported ${pages.length} rendered Markdown pages, llms.txt and llms-full.txt.`);
  return pages;
}

// Dev has no dist/ exports. Render the current HTML through the same converter used by builds,
// so the format links work before a build and reflect edits immediately.
function documentationRoutes(dir = fileURLToPath(new URL('../src/content/docs/docs/', import.meta.url)), prefix = '/docs/') {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.isDirectory()) return entry.name === 'v1' ? [] : documentationRoutes(join(dir, entry.name), `${prefix}${entry.name}/`);
    if (!/\.mdx?$/.test(entry.name)) return [];
    const name = entry.name.replace(/\.mdx?$/, '');
    return [name === 'index' ? prefix : `${prefix}${name}/`];
  });
}

async function serveDevDocs(req, res, next) {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const feed = pathname === '/llms.txt' || pathname === '/llms-full.txt';
  if (!feed && !(pathname.startsWith('/docs/') && pathname.endsWith('.md'))) return next();
  const routes = new Set(documentationRoutes());
  const route = [...routes].find(item => markdownPath(item) === pathname);
  if (!feed && !route) return next();
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }
  const host = req.socket.localAddress.includes(':') ? `[${req.socket.localAddress}]` : req.socket.localAddress;
  const origin = `http://${host}:${req.socket.localPort}`;
  const pages = await Promise.all((feed ? [...routes] : [route]).map(async item => {
    const response = await fetch(new URL(item, origin), { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`[agent-docs] Could not render ${item}: HTTP ${response.status}`);
    return readPage(await response.text(), item);
  }));
  const rendered = await renderPages(pages, routes);
  const body = pathname === '/llms.txt' ? rendered.index : pathname === '/llms-full.txt' ? rendered.bundle : rendered.pages[0].markdown;
  res.writeHead(200, {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Cache-Control': 'no-store',
    Link: '</llms.txt>; rel="describedby"; type="text/markdown"',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

export default function agentDocs() {
  return { name: 'tritandb:agent-docs', hooks: {
    'astro:server:setup': ({ server }) => {
      server.middlewares.use((req, res, next) => { serveDevDocs(req, res, next).catch(next); });
    },
    'astro:build:done': async ({ dir }) => { await exportAgentDocs(fileURLToPath(dir)); },
  } };
}
