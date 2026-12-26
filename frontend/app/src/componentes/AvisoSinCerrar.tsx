import { Link } from 'react-router';
import { ELEGIR_ESCUELA } from '../rutas/zonas.ts';
import type { MotivoSinCerrar } from '../sesion/cierre.ts';
import { AvisoDeError } from './AvisoDeError.tsx';
import { Aviso } from './ui/Aviso.tsx';

type Accion = 'cerrar la sesión' | 'cambiar de escuela' | 'entrar en modo soporte' | 'salir del modo soporte';

/** Por qué no se pudo cerrar la sesión o cambiar de escuela, y cómo resolverlo (ADR-012). */
export function AvisoSinCerrar({ accion, resultado }: { accion: Accion; resultado: MotivoSinCerrar }) {
  if (resultado.motivo === 'error') return <AvisoDeError error={resultado.error} />;
  if (resultado.motivo === 'sin-conexion') {
    return <Aviso tipo="error">No se puede {accion} sin conexión. Probá de nuevo cuando vuelva internet.</Aviso>;
  }
  const cuantos = `${resultado.cantidad} ${resultado.cantidad === 1 ? 'pago' : 'pagos'}`;
  if (resultado.deOtraEscuela) {
    return (
      <Aviso tipo="error">
        No se puede {accion}: hay {cuantos} sin enviar de otra escuela. <Link to={ELEGIR_ESCUELA}>Entrá a esa escuela</Link> para enviarlos.
      </Aviso>
    );
  }
  return (
    <Aviso tipo="error">
      No se puede {accion}: hay {cuantos} sin enviar. Envialos o descartalos uno por uno en{' '}
      <Link to="/cobros/pendientes">Pagos pendientes de envío</Link>.
    </Aviso>
  );
}
