import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { escuelaEjemplo } from './pruebas/escuela-ejemplo';

afterEach(cleanup);

describe('Sitio de una escuela', () => {
  it('se arma con el contenido de otra escuela sin nada de Rojas FC (ADR-004)', () => {
    const { container } = render(<App c={escuelaEjemplo()} />);
    expect(container.textContent).not.toMatch(/rojas/i);
    expect(screen.getByRole('heading', { level: 1 })).toHaveProperty('textContent', 'Básquet para toda la familia');
    expect((container.firstChild as HTMLElement).style.getPropertyValue('--principal')).toBe('#1F4FA8');
  });

  it('muestra las secciones en el orden de los wireframes', () => {
    const { container } = render(<App c={escuelaEjemplo()} />);
    const ids = [...container.querySelectorAll('main > section')].map((s) => s.id);
    expect(ids).toEqual(['inicio', 'nosotros', 'categorias', 'actividades', 'galeria', 'inscripcion', 'ubicacion']);
  });

  it('una sección oculta no aparece ni se enlaza desde el menú ni los accesos rápidos', () => {
    const { container } = render(<App c={escuelaEjemplo({ secciones: { galeria: false } })} />);
    expect(container.querySelector('#galeria')).toBeNull();
    expect(container.querySelector('a[href="#galeria"]')).toBeNull();
  });

  it('el menú enlaza a cada sección visible y al contacto', () => {
    render(<App c={escuelaEjemplo()} />);
    const menu = screen.getByRole('navigation', { name: 'Secciones' });
    const destinos = within(menu).getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(destinos).toEqual(['#nosotros', '#categorias', '#actividades', '#galeria', '#ubicacion', '#contacto', 'https://forms.example.com/alamos']);
  });

  it('"Inscribite" abre el formulario en una pestaña nueva (RFP-05)', () => {
    render(<App c={escuelaEjemplo()} />);
    for (const boton of screen.getAllByRole('link', { name: 'Inscribite' })) {
      expect(boton.getAttribute('href')).toBe('https://forms.example.com/alamos');
      expect(boton.getAttribute('target')).toBe('_blank');
    }
  });

  it('el pie tiene el contacto, las redes y "Hecho con SportGestor"', () => {
    render(<App c={escuelaEjemplo()} />);
    const pie = screen.getByRole('contentinfo');
    expect(within(pie).getByRole('link', { name: 'Instagram de Los Álamos' }).getAttribute('href')).toBe('https://instagram.com/ejemplo');
    expect(within(pie).getByRole('link', { name: 'Hecho con SportGestor' }).getAttribute('href')).toBe('https://sportgestor.com.ar');
    expect(within(pie).getByRole('link', { name: /hola@example.com/ }).getAttribute('href')).toBe('mailto:hola@example.com');
  });

  it('cada categoría muestra edades, días, horario y lugar', () => {
    render(<App c={escuelaEjemplo()} />);
    const tarjeta = screen.getByRole('heading', { name: 'Mini' }).closest('li')!;
    for (const dato of ['6 a 9 años', 'Lunes', '18 a 19', 'Gimnasio']) expect(tarjeta.textContent).toContain(dato);
  });
});
