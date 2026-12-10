import { Link } from 'react-router';

export function NoEncontrada() {
  return (
    <main className="abierto">
      <section className="provisoria">
        <h1>No encontramos esta página</h1>
        <p>Revisá la dirección o volvé al inicio.</p>
        <Link to="/">Ir al inicio</Link>
      </section>
    </main>
  );
}
