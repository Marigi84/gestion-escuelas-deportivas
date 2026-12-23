import { Link } from 'react-router';
import { crearTema, variablesDelTema } from '../estilos/tema.ts';

export function NoEncontrada() {
  return (
    <main className="abierto" style={variablesDelTema(crearTema(null))}>
      <section className="panel">
        <h1>No encontramos esta página</h1>
        <p>Revisá la dirección o volvé al inicio.</p>
        <Link to="/">Ir al inicio</Link>
      </section>
    </main>
  );
}
