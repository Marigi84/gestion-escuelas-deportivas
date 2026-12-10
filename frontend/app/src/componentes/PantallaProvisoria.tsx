import type { ReactNode } from 'react';

/** Pantalla de prueba del esqueleto: solo muestra su identificador del inventario y su título. */
export function PantallaProvisoria({ id, titulo, issue, children }: { id: string; titulo: string; issue: number; children?: ReactNode }) {
  return (
    <section className="provisoria">
      <p className="provisoria__id">{id}</p>
      <h1>{titulo}</h1>
      <p className="provisoria__nota">Pantalla provisoria. Se construye en el issue #{issue}.</p>
      {children}
    </section>
  );
}
