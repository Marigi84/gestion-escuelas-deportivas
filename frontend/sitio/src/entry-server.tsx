// Se usa solo al compilar: arma el HTML de la página para que llegue listo
// (carga más rápido y los buscadores leen el contenido sin ejecutar JavaScript).
import { renderToString } from 'react-dom/server';
import contenido from 'virtual:escuela';
import { App } from './App';

export { contenido };
export const render = () => renderToString(<App c={contenido} />);
