import { useCallback } from 'react';
import { Link, useLocation } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFechaHora } from '../../formato/fechas.ts';
import { formatearDni } from '../../formato/numeros.ts';

/** Avisa quiénes ya están cargados con el mismo DNI (RN-29). Se vuelve a buscar cuando se corrige la preinscripción. */
export function Duplicados({ preinscripcion }: { preinscripcion: Esquemas['Preinscripcion'] }) {
  const { search } = useLocation();
  const pedido = usePedido(
    useCallback(() => datosDe(api.GET('/api/v1/preinscripciones/{id}/duplicados', { params: { path: { id: preinscripcion.id } } })), [preinscripcion]),
  );
  if (pedido.estado === 'cargando') return null;
  if (pedido.estado === 'error') return <AvisoDeError error={pedido.error} />;
  const { alumno, tutores, pendientes } = pedido.datos;
  return (
    <>
      {alumno && (
        <Aviso tipo="atencion" accion={<Link to={`/alumnos/${alumno.id}`}>Ver la ficha</Link>}>
          Ya hay un alumno con ese DNI: <strong>{alumno.nombre} {alumno.apellido}</strong>, {alumno.estado === 'activo' ? 'que está activo.' : 'dado de baja.'}
        </Aviso>
      )}
      {pendientes.map((otra) => (
        <Aviso key={otra.id} tipo="atencion" accion={<Link to={{ pathname: `/preinscripciones/${otra.id}`, search }}>Ver la otra</Link>}>
          Hay otra preinscripción pendiente con el mismo DNI: <strong>{otra.nombre} {otra.apellido}</strong>, del {formatearFechaHora(otra.recibidaEn)}.
        </Aviso>
      ))}
      {tutores.map(({ dni, nombre, apellido, enLaEscuela }) => (
        <Aviso key={dni} tipo="info">
          El tutor con DNI {formatearDni(dni)} ya existe: <strong>{nombre} {apellido}</strong>{enLaEscuela ? ', de otro alumno de la escuela' : ''}. Se va a vincular, sin crear otro.
        </Aviso>
      ))}
    </>
  );
}
