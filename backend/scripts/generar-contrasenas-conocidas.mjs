// Arma src/contrasena/contrasenas-conocidas.lista.ts (#151) con las contraseñas de 8 caracteres o más que más se repiten
// en las filtraciones públicas. Va comprimida porque son muchas y varias son ofensivas.
// Fuente: SecLists (licencia MIT), xato-net-10-million-passwords. Se corre a mano para actualizarla:
//   node scripts/generar-contrasenas-conocidas.mjs
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const VERSION = 'f79c915b715cd42f08358999605e04fa0874dfe3';
const FUENTE = `https://raw.githubusercontent.com/danielmiessler/SecLists/${VERSION}/Passwords/Common-Credentials/xato-net-10-million-passwords-1000000.txt`;
const CANTIDAD = 20_000;

const respuesta = await fetch(FUENTE);
if (!respuesta.ok) throw new Error(`La fuente respondió ${respuesta.status}.`);
const todas = (await respuesta.text()).split('\n').map((linea) => linea.trim().toLowerCase());
const elegidas = [...new Set(todas.filter((una) => una.length >= 8))].slice(0, CANTIDAD).sort();
const comprimidas = gzipSync(elegidas.join('\n'), { level: 9 }).toString('base64');

writeFileSync(
  new URL('../src/contrasena/contrasenas-conocidas.lista.ts', import.meta.url),
  `// Generado por scripts/generar-contrasenas-conocidas.mjs. No editar a mano.
// ${elegidas.length} contraseñas de SecLists (licencia MIT), una por línea, comprimidas con gzip.
export const LISTA_COMPRIMIDA =
  '${comprimidas}';
`,
);
console.log(`${elegidas.length} contraseñas, ${Math.round(comprimidas.length / 1024)} KB.`);
