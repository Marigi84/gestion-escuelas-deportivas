import { useState } from 'react';
import type { Actividad, Contenido, Foto as TFoto } from '../contenido/tipos';
import { Dialogo } from './Dialogo';
import { Foto } from './Foto';
import {
  IconoAnterior,
  IconoCalendario,
  IconoReloj,
  IconoSiguiente,
  IconoUbicacion,
  IconoWhatsapp,
} from './Iconos';

const Encabezado = ({ id, etiqueta, titulo, intro }: { id: string; etiqueta?: string; titulo: string; intro?: string }) => (
  <div className="seccion__encabezado">
    {etiqueta && <p className="etiqueta">{etiqueta}</p>}
    <h2 id={`titulo-${id}`}>{titulo}</h2>
    {intro && <p className="seccion__intro">{intro}</p>}
  </div>
);

// ---- 2. Sobre la escuela (RFP-01) ------------------------------------------

export function SobreLaEscuela({ c }: { c: Contenido }) {
  const s = c.sobreLaEscuela!;
  const fotos = s.fotos ?? [];
  const tarjetas = [
    { titulo: 'Misión', texto: s.mision },
    { titulo: 'Propuesta', texto: s.propuesta },
  ].filter((t) => t.texto);
  return (
    <section id="nosotros" className="seccion" aria-labelledby="titulo-nosotros">
      <div className={`contenedor nosotros${fotos.length === 0 && !s.fundacion ? ' nosotros--sin-fotos' : ''}`}>
        {(fotos.length > 0 || s.fundacion) && (
          <div className={`nosotros__fotos nosotros__fotos--${Math.min(fotos.length, 2)}`}>
            {fotos.slice(0, 2).map((f, i) => (
              <Foto key={i} foto={f} alt={`Foto de ${c.escuela.nombreCorto ?? c.escuela.nombre}`} sizes="(min-width: 900px) 30vw, 90vw" className="redondeada" />
            ))}
            {s.fundacion && (
              <div className="nosotros__desde">
                <span>Desde</span>
                <strong>{s.fundacion}</strong>
              </div>
            )}
          </div>
        )}
        <div className="nosotros__texto">
          <Encabezado id="nosotros" etiqueta="Sobre nosotros" titulo={s.titulo ?? `Conocé ${c.escuela.nombreCorto ?? c.escuela.nombre}`} />
          {s.historia && <p className="seccion__intro">{s.historia}</p>}
          {tarjetas.length > 0 && (
            <div className="nosotros__tarjetas">
              {tarjetas.map((t) => (
                <div key={t.titulo} className="tarjeta">
                  <h3>{t.titulo}</h3>
                  <p>{t.texto}</p>
                </div>
              ))}
            </div>
          )}
          {s.valores && s.valores.length > 0 && (
            <div className="valores">
              <h3>Valores</h3>
              <ul className="chips">
                {s.valores.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </div>
          )}
          {s.equipo && s.equipo.length > 0 && (
            <div className="equipo">
              <h3>Equipo</h3>
              <ul>
                {s.equipo.map((m) => (
                  <li key={m.nombre}>
                    {m.foto ? <Foto foto={m.foto} alt="" sizes="56px" className="equipo__foto" /> : <span className="equipo__foto" aria-hidden="true" />}
                    <span>
                      <strong>{m.nombre}</strong>
                      {m.rol && <small>{m.rol}</small>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// ---- 3. Categorías y horarios (RFP-02) -------------------------------------

export function Categorias({ c }: { c: Contenido }) {
  const lista = c.categorias!.lista!;
  const [todas, setTodas] = useState(false);
  return (
    <section id="categorias" className="seccion seccion--gris" aria-labelledby="titulo-categorias">
      <div className="contenedor">
        <Encabezado id="categorias" etiqueta="Categorías" titulo="Categorías y horarios" intro={c.categorias!.intro} />
        <ul className={`grilla grilla--3 categorias${todas ? ' categorias--todas' : ''}`}>
          {lista.map((cat) => (
            <li key={cat.nombre} className="tarjeta categoria">
              <div className="categoria__cabeza">
                <h3>{cat.nombre}</h3>
                {cat.edades && <span className="insignia">{cat.edades}</span>}
              </div>
              <dl>
                {cat.dias && (
                  <div><dt><IconoCalendario /> Días</dt><dd>{cat.dias}</dd></div>
                )}
                {cat.horario && (
                  <div><dt><IconoReloj /> Horario</dt><dd>{cat.horario}</dd></div>
                )}
                {cat.lugar && (
                  <div><dt><IconoUbicacion /> Lugar</dt><dd>{cat.lugar}</dd></div>
                )}
              </dl>
            </li>
          ))}
        </ul>
        {lista.length > 3 && !todas && (
          <button type="button" className="enlace categorias__ver-todas" onClick={() => setTodas(true)}>
            Ver todas las categorías
          </button>
        )}
      </div>
    </section>
  );
}

// ---- 4. Actividades especiales (RFP-03, RFP-10) ----------------------------

function DetalleActividad({ a }: { a: Actividad<TFoto> }) {
  const fotos = a.fotos ?? [];
  return (
    <article className="detalle">
      {fotos.length > 0 && (
        <div className={`detalle__fotos detalle__fotos--${Math.min(fotos.length, 2)}`}>
          {fotos.map((f, i) => (
            <Foto key={i} foto={f} alt={`${a.titulo}, foto ${i + 1}`} sizes="(min-width: 760px) 700px, 92vw" />
          ))}
        </div>
      )}
      <div className="detalle__texto">
        <h3>{a.titulo}</h3>
        {(a.fecha || a.lugar) && (
          <ul className="detalle__datos">
            {a.fecha && <li><IconoCalendario /> {a.fecha}</li>}
            {a.lugar && <li><IconoUbicacion /> {a.lugar}</li>}
          </ul>
        )}
        {a.descripcion && <p>{a.descripcion}</p>}
        {a.requisitos && a.requisitos.length > 0 && (
          <>
            <h4>Requisitos</h4>
            <ul className="lista">{a.requisitos.map((r) => <li key={r}>{r}</li>)}</ul>
          </>
        )}
      </div>
    </article>
  );
}

export function Actividades({ c }: { c: Contenido }) {
  const lista = c.actividades!.lista!;
  const [abierta, setAbierta] = useState<number | null>(null);
  return (
    <section id="actividades" className="seccion" aria-labelledby="titulo-actividades">
      <div className="contenedor">
        <Encabezado id="actividades" etiqueta="Más que entrenar" titulo="Actividades especiales" intro={c.actividades!.intro} />
        <ul className="carrusel">
          {lista.map((a, i) => (
            <li key={a.titulo} className="tarjeta actividad">
              <div className="actividad__foto">
                {a.fotos?.[0] && <Foto foto={a.fotos[0]} alt="" sizes="(min-width: 900px) 30vw, 80vw" />}
                {a.fecha && <span className="insignia insignia--solida">{a.fecha}</span>}
              </div>
              <div className="actividad__texto">
                <h3>{a.titulo}</h3>
                <p>{[a.lugar, a.descripcion].filter(Boolean).join(' · ')}</p>
                <button type="button" className="enlace" onClick={() => setAbierta(i)} aria-haspopup="dialog">
                  Ver detalle<span className="solo-lectores">: {a.titulo}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <Dialogo abierto={abierta !== null} alCerrar={() => setAbierta(null)} titulo={abierta !== null ? lista[abierta].titulo : ''}>
        {abierta !== null && <DetalleActividad a={lista[abierta]} />}
      </Dialogo>
    </section>
  );
}

// ---- 5. Galería (RFP-06) ---------------------------------------------------

const VISTA_PREVIA = 4;

export function Galeria({ c }: { c: Contenido }) {
  const fotos = c.galeria!.fotos!;
  const [actual, setActual] = useState<number | null>(null);
  const [todas, setTodas] = useState(fotos.length <= VISTA_PREVIA + 1);
  const mostradas = todas ? fotos : fotos.slice(0, VISTA_PREVIA);
  const mover = (paso: number) => setActual((i) => (i === null ? i : (i + paso + fotos.length) % fotos.length));
  const nombre = c.escuela.nombreCorto ?? c.escuela.nombre;

  return (
    <section id="galeria" className="seccion seccion--gris" aria-labelledby="titulo-galeria">
      <div className="contenedor">
        <Encabezado id="galeria" titulo="Galería" intro={c.galeria!.intro} />
        <ul className={`galeria${todas ? ' galeria--todas' : ''}`}>
          {mostradas.map((f, i) => (
            <li key={i}>
              <button type="button" onClick={() => setActual(i)} aria-label={`Ver foto ${i + 1} de ${fotos.length} en grande`}>
                <Foto foto={f} alt="" sizes={i === 0 && !todas ? '(min-width: 900px) 50vw, 92vw' : '(min-width: 900px) 25vw, 46vw'} />
              </button>
            </li>
          ))}
          {!todas && (
            <li>
              <button type="button" className="galeria__ver-todas" onClick={() => setTodas(true)}>
                Ver todas <small>({fotos.length} fotos)</small>
              </button>
            </li>
          )}
        </ul>
      </div>
      <Dialogo abierto={actual !== null} alCerrar={() => setActual(null)} titulo={`Galería de ${nombre}`} className="dialogo--foto">
        {actual !== null && (
          <div
            className="visor"
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') mover(1);
              if (e.key === 'ArrowLeft') mover(-1);
            }}
          >
            <Foto foto={fotos[actual]} alt={`Foto ${actual + 1} de ${fotos.length} de ${nombre}`} sizes="92vw" prioridad />
            {fotos.length > 1 && (
              <>
                <button type="button" className="visor__boton visor__boton--anterior" onClick={() => mover(-1)} aria-label="Foto anterior">
                  <IconoAnterior />
                </button>
                <button type="button" className="visor__boton visor__boton--siguiente" onClick={() => mover(1)} aria-label="Foto siguiente">
                  <IconoSiguiente />
                </button>
              </>
            )}
            <p className="visor__contador" aria-live="polite">{actual + 1} / {fotos.length}</p>
          </div>
        )}
      </Dialogo>
    </section>
  );
}

// ---- 6. Novedades (RFP-08, RFP-09) -----------------------------------------

export function Novedades({ c }: { c: Contenido }) {
  const lista = c.novedades!;
  const destacado = lista.find((n) => n.destacado);
  const resto = lista.filter((n) => n !== destacado);
  return (
    <section id="novedades" className="seccion" aria-labelledby="titulo-novedades">
      <div className="contenedor novedades">
        <div>
          <Encabezado id="novedades" titulo="Novedades" />
          {destacado && (
            <div className="destacado">
              <p className="destacado__etiqueta">Próximo evento</p>
              <h3>{destacado.titulo}</h3>
              <p>{[destacado.fecha, destacado.lugar].filter(Boolean).join(' · ')}</p>
            </div>
          )}
        </div>
        <ul className="comunicados">
          {resto.map((n) => (
            <li key={n.titulo + n.fecha}>
              <time>{n.fecha}</time>
              <div>
                <h3>{n.titulo}</h3>
                {n.resumen && <p>{n.resumen}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---- 7. Inscripción (RFP-05) -----------------------------------------------

export function Inscripcion({ c, enlace, whatsapp }: { c: Contenido; enlace: string; whatsapp?: string }) {
  const i = c.inscripcion ?? {};
  const desdeFormulario = !!i.formulario;
  return (
    <section id="inscripcion" className="seccion seccion--corta" aria-labelledby="titulo-inscripcion">
      <div className="contenedor">
        <div className="franja">
          <div>
            <h2 id="titulo-inscripcion">¿Querés sumarte?</h2>
            {i.texto && <p>{i.texto}</p>}
            {i.requisitos && i.requisitos.length > 0 && <p>Requisitos: {i.requisitos.join(' · ')}</p>}
            {i.nota && <p className="franja__nota">{i.nota}</p>}
          </div>
          <div className="franja__botones">
            <a className="boton boton--blanco" href={enlace} target="_blank" rel="noopener">
              {desdeFormulario ? 'Completar preinscripción' : 'Inscribite por WhatsApp'}
            </a>
            {desdeFormulario && whatsapp && (
              <a className="boton boton--whatsapp" href={whatsapp} target="_blank" rel="noopener">
                <IconoWhatsapp /> WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---- 8. Ubicación (RFP-11) -------------------------------------------------

export function Ubicacion({ c }: { c: Contenido }) {
  const u = c.ubicacion!;
  const consulta = [u.direccion, u.ciudad].filter(Boolean).join(', ');
  const comoLlegar = u.mapa ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`;
  const embebido = `https://www.google.com/maps?q=${encodeURIComponent(consulta)}&output=embed`;
  return (
    <section id="ubicacion" className="seccion" aria-labelledby="titulo-ubicacion">
      <div className="contenedor ubicacion">
        <div>
          <Encabezado id="ubicacion" titulo="Dónde estamos" />
          <p className="ubicacion__direccion">
            <IconoUbicacion /> <span>{u.direccion}{u.ciudad && <><br />{u.ciudad}</>}</span>
          </p>
          <a className="enlace" href={comoLlegar} target="_blank" rel="noopener">Cómo llegar</a>
        </div>
        <iframe
          className="ubicacion__mapa"
          title={`Mapa de ${consulta}`}
          src={embebido}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </section>
  );
}

