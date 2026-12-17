import { defineConfig } from 'astro/config';

// Set `site` to the real domain once it is known (needed for canonical URLs and sitemap).
export default defineConfig({
  site: 'https://qorva.example',
  build: { format: 'directory' },
});
