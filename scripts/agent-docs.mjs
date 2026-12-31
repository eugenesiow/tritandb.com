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

export async function exportAgentDocs(outDir) {
  const pages = htmlFiles(join(outDir, 'docs')).filter(file => !relative(outDir, file).startsWith('docs/v1/')).map(file => {
    const html = readFileSync(file, 'utf8');
    const tree = parseHtml(html);
    const content = findAll(tree, node => hasClass(node, 'sl-markdown-content'))[0];
    if (!content) throw new Error(`[agent-docs] Missing documentation content in ${file}`);
    const route = '/' + relative(outDir, file).replaceAll('\\', '/').replace(/index\.html$/, '');
    const title = textOf(findAll(tree, node => node.tagName === 'h1')[0]).trim();
    const description = findAll(tree, node => node.tagName === 'meta' && node.properties?.name === 'description')[0]?.properties.content ?? '';
    return { file, html, content, route, title, description, canonical: new URL(route, site).href };
  });
  const priority = ['/docs/', '/docs/quickstart/', '/docs/python/', '/docs/node/', '/docs/server/'];
  pages.sort((a, b) => {
    const rank = route => priority.includes(route) ? priority.indexOf(route) : priority.length;
    return rank(a.route) - rank(b.route) || a.route.localeCompare(b.route);
  });
  const routes = new Set(pages.map(page => page.route));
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
    const target = join(outDir, markdownPath(page.route));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, page.markdown);
    const discovery = `<link rel="alternate" type="text/markdown" href="${page.markdownUrl}"><link rel="describedby" type="text/markdown" href="${site}/llms.txt">`;
    writeFileSync(page.file, page.html.replace('</head>', discovery + '</head>'));
  }
  const introduction = `# TritanDB\n\n> An embedded time-series database in Rust, with Python and Node.js bindings and an HTTP server. Current release: ${release}.\n\nRust crate: \`tritan\`. PyPI: \`tritandb\` ${pythonRelease}, imported as \`tritan\`. npm: \`tritandb\` ${nodeRelease}. The guides document the published release; the Rust API reference follows the engine's \`${source.ref}\` branch and identifies its source revision.\n\nEach link below serves rendered Markdown with fully expanded, runnable examples. Historical Kotlin documentation and research proposals are excluded.\n`;
  const index = ['Start here', 'Guides', 'Concepts', 'API reference'].map(name => {
    const entries = pages.filter(page => group(page.route) === name);
    return entries.length ? `\n## ${name}\n\n${entries.map(page => `- [${page.title}](${page.markdownUrl}): ${page.description}`).join('\n')}\n` : '';
  }).join('');
  writeFileSync(join(outDir, 'llms.txt'), introduction + `\nWebsite revision: \`${websiteRevision}\`.\n` + index);
  writeFileSync(join(outDir, 'llms-full.txt'), `# TritanDB documentation\n\nPublished release: ${release}. Python package: ${pythonRelease}. Node.js package: ${nodeRelease}.\n\nIndex: ${site}/llms.txt\n\n` + pages.map(page => page.markdown).join('\n---\n\n'));
  console.log(`[agent-docs] Exported ${pages.length} rendered Markdown pages, llms.txt and llms-full.txt.`);
  return pages;
}

export default function agentDocs() {
  return { name: 'tritandb:agent-docs', hooks: {
    'astro:build:done': async ({ dir }) => { await exportAgentDocs(fileURLToPath(dir)); },
  } };
}
