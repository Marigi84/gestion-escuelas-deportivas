const LARGO_MAXIMO = 40;
/** Lugar para el número que se agrega si la dirección ya está usada. */
const LARGO_DEL_NOMBRE = LARGO_MAXIMO - 5;

/** "Club Atlético Ñandú" → "club-atletico-nandu". Va en la dirección del portal, así que solo lleva letras, números y guiones. */
export function codigoDesdeElNombre(nombre: string): string {
  const codigo = nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, LARGO_DEL_NOMBRE)
    .replace(/-$/, '');
  return codigo.length >= 3 ? codigo : ['escuela', codigo].filter(Boolean).join('-');
}

/** El primero que no esté usado: `club`, `club-2`, `club-3`... */
export function codigoLibre(codigo: string, usados: ReadonlySet<string>): string {
  let libre = codigo;
  for (let n = 2; usados.has(libre); n++) libre = `${codigo}-${n}`;
  return libre;
}
