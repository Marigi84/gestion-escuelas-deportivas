import { useCallback, useState } from 'react';
import { api, datosDe } from '../../api/cliente.ts';
import { Etiqueta } from '../../componentes/ui/Aviso.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Paginador } from '../../componentes/ui/Paginador.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearFechaHora } from '../../formato/fechas.ts';

/** P-29: quién entró en modo soporte, a qué escuela y cuándo (CU-23, RN-43, #52). */
export function AccesosDeSoporte() {
  const [pagina, setPagina] = useState(0);
  const pedido = usePedido(useCallback(() => datosDe(api.GET('/api/v1/plataforma/accesos-soporte', { params: { query: { pagina } } })), [pagina]));
  return (
    <section className="panel">
      <h1>Accesos en modo soporte</h1>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Cargando los accesos…"
        vacio={({ total }) => total === 0 && <Vacio titulo="Todavía no hay accesos">Para entrar a una escuela, abrila desde Escuelas.</Vacio>}
      >
        {(listado) => (
          <>
            <Tabla
              titulo={listado.total === 1 ? '1 acceso' : `${listado.total} accesos`}
              filas={listado.datos}
              claveDe={(a) => a.id}
              columnas={[
                { titulo: 'Escuela', celda: (a) => a.escuela },
                { titulo: 'Usuario', celda: (a) => a.usuario },
                { titulo: 'Entrada', celda: (a) => formatearFechaHora(a.inicio) },
                { titulo: 'Salida', celda: (a) => (a.fin ? formatearFechaHora(a.fin) : <Etiqueta tipo="atencion">En curso</Etiqueta>) },
              ]}
            />
            <Paginador listado={listado} alCambiar={setPagina} />
          </>
        )}
      </ContenidoDePedido>
    </section>
  );
}
