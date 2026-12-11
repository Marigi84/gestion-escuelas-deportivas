import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito-sans/latin-400.css';
import '@fontsource/nunito-sans/latin-700.css';
import './estilos.css';

// Menú del celular: se abre y se cierra con el botón, y se cierra al elegir una opción.
const boton = document.querySelector<HTMLButtonElement>('.menu-boton');
const menu = document.getElementById('menu');
if (boton && menu) {
  const cambiar = (abierto: boolean) => {
    boton.setAttribute('aria-expanded', String(abierto));
    menu.classList.toggle('menu--abierto', abierto);
  };
  boton.addEventListener('click', () => cambiar(boton.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) cambiar(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cambiar(false);
  });
}
