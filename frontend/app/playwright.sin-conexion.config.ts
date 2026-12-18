import { defineConfig, devices } from '@playwright/test';

// Pruebas de punta a punta del modo sin conexión (#39): la aplicación COMPILADA, con su service worker,
// contra un servidor simulado de la API (e2e/servidor-simulado.mjs). Se corta la red de verdad con
// `context.setOffline`. MOTORES=chromium corre solo uno.
const motores = [
  { nombre: 'chromium', dispositivo: devices['Desktop Chrome'] },
  { nombre: 'firefox', dispositivo: devices['Desktop Firefox'] },
  { nombre: 'webkit', dispositivo: devices['Desktop Safari'] },
];
const soloMotor = process.env.MOTORES?.split(',');
const PUERTO_APP = 4173;
const PUERTO_API = 4174;

export default defineConfig({
  testDir: 'e2e',
  testMatch: 'sin-conexion.spec.ts',
  // Un solo trabajador: el servidor simulado guarda su estado en memoria y lo comparten todas las pruebas.
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PUERTO_APP}`, trace: 'off' },
  webServer: [
    { command: 'node e2e/servidor-simulado.mjs', env: { PUERTO_API_SIMULADA: String(PUERTO_API) }, url: `http://localhost:${PUERTO_API}/__control/estado`, reuseExistingServer: !process.env.CI },
    {
      command: `npm run build && npx vite preview --port ${PUERTO_APP} --strictPort`,
      env: { API_SIMULADA: `http://localhost:${PUERTO_API}` },
      url: `http://localhost:${PUERTO_APP}`,
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: motores
    .filter((m) => !soloMotor || soloMotor.includes(m.nombre))
    .map((m) => ({
      name: m.nombre,
      use: {
        ...m.dispositivo,
        viewport: { width: 360, height: 740 },
        ...(process.env.CHROMIUM_PATH && m.nombre === 'chromium' ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}),
      },
    })),
});
