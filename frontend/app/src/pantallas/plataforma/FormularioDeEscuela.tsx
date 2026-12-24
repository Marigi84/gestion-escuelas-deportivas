import { useState, type FormEvent } from 'react';
import { api, datosDe } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { errorDelMail } from '../CamposDeContacto.tsx';
import { codigoSugerido, errorDelCodigo } from './codigo.ts';

const VACIO = { nombre: '', codigo: null as string | null, nombreAdmin: '', apellidoAdmin: '', mail: '' };

interface Props {
  alCancelar: () => void;
  alCrear: (creada: { escuela: string; mail: string; mailEnviado: boolean }) => void;
}

/** Alta de una escuela con su primer administrador (RN-41). */
export function FormularioDeEscuela({ alCancelar, alCrear }: Props) {
  const [valor, setValor] = useState(VACIO);
  const [revisado, setRevisado] = useState(false);
  const { ocupado, error, enviar } = useEnvio();
  // Hasta que alguien lo escriba, el código acompaña al nombre.
  const codigo = valor.codigo ?? codigoSugerido(valor.nombre);
  const cambiar = (campo: keyof typeof VACIO) => (e: { target: { value: string } }) => setValor({ ...valor, [campo]: e.target.value });
  const falta = (texto: string) => (texto.trim() === '' ? 'Falta completar este dato.' : null);
  const errores = {
    nombre: falta(valor.nombre),
    codigo: errorDelCodigo(codigo),
    nombreAdmin: falta(valor.nombreAdmin),
    apellidoAdmin: falta(valor.apellidoAdmin),
    mail: errorDelMail(valor.mail),
  };
  const errorDe = (campo: keyof typeof errores) => (revisado ? errores[campo] : null);

  function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (Object.values(errores).some(Boolean)) return irAlPrimerError(evento.currentTarget);
    const administrador = { nombre: valor.nombreAdmin.trim(), apellido: valor.apellidoAdmin.trim(), mail: valor.mail.trim() };
    void enviar(async () => {
      const { escuela, mailEnviado } = await datosDe(api.POST('/api/v1/plataforma/escuelas', { body: { nombre: valor.nombre.trim(), codigo, administrador } }));
      alCrear({ escuela: escuela.nombre, mail: administrador.mail, mailEnviado });
    });
  }

  return (
    <form onSubmit={crear} noValidate>
      <Campo etiqueta="Nombre de la escuela" error={errorDe('nombre')}>
        {(c) => <input {...c} autoComplete="off" maxLength={120} value={valor.nombre} onChange={cambiar('nombre')} />}
      </Campo>
      <Campo etiqueta="Código" ayuda="Va en la dirección del portal y del sitio, por ejemplo rojas-fc. Después no se puede cambiar." error={errorDe('codigo')}>
        {(c) => <input {...c} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={40} value={codigo} onChange={cambiar('codigo')} />}
      </Campo>
      <h3>Primer administrador</h3>
      <p className="pantalla__nota">Le llega un mail para elegir su contraseña. El enlace vence en 48 horas.</p>
      <Campo etiqueta="Nombre" error={errorDe('nombreAdmin')}>
        {(c) => <input {...c} autoComplete="off" maxLength={60} value={valor.nombreAdmin} onChange={cambiar('nombreAdmin')} />}
      </Campo>
      <Campo etiqueta="Apellido" error={errorDe('apellidoAdmin')}>
        {(c) => <input {...c} autoComplete="off" maxLength={60} value={valor.apellidoAdmin} onChange={cambiar('apellidoAdmin')} />}
      </Campo>
      <Campo etiqueta="Mail" error={errorDe('mail')}>
        {(c) => <input {...c} type="email" autoComplete="off" autoCapitalize="none" maxLength={120} value={valor.mail} onChange={cambiar('mail')} />}
      </Campo>
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCancelar} disabled={ocupado}>Cancelar</Boton>
        <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Creando…">Crear escuela</Boton>
      </div>
    </form>
  );
}
