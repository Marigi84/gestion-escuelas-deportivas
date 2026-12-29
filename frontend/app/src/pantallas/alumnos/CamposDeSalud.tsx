import { useId, useState } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { conArchivo } from '../../api/formulario.ts';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { SelectorDeArchivo } from '../../componentes/ui/SelectorDeArchivo.tsx';
import { ArchivoRechazado, prepararApto } from './apto.ts';

type Datos = Esquemas['CambiosDeSalud'];
export type Salud = Record<keyof Datos, string>;

export const SALUD_VACIA: Salud = { alergias: '', condicionesMedicas: '' };
export const saludDe = ({ alergias, condicionesMedicas }: Datos): Salud => ({ alergias: alergias ?? '', condicionesMedicas: condicionesMedicas ?? '' });
export const saludParaEnviar = ({ alergias, condicionesMedicas }: Salud): Datos => ({ alergias: alergias.trim() || null, condicionesMedicas: condicionesMedicas.trim() || null });
export const tieneDatosDeSalud = (salud: Salud): boolean => Object.values(saludParaEnviar(salud)).some(Boolean);

const rutaDe = (id: string) => ({ params: { path: { id } } });
export const guardarSalud = (id: string, salud: Salud) => datosDe(api.PUT('/api/v1/alumnos/{id}/salud', { ...rutaDe(id), body: saludParaEnviar(salud) }));
export const subirApto = (id: string, archivo: File) => datosDe(api.PUT('/api/v1/alumnos/{id}/salud/apto-medico', { ...rutaDe(id), ...conArchivo(archivo) }));

/** Alergias y condiciones médicas (RN-26): las usan el alta (P-05) y la ficha (P-06). */
export function CamposDeSalud({ valor, alCambiar }: { valor: Salud; alCambiar: (valor: Salud) => void }) {
  const cambiar = (campo: keyof Salud) => (e: { target: { value: string } }) => alCambiar({ ...valor, [campo]: e.target.value });
  return (
    <>
      <Campo etiqueta="Alergias (opcional)">
        {(c) => <textarea {...c} rows={2} maxLength={1000} value={valor.alergias} onChange={cambiar('alergias')} />}
      </Campo>
      <Campo etiqueta="Condiciones médicas (opcional)">
        {(c) => <textarea {...c} rows={2} maxLength={1000} value={valor.condicionesMedicas} onChange={cambiar('condicionesMedicas')} />}
      </Campo>
    </>
  );
}

interface PropsElegirApto {
  ocupado?: boolean;
  /** Recibe el archivo listo para subir, o por qué no sirve. */
  alElegir: (archivo: File) => void;
  alRechazar: (motivo: string | null) => void;
  children: string;
}

/** Elegir el PDF o la foto del apto médico. */
export function ElegirApto({ ocupado = false, alElegir, alRechazar, children }: PropsElegirApto) {
  const ayuda = useId();
  const [preparando, setPreparando] = useState(false);

  async function preparar(archivo: File) {
    alRechazar(null);
    setPreparando(true);
    try {
      alElegir(await prepararApto(archivo));
    } catch (e) {
      alRechazar(e instanceof ArchivoRechazado ? e.message : 'No se pudo leer el archivo. Probá de nuevo.');
    }
    setPreparando(false);
  }

  return (
    <>
      <p className="pantalla__nota" id={ayuda}>Un PDF de hasta 4 MB o una foto, que se achica sola.</p>
      <SelectorDeArchivo
        etiqueta="Archivo del apto médico"
        acepta="application/pdf,image/*"
        descripcion={ayuda}
        ocupado={ocupado || preparando}
        textoOcupado={preparando ? 'Preparando…' : 'Subiendo…'}
        alElegir={(archivo) => void preparar(archivo)}
      >
        {children}
      </SelectorDeArchivo>
    </>
  );
}
