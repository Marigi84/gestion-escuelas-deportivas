import { formatearFecha } from '../../formato/fechas.ts';
import { formatearDni } from '../../formato/numeros.ts';
import { useFicha } from './ficha.ts';

/** Pestaña Datos de la ficha. Modificarlos se agrega con #59. */
export function DatosDelAlumno() {
  const { ficha } = useFicha();
  return (
    <section className="panel" aria-labelledby="titulo-datos">
      <h2 id="titulo-datos">Datos</h2>
      <dl className="datos">
        <dt>DNI</dt>
        <dd>{formatearDni(ficha.dni)}</dd>
        <dt>Fecha de nacimiento</dt>
        <dd>{formatearFecha(ficha.fechaNacimiento)}</dd>
        <dt>Domicilio</dt>
        <dd>{ficha.domicilio}</dd>
        <dt>Escuela a la que asiste</dt>
        <dd>{ficha.escuelaAsiste ?? '—'}</dd>
        <dt>Observaciones</dt>
        <dd>{ficha.observaciones ?? '—'}</dd>
      </dl>
    </section>
  );
}
