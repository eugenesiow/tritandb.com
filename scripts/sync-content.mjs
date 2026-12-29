// Pulls the documentation of TritanDB from its own repositories into the website at build time.
// The sources stay the single source of truth: this script only reads them, and everything it
// writes is git-ignored and recreated on every run. Configure it in `site.config.mjs`.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import GithubSlugger from 'github-slugger';
import katex from 'katex';
import { enginePages, legacyBanner, legacyDocs, quickstart, sources } from '../site.config.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const contentDir = join(root, 'src/content/docs/docs');
const generatedDir = join(root, 'src/generated');
const sections = {
  engine: { out: join(contentDir, 'reference'), url: '/docs/reference/', slug: 'docs/reference' },
  docs: { out: join(contentDir, 'v1'), url: '/docs/v1/', slug: 'docs/v1' },
};

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/**
 * Finds the source at its configured ref and describes that revision. A sibling checkout is read
 * in place only while it is on that branch (so uncommitted doc edits show up in `astro dev`);
 * on any other branch the ref is exported with `git archive`, leaving the checkout untouched.
 */
function locate(name) {
  const source = sources[name];
  const ref = process.env[source.env.replace(/_DIR$/, '_REF')] ?? source.ref;
  const fromEnv = process.env[source.env] && resolve(process.env[source.env]);
  const local = resolve(root, source.local);
  const cache = join(root, '.cache/sources', name);
  let dir, gitDir, rev = 'HEAD';

  if (fromEnv) {
    dir = gitDir = fromEnv;
  } else if (existsSync(join(local, '.git'))) {
    gitDir = local;
    let branch = '';
    try { branch = git(local, 'branch', '--show-current'); } catch { /* detached */ }
    if (branch === ref) dir = local;
    else {
      try { git(local, 'rev-parse', '--verify', '--quiet', ref + '^{commit}'); } catch {
        throw new Error(`[sync] ${name}: ${local} has no ref "${ref}". Fetch it, or set ${source.env} / ${source.env.replace(/_DIR$/, '_REF')}.`);
      }
      console.log(`[sync] ${name}: ${local} is on "${branch || 'a detached HEAD'}"; exporting "${ref}" instead`);
      rmSync(cache, { recursive: true, force: true });
      mkdirSync(cache, { recursive: true });
      execFileSync('sh', ['-c', 'git -C "$0" archive "$1" | tar -x -C "$2"', local, ref, cache], { stdio: 'inherit' });
      dir = cache;
      rev = ref;
    }
  } else {
    rmSync(cache, { recursive: true, force: true });
    console.log(`[sync] cloning ${source.repo} at ${ref}`);
    // Blobless rather than shallow, so `git log` still gives each page its real last-updated date.
    execFileSync('git', ['clone', '--quiet', '--filter=blob:none', '--single-branch', '--branch', ref, source.repo, cache], {
      stdio: 'inherit',
    });
    dir = gitDir = cache;
  }
  if (!existsSync(dir)) throw new Error(`[sync] ${name}: ${dir} does not exist (set ${source.env} or clone ${source.repo})`);
  let sha = '', date = '';
  try {
    sha = git(gitDir, 'rev-parse', rev);
    date = git(gitDir, 'log', '-1', '--format=%cI', rev);
  } catch { /* not a git checkout: no revision to show */ }
  const lastUpdated = file => {
    try { return git(gitDir, 'log', '-1', '--format=%cI', rev, '--', file) || undefined; } catch { return undefined; }
  };
  return { name, dir, ref, sha, date, repo: source.repo, lastUpdated };
}

const read = (src, file) => {
  const path = join(src.dir, file);
  if (!existsSync(path)) throw new Error(`[sync] ${src.name}: ${file} is missing in ${src.dir}. Update site.config.mjs.`);
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
};

// ---------------------------------------------------------------- Markdown helpers

/** Applies `fn` to the prose of a Markdown document, leaving fenced code untouched. */
function mapProse(md, fn) {
  const parts = md.split(/^((?: {0,3})(?:```|~~~)[^\n]*\n[\s\S]*?^(?: {0,3})(?:```|~~~)[ \t]*$)/m);
  return parts.map((part, i) => (i % 2 ? part : fn(part))).join('');
}

