import { Campo } from '../componentes/ui/Campo.tsx';

export interface Contacto {
  nombre: string;
  telefono: string;
  mail: string;
  direccion: string;
}

export const ES_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const errorDelMail = (mail: string): string | null => (ES_MAIL.test(mail.trim()) ? null : 'Escribí un mail válido, por ejemplo ana@club.com.');

export const contactoDe = (e: { [C in keyof Contacto]: string | null }): Contacto => ({
  nombre: e.nombre ?? '',
  telefono: e.telefono ?? '',
  mail: e.mail ?? '',
  direccion: e.direccion ?? '',
});

/** Como los espera la API: sin espacios de más, y nulo lo que no se completó. */
export const contactoParaEnviar = ({ nombre, telefono, mail, direccion }: Contacto) => ({
  nombre: nombre.trim(),
  telefono: telefono.trim() || null,
  mail: mail.trim() || null,
  direccion: direccion.trim() || null,
});

export const contactoEsValido = ({ nombre, mail }: Contacto): boolean => nombre.trim() !== '' && (mail.trim() === '' || !errorDelMail(mail));

/** Nombre y contacto de una escuela: los usan su administrador (P-20) y la plataforma (P-28). */
export function CamposDeContacto({ valor, alCambiar, revisado }: { valor: Contacto; alCambiar: (valor: Contacto) => void; revisado: boolean }) {
  const cambiar = (campo: keyof Contacto) => (e: { target: { value: string } }) => alCambiar({ ...valor, [campo]: e.target.value });
  return (
    <>
      <Campo etiqueta="Nombre de la escuela" error={revisado && valor.nombre.trim() === '' ? 'Escribí el nombre.' : null}>
        {(c) => <input {...c} autoComplete="off" maxLength={120} value={valor.nombre} onChange={cambiar('nombre')} />}
      </Campo>
      <Campo etiqueta="Teléfono">{(c) => <input {...c} type="tel" autoComplete="off" maxLength={30} value={valor.telefono} onChange={cambiar('telefono')} />}</Campo>
      <Campo etiqueta="Mail de contacto" error={revisado && valor.mail.trim() !== '' ? errorDelMail(valor.mail) : null}>
        {(c) => <input {...c} type="email" autoComplete="off" maxLength={120} value={valor.mail} onChange={cambiar('mail')} />}
      </Campo>
      <Campo etiqueta="Dirección">{(c) => <input {...c} autoComplete="off" maxLength={200} value={valor.direccion} onChange={cambiar('direccion')} />}</Campo>
    </>
  );
}
