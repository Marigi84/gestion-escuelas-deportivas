/** Los formatos que se aceptan, por cómo empieza el archivo: ni la extensión ni lo que dice el navegador alcanzan (ADR-013). */
export const PNG = { extension: 'png', tipo: 'image/png', firma: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) };
export const JPG = { extension: 'jpg', tipo: 'image/jpeg', firma: Buffer.from([0xff, 0xd8, 0xff]) };
export const PDF = { extension: 'pdf', tipo: 'application/pdf', firma: Buffer.from('%PDF-') };

export type Formato = typeof PNG;

export const formatoDe = (contenido: Buffer, aceptados: readonly Formato[]): Formato | undefined =>
  aceptados.find(({ firma }) => contenido.subarray(0, firma.length).equals(firma));
