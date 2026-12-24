import { useState } from 'react';
import { direccionDeLaApi } from '../api/url.ts';

function iniciales(nombre: string): string {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

/** El escudo de la escuela, con la dirección dentro de la API. Si no cargó uno, o la imagen no se puede bajar (por ejemplo, sin conexión), sus iniciales. */
export function Escudo({ nombre, imagen }: { nombre: string; imagen?: string | null }) {
  const [fallida, setFallida] = useState<string | null>(null);
  if (imagen && imagen !== fallida) return <img className="escudo" src={new URL(imagen, direccionDeLaApi()).href} alt="" onError={() => setFallida(imagen)} />;
  return <span className="escudo escudo--iniciales" aria-hidden="true">{iniciales(nombre)}</span>;
}
