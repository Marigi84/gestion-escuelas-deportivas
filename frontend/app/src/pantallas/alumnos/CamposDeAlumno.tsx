import type { Esquemas } from '../../api/cliente.ts';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { hoyEnArgentina } from '../../formato/fechas.ts';
import { ES_DNI, leerDni } from '../../formato/numeros.ts';
import { faltaTexto } from '../CamposDePersona.tsx';

type Datos = Esquemas['CambiosDeAlumno'];
export type Alumno = Record<keyof Datos, string>;

export const ALUMNO_VACIO: Alumno = { dni: '', nombre: '', apellido: '', fechaNacimiento: '', domicilio: '', escuelaAsiste: '', observaciones: '' };

export const alumnoDe = ({ dni, nombre, apellido, fechaNacimiento, domicilio, escuelaAsiste, observaciones }: Datos): Alumno => ({
  dni, nombre, apellido, fechaNacimiento, domicilio, escuelaAsiste: escuelaAsiste ?? '', observaciones: observaciones ?? '',
});

function errorDelNacimiento(fecha: string): string | null {
  if (!fecha) return 'Falta completar la fecha.';
  return fecha < '1900-01-01' || fecha > hoyEnArgentina() ? 'Revisá la fecha: tiene que ser anterior a hoy.' : null;
}

const erroresDe = ({ dni, nombre, apellido, fechaNacimiento, domicilio }: Alumno) => ({
  dni: ES_DNI.test(leerDni(dni)) ? null : 'El DNI tiene 7 u 8 números.',
  nombre: faltaTexto(nombre),
  apellido: faltaTexto(apellido),
  fechaNacimiento: errorDelNacimiento(fechaNacimiento),
  domicilio: faltaTexto(domicilio),
  escuelaAsiste: null,
  observaciones: null,
});

export const alumnoEsValido = (alumno: Alumno): boolean => !Object.values(erroresDe(alumno)).some(Boolean);

/** Como los espera la API: sin espacios de más, y nulo lo que no se completó. */
export const alumnoParaEnviar = ({ dni, nombre, apellido, fechaNacimiento, domicilio, escuelaAsiste, observaciones }: Alumno): Datos => ({
  dni: leerDni(dni), nombre: nombre.trim(), apellido: apellido.trim(), fechaNacimiento, domicilio: domicilio.trim(),
  escuelaAsiste: escuelaAsiste.trim() || null, observaciones: observaciones.trim() || null,
});

interface Props {
  valor: Alumno;
  alCambiar: (valor: Alumno) => void;
  revisado: boolean;
  /** Las observaciones son de la escuela: el formulario de preinscripción no las tiene. */
  sinObservaciones?: boolean;
}

/** Los datos de un alumno (RN-26): los usan el alta (P-05), su ficha (P-06) y las preinscripciones (P-03). */
export function CamposDeAlumno({ valor, alCambiar, revisado, sinObservaciones = false }: Props) {
  const errores = erroresDe(valor);
  const errorDe = (campo: keyof Alumno) => (revisado ? errores[campo] : null);
  const cambiar = (campo: keyof Alumno) => (e: { target: { value: string } }) => alCambiar({ ...valor, [campo]: e.target.value });
  return (
    <>
      <Campo etiqueta="DNI" error={errorDe('dni')}>
        {(c) => <input {...c} inputMode="numeric" autoComplete="off" maxLength={12} value={valor.dni} onChange={cambiar('dni')} />}
      </Campo>
      <Campo etiqueta="Nombre" error={errorDe('nombre')}>
        {(c) => <input {...c} autoComplete="off" maxLength={60} value={valor.nombre} onChange={cambiar('nombre')} />}
      </Campo>
      <Campo etiqueta="Apellido" error={errorDe('apellido')}>
        {(c) => <input {...c} autoComplete="off" maxLength={60} value={valor.apellido} onChange={cambiar('apellido')} />}
      </Campo>
      <Campo etiqueta="Fecha de nacimiento" ayuda="El año define su categoría." error={errorDe('fechaNacimiento')}>
        {(c) => <input {...c} type="date" min="1900-01-01" max={hoyEnArgentina()} value={valor.fechaNacimiento} onChange={cambiar('fechaNacimiento')} />}
      </Campo>
      <Campo etiqueta="Domicilio" error={errorDe('domicilio')}>
        {(c) => <input {...c} autoComplete="off" maxLength={200} value={valor.domicilio} onChange={cambiar('domicilio')} />}
      </Campo>
      <Campo etiqueta="Escuela a la que asiste (opcional)">
        {(c) => <input {...c} autoComplete="off" maxLength={120} value={valor.escuelaAsiste} onChange={cambiar('escuelaAsiste')} />}
      </Campo>
      {!sinObservaciones && (
        <Campo etiqueta="Observaciones (opcional)" ayuda="No escribas acá datos de salud: van aparte, en Salud.">
          {(c) => <textarea {...c} rows={3} maxLength={1000} value={valor.observaciones} onChange={cambiar('observaciones')} />}
        </Campo>
      )}
    </>
  );
}
