import { IconUpload } from '@tabler/icons-react';
import { useRef, type ReactNode } from 'react';
import { Boton } from './Boton.tsx';

interface PropsSelector {
  /** Qué archivo es, para el lector de pantalla: "Archivo del escudo". */
  etiqueta: string;
  acepta: string;
  /** El id del texto que dice qué archivos sirven. */
  descripcion: string;
  ocupado?: boolean;
  textoOcupado?: string;
  alElegir: (archivo: File) => void;
  children: ReactNode;
}

/** El botón que abre la elección de un archivo. */
export function SelectorDeArchivo({ etiqueta, acepta, descripcion, ocupado = false, textoOcupado = 'Subiendo…', alElegir, children }: PropsSelector) {
  const selector = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={selector}
        type="file"
        accept={acepta}
        hidden
        aria-label={etiqueta}
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          if (archivo) alElegir(archivo);
          e.target.value = ''; // Para poder elegir otra vez el mismo archivo.
        }}
      />
      <Boton icono={<IconUpload aria-hidden="true" />} aria-describedby={descripcion} ocupado={ocupado} textoOcupado={textoOcupado} onClick={() => selector.current?.click()}>
        {children}
      </Boton>
    </>
  );
}
