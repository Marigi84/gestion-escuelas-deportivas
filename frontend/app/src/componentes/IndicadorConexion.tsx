import { IconWifi, IconWifiOff } from '@tabler/icons-react';
import { Link } from 'react-router';
import { formatearFechaHora } from '../formato/fechas.ts';
import { useSinConexion } from '../sin-conexion/useSinConexion.tsx';

/** Estado de la conexión, fecha de la última actualización de la copia y pagos pendientes (RNF-26, P-15). */
export function IndicadorConexion() {
  const { enLinea, actualizadaEn, pendientes } = useSinConexion();
  return (
    <div className="conexion" aria-label="Estado de la conexión">
      <span className={enLinea ? 'conexion__estado conexion__estado--en-linea' : 'conexion__estado conexion__estado--sin-conexion'} role="status">
        {enLinea ? <IconWifi aria-hidden="true" /> : <IconWifiOff aria-hidden="true" />}
        {enLinea ? 'En línea' : 'Sin conexión'}
      </span>
      <span className="conexion__fecha">
        {actualizadaEn ? `Datos actualizados el ${formatearFechaHora(actualizadaEn)}` : 'Sin copia de la escuela'}
      </span>
      <Link to="/cobros/pendientes" className="conexion__pendientes">
        {pendientes === 1 ? '1 pago pendiente' : `${pendientes} pagos pendientes`}
      </Link>
    </div>
  );
}
