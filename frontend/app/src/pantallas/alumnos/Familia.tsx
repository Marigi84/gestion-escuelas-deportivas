import { IconPlus } from '@tabler/icons-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, datosDe } from '../../api/cliente.ts';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { Dialogo } from '../../componentes/ui/Dialogo.tsx';
import { DialogoDeConfirmacion } from '../../componentes/ui/DialogoDeConfirmacion.tsx';
import { Vacio } from '../../componentes/ui/Estados.tsx';
import { Tabla } from '../../componentes/ui/Tabla.tsx';
import { useSesion } from '../../sesion/contexto.ts';
import { nombreCompleto } from '../etiquetas.ts';
import { AgregarHermano } from './AgregarHermano.tsx';
import { AgregarTutor } from './AgregarTutor.tsx';
import { EstadoDeAlumno } from './Alumnos.tsx';
import { useFicha, type Ficha } from './ficha.ts';

/** Pestaña Familia de la ficha: tutores y hermanos (CU-07, #62). */
export function Familia() {
  return (
    <>
      <Tutores />
      <Hermanos />
    </>
  );
}

function Tutores() {
  const { ficha, alCambiar } = useFicha();
  const { sesion } = useSesion();
  const [agregando, setAgregando] = useState(false);
  const [aQuitar, setAQuitar] = useState<Ficha['tutores'][number] | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const modifica = !sesion?.modoSoporte;
  const unico = ficha.tutores.length === 1;

  return (
    <section className="panel" aria-labelledby="titulo-tutores">
      <h2 id="titulo-tutores">Tutores</h2>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {ficha.tutores.length === 0 ? (
        <Vacio titulo="No tiene tutores cargados">Tiene que tener al menos uno (RN-26).</Vacio>
      ) : (
        <Tabla
          titulo={unico ? '1 tutor' : `${ficha.tutores.length} tutores`}
          filas={ficha.tutores}
          claveDe={(t) => t.id}
          columnas={[
            { titulo: 'Tutor', celda: (t) => <Link to={`/tutores/${t.id}`}>{nombreCompleto(t)}</Link> },
            { titulo: 'Parentesco', celda: (t) => t.parentesco },
            { titulo: 'Teléfono', celda: (t) => t.telefono },
            { titulo: 'Mail', celda: (t) => t.mail ?? '—' },
            ...(modifica && !unico
              ? [{ titulo: 'Acciones', celda: (t: Ficha['tutores'][number]) => <Boton aria-label={`Quitar a ${t.nombre} ${t.apellido}`} onClick={() => setAQuitar(t)}>Quitar</Boton> }]
              : []),
          ]}
        />
      )}
      {modifica && unico && <p className="pantalla__nota">Para quitarlo, primero agregá a otra persona: siempre tiene que haber al menos un tutor.</p>}
      {modifica && <Boton icono={<IconPlus aria-hidden="true" />} onClick={() => setAgregando(true)}>Agregar tutor</Boton>}
      <Dialogo abierto={agregando} titulo="Agregar tutor" alCerrar={() => setAgregando(false)}>
        <AgregarTutor
          alCancelar={() => setAgregando(false)}
          alAgregar={async (tutor, { nombre }) => {
            alCambiar(await datosDe(api.POST('/api/v1/alumnos/{id}/tutores', { params: { path: { id: ficha.id } }, body: tutor })));
            setAviso(`${nombre} quedó como tutor de ${ficha.nombre}.`);
            setAgregando(false);
          }}
        />
      </Dialogo>
      <DialogoDeConfirmacion
        abierto={aQuitar !== null}
        titulo={`¿Quitar a ${aQuitar?.nombre ?? ''} ${aQuitar?.apellido ?? ''}?`}
        confirmar="Quitar tutor"
        alCerrar={() => setAQuitar(null)}
        alConfirmar={async () => {
          if (!aQuitar) return;
          alCambiar(await datosDe(api.DELETE('/api/v1/alumnos/{id}/tutores/{tutorId}', { params: { path: { id: ficha.id, tutorId: aQuitar.id } } })));
          setAviso(`${aQuitar.nombre} ya no es tutor de ${ficha.nombre}.`);
        }}
      >
        <p>Deja de ser tutor de {ficha.nombre}. Sus demás alumnos no cambian.</p>
      </DialogoDeConfirmacion>
    </section>
  );
}

function Hermanos() {
  const { ficha, alCambiar } = useFicha();
  const { sesion } = useSesion();
  const [agregando, setAgregando] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const modifica = !sesion?.modoSoporte;
  const cantidad = ficha.hermanos.length;

  return (
    <section className="panel" aria-labelledby="titulo-hermanos">
      <h2 id="titulo-hermanos">Hermanos en la escuela</h2>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {cantidad === 0 ? (
        <Vacio titulo="No tiene hermanos cargados">Si otro alumno es su hermano, agregalo para que se aplique el descuento por hermanos.</Vacio>
      ) : (
        <Tabla
          titulo={cantidad === 1 ? '1 hermano' : `${cantidad} hermanos`}
          filas={ficha.hermanos}
          claveDe={(h) => h.id}
          columnas={[
            { titulo: 'Alumno', celda: (h) => <Link to={`/alumnos/${h.id}/familia`}>{nombreCompleto(h)}</Link> },
            { titulo: 'Categoría', celda: (h) => h.categoria },
            { titulo: 'Estado', celda: (h) => <EstadoDeAlumno estado={h.estado} /> },
          ]}
        />
      )}
      {modifica && (
        <div className="acciones">
          <Boton icono={<IconPlus aria-hidden="true" />} onClick={() => setAgregando(true)}>Agregar hermano</Boton>
          {cantidad > 0 && <Boton onClick={() => setQuitando(true)}>Quitar a {ficha.nombre} del grupo</Boton>}
        </div>
      )}
      <Dialogo abierto={agregando} titulo="Agregar hermano" alCerrar={() => setAgregando(false)}>
        <AgregarHermano
          apellido={ficha.apellido}
          menos={[ficha.id, ...ficha.hermanos.map(({ id }) => id)]}
          alCancelar={() => setAgregando(false)}
          alElegir={async ({ id, nombre }) => {
            alCambiar(await datosDe(api.POST('/api/v1/alumnos/{id}/hermanos', { params: { path: { id: ficha.id } }, body: { alumnoId: id } })));
            setAviso(`${nombre} y ${ficha.nombre} quedaron como hermanos.`);
            setAgregando(false);
          }}
        />
      </Dialogo>
      <DialogoDeConfirmacion
        abierto={quitando}
        titulo={`¿Quitar a ${ficha.nombre} del grupo de hermanos?`}
        confirmar="Quitar del grupo"
        alCerrar={() => setQuitando(false)}
        alConfirmar={async () => {
          alCambiar(await datosDe(api.DELETE('/api/v1/alumnos/{id}/grupo-familiar', { params: { path: { id: ficha.id } } })));
          setAviso(`${ficha.nombre} ya no figura con hermanos.`);
        }}
      >
        <p>{ficha.nombre} deja de figurar como hermano de {ficha.hermanos.map((h) => h.nombre).join(', ')}.</p>
        {cantidad > 1 && <p>Los demás siguen siendo hermanos entre ellos.</p>}
      </DialogoDeConfirmacion>
    </section>
  );
}
