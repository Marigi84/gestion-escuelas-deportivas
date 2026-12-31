import type { Esquemas } from '../../api/cliente.ts';
import { Etiqueta } from '../../componentes/ui/Aviso.tsx';

export function EstadoDePedido({ pedido }: { pedido: Pick<Esquemas['PedidoDeIndumentaria'], 'estado' | 'saldo'> }) {
  if (pedido.estado === 'anulado') return <Etiqueta tipo="error">Anulado</Etiqueta>;
  return Number(pedido.saldo) > 0 ? <Etiqueta tipo="info">Debe</Etiqueta> : <Etiqueta tipo="ok">Pagado</Etiqueta>;
}
