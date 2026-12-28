/** El archivo elegido no sirve como apto médico. El mensaje se muestra tal cual. */
export class ArchivoRechazado extends Error {}

const TAMANO_MAXIMO = 4 * 1024 * 1024;
/** Una foto más pesada que esto se achica: tarda menos en subir y se sigue leyendo bien. */
const PESO_SIN_ACHICAR = 1024 * 1024;
const LADO_MAXIMO = 2000;
const CALIDAD = 0.85;
const FORMATO = 'El apto médico tiene que ser un PDF o una foto (JPG o PNG).';

/** Deja el archivo listo para subir: un PDF va como está y una foto se achica si hace falta (#61). El servidor lo vuelve a controlar. */
export async function prepararApto(archivo: File): Promise<File> {
  const esPdf = archivo.type === 'application/pdf';
  if (!esPdf && !archivo.type.startsWith('image/')) throw new ArchivoRechazado(FORMATO);
  const sirveComoEsta = esPdf || (['image/jpeg', 'image/png'].includes(archivo.type) && archivo.size <= PESO_SIN_ACHICAR);
  const listo = sirveComoEsta ? archivo : await achicar(archivo);
  if (listo.size > TAMANO_MAXIMO) throw new ArchivoRechazado('El apto médico pesa más de 4 MB. Elegí un archivo más chico, o sacale una foto.');
  return listo;
}

/** También convierte a JPG otros formatos de foto, si el navegador los puede abrir (por ejemplo, los de un iPhone). */
async function achicar(archivo: File): Promise<File> {
  let foto: ImageBitmap;
  try {
    foto = await createImageBitmap(archivo); // Ya derecha: respeta la orientación con la que se sacó.
  } catch {
    throw new ArchivoRechazado(`No se pudo abrir la foto. ${FORMATO}`);
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(foto.width, foto.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(foto.width * escala);
  lienzo.height = Math.round(foto.height * escala);
  const dibujo = lienzo.getContext('2d');
  if (dibujo) {
    dibujo.fillStyle = '#fff'; // Un PNG transparente quedaría negro.
    dibujo.fillRect(0, 0, lienzo.width, lienzo.height);
    dibujo.drawImage(foto, 0, 0, lienzo.width, lienzo.height);
  }
  foto.close();
  const blob = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, 'image/jpeg', CALIDAD));
  if (!blob) throw new ArchivoRechazado('No se pudo achicar la foto. Probá con otra.');
  return new File([blob], 'apto-medico.jpg', { type: 'image/jpeg' });
}
