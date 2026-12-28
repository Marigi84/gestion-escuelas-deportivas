import { useState } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';

type Importacion = Esquemas['ImportacionDePreinscripciones'];

/** Traer las respuestas nuevas del formulario. Al terminar se actualiza el listado. */
export function useImportacion(alImportar: () => void) {
  const [resultado, setResultado] = useState<Importacion | null>(null);
  const { ocupado, error, enviar } = useEnvio();
  const importar = () => {
    setResultado(null);
    void enviar(async () => {
      setResultado(await datosDe(api.POST('/api/v1/preinscripciones/importacion')));
      alImportar();
    });
  };
  return { ocupado, error, resultado, importar };
}

/** Cuántas entraron y cuáles quedaron afuera, con lo que hay que corregir en la planilla. */
export function ResultadoDeImportacion({ resultado: { importadas, conProblemas } }: { resultado: Importacion }) {
  return (
    <>
      <Aviso tipo={importadas > 0 ? 'ok' : 'info'}>
        {importadas === 0 ? 'No hay respuestas nuevas para sumar.' : importadas === 1 ? 'Entró 1 preinscripción nueva.' : `Entraron ${importadas} preinscripciones nuevas.`}
      </Aviso>
      {conProblemas.length > 0 && (
        <Aviso tipo="atencion">
          <div className="importacion" role="group" aria-label="Respuestas con problemas" tabIndex={0}>
            <strong>{conProblemas.length === 1 ? '1 respuesta no entró.' : `${conProblemas.length} respuestas no entraron.`}</strong>{' '}
            {conProblemas.length === 1 ? 'Corregila' : 'Corregilas'} en la planilla y volvé a importar.
            <ul>
              {conProblemas.map(({ fila, alumno, problemas }) => (
                <li key={fila}>Fila {fila}{alumno && `, ${alumno}`}. {problemas.join(' ')}</li>
              ))}
            </ul>
          </div>
        </Aviso>
      )}
    </>
  );
}
