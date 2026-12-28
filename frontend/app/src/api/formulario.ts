/** Para mandar un archivo como un formulario: el contrato lo describe como texto, así que va vacío y se reemplaza al enviarlo. */
export const conArchivo = (archivo: File) => ({
  body: { archivo: '' },
  bodySerializer: () => {
    const formulario = new FormData();
    formulario.append('archivo', archivo);
    return formulario;
  },
});
