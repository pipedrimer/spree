import { defineConfig } from 'vite';
import path from 'node:path';

// Separate IIFE bundle for MV3 content script so Chrome loads it without module import issues
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: path.resolve(__dirname, 'src/content/index.ts'),
      name: 'SpreeContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
  },
});
