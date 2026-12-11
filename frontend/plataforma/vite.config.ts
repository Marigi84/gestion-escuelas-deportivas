import { defineConfig } from 'vite';

// Página estática de una sola pantalla: Vite solo junta el CSS, la letra y el script del menú.
export default defineConfig({
  build: { target: 'es2022', cssCodeSplit: false },
});
