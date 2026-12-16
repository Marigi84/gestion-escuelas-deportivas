// Actualiza prisma/schema.prisma leyendo una base ya migrada (prisma db pull) y le aplica los
// ajustes que Prisma necesita para generar el cliente. Uso: npm run prisma:leer-base
// Necesita DATABASE_URL_DUENO (gestion_owner). Ver prisma.config.ts y README.md.
//
// Los ajustes solo cambian cómo Prisma entiende dos relaciones; la base no cambia. Prisma nunca
// crea ni modifica tablas (ADR-016), así que el esquema puede describir la base con esta diferencia.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const ARCHIVO = 'prisma/schema.prisma';

const AJUSTES = [
  {
    // Un pago tiene un solo recibo vigente, pero puede tener otros anulados (recibos, RN-22 y
    // siguientes). Prisma lee el índice único parcial ux_recibo_vigente como si pago_id fuera único
    // siempre y arma una relación uno a uno. Se lo describe como índice común y la relación queda
    // uno a muchos. La unicidad del recibo vigente la sigue garantizando la base.
    modelo: 'recibo',
    buscar: 'pago_id          BigInt    @unique(map: "ux_recibo_vigente", where: raw("((estado)::text = \'vigente\'::text)"))',
    reemplazo: 'pago_id          BigInt',
    agregar: '@@index([pago_id], map: "ux_recibo_vigente", where: raw("((estado)::text = \'vigente\'::text)"))',
  },
  {
    modelo: 'pago',
    buscar: 'recibo           recibo?',
    reemplazo: 'recibo           recibo[]',
  },
  {
    // datos_salud es uno a uno con alumno (alumno_id es la clave primaria) y la clave foránea
    // incluye la escuela. Prisma pide que (escuela_id, alumno_id) sea único, cosa que ya se cumple
    // porque alumno_id lo es. El nombre no existe en la base: Prisma solo lo usa para validar.
    modelo: 'datos_salud',
    agregar: '@@unique([escuela_id, alumno_id], map: "datos_salud_escuela_alumno")',
  },
];

execFileSync('npx', ['prisma', 'db', 'pull'], { stdio: 'inherit' });

let esquema = readFileSync(ARCHIVO, 'utf8');
for (const { modelo, buscar, reemplazo, agregar } of AJUSTES) {
  const inicio = esquema.indexOf(`model ${modelo} {`);
  if (inicio < 0) throw new Error(`No se encontró el modelo ${modelo}`);
  const fin = esquema.indexOf('\n}', inicio);
  let bloque = esquema.slice(inicio, fin);
  // Cada ajuste se aplica una sola vez, aunque la lectura anterior ya lo conserve.
  if (buscar && bloque.includes(buscar)) {
    bloque = bloque.replace(buscar, reemplazo);
  } else if (buscar && !bloque.includes(reemplazo)) {
    throw new Error(`No se encontró en el modelo ${modelo}: ${buscar}`);
  }
  if (agregar && !bloque.includes(agregar)) bloque = `${bloque}\n\n  ${agregar}`;
  esquema = esquema.slice(0, inicio) + bloque + esquema.slice(fin);
}

const encabezado =
  '// Generado con `npm run prisma:leer-base` (prisma db pull más los ajustes de scripts/leer-base.mjs).\n' +
  '// No se edita a mano: si cambia el esquema, se escribe una migración SQL nueva y se vuelve a leer la base.\n\n';
writeFileSync(ARCHIVO, encabezado + esquema.replace(/^\/\/ Generado[^\n]*\n\/\/ No se edita[^\n]*\n\n/, ''));
console.log('prisma/schema.prisma actualizado.');
