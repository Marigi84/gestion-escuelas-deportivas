import { useState, type FormEvent } from 'react';
import { api, datosDe } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { CamposDePersona, faltaTexto, PERSONA_VACIA, personaEsValida, personaParaEnviar } from '../CamposDePersona.tsx';
import { codigoSugerido, errorDelCodigo } from './codigo.ts';

interface Props {
  alCancelar: () => void;
  alCrear: (creada: { escuela: string; mail: string; mailEnviado: boolean }) => void;
}

/** Alta de una escuela con su primer administrador (RN-41). */
export function FormularioDeEscuela({ alCancelar, alCrear }: Props) {
  const [nombre, setNombre] = useState('');
  const [codigoElegido, setCodigoElegido] = useState<string | null>(null);
  const [persona, setPersona] = useState(PERSONA_VACIA);
  const [revisado, setRevisado] = useState(false);
  const { ocupado, error, enviar } = useEnvio();
  // Hasta que alguien lo escriba, el código acompaña al nombre.
  const codigo = codigoElegido ?? codigoSugerido(nombre);
  const errores = { nombre: faltaTexto(nombre), codigo: errorDelCodigo(codigo) };

  function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (errores.nombre || errores.codigo || !personaEsValida(persona)) return irAlPrimerError(evento.currentTarget);
    const administrador = personaParaEnviar(persona);
    void enviar(async () => {
      const { escuela, mailEnviado } = await datosDe(api.POST('/api/v1/plataforma/escuelas', { body: { nombre: nombre.trim(), codigo, administrador } }));
      alCrear({ escuela: escuela.nombre, mail: administrador.mail, mailEnviado });
    });
  }

  return (
    <form onSubmit={crear} noValidate>
      <Campo etiqueta="Nombre de la escuela" error={revisado ? errores.nombre : null}>
        {(c) => <input {...c} autoComplete="off" maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />}
      </Campo>
      <Campo etiqueta="Código" ayuda="Va en la dirección del portal y del sitio, por ejemplo rojas-fc. Después no se puede cambiar." error={revisado ? errores.codigo : null}>
        {(c) => <input {...c} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={40} value={codigo} onChange={(e) => setCodigoElegido(e.target.value)} />}
      </Campo>
      <h3>Primer administrador</h3>
      <p className="pantalla__nota">Le llega un mail para elegir su contraseña. El enlace vence en 48 horas.</p>
      <CamposDePersona valor={persona} alCambiar={setPersona} revisado={revisado} />
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCancelar} disabled={ocupado}>Cancelar</Boton>
        <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Creando…">Crear escuela</Boton>
      </div>
    </form>
  );
}
