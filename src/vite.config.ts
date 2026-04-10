import { defineConfig } from 'vite';

export default defineConfig({
  optimizeDeps: {
    exclude: ['@sitelevelai/xlsx-js-style', 'xlsx-style', 'xlsx']
  }
});