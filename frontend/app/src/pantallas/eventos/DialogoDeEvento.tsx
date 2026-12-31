import { useState } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { importeParaEditar, leerImporteOCero } from '../../formato/importes.ts';

type Evento = Esquemas['Evento'];

interface Props {
  /** El que se modifica. Si falta, se crea uno. */
  evento?: Evento;
  abierto: boolean;
  alCerrar: () => void;
  alGuardar: (evento: Evento) => void;
  /** El evento cambió mientras tanto: hay que volver a pedirlo. */
  alRecargar?: () => void;
}

const escritoDe = (evento?: Evento) => ({
  nombre: evento?.nombre ?? '',
  fecha: evento?.fecha ?? '',
  descripcion: evento?.descripcion ?? '',
  precio: evento ? importeParaEditar(evento.precio) : '',
});

/** Crear o modificar un evento (CU-13, #77). */
export function DialogoDeEvento({ evento, abierto, alCerrar, alGuardar, alRecargar }: Props) {
  /** Nulo mientras no se escriba nada: así muestra siempre los datos del evento que llegó. */
  const [cambios, setCambios] = useState<ReturnType<typeof escritoDe> | null>(null);
  const [revisado, setRevisado] = useState(false);
  const escrito = cambios ?? escritoDe(evento);
  const precio = leerImporteOCero(escrito.precio);
  const errores = {
    nombre: escrito.nombre.trim() ? null : 'Escribí el nombre.',
    fecha: escrito.fecha ? null : 'Elegí la fecha.',
    precio: precio === null ? 'Escribí un importe, por ejemplo 15.000. Puede ser 0.' : null,
  };
  const poner = (dato: keyof typeof escrito) => (e: { target: { value: string } }) => setCambios({ ...escrito, [dato]: e.target.value });
  const anotados = evento?.anotados ?? 0;

  function cerrar() {
    setCambios(null);
    setRevisado(false);
    alCerrar();
  }

  return (
    <DialogoDeConfirmacion
      abierto={abierto}
      titulo={evento ? 'Modificar el evento' : 'Nuevo evento'}
      confirmar={evento ? 'Guardar los cambios' : 'Crear el evento'}
      variante="principal"
      revisar={() => {
        setRevisado(true);
        return Object.values(errores).every((error) => error === null);
      }}
      alCerrar={cerrar}
      alDesactualizarse={alRecargar}
      alConfirmar={async () => {
        const body = { nombre: escrito.nombre.trim(), fecha: escrito.fecha, descripcion: escrito.descripcion.trim() || null, precio: precio ?? '' };
        alGuardar(
          await datosDe(
            evento
              ? api.PUT('/api/v1/eventos/{id}', { params: { path: { id: evento.id } }, body: { ...body, precioAnterior: evento.precio } })
              : api.POST('/api/v1/eventos', { body }),
          ),
        );
      }}
    >
      <Campo etiqueta="Nombre" error={revisado ? errores.nombre : null}>
        {(c) => <input {...c} autoComplete="off" maxLength={120} value={escrito.nombre} onChange={poner('nombre')} />}
      </Campo>
      <Campo etiqueta="Fecha" error={revisado ? errores.fecha : null}>
        {(c) => <input {...c} type="date" value={escrito.fecha} onChange={poner('fecha')} />}
      </Campo>
      <Campo etiqueta="Descripción" ayuda="Opcional.">
        {(c) => <textarea {...c} rows={3} maxLength={500} value={escrito.descripcion} onChange={poner('descripcion')} />}
      </Campo>
      <Campo etiqueta="Precio ($)" ayuda="Es el mismo para todos. Si no se cobra, escribí 0." error={revisado ? errores.precio : null}>
        {(c) => <input {...c} inputMode="decimal" autoComplete="off" maxLength={16} value={escrito.precio} onChange={poner('precio')} />}
      </Campo>
      {evento && anotados > 0 && precio !== null && precio !== evento.precio && (
        <Aviso tipo="atencion">
          {anotados === 1 ? 'El alumno ya anotado conserva' : `Los ${anotados} alumnos ya anotados conservan`} su precio. El nuevo vale para quienes anotes desde ahora.
        </Aviso>
      )}
    </DialogoDeConfirmacion>
  );
}
