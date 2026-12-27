import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { formatearFecha } from '../../formato/fechas.ts';
import { useFicha } from './ficha.ts';

/** Pestaña Permanencias de la ficha: cada período en que estuvo activo (RN-35). */
export function Permanencias() {
  const { ficha } = useFicha();
  return (
    <section className="panel" aria-labelledby="titulo-permanencias">
      <h2 id="titulo-permanencias">Permanencias</h2>
      <Tabla
        titulo={ficha.permanencias.length === 1 ? '1 período en la escuela' : `${ficha.permanencias.length} períodos en la escuela`}
        filas={ficha.permanencias}
        claveDe={(p) => p.fechaAlta}
        columnas={[
          { titulo: 'Alta', celda: (p) => formatearFecha(p.fechaAlta) },
          { titulo: 'Baja', celda: (p) => (p.fechaBaja ? formatearFecha(p.fechaBaja) : 'Sigue activo') },
          { titulo: 'Motivo de la baja', celda: (p) => p.motivoBaja ?? '—' },
        ]}
      />
    </section>
  );
}
