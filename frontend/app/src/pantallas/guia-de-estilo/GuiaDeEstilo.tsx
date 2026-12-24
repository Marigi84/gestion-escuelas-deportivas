import { IconCash } from '@tabler/icons-react';
import { useCallback, useRef, useState } from 'react';
import { ErrorDeApi } from '../../api/errores.ts';
import { Marco } from '../../componentes/Marco.tsx';
import { Aviso, Etiqueta } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo, Opciones } from '../../componentes/ui/Campo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { Cargando, ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { usePedido } from '../../componentes/usePedido.ts';
import { BLANCO, FONDO, MENU_ACTIVO, contraste, crearTema } from '../../estilos/tema.ts';
import { formatearPesos } from '../../formato/importes.ts';
import './GuiaDeEstilo.css';

type Escuela = 'rojas' | 'demo' | 'otro';

const ESCUELAS: { valor: Escuela; texto: string }[] = [
  { valor: 'rojas', texto: 'Rojas FC' },
  { valor: 'demo', texto: 'Club Demo Vóley' },
  { valor: 'otro', texto: 'Otro color' },
];
const COLORES = { rojas: '#3D982C', demo: '#1F3FA8' };

const SECCIONES = [
  ['colores', 'Colores'],
  ['letra', 'Letra'],
  ['botones', 'Botones'],
  ['campos', 'Campos'],
  ['tablas', 'Tablas'],
  ['avisos', 'Avisos'],
  ['dialogos', 'Diálogos'],
  ['estados', 'Carga, vacío y error'],
];

const DEUDORES = [
  { alumno: 'Bruno Ejemplo', categoria: '2014', debe: 'Cuota de febrero y torneo', estado: 'Vencida', deuda: '35500.00' },
  { alumno: 'Mateo Muestra', categoria: '2015', debe: 'Conjunto deportivo', estado: 'Por vencer', deuda: '45000.00' },
  { alumno: 'Lucía Prueba', categoria: '2016', debe: 'Nada', estado: 'Al día', deuda: '0.00' },
];
const TIPO_DE_ESTADO: Record<string, 'error' | 'atencion' | 'ok'> = { Vencida: 'error', 'Por vencer': 'atencion', 'Al día': 'ok' };

/** Guía de estilo navegable (#43): los componentes de la aplicación en sus estados, con el color de cada escuela. */
export function GuiaDeEstilo() {
  const [escuela, setEscuela] = useState<Escuela>('rojas');
  const [otroColor, setOtroColor] = useState('#FFE600');
  const color = escuela === 'otro' ? otroColor : COLORES[escuela];

  return (
    <Marco
      color={color}
      titulo={ESCUELAS.find((e) => e.valor === escuela)!.texto}
      subtitulo="Guía de estilo"
      menu={
        <nav className="menu" aria-label="Secciones de la guía">
          <ul>
            {SECCIONES.map(([id, texto]) => (
              <li key={id}><a className="menu__opcion" href={`#${id}`}>{texto}</a></li>
            ))}
          </ul>
        </nav>
      }
      barra={
        <div className="guia__escuelas">
          <Opciones etiqueta="Ver con los colores de" nombre="escuela" opciones={ESCUELAS} valor={escuela} alElegir={setEscuela} />
          {escuela === 'otro' && (
            <label>
              Color <input type="color" value={otroColor.toLowerCase()} onChange={(e) => setOtroColor(e.target.value)} />
            </label>
          )}
        </div>
      }
    >
      <div className="guia">
        <h1>Guía de estilo</h1>
        <p>Los componentes de la aplicación, con datos ficticios. Cada escuela pone su color; lo demás es igual para todas.</p>
        <Colores color={color} />
        <Letra />
        <Botones />
        <Campos />
        <section id="tablas">
          <h2>Tablas</h2>
          <div className="panel">
            <Tabla
              titulo="Deuda por alumno"
              filas={DEUDORES}
              claveDe={(d) => d.alumno}
              columnas={[
                { titulo: 'Alumno', celda: (d) => <strong>{d.alumno}</strong> },
                { titulo: 'Categoría', celda: (d) => d.categoria },
                { titulo: 'Qué debe', celda: (d) => d.debe },
                { titulo: 'Estado', celda: (d) => <Etiqueta tipo={TIPO_DE_ESTADO[d.estado]}>{d.estado}</Etiqueta> },
                { titulo: 'Deuda', numero: true, celda: (d) => <strong>{formatearPesos(d.deuda)}</strong> },
              ]}
            />
          </div>
        </section>
        <Avisos />
        <Dialogos />
        <section id="estados">
          <h2>Carga, vacío y error</h2>
          <div className="guia__estados">
            <div className="panel">
              <h3>Carga</h3>
              <Cargando texto="Cargando alumnos…" />
            </div>
            <div className="panel">
              <h3>Vacío</h3>
              <Vacio titulo="Todavía no hay alumnos" acciones={<Boton variante="principal">Agregar alumno</Boton>}>
                Agregá el primero o importá las preinscripciones.
              </Vacio>
            </div>
            <div className="panel">
              <h3>Error</h3>
              <EjemploDeError />
            </div>
          </div>
        </section>
      </div>
    </Marco>
  );
}

