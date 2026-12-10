// Genera los íconos PNG de la PWA a partir de scripts/icono.svg.
// Se corre a mano (npm run iconos) cuando cambia el ícono; los PNG quedan en public/iconos.
import { mkdir, copyFile, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const origen = new URL('./icono.svg', import.meta.url);
const destino = new URL('../public/iconos/', import.meta.url);
await mkdir(destino, { recursive: true });
const svg = await readFile(origen);

for (const lado of [192, 512]) {
  await sharp(svg).resize(lado, lado).png().toFile(new URL(`icono-${lado}.png`, destino).pathname);
}
await sharp(svg).resize(180, 180).png().toFile(new URL('apple-touch-icon.png', destino).pathname);
// Maskable: el sistema puede recortar los bordes, así que el dibujo va al 80 % sobre fondo lleno.
const interior = await sharp(svg).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#1f2933' } })
  .composite([{ input: interior, gravity: 'center' }])
  .png()
  .toFile(new URL('icono-maskable-512.png', destino).pathname);
await copyFile(origen, new URL('icono.svg', destino));
console.log('Íconos generados en public/iconos');
