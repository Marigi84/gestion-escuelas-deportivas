import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

/** El enlace de una ficha a su listado, con los filtros que tenía (`useFiltros`). Se guardan al abrirla: las pestañas cambian la dirección. */
export function VolverAlListado({ ruta, children }: { ruta: string; children: ReactNode }) {
  const { state } = useLocation() as { state: { filtros?: string } | null };
  const [filtros] = useState(state?.filtros);
  return <p><Link to={{ pathname: ruta, search: filtros }}>{children}</Link></p>;
}
