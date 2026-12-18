import { defineConfig, devices } from '@playwright/test';

// Pruebas de punta a punta del esqueleto sobre el servidor de desarrollo (criterios de #31),
// en los tres motores de RNF-21 con pantalla de celular. MOTORES=chromium corre solo uno.
const motores = [
  { nombre: 'chromium', dispositivo: devices['Desktop Chrome'] },
  { nombre: 'firefox', dispositivo: devices['Desktop Firefox'] },
  { nombre: 'webkit', dispositivo: devices['Desktop Safari'] },
];
const soloMotor = process.env.MOTORES?.split(',');

export default defineConfig({
  testDir: 'e2e',
  // Las pruebas sin conexión tienen sus propias configuraciones (playwright.sin-conexion*.config.ts).
  testIgnore: ['sin-conexion.spec.ts', 'sin-conexion-real.spec.ts'],
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:5173', trace: 'off' },
  webServer: { command: 'npx vite --port 5173 --strictPort', port: 5173, reuseExistingServer: !process.env.CI },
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
