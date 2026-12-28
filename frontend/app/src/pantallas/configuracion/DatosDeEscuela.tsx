import { useState, type FormEvent } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { conArchivo } from '../../api/formulario.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Escudo } from '../../componentes/Escudo.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo } from '../../componentes/ui/Campo.tsx';
import { ContenidoDePedido } from '../../componentes/ui/Estados.tsx';
import { SelectorDeArchivo } from '../../componentes/ui/SelectorDeArchivo.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { COLOR_SPORTGESTOR, crearTema, variablesDelTema } from '../../estilos/tema.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { CamposDeContacto, contactoDe, contactoEsValido, contactoParaEnviar } from '../CamposDeContacto.tsx';

type Escuela = Esquemas['Escuela'];

export const pedirEscuela = () => datosDe(api.GET('/api/v1/escuela'));

/** P-20, datos y escudo: contacto, colores y escudo de la escuela (#53). */
export function DatosDeEscuela() {
  const pedido = usePedido(pedirEscuela);
  return (
    <ContenidoDePedido pedido={pedido} cargando="Cargando la configuración…" vacio={() => null}>
      {(escuela) => (
        <>
          <CargaDelEscudo escuela={escuela} />
          <Datos escuela={escuela} />
        </>
      )}
    </ContenidoDePedido>
  );
}

const TAMANO_MAXIMO = 2 * 1024 * 1024;

function CargaDelEscudo({ escuela }: { escuela: Escuela }) {
  const { recargar } = useSesion();
  const [escudo, setEscudo] = useState(escuela.escudo);
  const [rechazo, setRechazo] = useState<string | null>(null);
  const { ocupado, listo, error, enviar } = useEnvio();

  function elegir(archivo: File) {
    // El servidor lo vuelve a controlar: acá se avisa sin esperar la subida.
    if (!['image/png', 'image/jpeg'].includes(archivo.type)) return setRechazo('El escudo tiene que ser una imagen JPG o PNG.');
    if (archivo.size > TAMANO_MAXIMO) return setRechazo('El escudo pesa más de 2 MB. Elegí una imagen más chica.');
    setRechazo(null);
    void enviar(async () => {
      const respuesta = await datosDe(api.PUT('/api/v1/escuela/logo', conArchivo(archivo)));
      setEscudo(respuesta.escudo);
      await recargar();
    });
  }

  return (
    <section className="panel" aria-labelledby="titulo-escudo">
      <h2 id="titulo-escudo">Escudo</h2>
      <div className="carga-escudo">
        <Escudo nombre={escuela.nombre} imagen={escudo} />
        <div>
          <p className="pantalla__nota" id="ayuda-escudo">Una imagen JPG o PNG de hasta 2 MB. Se ve mejor si es cuadrada.</p>
          <SelectorDeArchivo etiqueta="Archivo del escudo" acepta="image/png,image/jpeg" descripcion="ayuda-escudo" ocupado={ocupado} alElegir={elegir}>
            {escudo ? 'Cambiar escudo' : 'Subir escudo'}
          </SelectorDeArchivo>
        </div>
      </div>
      {rechazo ? <Aviso tipo="error">{rechazo}</Aviso> : <AvisoDeError error={error} />}
      {listo && !rechazo && <Aviso tipo="ok">El escudo quedó guardado.</Aviso>}
    </section>
  );
}

function Datos({ escuela }: { escuela: Escuela }) {
  const { recargar } = useSesion();
  const [contacto, setContacto] = useState(() => contactoDe(escuela));
  const [colorPrimario, setColorPrimario] = useState(escuela.colorPrimario);
  const [colorSecundario, setColorSecundario] = useState(escuela.colorSecundario);
  const [revisado, setRevisado] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (!contactoEsValido(contacto)) return irAlPrimerError(evento.currentTarget);
    void enviar(async () => {
      await datosDe(api.PUT('/api/v1/escuela', { body: { ...contactoParaEnviar(contacto), colorPrimario, colorSecundario } }));
      await recargar();
    });
  }

  return (
    <section className="panel" aria-labelledby="titulo-datos">
      <h2 id="titulo-datos">Datos y colores</h2>
      <form onSubmit={guardar} noValidate>
        <CamposDeContacto valor={contacto} alCambiar={setContacto} revisado={revisado} />
        <CampoDeColor etiqueta="Color principal" ayuda="Se usa en los botones, los enlaces y el menú." valor={colorPrimario} alCambiar={setColorPrimario} vacio="Usar el de SportGestor" />
        <p className="muestra-color" style={variablesDelTema(crearTema(colorPrimario))}>
          <span className="boton boton--principal" aria-hidden="true">Así se ve un botón</span>
        </p>
        <CampoDeColor etiqueta="Color secundario" ayuda="Opcional. Queda guardado para el sitio de la escuela." valor={colorSecundario} alCambiar={setColorSecundario} vacio="Quitar" />
        <AvisoDeError error={error} />
        {listo && <Aviso tipo="ok">Los datos quedaron guardados.</Aviso>}
        <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Guardando…">Guardar datos</Boton>
      </form>
    </section>
  );
}

interface PropsColor {
  etiqueta: string;
  ayuda: string;
  valor: string | null;
  alCambiar: (valor: string | null) => void;
  /** El botón que lo deja sin elegir. */
  vacio: string;
}

function CampoDeColor({ etiqueta, ayuda, valor, alCambiar, vacio }: PropsColor) {
  return (
    <Campo etiqueta={etiqueta} ayuda={ayuda}>
      {(c) => (
        <div className="campo-color">
          <input {...c} type="color" value={valor ?? COLOR_SPORTGESTOR} onChange={(e) => alCambiar(e.target.value.toUpperCase())} />
          <span>{valor ?? 'Sin elegir'}</span>
          {valor && <Boton onClick={() => alCambiar(null)}>{vacio}<span className="solo-lectores"> ({etiqueta.toLowerCase()})</span></Boton>}
        </div>
      )}
    </Campo>
  );
}