function splitFrontmatter(md) {
  const match = md.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return { meta: {}, body: md };
  const title = match[1].match(/^title:\s*(.+)$/m)?.[1].replace(/^(['"])(.*)\1$/, '$2');
  return { meta: { title }, body: md.slice(match[0].length) };
}

/** Removes the first level-1 heading (ATX or setext) and returns its text. */
function takeTitle(md) {
  let title;
  const body = mapProse(md, prose => {
    if (title !== undefined) return prose;
    return prose.replace(/^# +(.+?)#*[ \t]*\n|^(\S.*)\n=+[ \t]*\n/m, (_, atx, setext) => {
      title = (atx ?? setext).trim();
      return '';
    });
  });
  return { title, body };
}

const plain = text =>
  text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\\(.)/g, '$1')
    .replace(/[*_`]|\$\$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** First paragraph of prose as a plain-text page description. */
function describe(md) {
  const paragraph = mapProse(md, p => p).split(/\n\s*\n/)
    .map(p => p.trim())
    .find(p => p && !/^(#|>|\||```|~~~|[-*+] |\d+\. |<|!\[|---)/.test(p) && !p.startsWith('$$'));
  if (!paragraph) return undefined;
  const text = plain(paragraph.replace(/\[\[([^\]|\\]+)(?:\\?\|([^\]]+))?\]\]/g, (_, n, l) => l ?? n));
  return text.length <= 160 ? text : text.slice(0, 157).replace(/\s+\S*$/, '') + '…';
}

/**
 * GitBook-era fixes: `{#id}` heading anchors become the ids Starlight generates (recorded in
 * `ids` so links can follow), `<!-- toc -->` goes (Starlight has its own), and GitBook's
 * `**bold **` spacing, which CommonMark would show as literal asterisks, is tightened.
 */
function normaliseGitbook(md) {
  const ids = {};
  const slugger = new GithubSlugger();
  const body = mapProse(md, prose =>
    prose
      .replace(/^<!--\s*toc\s*-->\s*$/gim, '')
      .replace(/\*\*\s+\*\*/g, ' ')
      .replace(/\*\*(\S[^*\n]*?)\s+\*\*(?=\S)/g, '**$1** ')
      .replace(/^(#{2,6})[ \t]+(.*?)[ \t]*(?:\{#([\w-]+)\})?[ \t]*$/gm, (_, hashes, text, id) => {
        const slug = slugger.slug(plain(text));
        if (id) ids[id] = slug;
        return `${hashes} ${text}`;
      }),
  );
  return { body, ids };
}

/**
 * GitBook's KaTeX `$$…$$` (inline, or alone on its lines for display) becomes MathML here, at
 * build time: every current browser renders it natively, so no math stylesheet, font or script
 * ships with the site. The TeX annotation is dropped so Markdown cannot reinterpret it.
 */
function renderMath(md, where) {
  return mapProse(md, prose =>
    prose.replace(/\$\$([\s\S]+?)\$\$/g, (match, tex) => {
      const display = /^[ \t]*\n/.test(tex); // `$$` alone on its line
      try {
        const html = katex
          .renderToString(tex.trim(), { output: 'mathml', displayMode: display, throwOnError: true })
          .replace(/<annotation [^>]*>[\s\S]*?<\/annotation>/, '');
        return display ? `\n\n${html}\n\n` : html;
      } catch (error) {
        where.warnings.push(`${where.file}: cannot render math ${JSON.stringify(tex.trim())}: ${error.message}`);
        return match;
      }
    }));
}

/** Heading ids of a document as Starlight will generate them. */
function headingIds(md) {
  const slugger = new GithubSlugger();
  const ids = {};
  mapProse(md, prose => {
    for (const [, text] of prose.matchAll(/^#{2,6}[ \t]+(.*?)[ \t]*$/gm)) {
      const slug = slugger.slug(plain(text));
      ids[slug] = slug;
    }
    return prose;
  });
  return ids;
}

// ---------------------------------------------------------------- Links

const sanitise = name => name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-|-(?=\.)|-$/g, '');

