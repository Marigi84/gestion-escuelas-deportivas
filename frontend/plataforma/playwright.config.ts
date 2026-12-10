import { defineConfig, devices } from '@playwright/test';

// Pruebas de punta a punta de la página compilada (RNF-18 y RNF-21): tres navegadores
// y tres tamaños de pantalla. Antes hay que correr `npm run build`.
const motores = [
  { nombre: 'chromium', dispositivo: devices['Desktop Chrome'] },
  { nombre: 'firefox', dispositivo: devices['Desktop Firefox'] },
  { nombre: 'webkit', dispositivo: devices['Desktop Safari'] },
];
const pantallas = [
  { nombre: 'celular', viewport: { width: 360, height: 740 } },
  { nombre: 'tablet', viewport: { width: 768, height: 1024 } },
  { nombre: 'computadora', viewport: { width: 1280, height: 800 } },
];
const soloMotor = process.env.MOTORES?.split(',');

export default defineConfig({
  testDir: 'e2e',
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: !process.env.CI },
  projects: motores
    .filter((m) => !soloMotor || soloMotor.includes(m.nombre))
    .flatMap((m) =>
      pantallas.map((p) => ({
        name: `${m.nombre}-${p.nombre}`,
        use: {
          ...m.dispositivo,
          viewport: p.viewport,
          ...(process.env.CHROMIUM_PATH && m.nombre === 'chromium' ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}),
        },
      })),
    ),
});
