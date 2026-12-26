import { IconPlus } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import type { Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso, Etiqueta } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Dialogo } from '../../componentes/ui/Dialogo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Tabla, type Columna } from '../../componentes/ui/Tabla.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha } from '../../formato/fechas.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { CamposDePersona, PERSONA_VACIA, personaEsValida, personaParaEnviar, type Persona } from '../CamposDePersona.tsx';

type Lista = Esquemas['Administradores']['administradores'];
type Administrador = Lista[number];
type Alta = Esquemas['AltaDeAdministrador'];

/** De dónde salen y qué se puede hacer: la escuela gestiona los suyos; la plataforma los ve y suma. */
export interface FuenteDeAdministradores {
  pedir: () => Promise<Esquemas['Administradores']>;
  agregar: (persona: Persona) => Promise<Alta>;
  reenviarInvitacion?: (id: string) => Promise<Esquemas['Administradores']>;
  darDeBaja?: (id: string) => Promise<Esquemas['Administradores']>;
}

const nombreDe = ({ nombre, apellido, mail }: Administrador) => [nombre, apellido].filter(Boolean).join(' ') || mail;

function Estado({ administrador: { estado, invitacionVencida } }: { administrador: Administrador }) {
  if (estado === 'activo') return <Etiqueta tipo="ok">Activo</Etiqueta>;
  if (estado === 'baja') return <Etiqueta tipo="info">Dado de baja</Etiqueta>;
  return invitacionVencida ? <Etiqueta tipo="atencion">Invitación vencida</Etiqueta> : <Etiqueta tipo="info">Invitación enviada</Etiqueta>;
}

/** Los administradores de una escuela, con su alta por invitación (#51, RN-38). `fuente` tiene que ser siempre la misma. */
export function ListaDeAdministradores({ fuente }: { fuente: FuenteDeAdministradores }) {
  const pedido = usePedido(fuente.pedir);
  return (
    <ContenidoDePedido pedido={pedido} cargando="Cargando los administradores…" vacio={() => null}>
      {({ administradores }) => <Contenido inicial={administradores} fuente={fuente} />}
    </ContenidoDePedido>
  );
}

