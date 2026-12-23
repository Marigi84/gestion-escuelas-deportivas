/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Solo para las pruebas de punta a punta sin conexión: `vite preview` manda /api al servidor simulado
// (API_SIMULADA, e2e/servidor-simulado.mjs) o al proxy del backend real (API_DESTINO, e2e/proxy-con-cortes.mjs).
const apiSimulada = process.env.API_SIMULADA ?? process.env.API_DESTINO;

export default defineConfig({
  plugins: [
    react(),
    // Service worker para abrir la aplicación sin conexión (#39, ADR-012). Solo guarda el "cascarón" de la app;
    // nada de /api se guarda acá: los datos van en IndexedDB.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: false, // ya existe public/manifest.webmanifest
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
      },
      devOptions: { enabled: false },
    }),
  ],
  server: { port: 5173, strictPort: true },
  preview: apiSimulada ? { proxy: { '/api': apiSimulada } } : {},
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
});
