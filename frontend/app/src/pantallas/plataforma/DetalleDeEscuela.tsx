import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { AvisoSinCerrar } from '../../componentes/AvisoSinCerrar.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFecha } from '../../formato/fechas.ts';
import type { ResultadoCierre } from '../../sesion/cierre.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { entrarEnSoporte } from '../../sesion/soporte.ts';
import { ListaDeAdministradores, type FuenteDeAdministradores } from '../administradores/ListaDeAdministradores.tsx';
import { CamposDeContacto, contactoDe, contactoEsValido, contactoParaEnviar } from '../CamposDeContacto.tsx';
import { EstadoDeEscuela } from './Escuelas.tsx';

type Escuela = Esquemas['DetalleDeEscuela'];

/** P-28: datos de una escuela, sus administradores, baja y reactivación, y entrada en modo soporte (#51, #52, #55). */
export function DetalleDeEscuela() {
  const { id = '' } = useParams();
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/plataforma/escuelas/{id}', { params: { path: { id } } })), [id]));
  return (
    <>
      <p><Link to="/plataforma">Volver a Escuelas</Link></p>
      <ContenidoDePedido pedido={pedido} cargando="Cargando la escuela…" vacio={() => null}>
        {(escuela) => <Contenido inicial={escuela} />}
      </ContenidoDePedido>
    </>
  );
}

function Contenido({ inicial }: { inicial: Escuela }) {
  const [escuela, setEscuela] = useState(inicial);
  return (
    <>
      <section className="panel">
        <h1>{escuela.nombre}</h1>
        <p><EstadoDeEscuela estado={escuela.estado} /></p>
        <dl className="datos">
          <dt>Código</dt>
          <dd>{escuela.codigo}</dd>
          <dt>Alta</dt>
          <dd>{formatearFecha(escuela.fechaAlta)}</dd>
          {escuela.fechaBaja && (
            <>
              <dt>Baja</dt>
              <dd>{formatearFecha(escuela.fechaBaja)}</dd>
            </>
          )}
        </dl>
        <Vigencia escuela={escuela} alCambiar={setEscuela} />
      </section>
      {escuela.estado === 'activa' && <Soporte escuela={escuela} />}
      <Administradores id={escuela.id} />
      <Datos escuela={escuela} alGuardar={setEscuela} />
    </>
  );
}

/** Entrar a la escuela para consultar sus datos (RN-43). */
function Soporte({ escuela }: { escuela: Escuela }) {
  const { recargar } = useSesion();
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<ResultadoCierre | null>(null);

  async function entrar() {
    setOcupado(true);
    const entrada = await entrarEnSoporte(escuela.id);
    setResultado(entrada);
    setOcupado(false);
    // Con la sesión nueva, la zona de la plataforma lleva sola al inicio de la escuela.
    if (entrada.cerrada) await recargar();
  }

  return (
    <section className="panel" aria-labelledby="titulo-soporte">
      <h2 id="titulo-soporte">Modo soporte</h2>
      <p>Para ver los datos como los ve la escuela, sin poder modificarlos. Queda registrado quién entró, cuándo y hasta qué hora.</p>
      {resultado?.cerrada === false && <AvisoSinCerrar accion="entrar en modo soporte" resultado={resultado} />}
      <Boton ocupado={ocupado} textoOcupado="Entrando…" onClick={() => void entrar()}>Entrar en modo soporte</Boton>
    </section>
  );
}

function Administradores({ id }: { id: string }) {
  const fuente = useMemo<FuenteDeAdministradores>(() => {
    const ruta = { params: { path: { id } } };
    return {
      pedir: () => datosDe(api.GET('/api/v1/plataforma/escuelas/{id}/administradores', ruta)),
      agregar: (body) => datosDe(api.POST('/api/v1/plataforma/escuelas/{id}/administradores', { ...ruta, body })),
    };
  }, [id]);
  return (
    <section className="panel" aria-labelledby="titulo-administradores">
      <h2 id="titulo-administradores">Administradores</h2>
      <ListaDeAdministradores fuente={fuente} />
    </section>
  );
}

/** Dar de baja o reactivar (RN-42). */
function Vigencia({ escuela, alCambiar }: { escuela: Escuela; alCambiar: (escuela: Escuela) => void }) {
  const [confirmando, setConfirmando] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();
  const ruta = { params: { path: { id: escuela.id } } };
  const limite = escuela.fechaLimite && formatearFecha(escuela.fechaLimite);

  return (
    <>
      {escuela.estado === 'baja' && (
        <Aviso tipo="atencion">
          {escuela.puedeReactivarse
            ? `Se puede reactivar antes del ${limite}. Desde ese día, los datos personales se anonimizan y no hay vuelta atrás.`
            : `El plazo para reactivarla terminó el ${limite}. ${
                escuela.fechaAnonimizacion ? `Sus datos personales se borraron el ${formatearFecha(escuela.fechaAnonimizacion)}.` : 'Sus datos personales se borran en la próxima tarea diaria.'
              }`}
        </Aviso>
      )}
      <AvisoDeError error={error} />
      {listo && escuela.estado === 'activa' && <Aviso tipo="ok">La escuela está activa otra vez, con sus datos.</Aviso>}
      <div className="acciones">
        {escuela.estado === 'activa' && <Boton onClick={() => setConfirmando(true)}>Dar de baja</Boton>}
        {escuela.puedeReactivarse && (
          <Boton
            variante="principal"
            ocupado={ocupado}
            textoOcupado="Reactivando…"
            onClick={() => void enviar(async () => alCambiar(await datosDe(api.POST('/api/v1/plataforma/escuelas/{id}/reactivacion', ruta))))}
          >
            Reactivar escuela
          </Boton>
        )}
      </div>
      <DialogoDeConfirmacion
        abierto={confirmando}
        titulo={`¿Dar de baja ${escuela.nombre}?`}
        confirmar="Dar de baja"
        alCerrar={() => setConfirmando(false)}
        alConfirmar={async () => alCambiar(await datosDe(api.POST('/api/v1/plataforma/escuelas/{id}/baja', ruta)))}
      >
        <p>Sus administradores no van a poder entrar y las sesiones abiertas se cierran ahora.</p>
        <p>Los datos se conservan 6 meses. En ese plazo se puede reactivar.</p>
      </DialogoDeConfirmacion>
    </>
  );
}

function Datos({ escuela, alGuardar }: { escuela: Escuela; alGuardar: (escuela: Escuela) => void }) {
  const [contacto, setContacto] = useState(() => contactoDe(escuela));
  const [revisado, setRevisado] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (!contactoEsValido(contacto)) return irAlPrimerError(evento.currentTarget);
    void enviar(async () =>
      alGuardar(await datosDe(api.PUT('/api/v1/plataforma/escuelas/{id}', { params: { path: { id: escuela.id } }, body: contactoParaEnviar(contacto) }))),
    );
  }

  return (
    <section className="panel" aria-labelledby="titulo-datos">
      <h2 id="titulo-datos">Datos de la escuela</h2>
      <form onSubmit={guardar} noValidate>
        <CamposDeContacto valor={contacto} alCambiar={setContacto} revisado={revisado} />
        <AvisoDeError error={error} />
        {listo && <Aviso tipo="ok">Los datos quedaron guardados.</Aviso>}
        <Boton type="submit" ocupado={ocupado} textoOcupado="Guardando…">Guardar datos</Boton>
      </form>
    </section>
  );
}
