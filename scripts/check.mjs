// Post-build check of dist/: every internal link, image and #anchor resolves, and no source
// syntax or sync placeholders leaked through. Run by `npm run check`.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const pages = [];
const walk = dir => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.html')) pages.push(path);
  }
};
walk(dist);
if (pages.some(page => posix.relative(dist, page).startsWith('docs/v1/'))) {
  throw new Error('Removed documentation was included in the build');
}

const ids = new Map();
const idsOf = file => {
  if (!ids.has(file)) ids.set(file, new Set([...readFileSync(file, 'utf8').matchAll(/\sid="([^"]+)"/g)].map(m => m[1])));
  return ids.get(file);
};
const resolveFile = url => {
  const path = join(dist, decodeURIComponent(url));
  if (existsSync(path) && statSync(path).isFile()) return path;
  if (existsSync(join(path, 'index.html'))) return join(path, 'index.html');
  return null;
};

const errors = [];
for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const route = '/' + posix.relative(dist, page).replace(/index\.html$/, '');
  const body = html.replace(/<script[\s\S]*?<\/script>|<code[\s\S]*?<\/code>|<pre[\s\S]*?<\/pre>/g, '');
  if (/\$\$|\[\[[^\]]+\]\]/.test(body.replace(/<[^>]+>/g, ''))) errors.push(`${route}: unrendered $$ math or [[wiki link]]`);
  for (const [, attr, raw] of html.matchAll(/\s(href|src|srcset)="([^"]+)"/g)) {
    for (const url of attr === 'srcset' ? raw.split(',').map(s => s.trim().split(' ')[0]) : [raw]) {
      if (/^(?:[a-z]+:|\/\/)/i.test(url)) continue;
      const [path, hash] = url.split('#');
      const target = path ? resolveFile(path.startsWith('/') ? path : posix.join(route, path)) : page;
      if (!target) { errors.push(`${route}: broken link ${url}`); continue; }
      if (hash && target.endsWith('.html') && !idsOf(target).has(decodeURIComponent(hash))) {
        errors.push(`${route}: missing anchor ${url}`);
      }
    }
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Checked ${pages.length} pages: links, images and anchors resolve; no unrendered source syntax.`);
