// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://www.wiselyinvest.com',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      // NFO pages hold demo content (noindex). Drop `nfo` here when NFO_DEMO in src/lib/nfo.ts goes.
      filter: (page) => !/\/(admin|thank-you|nfo)/.test(page),
      // Match the canonical URLs (no trailing slash except the homepage).
      serialize: (item) => ({ ...item, url: item.url.replace(/(\.com\/.+)\/$/, '$1') }),
    }),
  ],
});
