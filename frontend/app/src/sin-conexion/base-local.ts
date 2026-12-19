import Dexie, { type Table } from 'dexie';
import type { OperacionBandeja, RegistroCopia } from './tipos.ts';

/**
 * Base del navegador (IndexedDB) con las dos partes de ADR-012:
 * - `copia`: la copia de la escuela, una por escuela. Se borra al cerrar sesión o a los 7 días.
 * - `bandeja`: los pagos pendientes de envío. No se borra sola nunca.
 */
export class BaseLocal extends Dexie {
  copia!: Table<RegistroCopia, string>;
  bandeja!: Table<OperacionBandeja, string>;

  constructor(nombre = 'sportgestor') {
    super(nombre);
    this.version(1).stores({
      copia: 'escuela',
      bandeja: 'id, orden, usuario',
    });
  }
}

export const baseLocal = new BaseLocal();
