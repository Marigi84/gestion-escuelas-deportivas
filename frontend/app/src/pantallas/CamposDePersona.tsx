import { Campo } from '../componentes/ui/Campo.tsx';
import { errorDelMail } from './CamposDeContacto.tsx';

export interface Persona {
  nombre: string;
  apellido: string;
  mail: string;
}

export const PERSONA_VACIA: Persona = { nombre: '', apellido: '', mail: '' };

export const faltaTexto = (texto: string): string | null => (texto.trim() === '' ? 'Falta completar este dato.' : null);

const erroresDe = ({ nombre, apellido, mail }: Persona) => ({ nombre: faltaTexto(nombre), apellido: faltaTexto(apellido), mail: errorDelMail(mail) });

export const personaEsValida = (persona: Persona): boolean => !Object.values(erroresDe(persona)).some(Boolean);

export const personaParaEnviar = ({ nombre, apellido, mail }: Persona): Persona => ({ nombre: nombre.trim(), apellido: apellido.trim(), mail: mail.trim() });

interface Props {
  valor: Persona;
  alCambiar: (valor: Persona) => void;
  revisado: boolean;
  /** La persona completa sus propios datos: el navegador se los puede sugerir. */
  propios?: boolean;
}

/** Nombre, apellido y mail de un administrador nuevo. */
export function CamposDePersona({ valor, alCambiar, revisado, propios = false }: Props) {
  const errores = erroresDe(valor);
  const errorDe = (campo: keyof Persona) => (revisado ? errores[campo] : null);
  const cambiar = (campo: keyof Persona) => (e: { target: { value: string } }) => alCambiar({ ...valor, [campo]: e.target.value });
  const sugerir = (dato: string) => (propios ? dato : 'off');
  return (
    <>
      <Campo etiqueta="Nombre" error={errorDe('nombre')}>
        {(c) => <input {...c} autoComplete={sugerir('given-name')} maxLength={60} value={valor.nombre} onChange={cambiar('nombre')} />}
      </Campo>
      <Campo etiqueta="Apellido" error={errorDe('apellido')}>
        {(c) => <input {...c} autoComplete={sugerir('family-name')} maxLength={60} value={valor.apellido} onChange={cambiar('apellido')} />}
      </Campo>
      <Campo etiqueta="Mail" error={errorDe('mail')}>
        {(c) => <input {...c} type="email" autoComplete={sugerir('email')} autoCapitalize="none" maxLength={120} value={valor.mail} onChange={cambiar('mail')} />}
      </Campo>
    </>
  );
}
