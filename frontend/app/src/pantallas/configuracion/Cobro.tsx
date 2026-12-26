import { useState, type FormEvent } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Campo, Opciones } from '../../componentes/ui/Campo.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { irAlPrimerError, useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';
import { formatearPorcentaje, leerDia, leerPorcentaje } from '../../formato/numeros.ts';
import { pedirEscuela } from './DatosDeEscuela.tsx';

const pedirFormas = () => datosDe(api.GET('/api/v1/formas-pago'));

/** P-20, cobro: vencimiento, descuento por hermanos, recargos y formas de pago (#54). */
export function Cobro() {
  const escuela = usePedido(pedirEscuela);
  const formas = usePedido(pedirFormas);
  return (
    <>
      <section className="panel" aria-labelledby="titulo-reglas">
        <h2 id="titulo-reglas">Cuota mensual</h2>
        <p className="pantalla__nota">Es lo que se propone al abrir cada mes, y ahí se puede cambiar. Los meses ya abiertos no se modifican.</p>
        <ContenidoDePedido pedido={escuela} cargando="Cargando las reglas de cobro…" vacio={() => null}>
          {(datos) => <Reglas escuela={datos} />}
        </ContenidoDePedido>
      </section>
      <section className="panel" aria-labelledby="titulo-formas">
        <h2 id="titulo-formas">Formas de pago</h2>
        <p className="pantalla__nota">Marcá las que acepta la escuela. Se guardan al tocarlas. Si dejás de aceptar una, los pagos anteriores la conservan.</p>
        <ContenidoDePedido
          pedido={formas}
          cargando="Cargando las formas de pago…"
          vacio={({ formasPago }) => formasPago.length === 0 && <Vacio titulo="No hay formas de pago">Comunicate con soporte.</Vacio>}
        >
          {(datos) => <FormasDePago inicial={datos.formasPago} />}
        </ContenidoDePedido>
      </section>
    </>
  );
}

const ERROR_DE_PORCENTAJE = 'Escribí un porcentaje entre 0 y 100, por ejemplo 10 o 12,5.';
const ERROR_DE_RECARGO = 'Escribí un porcentaje mayor que 0 y hasta 100.';
const ERROR_DE_DIA = 'Escribí un día del mes, de 1 a 31.';

const porcentajeEnRango = (texto: string): number | null => {
  const valor = leerPorcentaje(texto);
  return valor !== null && valor <= 100 ? valor : null;
};