/** Rewrites one link target found in `page` (a repository-relative Markdown file). */
function rewriteTarget(raw, isImage, page, ctx) {
  const target = raw.trim().replace(/\s+"[^"]*"$/, '').replace(/^<(.*)>$/, '$1');
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(target)) return target.replace(/\\#/g, '#');
  if (target.startsWith('#')) return '#' + (page.ids[target.slice(1)] ?? target.slice(1));
  const [pathPart, hash] = target.split('#');
  let path = decodeURI(pathPart);
  path = path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(page.file), path));
  const linked = ctx.pages.get(path);
  if (linked) return linked.url + (hash ? '#' + (linked.ids[hash] ?? hash) : '');
  const absolute = join(ctx.src.dir, path);
  if (!existsSync(absolute)) {
    ctx.warnings.push(`${ctx.src.name}/${page.file}: link to missing ${path}`);
    return target;
  }
  if (isImage) {
    const asset = posix.join('assets', sanitise(posix.basename(path)));
    mkdirSync(join(ctx.out, 'assets'), { recursive: true });
    copyFileSync(absolute, join(ctx.out, asset));
    const rel = posix.relative(posix.dirname(page.outFile), asset);
    return rel.startsWith('.') ? rel : './' + rel;
  }
  const kind = statSync(absolute).isDirectory() ? 'tree' : 'blob';
  return `${ctx.src.repo}/${kind}/${ctx.src.ref}/${path}${hash ? '#' + hash : ''}`;
}

function rewriteLinks(md, page, ctx) {
  return mapProse(md, prose =>
    prose
      .replace(/(!?)\[((?:[^\[\]\n]|\[[^\]\n]*\])*)\]\(([^)\n]+)\)/g, (_, bang, text, target) =>
        `${bang}[${text}](${rewriteTarget(target, Boolean(bang), page, ctx).replace(/ /g, '%20')})`)
      // Obsidian wiki links, after Markdown links so their results are not rewritten twice:
      // [[page]] or [[page|label]] (escaped as \| inside tables).
      .replace(/\[\[([^\]|\\]+)(?:\\?\|([^\]]+))?\]\]/g, (_, name, label) => {
        const file = ctx.wiki.get(name.trim());
        const text = (label ?? name).trim();
        if (!file) return text;
        return `[${text}](${rewriteTarget('/' + file, false, page, ctx)})`;
      }),
  );
}

// ---------------------------------------------------------------- Rustdoc

