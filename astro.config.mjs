// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { syncContent } from './scripts/sync-content.mjs';
import agentDocs from './scripts/agent-docs.mjs';
import { engineUrl, site } from './site.config.mjs';

// Pull the docs from their repositories before Astro reads the content collection.
const synced = syncContent();

/** Re-syncs while `astro dev` runs, whenever a file in a source repository changes. */
const watchSources = {
  name: 'tritandb:watch-sources',
  hooks: {
    'astro:server:setup': ({ server, logger }) => {
      if (!synced.dirs.length) return;
      let timer;
      server.watcher.add(synced.dirs);
      server.watcher.on('all', (_, path) => {
        if (!synced.dirs.some(dir => path.startsWith(dir + '/')) || /\/(\.git|target|node_modules)\//.test(path)) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          try { syncContent(); } catch (error) { logger.error(String(error)); }
        }, 200);
      });
    },
  },
};

export default defineConfig({
  site,
  prefetch: false,
  integrations: [
    starlight({
      title: 'TritanDB',
      description: 'TritanDB is a high-performance time-series database in Rust.',
      favicon: '/favicon.svg',
      social: [{ icon: 'github', label: 'GitHub', href: engineUrl }],
      editLink: { baseUrl: 'https://github.com/eugenesiow/tritandb.com/edit/master/' },
      lastUpdated: true,
      customCss: [
        '@fontsource-variable/saira',
        './src/styles/docs.css',
      ],
      expressiveCode: { defaultProps: { wrap: true, overridesByLang: { text: { wrap: false } } } },
      components: { SiteTitle: './src/components/docs/SiteTitle.astro', PageTitle: './src/components/docs/PageTitle.astro' },
      sidebar: [
        { label: 'Overview', slug: 'docs' },
        { label: 'Rust quickstart', slug: 'docs/quickstart' },
        { label: 'Python', slug: 'docs/python' },
        { label: 'Node.js', slug: 'docs/node' },
        { label: 'Container', slug: 'docs/container' },
        { label: 'Server', slug: 'docs/server' },
        {
          label: 'Guides',
          items: ['docs/guides/data-model', 'docs/guides/write', 'docs/guides/query', 'docs/guides/configure'],
        },
        {
          label: 'Concepts',
          items: ['docs/concepts/storage', 'docs/concepts/compression', 'docs/concepts/durability'],
        },
        { label: 'Reference', items: synced.engine },
        ...(synced.legacy.length ? [{ label: 'Original TritanDB (2017)', collapsed: true, items: synced.legacy }] : []),
      ],
    }),
    watchSources,
    agentDocs(),
  ],
});
