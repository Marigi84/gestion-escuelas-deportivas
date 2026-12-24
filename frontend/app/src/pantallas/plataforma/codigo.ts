const LARGO_MAXIMO = 40;

/** "Club Atlético Ñandú" → "club-atletico-nandu" */
export function codigoSugerido(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, LARGO_MAXIMO)
    .replace(/^-|-$/g, '');
}

export function errorDelCodigo(codigo: string): string | null {
  if (codigo.length < 3 || codigo.length > LARGO_MAXIMO) return `Escribí entre 3 y ${LARGO_MAXIMO} caracteres.`;
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(codigo) ? null : 'Usá solo minúsculas, números y guiones, por ejemplo rojas-fc.';
}