function Contenido({ inicial, fuente: { agregar, reenviarInvitacion, darDeBaja } }: { inicial: Lista; fuente: FuenteDeAdministradores }) {
  const { sesion, recargar } = useSesion();
  const [lista, setLista] = useState(inicial);
  const [agregando, setAgregando] = useState(false);
  const [deBaja, setDeBaja] = useState<Administrador | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'atencion'; texto: string } | null>(null);
  const [reenviando, setReenviando] = useState<string | null>(null);
  const { ocupado, error, enviar } = useEnvio();

  const siNoLlego = reenviarInvitacion ? 'Reenviá la invitación en unos minutos.' : 'Pedile que entre a SportGestor y use “Olvidé mi contraseña”.';

  function alAgregar({ administradores, yaTeniaCuenta, mailEnviado }: Alta, mail: string) {
    setLista(administradores);
    setAgregando(false);
    setMensaje(
      !mailEnviado
        ? { tipo: 'atencion', texto: `El alta quedó hecha, pero no se pudo enviar el mail a ${mail}. ${yaTeniaCuenta ? 'Avisale que ya puede ingresar con su contraseña de siempre.' : siNoLlego}` }
        : { tipo: 'ok', texto: yaTeniaCuenta ? `${mail} ya usaba SportGestor: entra con su contraseña de siempre. Le avisamos por mail.` : `Le enviamos una invitación a ${mail}. Vence en 48 horas.` },
    );
  }

  function reenviar(administrador: Administrador) {
    if (!reenviarInvitacion) return;
    setMensaje(null);
    setReenviando(administrador.id);
    void enviar(async () => {
      setLista((await reenviarInvitacion(administrador.id)).administradores);
      setMensaje({ tipo: 'ok', texto: `Le enviamos otra invitación a ${administrador.mail}. La anterior ya no sirve.` });
    });
  }

  const columnas: Columna<Administrador>[] = [
    { titulo: 'Nombre', celda: (a) => <>{nombreDe(a)}{a.id === sesion?.usuarioId && ' (vos)'}</> },
    { titulo: 'Mail', celda: (a) => a.mail },
    { titulo: 'Estado', celda: (a) => <Estado administrador={a} /> },
    { titulo: 'Alta', celda: (a) => formatearFecha(a.fechaAlta) },
  ];
  if (!sesion?.modoSoporte && (reenviarInvitacion ?? darDeBaja)) {
    columnas.push({
      titulo: 'Acciones',
      celda: (a) =>
        a.estado === 'baja' ? '—' : (
          <span className="acciones-de-fila">
            {reenviarInvitacion && a.estado === 'invitado' && (
              <Boton ocupado={ocupado && reenviando === a.id} textoOcupado="Enviando…" onClick={() => reenviar(a)}>
                Reenviar invitación{' '}<span className="solo-lectores">a {nombreDe(a)}</span>
              </Boton>
            )}
            {darDeBaja && <Boton onClick={() => setDeBaja(a)}>Dar de baja{' '}<span className="solo-lectores">a {nombreDe(a)}</span></Boton>}
          </span>
        ),
    });
  }
  const activos = lista.filter((a) => a.estado !== 'baja').length;
  const soyYo = deBaja?.id === sesion?.usuarioId;

  return (
    <>
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      <AvisoDeError error={error} />
      {!sesion?.modoSoporte && (
        <div className="acciones">
          <Boton variante="principal" icono={<IconPlus aria-hidden="true" />} onClick={() => setAgregando(true)}>Nuevo administrador</Boton>
        </div>
      )}
      {lista.length === 0 ? (
        <Vacio titulo="No hay administradores">Sumá uno con “Nuevo administrador”.</Vacio>
      ) : (
        <Tabla titulo={activos === 1 ? '1 administrador' : `${activos} administradores`} filas={lista} claveDe={(a) => a.id} columnas={columnas} />
      )}
      <Dialogo abierto={agregando} titulo="Nuevo administrador" alCerrar={() => setAgregando(false)}>
        <Formulario agregar={agregar} alCancelar={() => setAgregando(false)} alAgregar={alAgregar} />
      </Dialogo>
      <DialogoDeConfirmacion
        abierto={deBaja !== null}
        titulo={soyYo ? '¿Darte de baja?' : `¿Dar de baja a ${deBaja ? nombreDe(deBaja) : ''}?`}
        confirmar="Dar de baja"
        alCerrar={() => setDeBaja(null)}
        alConfirmar={async () => {
          if (!deBaja || !darDeBaja) return;
          const { administradores } = await darDeBaja(deBaja.id);
          setMensaje({ tipo: 'ok', texto: `${nombreDe(deBaja)} ya no administra la escuela.` });
          setLista(administradores);
          if (soyYo) await recargar();
        }}
      >
        <p>{soyYo ? 'Dejás de administrar esta escuela y tu sesión se cierra ahora.' : 'Deja de administrar esta escuela y su sesión se cierra ahora.'}</p>
        <p>
          {soyYo
            ? 'Si administrás otras, conservás el acceso. Lo que registraste queda a tu nombre.'
            : 'Si administra otras, conserva el acceso. Lo que registró queda a su nombre.'}
        </p>
      </DialogoDeConfirmacion>
    </>
  );
}

interface PropsFormulario {
  agregar: FuenteDeAdministradores['agregar'];
  alCancelar: () => void;
  alAgregar: (alta: Alta, mail: string) => void;
}

function Formulario({ agregar, alCancelar, alAgregar }: PropsFormulario) {
  const [persona, setPersona] = useState(PERSONA_VACIA);
  const [revisado, setRevisado] = useState(false);
  const { ocupado, error, enviar } = useEnvio();

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (!personaEsValida(persona)) return irAlPrimerError(evento.currentTarget);
    const datos = personaParaEnviar(persona);
    void enviar(async () => alAgregar(await agregar(datos), datos.mail));
  }

  return (
    <form onSubmit={guardar} noValidate>
      <p className="pantalla__nota">Le llega un mail para elegir su contraseña. Si ya usa SportGestor, entra con la de siempre.</p>
      <CamposDePersona valor={persona} alCambiar={setPersona} revisado={revisado} />
      <AvisoDeError error={error} />
      <div className="acciones">
        <Boton onClick={alCancelar} disabled={ocupado}>Cancelar</Boton>
        <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Enviando…">Enviar invitación</Boton>
      </div>
    </form>
  );
}
