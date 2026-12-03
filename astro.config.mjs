// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://www.wiselyinvest.com',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      filter: (page) => !/\/(admin|thank-you)/.test(page),
      // Match the canonical URLs (no trailing slash except the homepage).
      serialize: (item) => ({ ...item, url: item.url.replace(/(\.com\/.+)\/$/, '$1') }),
    }),
  ],
});
