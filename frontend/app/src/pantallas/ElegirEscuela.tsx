import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { api, datosDe } from '../api/cliente.ts';
import { AvisoSinCerrar } from '../componentes/AvisoSinCerrar.tsx';
import { Escudo } from '../componentes/Escudo.tsx';
import { Boton } from '../componentes/ui/Boton.tsx';
import { ContenidoDePedido, Vacio } from '../componentes/ui/Estados.tsx';
import { usePedido } from '../componentes/usePedido.ts';
import { ingresoDe, inicioDe } from '../rutas/zonas.ts';
import { cerrarSesion, elegirEscuela, type MotivoSinCerrar } from '../sesion/cierre.ts';
import { useSesion } from '../sesion/contexto.ts';
import type { Sesion } from '../sesion/tipos.ts';
import { destinoGuardado } from './Ingreso.tsx';

const pedirEscuelas = () => datosDe(api.GET('/api/v1/sesion/escuelas'));

/** P-01: el administrador de varias escuelas elige con cuál trabaja, al ingresar o para cambiar (CU-29). */
export function ElegirEscuela() {
  const { cargando, sesion } = useSesion();
  if (cargando) return <p className="cargando" role="status">Cargando…</p>;
  if (!sesion) return <Navigate to={ingresoDe('admin')} replace />;
  if (sesion.rol !== 'admin' || sesion.debeCambiarContrasena) return <Navigate to={inicioDe(sesion)} replace />;
  return <Eleccion sesion={sesion} />;
}

function Eleccion({ sesion }: { sesion: Sesion }) {
  const { recargar } = useSesion();
  const navegar = useNavigate();
  const { state } = useLocation();
  const pedido = usePedido(pedirEscuelas);
  const [eligiendo, setEligiendo] = useState<string | null>(null);
  const [impedimento, setImpedimento] = useState<{ accion: 'cerrar la sesión' | 'cambiar de escuela'; resultado: MotivoSinCerrar } | null>(null);
  const actual = sesion.escuela?.codigo;

  async function elegir(codigo: string) {
    setImpedimento(null);
    setEligiendo(codigo);
    const resultado = await elegirEscuela(sesion.usuarioId, actual, codigo);
    if (!resultado.cerrada) {
      setEligiendo(null);
      // La sesión venció mientras elegía: al volver a pedirla no hay, y se va al ingreso.
      if (resultado.motivo === 'error' && resultado.error.estado === 401) return recargar();
      return setImpedimento({ accion: 'cambiar de escuela', resultado });
    }
    await recargar();
    // Al cambiar se empieza por el inicio: la pantalla anterior era de la otra escuela.
    await navegar(actual ? '/' : (destinoGuardado(state) ?? '/'), { replace: true });
  }

  async function salir() {
    const resultado = await cerrarSesion(sesion.usuarioId, actual);
    if (!resultado.cerrada) return setImpedimento({ accion: 'cerrar la sesión', resultado });
    await recargar();
  }

  return (
    <section className="panel ingreso">
      <h1>Elegir escuela</h1>
      <p className="pantalla__nota">{sesion.usuario}</p>
      {impedimento && <AvisoSinCerrar {...impedimento} />}
      <ContenidoDePedido
        pedido={pedido}
        cargando="Cargando escuelas…"
        vacio={({ escuelas }) =>
          escuelas.length === 0 && <Vacio titulo="No hay escuelas activas">Comunicate con la escuela o con soporte.</Vacio>
        }
      >
        {({ escuelas }) => (
          <ul className="escuelas">
            {escuelas.map((e) => (
              <li key={e.codigo}>
                <button type="button" className="escuelas__opcion" disabled={eligiendo !== null || e.codigo === actual} onClick={() => void elegir(e.codigo)}>
                  <Escudo nombre={e.nombre} />
                  <span>
                    {e.nombre}
                    {e.codigo === actual && <span className="escuelas__nota">Es la actual</span>}
                    {e.codigo === eligiendo && <span className="escuelas__nota" role="status">Entrando…</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </ContenidoDePedido>
      <div className="acciones">
        {actual && <Link className="boton" to="/">Volver</Link>}
        <Boton onClick={() => void salir()}>Cerrar sesión</Boton>
      </div>
    </section>
  );
}
