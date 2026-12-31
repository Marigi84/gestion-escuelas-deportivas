import { gunzipSync } from 'node:zlib';
import { LISTA_COMPRIMIDA } from './contrasenas-conocidas.lista.js';

/** Palabras previsibles acá, que la lista general no trae con todas sus variantes: "boca1234", "Argentina2027!". */
const PREVISIBLES = new Set([
  'admin', 'administrador', 'administracion', 'argentina', 'boca', 'bocajuniors', 'cambiar', 'clave', 'colegio', 'contrasena', 'deportes',
  'entrenador', 'escuela', 'futbol', 'futbolclub', 'hola', 'messi', 'river', 'riverplate', 'secreto', 'sportgestor', 'usuario',
]);

let conocidas: Set<string> | undefined;

/** Se descomprime la primera vez que hace falta, para no demorar el arranque de la API. */
function lista(): Set<string> {
  conocidas ??= new Set(gunzipSync(Buffer.from(LISTA_COMPRIMIDA, 'base64')).toString().split('\n'));
  return conocidas;
}

/** Si está entre las más usadas y filtradas (RN-47). Se compara acá: la contraseña no sale del servidor. */
export function esMuyConocida(contrasena: string): boolean {
  const simple = contrasena.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (lista().has(contrasena.toLowerCase()) || lista().has(simple)) return true;
  if (new Set(simple).size === 1) return true;
  return PREVISIBLES.has(simple.replace(/[^a-z]+$/, ''));
}
