import type { Esquemas } from '../../api/cliente.ts';
import { Etiqueta, type TipoAviso } from '../../componentes/ui/Aviso.tsx';

type Estado = Esquemas['Mes']['estado'];
type EstadoCuota = Esquemas['Cuota']['estado'];

const ESTADOS: Record<Estado, { texto: string; tipo: TipoAviso }> = {
  sin_abrir: { texto: 'Sin abrir', tipo: 'info' },
  abierto: { texto: 'Abierto', tipo: 'ok' },
  anulado: { texto: 'Apertura anulada', tipo: 'atencion' },
  sin_cobro: { texto: 'Sin cobro', tipo: 'info' },
};

export function EstadoDelMes({ estado }: { estado: Estado }) {
  return <Etiqueta tipo={ESTADOS[estado].tipo}>{ESTADOS[estado].texto}</Etiqueta>;
}

export const ESTADOS_DE_CUOTA: Record<EstadoCuota, { texto: string; tipo: TipoAviso }> = {
  por_vencer: { texto: 'Por vencer', tipo: 'info' },
  vencida: { texto: 'Vencida', tipo: 'atencion' },
  pagada: { texto: 'Pagada', tipo: 'ok' },
  anulada: { texto: 'Anulada', tipo: 'error' },
};

export function EstadoDeCuota({ estado }: { estado: EstadoCuota }) {
  return <Etiqueta tipo={ESTADOS_DE_CUOTA[estado].tipo}>{ESTADOS_DE_CUOTA[estado].texto}</Etiqueta>;
}
