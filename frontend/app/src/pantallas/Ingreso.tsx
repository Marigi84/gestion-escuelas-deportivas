import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router';
import { AvisoDeError } from '../componentes/AvisoDeError.tsx';
import { PantallaProvisoria } from '../componentes/PantallaProvisoria.tsx';
import { Aviso } from '../componentes/ui/Aviso.tsx';
import { Boton } from '../componentes/ui/Boton.tsx';
import { Campo } from '../componentes/ui/Campo.tsx';
import { inicioDe } from '../rutas/zonas.ts';
import { useSesion } from '../sesion/contexto.ts';
import { ingresar } from '../sesion/ingreso.ts';
import { contarSinEnviarEnElDispositivo } from '../sin-conexion/bandeja.ts';

export function destinoGuardado(estado: unknown): string | undefined {
  return (estado as { desde?: string } | null)?.desde;
}

/** P-30: ingreso de administradores y del superadministrador (CU-29). Si ya hay sesión, sigue de largo. */
export function Ingreso() {
  const { cargando, sesion } = useSesion();
  const { state } = useLocation();
  if (cargando) return <p className="cargando" role="status">Cargando…</p>;
  if (sesion && sesion.rol !== 'tutor') return <Navigate to={destinoGuardado(state) ?? inicioDe(sesion)} replace />;
  return <FormularioDeIngreso />;
}

function FormularioDeIngreso() {
  const { recargar } = useSesion();
  const [mail, setMail] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [revisado, setRevisado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const sinEnviar = useLiveQuery(contarSinEnviarEnElDispositivo) ?? 0;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setRevisado(true);
    setError(null);
    if (mail.trim() === '' || contrasena === '') return;
    setOcupado(true);
    try {
      await ingresar(mail.trim(), contrasena);
      await recargar();
    } catch (e) {
      setError(e);
      setContrasena('');
      setRevisado(false);
      setOcupado(false);
    }
  }

  return (
    <section className="panel ingreso">
      <p className="ingreso__marca">SportGestor</p>
      <h1>Ingreso</h1>
      {sinEnviar > 0 && (
        <Aviso tipo="atencion">
          En este dispositivo hay {sinEnviar} {sinEnviar === 1 ? 'pago' : 'pagos'} sin enviar. Se {sinEnviar === 1 ? 'envía' : 'envían'} cuando
          ingresa quien {sinEnviar === 1 ? 'lo' : 'los'} cargó.
        </Aviso>
      )}
      <AvisoDeError error={error} />
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <Campo etiqueta="Mail" error={revisado && mail.trim() === '' ? 'Escribí tu mail.' : null}>
          {(control) => (
            <input {...control} type="email" autoComplete="username" autoCapitalize="none" maxLength={120} value={mail} onChange={(e) => setMail(e.target.value)} />
          )}
        </Campo>
        <Campo etiqueta="Contraseña" error={revisado && contrasena === '' ? 'Escribí tu contraseña.' : null}>
          {(control) => (
            <input {...control} type="password" autoComplete="current-password" maxLength={200} value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
          )}
        </Campo>
        <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Ingresando…">
          Ingresar
        </Boton>
      </form>
      <p>
        <Link to="/contrasena-olvidada">Olvidé mi contraseña</Link>
      </p>
    </section>
  );
}

/** P-35: ingreso al portal de una escuela, que se identifica por su código en la dirección. */
export function IngresoPortal() {
  const { cargando, sesion } = useSesion();
  const { escuela } = useParams();
  const { state } = useLocation();
  if (cargando) return <p className="cargando" role="status">Cargando…</p>;
  if (sesion?.rol === 'tutor' && sesion.escuela?.codigo === escuela) {
    return <Navigate to={destinoGuardado(state) ?? inicioDe(sesion)} replace />;
  }
  return <PantallaProvisoria id="P-35" titulo="Ingreso al portal" issue={88}><p>Escuela: {escuela}</p></PantallaProvisoria>;
}
