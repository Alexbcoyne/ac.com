import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://alexandercoyne.com',
  trailingSlash: 'never',
  // Write /fitness.html rather than /fitness/index.html, so Pages serves /fitness without a redirect.
  build: { format: 'file' },
});
