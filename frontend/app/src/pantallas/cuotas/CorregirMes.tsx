import { useState } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { ErrorDeApi } from '../../api/errores.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { formatearFechaHora, hoyEnArgentina, nombreDelMes } from '../../formato/fechas.ts';
import { useSesion } from '../../sesion/contexto.ts';
import { contar } from './resumen.ts';

type Mes = Esquemas['Mes'];

/** Deshace una apertura equivocada, si nadie pagó después de abrir (RN-61, #68). */
export function AnularApertura({ mes, alAnular, alRecargar }: { mes: Mes; alAnular: (mes: Mes) => void; alRecargar: () => void }) {
  const { sesion } = useSesion();
  const [confirmando, setConfirmando] = useState(false);
  if (sesion?.modoSoporte) return null;
  const nombre = nombreDelMes(mes.periodo);
  const enCurso = mes.periodo === hoyEnArgentina().slice(0, 7);
  return (
    <section className="panel" aria-labelledby="titulo-anular">
      <h2 id="titulo-anular">¿Te equivocaste al abrirlo?</h2>
      <p>Podés anular la apertura mientras ninguna cuota del mes tenga pagos. Si solo hay una cuota mal, corregí esa.</p>
      <Boton onClick={() => setConfirmando(true)}>Anular la apertura</Boton>
      <DialogoDeConfirmacion
        abierto={confirmando}
        titulo={`¿Anular la apertura de ${nombre}?`}
        confirmar="Anular la apertura"
        textoOcupado="Anulando…"
        conMotivo
        alCerrar={() => setConfirmando(false)}
        alDesactualizarse={alRecargar}
        alConfirmar={async (motivo) => alAnular(await datosDe(api.POST('/api/v1/meses/{periodo}/apertura/anulacion', { params: { path: { periodo: mes.periodo } }, body: { motivo } })))}
      >
        <p>{contar(mes.resumen.cuotas, 'Se anula', 'cuota', 'Se anulan')}, con sus ajustes y recargos. Los saldos a favor que se habían descontado pagan otras cuotas que se deban o vuelven a estar disponibles.</p>
        <p>{enCurso ? 'Después lo podés abrir de nuevo.' : <strong>Este mes ya terminó: no se va a poder abrir de nuevo.</strong>}</p>
      </DialogoDeConfirmacion>
    </section>
  );
}

/** Marca un mes que la escuela no cobra, también por adelantado, o le quita la marca (RN-04, #68). */
export function SinCobro({ mes, alCambiar, alRecargar }: { mes: Mes; alCambiar: (mes: Mes) => void; alRecargar: () => void }) {
  const { sesion } = useSesion();
  const { ocupado, error, enviar } = useEnvio();
  const marcado = mes.estado === 'sin_cobro';
  const ruta = { params: { path: { periodo: mes.periodo } } };
  const cambiar = () =>
    enviar(async () => {
      try {
        alCambiar(await datosDe(marcado ? api.DELETE('/api/v1/meses/{periodo}/sin-cobro', ruta) : api.POST('/api/v1/meses/{periodo}/sin-cobro', ruta)));
      } catch (e) {
        // Otra persona ya lo cambió: se muestra cómo quedó.
        if (e instanceof ErrorDeApi && e.estado === 409) return alRecargar();
        throw e;
      }
    });
  return (
    <section className="panel" aria-labelledby="titulo-sin-cobro">
      <h2 id="titulo-sin-cobro">{marcado ? 'Este mes no se cobra' : '¿Este mes no se cobra?'}</h2>
      <p>{marcado ? 'No tiene cuotas ni aparece como pendiente de abrir.' : 'Marcalo como sin cobro: no genera cuotas y deja de aparecer como pendiente de abrir. Lo podés deshacer.'}</p>
      <AvisoDeError error={error} />
      {!sesion?.modoSoporte && (
        <Boton ocupado={ocupado} textoOcupado="Guardando…" onClick={() => void cambiar()}>{marcado ? 'Quitar la marca' : 'Marcar como sin cobro'}</Boton>
      )}
    </section>
  );
}

export function Anulaciones({ mes }: { mes: Mes }) {
  if (mes.anulaciones.length === 0) return null;
  return (
    <section className="panel" aria-labelledby="titulo-anulaciones">
      <h2 id="titulo-anulaciones">Aperturas anuladas</h2>
      <ul>
        {mes.anulaciones.map((a) => (
          <li key={a.en}>{formatearFechaHora(a.en)}{a.por && `, ${a.por}`}: {a.motivo}</li>
        ))}
      </ul>
    </section>
  );
}
