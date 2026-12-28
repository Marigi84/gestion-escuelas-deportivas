import { useCallback, useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { CamposDeSalud, ElegirApto, guardarSalud, saludDe, subirApto } from './CamposDeSalud.tsx';
import { useFicha } from './ficha.ts';

type Salud = Esquemas['SaludDelAlumno'];

/** Con qué se llega desde el alta cuando el alumno quedó creado, pero no se pudo guardar su salud. */
export const SALUD_SIN_GUARDAR = { saludSinGuardar: true };

/** Pestaña Salud de la ficha (#61). En modo soporte no existe: estos datos son solo de la escuela (RNF-10). */
export function SaludDelAlumno() {
  const { ficha } = useFicha();
  const { sesion } = useSesion();
  return sesion?.modoSoporte ? <Navigate to={`/alumnos/${ficha.id}`} replace /> : <Pestana id={ficha.id} />;
}

function Pestana({ id }: { id: string }) {
  const { state } = useLocation() as { state: Partial<typeof SALUD_SIN_GUARDAR> | null };
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/alumnos/{id}/salud', { params: { path: { id } } })), [id]));
  return (
    <>
      {state?.saludSinGuardar && (
        <Aviso tipo="atencion">El alumno quedó dado de alta, pero no se pudieron guardar todos sus datos de salud. Revisalos acá y cargá lo que falte.</Aviso>
      )}
      <ContenidoDePedido pedido={pedido} cargando="Cargando los datos de salud…" vacio={() => null}>
        {(salud) => (
          <>
            <Datos id={id} salud={salud} />
            <Apto id={id} inicial={salud.tieneAptoMedico} />
          </>
        )}
      </ContenidoDePedido>
    </>
  );
}

function Datos({ id, salud }: { id: string; salud: Salud }) {
  const [valor, setValor] = useState(() => saludDe(salud));
  const { ocupado, listo, error, enviar } = useEnvio();

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    void enviar(async () => setValor(saludDe(await guardarSalud(id, valor))));
  }

  return (
    <section className="panel" aria-labelledby="titulo-salud">
      <h2 id="titulo-salud">Salud</h2>
      <p>Solo los ven los administradores de la escuela.</p>
      <form onSubmit={guardar} noValidate>
        <CamposDeSalud valor={valor} alCambiar={setValor} />
        <AvisoDeError error={error} />
        {listo && <Aviso tipo="ok">Los datos de salud quedaron guardados.</Aviso>}
        <Boton variante="principal" type="submit" ocupado={ocupado} textoOcupado="Guardando…">Guardar datos</Boton>
      </form>
    </section>
  );
}

function Apto({ id, inicial }: { id: string; inicial: boolean }) {
  const ruta = { params: { path: { id } } };
  const [tiene, setTiene] = useState(inicial);
  const [borrando, setBorrando] = useState(false);
  const [rechazo, setRechazo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enlace, setEnlace] = useState<string | null>(null);
  const subida = useEnvio();
  const apertura = useEnvio();

  function limpiar() {
    setAviso(null);
    setEnlace(null);
  }

  function subir(archivo: File) {
    limpiar();
    void subida.enviar(async () => {
      setTiene((await subirApto(id, archivo)).tieneAptoMedico);
      setAviso('El apto médico quedó guardado.');
    });
  }

  function ver() {
    limpiar();
    // La pestaña se abre en el toque y después recibe la dirección: si se abriera al llegar la respuesta, el navegador la bloquearía.
    const pestana = window.open('', '_blank');
    if (pestana) pestana.opener = null;
    void apertura.enviar(async () => {
      try {
        const respuesta = await datosDe(api.GET('/api/v1/alumnos/{id}/salud/apto-medico', ruta));
        if (pestana) pestana.location.replace(respuesta.enlace);
        else setEnlace(respuesta.enlace);
      } catch (e) {
        pestana?.close();
        throw e;
      }
    });
  }

  return (
    <section className="panel" aria-labelledby="titulo-apto">
      <h2 id="titulo-apto">Apto médico</h2>
      <p>{tiene ? 'Hay un apto médico cargado.' : 'Todavía no tiene un apto médico cargado.'}</p>
      {tiene && (
        <div className="acciones">
          <Boton ocupado={apertura.ocupado} textoOcupado="Abriendo…" onClick={ver}>Ver apto médico</Boton>
          <Boton onClick={() => setBorrando(true)}>Borrar</Boton>
        </div>
      )}
      {enlace && <p><a href={enlace} target="_blank" rel="noopener noreferrer">Abrir el apto médico</a> (el enlace vence en 5 minutos)</p>}
      <ElegirApto ocupado={subida.ocupado} alElegir={subir} alRechazar={setRechazo}>{tiene ? 'Reemplazar' : 'Subir apto médico'}</ElegirApto>
      {rechazo ? <Aviso tipo="error">{rechazo}</Aviso> : <AvisoDeError error={subida.error ?? apertura.error} />}
      {aviso && !rechazo && <Aviso tipo="ok">{aviso}</Aviso>}
      <DialogoDeConfirmacion
        abierto={borrando}
        titulo="¿Borrar el apto médico?"
        confirmar="Borrar"
        textoOcupado="Borrando…"
        alCerrar={() => setBorrando(false)}
        alConfirmar={async () => {
          limpiar();
          setTiene((await datosDe(api.DELETE('/api/v1/alumnos/{id}/salud/apto-medico', ruta))).tieneAptoMedico);
          setAviso('El apto médico quedó borrado.');
        }}
      >
        <p>El archivo deja de estar disponible. Si hace falta, se puede cargar otro.</p>
      </DialogoDeConfirmacion>
    </section>
  );
}
