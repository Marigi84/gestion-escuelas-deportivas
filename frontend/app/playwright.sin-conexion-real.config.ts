import { defineConfig, devices } from '@playwright/test';

// Pruebas de punta a punta del modo sin conexión (#39) contra el backend REAL, a través de un proxy que puede cortar
// una respuesta después de que el backend guardó el pago (e2e/proxy-con-cortes.mjs). La aplicación va compilada, con
// su service worker, y la red del navegador se corta de verdad con `context.setOffline`.
//
// REQUISITO: el backend y la base ya tienen que estar levantados (no los arranca esta configuración):
//   1. e2e/preparar-base-real.sh   base PostgreSQL con las migraciones V1 a V9 y los datos ficticios V100
//   2. backend: ENTORNO=local PORT=3000 DATABASE_URL=<gestion_app> npm run dev
// Variables: BACKEND_URL (http://localhost:3000), CONTENEDOR_BASE (gestion-e2e-base) y MOTORES=chromium.
const motores = [
  { nombre: 'chromium', dispositivo: devices['Desktop Chrome'] },
  { nombre: 'firefox', dispositivo: devices['Desktop Firefox'] },
  { nombre: 'webkit', dispositivo: devices['Desktop Safari'] },
];
const soloMotor = process.env.MOTORES?.split(',');
const PUERTO_APP = 4175;
const PUERTO_PROXY = 4176;

export default defineConfig({
  testDir: 'e2e',
  testMatch: 'sin-conexion-real.spec.ts',
  // Un solo trabajador: las pruebas comparten la base y el proxy.
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PUERTO_APP}`, trace: 'off' },
  webServer: [
    {
      command: 'node e2e/proxy-con-cortes.mjs',
      env: { PUERTO_PROXY: String(PUERTO_PROXY), BACKEND_URL: process.env.BACKEND_URL ?? 'http://localhost:3000' },
      url: `http://localhost:${PUERTO_PROXY}/__control/estado`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `npm run build && npx vite preview --port ${PUERTO_APP} --strictPort`,
      env: { API_DESTINO: `http://localhost:${PUERTO_PROXY}` },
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
