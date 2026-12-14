import { defineConfig } from 'vitest/config';
export default defineConfig({
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
});
