import type { Esquemas } from '../../api/cliente.ts';
import { Etiqueta, type TipoAviso } from '../../componentes/ui/Aviso.tsx';

type Estado = Esquemas['Mes']['estado'];

const ESTADOS: Record<Estado, { texto: string; tipo: TipoAviso }> = {
  sin_abrir: { texto: 'Sin abrir', tipo: 'info' },
  abierto: { texto: 'Abierto', tipo: 'ok' },
  anulado: { texto: 'Apertura anulada', tipo: 'atencion' },
  sin_cobro: { texto: 'Sin cobro', tipo: 'info' },
};

export function EstadoDelMes({ estado }: { estado: Estado }) {
  return <Etiqueta tipo={ESTADOS[estado].tipo}>{ESTADOS[estado].texto}</Etiqueta>;
}
