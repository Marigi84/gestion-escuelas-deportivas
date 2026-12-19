import { defineConfig, devices } from '@playwright/test';

// Pruebas de punta a punta del modo sin conexión (#39): la aplicación COMPILADA, con su service worker,
// contra un servidor simulado de la API (e2e/servidor-simulado.mjs). El navegador pide todo por un proxy
// (e2e/proxy-de-red.mjs) que corta la red de verdad igual en los tres motores. Solo en chromium, además, hay
// una variante con `context.setOffline` (e2e/sin-conexion-offline.spec.ts). MOTORES=chromium corre solo uno.
const motores = [
  { nombre: 'chromium', dispositivo: devices['Desktop Chrome'] },
  { nombre: 'firefox', dispositivo: devices['Desktop Firefox'] },
  { nombre: 'webkit', dispositivo: devices['Desktop Safari'] },
];
const soloMotor = process.env.MOTORES?.split(',');
const PUERTO_APP = 4173;
const PUERTO_API = 4174;
const PUERTO_PROXY = 4175;

export default defineConfig({
  testDir: 'e2e',
  // Un solo trabajador: el servidor simulado guarda su estado en memoria y lo comparten todas las pruebas.
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  // En la integración continua se guardan traza y captura de lo que falla (se suben como artefacto).
  use: { baseURL: `http://localhost:${PUERTO_PROXY}`, trace: process.env.CI ? 'retain-on-failure' : 'off', screenshot: process.env.CI ? 'only-on-failure' : 'off' },
  webServer: [
    { command: 'node e2e/servidor-simulado.mjs', env: { PUERTO_API_SIMULADA: String(PUERTO_API) }, url: `http://localhost:${PUERTO_API}/__control/estado`, reuseExistingServer: !process.env.CI },
    {
      command: `npm run build && npx vite preview --port ${PUERTO_APP} --strictPort`,
      env: { API_SIMULADA: `http://localhost:${PUERTO_API}` },
      url: `http://localhost:${PUERTO_APP}`,
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'node e2e/proxy-de-red.mjs',
      env: { PUERTO_PROXY_RED: String(PUERTO_PROXY), DESTINO_PROXY: `http://localhost:${PUERTO_APP}` },
      url: `http://localhost:${PUERTO_PROXY}/__control/red`,
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: motores
    .filter((m) => !soloMotor || soloMotor.includes(m.nombre))
    .map((m) => ({
      name: m.nombre,
      // setOffline con service worker solo funciona en chromium: la variante con él corre solo ahí.
      testMatch: m.nombre === 'chromium' ? ['sin-conexion.spec.ts', 'sin-conexion-offline.spec.ts'] : 'sin-conexion.spec.ts',
      use: {
        ...m.dispositivo,
        viewport: { width: 360, height: 740 },
        ...(process.env.CHROMIUM_PATH && m.nombre === 'chromium' ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}),
      },
    })),
});