/** Converts a crate's `//!` documentation to plain Markdown. */
function rustdoc(source) {
  const lines = [];
  for (const line of source.split('\n')) {
    if (line.startsWith('//!')) lines.push(line.replace(/^\/\/! ?/, ''));
    else if (lines.length || line.trim()) break;
  }
  const out = [];
  let fence = null; // 'rust', another language, or null outside code
  for (const line of lines) {
    const open = line.match(/^```(.*)$/);
    if (open) {
      if (fence) { fence = null; out.push('```'); continue; }
      // Rustdoc fences default to Rust and carry test attributes such as `no_run`.
      const attrs = open[1].split(',').map(s => s.trim()).filter(Boolean);
      const lang = attrs.find(a => !/^(no_run|ignore|should_panic|compile_fail|edition\d+)$/.test(a)) ?? 'rust';
      fence = lang;
      out.push('```' + lang);
      continue;
    }
    // Rustdoc hides `# ` lines in Rust examples: they are boilerplate for the doc test.
    if (fence === 'rust' && /^\s*#(\s|$)/.test(line)) continue;
    out.push(line);
  }
  return mapProse(out.join('\n'), prose =>
    prose
      .replace(/^(#{1,4}) /gm, '##$1 ')
      // Intra-doc links name Rust items, which have no page here: keep the name as code.
      .replace(/\[(`[^`]+`)\]\((?![a-z]+:|[#./])[^)]+\)/g, '$1')
      .replace(/\[(`[^`]+`)\](?![(\[])/g, '$1'));
}

/** The Cargo description, unless the crate documentation already opens with it. */
function describeCrate(description, doc) {
  const same = description && doc.trimStart().toLowerCase().startsWith(description.toLowerCase().replace(/\.$/, ''));
  return [description && !same ? `*${description}*` : '', doc];
}

/**
 * The first Rust example of a file's `//!` docs as a complete program: rustdoc hides the
 * `fn main` wrapper with `# ` lines, which a reader who copies the example needs.
 */
function runnableExample(source) {
  const doc = source.split('\n').filter(l => l.startsWith('//!')).map(l => l.replace(/^\/\/! ?/, ''));
  const start = doc.findIndex(l => /^```(rust|no_run|ignore|should_panic)?(,.*)?$/.test(l));
  if (start < 0) return undefined;
  const end = doc.findIndex((l, i) => i > start && l.startsWith('```'));
  const out = [];
  let depth = 0;
  for (const line of doc.slice(start + 1, end)) {
    const hidden = line.match(/^\s*# ?(.*)$/);
    const text = hidden ? hidden[1] : line;
    if (hidden && /^\}\s*$/.test(text)) depth--;
    out.push(text && '    '.repeat(depth) + text);
    if (hidden && /\{\s*$/.test(text)) depth++;
  }
  return out.join('\n').trim();
}

function cratesPage(spec, src) {
  if (!existsSync(join(src.dir, spec.crates))) {
    throw new Error(`[sync] ${src.name}: no ${spec.crates}/ directory in ${src.dir}. Update site.config.mjs.`);
  }
  const dirs = readdirSync(join(src.dir, spec.crates))
    .filter(name => existsSync(join(src.dir, spec.crates, name, 'src/lib.rs')));
  const rank = name => (spec.order.includes(name) ? spec.order.indexOf(name) : spec.order.length);
  dirs.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const intro =
    'Each section below is the crate’s own documentation from its `src/lib.rs`, ' +
    'so it changes with the code. The Rust examples are compiled and run by `cargo test`.';
  const body = dirs.map(name => {
    const base = posix.join(spec.crates, name);
    const description = read(src, posix.join(base, 'Cargo.toml')).match(/^description\s*=\s*"(.*)"/m)?.[1];
    return [
      `## \`${name}\``,
      ...describeCrate(description, rustdoc(read(src, posix.join(base, 'src/lib.rs')))),
      `[Source](${src.repo}/tree/${src.ref}/${base})`,
    ].filter(Boolean).join('\n\n');
  });
  return [intro, ...body].join('\n\n');
}

// ---------------------------------------------------------------- Pages

function frontmatter(data) {
  const lines = ['---'];
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (key === 'banner') lines.push('banner:', `  content: ${JSON.stringify(value)}`);
    else if (key === 'lastUpdated') lines.push(`lastUpdated: ${value}`);
    else lines.push(`${key}: ${JSON.stringify(value)}`);
  }
  lines.push('---', '');
  return lines.join('\n');
}

function writePages(section, src, pages, ctx) {
  rmSync(ctx.out, { recursive: true, force: true });
  mkdirSync(ctx.out, { recursive: true });
  for (const page of pages) {
    const body = rewriteLinks(page.body, page, ctx).replace(/\n{3,}/g, '\n\n').trim();
    const header = frontmatter({
      title: page.title,
      description: page.description ?? describe(body),
      editUrl: page.file ? `${src.repo}/edit/${src.ref}/${page.file}` : false,
      lastUpdated: page.lastUpdated,
      banner: page.banner,
    });
    const origin = `<!-- Generated by scripts/sync-content.mjs from ${src.repo} (${page.file ?? page.from}). Edit the source, not this file. -->`;
    const path = join(ctx.out, page.outFile);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, `${header}${origin}\n\n${body}\n`);
  }
}

const outFile = slug => (slug ? `${slug}.md` : 'index.md');
const pageSlug = (section, slug) => (slug ? `${sections[section].slug}/${slug}` : sections[section].slug);
const pageUrl = (section, slug) => sections[section].url + (slug ? `${slug}/` : '');

function syncEngine(src, warnings) {
  const wiki = new Map();
  const walk = dir => {
    for (const entry of readdirSync(join(src.dir, dir), { withFileTypes: true })) {
      const path = posix.join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.md')) wiki.set(entry.name.slice(0, -3), path);
    }
  };
  if (existsSync(join(src.dir, 'wiki'))) walk('wiki');

  const pages = enginePages.map(spec => {
    let body, title = spec.title;
    if (spec.crates) body = cratesPage(spec, src);
    else {
      const { meta, body: rest } = splitFrontmatter(read(src, spec.file));
      const taken = takeTitle(rest);
      body = taken.body;
      title ??= meta.title ?? taken.title;
    }
    return {
      ...spec,
      title,
      body,
      file: spec.file,
      from: spec.crates && `${spec.crates}/*/src/lib.rs`,
      outFile: outFile(spec.slug),
      url: pageUrl('engine', spec.slug),
      ids: headingIds(body),
      lastUpdated: spec.file ? src.lastUpdated(spec.file) : src.date || undefined,
    };
  });
  const ctx = { src, wiki, warnings, out: sections.engine.out, pages: new Map(pages.filter(p => p.file).map(p => [p.file, p])) };
  writePages('engine', src, pages, ctx);

  const example = quickstart && runnableExample(read(src, quickstart));
  if (quickstart && !example) throw new Error(`[sync] engine: no Rust example in the //! docs of ${quickstart}`);
  const version = read(src, 'Cargo.toml').match(/^\[workspace\.package\][\s\S]*?^version\s*=\s*"([^"]+)"/m)?.[1];
  return {
    sidebar: pages.map(p => ({ label: p.title, slug: pageSlug('engine', p.slug) })),
    data: { repo: src.repo, ref: src.ref, sha: src.sha, date: src.date, version, quickstart: example },
  };
}

function syncLegacy(src, warnings) {
  // GitBook's SUMMARY.md is the original navigation: keep its order, labels and nesting.
  const entries = [...read(src, 'SUMMARY.md').matchAll(/^( *)[*-] \[(.+?)\]\((.+?)\)/gm)].map(m => ({
    depth: Math.floor(m[1].length / 2),
    label: m[2],
    file: m[3],
  }));
  const slugOf = file => {
    const { dir, name } = posix.parse(file);
    if (name === 'README' || name === posix.basename(dir)) return dir;
    return posix.join(dir, name);
  };
  const pages = entries.map(entry => {
    const { body: raw } = splitFrontmatter(read(src, entry.file));
    const { title, body: rest } = takeTitle(raw);
    const { body: normal, ids } = normaliseGitbook(rest);
    const body = renderMath(normal, { warnings, file: `docs/${entry.file}` });
    const slug = slugOf(entry.file);
    return {
      ...entry,
      slug,
      title: title ?? entry.label,
      body,
      ids: { ...headingIds(body), ...ids },
      banner: legacyBanner,
      outFile: outFile(slug),
      url: pageUrl('docs', slug),
      lastUpdated: src.lastUpdated(entry.file),
    };
  });
  const ctx = { src, wiki: new Map(), warnings, out: sections.docs.out, pages: new Map(pages.map(p => [p.file, p])) };
  writePages('docs', src, pages, ctx);

  const sidebar = [];
  pages.forEach((page, i) => {
    const item = { label: page.depth === 0 && page.slug === '' ? 'Introduction' : page.label, slug: pageSlug('docs', page.slug) };
    const children = [];
    for (let j = i + 1; j < pages.length && pages[j].depth > page.depth; j++) {
      if (pages[j].depth === page.depth + 1) children.push({ label: pages[j].label, slug: pageSlug('docs', pages[j].slug) });
    }
    if (page.depth > 0) return;
    sidebar.push(children.length ? { label: page.label, items: [{ ...item, label: 'Overview' }, ...children] } : item);
  });
  return { sidebar, data: { repo: src.repo, ref: src.ref, sha: src.sha, date: src.date } };
}

/** Syncs every source and returns the sidebar groups and the source directories. */
export function syncContent() {
  const warnings = [];
  const engineSrc = locate('engine');
  const engine = syncEngine(engineSrc, warnings);
  let docsSrc, legacy = { sidebar: [], data: null };
  if (legacyDocs) {
    docsSrc = locate('docs');
    legacy = syncLegacy(docsSrc, warnings);
  } else {
    rmSync(sections.docs.out, { recursive: true, force: true });
  }
  mkdirSync(generatedDir, { recursive: true });
  writeFileSync(join(generatedDir, 'sources.json'), JSON.stringify({ engine: engine.data, docs: legacy.data }, null, 2) + '\n');
  for (const warning of warnings) console.warn('[sync] ' + warning);
  const short = s => s.sha ? s.sha.slice(0, 7) : 'no git';
  console.log(`[sync] engine ${short(engineSrc)}${docsSrc ? ` · docs ${short(docsSrc)}` : ''} → src/content/docs/docs/reference/`);
  return { engine: engine.sidebar, legacy: legacy.sidebar, dirs: [engineSrc.dir, docsSrc?.dir].filter(Boolean) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) syncContent();
