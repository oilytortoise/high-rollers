import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'high-rollers',
    compatibilityDate: '2026-12-21',
    assets: {
      notFoundHandling: 'single-page-application',
    },
  },
});
