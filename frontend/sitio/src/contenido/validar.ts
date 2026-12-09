// Valida el archivo de contenido al compilar, con mensajes en castellano,
// para que un error de la escuela no llegue publicado.
import { esColorValido } from './reglas.ts';
import type { ContenidoArchivo } from './tipos.ts';

export function validarContenido(datos: unknown): string[] {
  const errores: string[] = [];
  const c = datos as Partial<ContenidoArchivo>;
  const falta = (ruta: string) => errores.push(`Falta "${ruta}".`);

  if (!c || typeof c !== 'object') return ['El archivo de contenido está vacío o no es YAML válido.'];
  if (!c.escuela?.nombre) falta('escuela.nombre');
  if (!c.escuela?.codigo) falta('escuela.codigo');
  else if (!/^[a-z0-9-]+$/.test(c.escuela.codigo)) errores.push('"escuela.codigo" solo puede tener minúsculas, números y guiones.');
  if (!c.tema?.escudo) falta('tema.escudo');
  if (!c.tema?.fotoPortada) falta('tema.fotoPortada');
  if (!c.tema?.colorPrincipal) falta('tema.colorPrincipal');
  else if (!esColorValido(c.tema.colorPrincipal)) errores.push(`"tema.colorPrincipal" tiene que ser un color como "#3D982C" (vino "${c.tema.colorPrincipal}").`);
  if (!c.portada?.titulo?.linea1) falta('portada.titulo.linea1');
  if (!c.contacto) falta('contacto');
  else if (c.contacto.whatsapp && !/^\d{10,15}$/.test(String(c.contacto.whatsapp).replace(/\D/g, '')))
    errores.push('"contacto.whatsapp" tiene que ser el número completo con código de país, por ejemplo "5493511234567".');

  c.categorias?.lista?.forEach((cat, i) => {
    if (!cat?.nombre) falta(`categorias.lista[${i + 1}].nombre`);
  });
  c.actividades?.lista?.forEach((a, i) => {
    if (!a?.titulo) falta(`actividades.lista[${i + 1}].titulo`);
  });
  c.novedades?.forEach((n, i) => {
    if (!n?.titulo) falta(`novedades[${i + 1}].titulo`);
    if (!n?.fecha) falta(`novedades[${i + 1}].fecha`);
  });
  return errores;
}