function Colores({ color }: { color: string }) {
  const tema = crearTema(color);
  const muestras: [string, string, string, string][] = [
    ['Color de la escuela', tema.principal, tema.sobrePrincipal, 'Botón principal'],
    ['Enlaces y bordes', tema.acento, FONDO, 'Sobre fondo claro'],
    ['Detalle del menú', tema.acentoEnMenu, MENU_ACTIVO, 'Sobre el menú oscuro'],
  ];
  const base: [string, string][] = [
    ['Texto y menú', '#14181F'],
    ['Texto secundario', '#4A5260'],
    ['Error', '#B42318'],
    ['Atención', '#B54708'],
    ['Éxito', '#067647'],
    ['Sin conexión', '#475467'],
  ];
  return (
    <section id="colores">
      <h2>Colores</h2>
      <div className="panel">
        <h3>De la escuela</h3>
        <ul className="guia__colores">
          {muestras.map(([nombre, fondo, sobre, uso]) => (
            <li key={nombre}>
              <span className="guia__muestra" style={{ background: fondo }} aria-hidden="true" />
              <strong>{nombre}</strong>
              <span className="guia__dato">{fondo}</span>
              <span className="guia__dato">{uso}: {contraste(fondo, sobre).toFixed(1).replace('.', ',')} a 1</span>
            </li>
          ))}
        </ul>
        <h3>De la base, iguales en todas las escuelas</h3>
        <ul className="guia__colores">
          {base.map(([nombre, fondo]) => (
            <li key={nombre}>
              <span className="guia__muestra" style={{ background: fondo }} aria-hidden="true" />
              <strong>{nombre}</strong>
              <span className="guia__dato">{fondo}</span>
              <span className="guia__dato">Con blanco: {contraste(fondo, BLANCO).toFixed(1).replace('.', ',')} a 1</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Letra() {
  return (
    <section id="letra">
      <h2>Letra</h2>
      <div className="panel">
        <p className="importe">$ 421.500,00</p>
        <p>Nunito en los títulos y los importes destacados. Nunito Sans en el resto, de 16 píxeles.</p>
        <p className="pantalla__nota">El texto secundario va en gris, solo para lo que acompaña.</p>
        <p><a href="#letra">Los enlaces van subrayados</a> y con el color de la escuela.</p>
      </div>
    </section>
  );
}

function Botones() {
  return (
    <section id="botones">
      <h2>Botones</h2>
      <div className="panel">
        <p>Un solo botón principal por pantalla. El rojo queda para lo que no se puede deshacer.</p>
        <div className="acciones">
          <Boton variante="principal" icono={<IconCash aria-hidden="true" />}>Registrar pago</Boton>
          <Boton>Cancelar</Boton>
          <Boton variante="peligro">Anular pago</Boton>
          <Boton variante="principal" disabled>Enviar ahora</Boton>
          <Boton variante="principal" ocupado textoOcupado="Guardando…">Guardar</Boton>
        </div>
      </div>
    </section>
  );
}

function Campos() {
  const [forma, setForma] = useState<'efectivo' | 'transferencia'>('efectivo');
  return (
    <section id="campos">
      <h2>Campos</h2>
      <div className="panel guia__estados">
        <div>
          <Campo etiqueta="Buscar alumno">{(c) => <input {...c} type="search" placeholder="Nombre o DNI" autoComplete="off" />}</Campo>
          <Campo etiqueta="Categoría">
            {(c) => (
              <select {...c} defaultValue="2014">
                <option>2014</option>
                <option>2015</option>
              </select>
            )}
          </Campo>
          <Opciones
            etiqueta="Forma de pago"
            nombre="forma"
            opciones={[{ valor: 'efectivo', texto: 'Efectivo' }, { valor: 'transferencia', texto: 'Transferencia' }]}
            valor={forma}
            alElegir={setForma}
          />
        </div>
        <div>
          <Campo etiqueta="Mail del tutor" ayuda="Se usa para enviar el acceso al portal.">{(c) => <input {...c} type="email" autoComplete="off" />}</Campo>
          <Campo etiqueta="Importe recibido" error="Escribilo con números, por ejemplo 12500,50.">{(c) => <input {...c} inputMode="decimal" defaultValue="doce mil" />}</Campo>
          <Campo etiqueta="Código de la escuela" ayuda="No se puede cambiar.">{(c) => <input {...c} defaultValue="rojas-fc" disabled />}</Campo>
        </div>
      </div>
    </section>
  );
}

function Avisos() {
  return (
    <section id="avisos">
      <h2>Avisos</h2>
      <div className="panel">
        <Aviso tipo="ok">Pago registrado. Recibo 0001-00000123.</Aviso>
        <Aviso tipo="error">{new ErrorDeApi(422, { detail: 'El reparto no suma el importe recibido.', codigo: 'RN-16' }).message}</Aviso>
        <Aviso tipo="atencion" accion={<Boton>Abrir marzo</Boton>}>
          <strong>Marzo de 2027 todavía no está abierto.</strong> Abrilo para generar las cuotas del mes.
        </Aviso>
        <Aviso tipo="info">Los alumnos ya anotados conservan el precio anterior.</Aviso>
        <Aviso tipo="sin-conexion">Sin conexión. Los pagos se enviarán cuando vuelva internet.</Aviso>
        <h3>Etiquetas de estado</h3>
        <p className="guia__etiquetas">
          <Etiqueta tipo="ok">Confirmado</Etiqueta>
          <Etiqueta tipo="atencion">En espera de revisión</Etiqueta>
          <Etiqueta tipo="error">Rechazado</Etiqueta>
          <Etiqueta tipo="info">Anulado</Etiqueta>
          <Etiqueta tipo="sin-conexion">Pendiente de envío</Etiqueta>
        </p>
      </div>
    </section>
  );
}

function Dialogos() {
  const [abierto, setAbierto] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);

  return (
    <section id="dialogos">
      <h2>Diálogos</h2>
      <div className="panel">
        <p>Dicen qué se va a afectar y piden el motivo si corresponde. Se cierran con Escape o con "Cancelar".</p>
        <Boton
          onClick={() => {
            setResultado(null);
            setAbierto(true);
          }}
        >
          Abrir un diálogo de ejemplo
        </Boton>
        {resultado && <Aviso tipo="ok">{resultado}</Aviso>}
        <DialogoDeConfirmacion
          abierto={abierto}
          titulo="¿Anular este pago?"
          confirmar="Anular pago"
          textoOcupado="Anulando…"
          conMotivo
          alCerrar={() => setAbierto(false)}
          alConfirmar={(motivo) => setResultado(`Pago anulado. Motivo: ${motivo}`)}
        >
          <p>Bruno Ejemplo vuelve a deber {formatearPesos('35500.00')} y el recibo queda anulado.</p>
        </DialogoDeConfirmacion>
      </div>
    </section>
  );
}

/** Falla hasta que se toca "Reintentar", para ver el error y cómo se recupera. */
function EjemploDeError() {
  const debeFallar = useRef(true);
  const pedir = useCallback(async () => {
    await new Promise((listo) => setTimeout(listo, 400));
    if (debeFallar.current) throw new TypeError('Failed to fetch');
    return ['Bruno Ejemplo', 'Mateo Muestra'];
  }, []);
  const pedido = usePedido(pedir);
  function reintentar() {
    debeFallar.current = false;
    pedido.reintentar();
  }
  return (
    <ContenidoDePedido pedido={{ ...pedido, reintentar }} cargando="Cargando el ejemplo…" vacio={() => null}>
      {(alumnos) => <ul aria-label="Alumnos de ejemplo">{alumnos.map((a) => <li key={a}>{a}</li>)}</ul>}
    </ContenidoDePedido>
  );
}
