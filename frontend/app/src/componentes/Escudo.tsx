import { useState } from 'react';

function iniciales(nombre: string): string {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

/** El escudo de la escuela. Si no cargó uno, o la imagen no se puede bajar (por ejemplo, sin conexión), sus iniciales. */
export function Escudo({ nombre, imagen }: { nombre: string; imagen?: string | null }) {
  const [fallida, setFallida] = useState<string | null>(null);
  if (imagen && imagen !== fallida) return <img className="escudo" src={imagen} alt="" onError={() => setFallida(imagen)} />;
  return <span className="escudo escudo--iniciales" aria-hidden="true">{iniciales(nombre)}</span>;
}
