import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://alexandercoyne.com',
  trailingSlash: 'never',
  // Write /fitness.html rather than /fitness/index.html, so Pages serves /fitness without a redirect.
  // Styles and scripts stay in their own files, so the security policy can forbid inline ones.
  build: { format: 'file', inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
});
