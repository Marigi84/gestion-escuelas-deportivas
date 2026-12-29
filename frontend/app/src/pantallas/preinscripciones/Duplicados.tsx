import { Link, useLocation } from 'react-router';
import type { Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { formatearFechaHora } from '../../formato/fechas.ts';
import { formatearPesos } from '../../formato/importes.ts';
import { formatearDni } from '../../formato/numeros.ts';

/** Avisa quiénes ya están cargados con el mismo DNI y qué pasa con ellos al aprobar (RN-29, RN-34). */
export function Duplicados({ duplicados: { alumno, tutores, pendientes } }: { duplicados: Esquemas['Duplicados'] }) {
  const { search } = useLocation();
  return (
    <>
      {alumno && (
        <Aviso tipo="atencion" accion={<Link to={`/alumnos/${alumno.id}`}>Ver la ficha</Link>}>
          Ya hay un alumno con ese DNI: <strong>{alumno.nombre} {alumno.apellido}</strong>, {alumno.estado === 'activo'
            ? 'que está activo. Corregí el DNI si está mal, o rechazala.'
            : 'dado de baja. Al aprobar, vuelve con su historial y con los datos de esta preinscripción.'}
          {alumno.estado === 'baja' && Number(alumno.deuda) > 0 && ` Tiene una deuda anterior de ${formatearPesos(alumno.deuda)}: vos decidís si tiene que saldarla.`}
        </Aviso>
      )}
      {pendientes.map((otra) => (
        <Aviso key={otra.id} tipo="atencion" accion={<Link to={{ pathname: `/preinscripciones/${otra.id}`, search }}>Ver la otra</Link>}>
          Hay otra preinscripción pendiente con el mismo DNI: <strong>{otra.nombre} {otra.apellido}</strong>, del {formatearFechaHora(otra.recibidaEn)}.
        </Aviso>
      ))}
      {tutores.map(({ dni, nombre, apellido, enLaEscuela }) => (
        <Aviso key={dni} tipo="info">
          El tutor con DNI {formatearDni(dni)} ya existe: <strong>{nombre} {apellido}</strong>{enLaEscuela ? ', que ya es tutor en la escuela' : ''}. Se va a vincular, con los datos de contacto que ya tenía.
        </Aviso>
      ))}
    </>
  );
}
