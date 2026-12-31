import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { pedirPlanilla } from './Preinscripciones.tsx';

const ES_PLANILLA = /docs\.google\.com\/spreadsheets\//;

/** P-03: conectar la planilla con las respuestas del formulario de la escuela (RN-25, #63). */
export function Planilla() {
  const { sesion } = useSesion();
  const pedido = usePedido(pedirPlanilla);
  if (sesion?.modoSoporte) return <Navigate to="/preinscripciones" replace />;
  return (
    <>
      <p><Link to="/preinscripciones">Volver a Preinscripciones</Link></p>
      <h1>Planilla del formulario</h1>
      <section className="panel">
        <ContenidoDePedido
          pedido={pedido}
          cargando="Cargando la planilla…"
          vacio={({ cuenta }) => cuenta === null && <Vacio titulo="Todavía no está disponible">Falta un paso de SportGestor para poder leer planillas de Google. Probá más adelante.</Vacio>}
        >
          {(planilla) => <Conectar planilla={planilla} />}
        </ContenidoDePedido>
      </section>
    </>
  );
}

function Conectar({ planilla }: { planilla: Esquemas['PlanillaDePreinscripciones'] }) {
  const [conectada, setConectada] = useState(planilla.enlace);
  const [enlace, setEnlace] = useState(planilla.enlace ?? '');
  const [revisado, setRevisado] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();
  const falla = ES_PLANILLA.test(enlace) ? null : 'Pegá el enlace de la planilla, que empieza con https://docs.google.com/spreadsheets/.';

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (falla) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => {
      const guardada = await datosDe(api.PUT('/api/v1/preinscripciones/planilla', { body: { enlace: enlace.trim() } }));
      setConectada(guardada.enlace);
    });
  }

  return (
    <>
      {conectada && <p>La escuela ya tiene <a href={conectada} target="_blank" rel="noreferrer">su planilla conectada</a>. Si la cambiás, las preinscripciones que ya entraron quedan.</p>}
      <ol>
        <li>En el formulario de Google, abrí <strong>Respuestas</strong> y tocá <strong>Vincular a Hojas de cálculo</strong>. Se abre la planilla con las respuestas.</li>
        <li>En esa planilla, no en el formulario, tocá <strong>Compartir</strong> y agregá esta dirección como <strong>Lector</strong>: <Copiable texto={planilla.cuenta ?? ''} /></li>
        <li>Copiá la dirección de la planilla, que está arriba en el navegador, y pegala acá abajo.</li>
      </ol>
      <form onSubmit={guardar} noValidate>
        <Campo etiqueta="Enlace de la planilla" error={revisado ? falla : null}>
          {(c) => <input {...c} type="url" autoComplete="off" maxLength={500} value={enlace} onChange={(e) => setEnlace(e.target.value)} />}
        </Campo>
        <AvisoDeError error={error} />
        {listo && <Aviso tipo="ok" accion={<Link to="/preinscripciones">Ir a importar</Link>}>Pudimos leer la planilla y tiene todas las preguntas. Quedó conectada.</Aviso>}
        <Boton variante="principal" type="submit" ocupado={ocupado} textoOcupado="Comprobando…">Conectar planilla</Boton>
      </form>
    </>
  );
}

function Copiable({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <span className="copiable">
      <code>{texto}</code>
      <Boton onClick={() => void navigator.clipboard.writeText(texto).then(() => setCopiado(true))}>Copiar dirección</Boton>
      <span role="status">{copiado && 'Copiada'}</span>
    </span>
  );
}
