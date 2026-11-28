import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  build: {
    outDir: 'media',
    emptyOutDir: true,
    lib: {
      entry: 'preview-src.ts',
      formats: ['es'],
      fileName: 'preview',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