function Reglas({ escuela }: { escuela: Esquemas['Escuela'] }) {
  const [primero, segundo] = escuela.recargos;
  const [vencimiento, setVencimiento] = useState(String(escuela.diaVencimiento));
  const [descuento, setDescuento] = useState(formatearPorcentaje(escuela.descuentoHermanos));
  const [recargo1, setRecargo1] = useState(primero ? formatearPorcentaje(primero.porcentaje) : '');
  const [desde1, setDesde1] = useState<'vencer' | 'dia'>(primero?.dia ? 'dia' : 'vencer');
  const [dia1, setDia1] = useState(primero?.dia?.toString() ?? '');
  const [conSegundo, setConSegundo] = useState(segundo !== undefined);
  const [recargo2, setRecargo2] = useState(segundo ? formatearPorcentaje(segundo.porcentaje) : '');
  const [dia2, setDia2] = useState(segundo?.dia?.toString() ?? '');
  const [revisado, setRevisado] = useState(false);
  const { ocupado, listo, error, enviar } = useEnvio();

  const errores = {
    vencimiento: leerDia(vencimiento) === null && ERROR_DE_DIA,
    descuento: porcentajeEnRango(descuento) === null && ERROR_DE_PORCENTAJE,
    recargo1: !porcentajeEnRango(recargo1) && ERROR_DE_RECARGO,
    dia1: desde1 === 'dia' && leerDia(dia1) === null && ERROR_DE_DIA,
    recargo2: conSegundo && !porcentajeEnRango(recargo2) && ERROR_DE_RECARGO,
    dia2: conSegundo && leerDia(dia2) === null && ERROR_DE_DIA,
  };
  const errorDe = (campo: keyof typeof errores) => (revisado && errores[campo]) || null;

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setRevisado(true);
    if (Object.values(errores).some(Boolean)) return irAlPrimerError(evento.currentTarget);
    const recargos = [{ porcentaje: porcentajeEnRango(recargo1) ?? 0, dia: desde1 === 'dia' ? leerDia(dia1) : null }];
    if (conSegundo) recargos.push({ porcentaje: porcentajeEnRango(recargo2) ?? 0, dia: leerDia(dia2) });
    void enviar(() =>
      datosDe(
        api.PUT('/api/v1/escuela/cobro', {
          body: { diaVencimiento: leerDia(vencimiento) ?? 0, descuentoHermanos: porcentajeEnRango(descuento) ?? 0, recargos },
        }),
      ),
    );
  }

  return (
    <form onSubmit={guardar} noValidate>
      <Campo etiqueta="Día de vencimiento" ayuda="Si el mes no tiene ese día, se propone el último." error={errorDe('vencimiento')}>
        {(c) => <input {...c} className="corto" inputMode="numeric" autoComplete="off" maxLength={2} value={vencimiento} onChange={(e) => setVencimiento(e.target.value)} />}
      </Campo>
      <Campo etiqueta="Descuento por hermanos (%)" ayuda="Para los alumnos con un hermano activo en la escuela. Con 0 no hay descuento." error={errorDe('descuento')}>
        {(c) => <input {...c} className="corto" inputMode="decimal" autoComplete="off" maxLength={6} value={descuento} onChange={(e) => setDescuento(e.target.value)} />}
      </Campo>
      <h3>Recargo por pago atrasado</h3>
      <Campo etiqueta="Recargo (%)" ayuda="Se calcula sobre lo que falta pagar de la cuota." error={errorDe('recargo1')}>
        {(c) => <input {...c} className="corto" inputMode="decimal" autoComplete="off" maxLength={6} value={recargo1} onChange={(e) => setRecargo1(e.target.value)} />}
      </Campo>
      <Opciones
        etiqueta="Desde cuándo"
        nombre="desde-recargo"
        opciones={[{ valor: 'vencer', texto: 'Al vencer' }, { valor: 'dia', texto: 'Un día fijo' }]}
        valor={desde1}
        alElegir={setDesde1}
      />
      {desde1 === 'dia' && (
        <Campo etiqueta="Día del recargo" error={errorDe('dia1')}>
          {(c) => <input {...c} className="corto" inputMode="numeric" autoComplete="off" maxLength={2} value={dia1} onChange={(e) => setDia1(e.target.value)} />}
        </Campo>
      )}
      <label className="casilla">
        <input type="checkbox" checked={conSegundo} onChange={(e) => setConSegundo(e.target.checked)} />
        Agregar un segundo recargo más adelante en el mes
      </label>
      {conSegundo && (
        <>
          <Campo etiqueta="Segundo recargo (%)" error={errorDe('recargo2')}>
            {(c) => <input {...c} className="corto" inputMode="decimal" autoComplete="off" maxLength={6} value={recargo2} onChange={(e) => setRecargo2(e.target.value)} />}
          </Campo>
          <Campo etiqueta="Día del segundo recargo" error={errorDe('dia2')}>
            {(c) => <input {...c} className="corto" inputMode="numeric" autoComplete="off" maxLength={2} value={dia2} onChange={(e) => setDia2(e.target.value)} />}
          </Campo>
        </>
      )}
      <AvisoDeError error={error} />
      {listo && <Aviso tipo="ok">Las reglas de cobro quedaron guardadas.</Aviso>}
      <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Guardando…">Guardar reglas</Boton>
    </form>
  );
}

function FormasDePago({ inicial }: { inicial: Esquemas['FormasDePago']['formasPago'] }) {
  const [formas, setFormas] = useState(inicial);
  const { ocupado, listo, error, enviar } = useEnvio();

  const cambiar = (id: number, habilitada: boolean) =>
    enviar(async () => {
      const { formasPago } = await datosDe(api.PUT('/api/v1/formas-pago/{id}', { params: { path: { id } }, body: { habilitada } }));
      setFormas(formasPago);
    });

  return (
    <>
      <ul className="casillas">
        {formas.map(({ id, nombre, habilitada }) => (
          <li key={id}>
            <label className="casilla">
              {/* No se deshabilita mientras guarda: perdería el foco. */}
              <input type="checkbox" checked={habilitada} aria-disabled={ocupado} onChange={(e) => !ocupado && void cambiar(id, e.target.checked)} />
              {nombre}
            </label>
          </li>
        ))}
      </ul>
      <AvisoDeError error={error} />
      {listo && <Aviso tipo="ok">Las formas de pago quedaron guardadas.</Aviso>}
    </>
  );
}
