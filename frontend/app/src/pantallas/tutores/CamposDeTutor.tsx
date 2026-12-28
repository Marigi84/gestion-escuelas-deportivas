import type { Esquemas } from '../../api/cliente.ts';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { errorDelMail } from '../CamposDeContacto.tsx';
import { faltaTexto } from '../CamposDePersona.tsx';

type Datos = Esquemas['CambiosDeTutor'];
export type Tutor = Record<keyof Datos, string>;

export const TUTOR_VACIO: Tutor = { nombre: '', apellido: '', telefono: '', mail: '', telefonoEmergencia: '' };

export const tutorDe = ({ nombre, apellido, telefono, mail, telefonoEmergencia }: Datos): Tutor => ({
  nombre, apellido, telefono, mail: mail ?? '', telefonoEmergencia: telefonoEmergencia ?? '',
});

const erroresDe = ({ nombre, apellido, telefono, mail }: Tutor) => ({
  nombre: faltaTexto(nombre),
  apellido: faltaTexto(apellido),
  telefono: faltaTexto(telefono),
  mail: mail.trim() === '' ? null : errorDelMail(mail),
  telefonoEmergencia: null,
});

export const tutorEsValido = (tutor: Tutor): boolean => !Object.values(erroresDe(tutor)).some(Boolean);

/** Como los espera la API: sin espacios de más, y nulo lo que no se completó. */
export const tutorParaEnviar = ({ nombre, apellido, telefono, mail, telefonoEmergencia }: Tutor): Datos => ({
  nombre: nombre.trim(), apellido: apellido.trim(), telefono: telefono.trim(), mail: mail.trim() || null, telefonoEmergencia: telefonoEmergencia.trim() || null,
});

/** Los datos de un tutor, menos el DNI: los usan su ficha (P-07) y el alta desde la del alumno (P-06). */
export function CamposDeTutor({ valor, alCambiar, revisado }: { valor: Tutor; alCambiar: (valor: Tutor) => void; revisado: boolean }) {
  const errores = erroresDe(valor);
  const errorDe = (campo: keyof Tutor) => (revisado ? errores[campo] : null);
  const cambiar = (campo: keyof Tutor) => (e: { target: { value: string } }) => alCambiar({ ...valor, [campo]: e.target.value });
  return (
    <>
      <Campo etiqueta="Nombre" error={errorDe('nombre')}>
        {(c) => <input {...c} autoComplete="off" maxLength={60} value={valor.nombre} onChange={cambiar('nombre')} />}
      </Campo>
      <Campo etiqueta="Apellido" error={errorDe('apellido')}>
        {(c) => <input {...c} autoComplete="off" maxLength={60} value={valor.apellido} onChange={cambiar('apellido')} />}
      </Campo>
      <Campo etiqueta="Teléfono" ayuda="Con código de área. Se usa para WhatsApp." error={errorDe('telefono')}>
        {(c) => <input {...c} type="tel" autoComplete="off" maxLength={30} value={valor.telefono} onChange={cambiar('telefono')} />}
      </Campo>
      <Campo etiqueta="Mail (opcional)" error={errorDe('mail')}>
        {(c) => <input {...c} type="email" autoComplete="off" autoCapitalize="none" maxLength={120} value={valor.mail} onChange={cambiar('mail')} />}
      </Campo>
      <Campo etiqueta="Teléfono de emergencia (opcional)">
        {(c) => <input {...c} type="tel" autoComplete="off" maxLength={30} value={valor.telefonoEmergencia} onChange={cambiar('telefonoEmergencia')} />}
      </Campo>
    </>
  );
}
