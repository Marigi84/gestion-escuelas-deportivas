import { useState, type FormEvent } from 'react';
import { api, datosDe, type Esquemas } from '../../api/cliente.ts';
import { AvisoDeError } from '../../componentes/AvisoDeError.tsx';
import { Aviso } from '../../componentes/ui/Aviso.tsx';
import { Boton } from '../../componentes/ui/Boton.tsx';
import { ContenidoDePedido, Vacio } from '../../componentes/ui/Estados.tsx';
import { useEnvio } from '../../componentes/useEnvio.ts';
import { usePedido } from '../../componentes/usePedido.ts';

const pedirDisciplinas = () => datosDe(api.GET('/api/v1/disciplinas'));

/** P-20, disciplinas: las que ofrece la escuela, del catálogo de la plataforma (#54). */
export function Disciplinas() {
  const pedido = usePedido(pedirDisciplinas);
  return (
    <section className="panel" aria-labelledby="titulo-disciplinas">
      <h2 id="titulo-disciplinas">Disciplinas que ofrece la escuela</h2>
      <ContenidoDePedido
        pedido={pedido}
        cargando="Cargando las disciplinas…"
        vacio={({ disciplinas }) => disciplinas.length === 0 && <Vacio titulo="No hay disciplinas">Comunicate con soporte.</Vacio>}
      >
        {({ disciplinas }) => <Eleccion disciplinas={disciplinas} />}
      </ContenidoDePedido>
      <p className="pantalla__nota">¿Falta alguna? Pedila a soporte.</p>
    </section>
  );
}

function Eleccion({ disciplinas }: { disciplinas: Esquemas['Disciplinas']['disciplinas'] }) {
  const [elegidas, setElegidas] = useState(() => disciplinas.filter((d) => d.ofrecida).map((d) => d.id));
  const { ocupado, listo, error, enviar } = useEnvio();

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    void enviar(() => datosDe(api.PUT('/api/v1/escuela/disciplinas', { body: { disciplinas: elegidas } })));
  }

  return (
    <form onSubmit={guardar}>
      <ul className="casillas">
        {disciplinas.map(({ id, nombre }) => (
          <li key={id}>
            <label className="casilla">
              <input
                type="checkbox"
                checked={elegidas.includes(id)}
                onChange={(e) => setElegidas(e.target.checked ? [...elegidas, id] : elegidas.filter((otra) => otra !== id))}
              />
              {nombre}
            </label>
          </li>
        ))}
      </ul>
      <AvisoDeError error={error} />
      {listo && <Aviso tipo="ok">Las disciplinas quedaron guardadas.</Aviso>}
      <Boton type="submit" variante="principal" ocupado={ocupado} textoOcupado="Guardando…">Guardar disciplinas</Boton>
    </form>
  );
}
