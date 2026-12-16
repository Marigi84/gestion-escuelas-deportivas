import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC compila los decoradores de NestJS con sus metadatos, que esbuild no genera.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/generado/**', 'src/main.ts'],
      reporter: ['text', 'html'],
    },
    projects: [
      {
        extends: true,
        test: { name: 'unitarias', include: ['test/unitarias/**/*.test.ts'] },
      },
      {
        // Levantan PostgreSQL 16 con Testcontainers: necesitan Docker.
        extends: true,
        test: {
          name: 'integracion',
          include: ['test/integracion/**/*.test.ts'],
          testTimeout: 60_000,
          hookTimeout: 180_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
