import { hydrateRoot, createRoot } from 'react-dom/client';
import contenido from 'virtual:escuela';
import { App } from './App';
import './estilos/fuentes';
import './estilos/sitio.css';

const raiz = document.getElementById('raiz')!;
const app = <App c={contenido} />;
// En producción el HTML ya viene armado (prerender.mjs): React solo lo hidrata.
if (raiz.hasChildNodes()) hydrateRoot(raiz, app);
else {
  document.title = contenido.escuela.nombre;
  createRoot(raiz).render(app);
}
