import { describe, expect, it } from 'vitest';
import { escuelaEjemplo } from '../pruebas/escuela-ejemplo';
import { coloresDelTema, contraste, enlaceInscripcion, enlaceWhatsapp, seccionesVisibles, urlDelSitio } from './reglas';

describe('seccionesVisibles', () => {
  it('no muestra las secciones ocultas por la escuela', () => {
    const c = escuelaEjemplo({ secciones: { galeria: false } });
    expect(seccionesVisibles(c)).not.toContain('galeria');
  });

  it('no muestra las secciones sin contenido', () => {
    const c = escuelaEjemplo({ novedades: [] });
    expect(seccionesVisibles(c)).not.toContain('novedades');
  });

  it('respeta el orden de la plantilla', () => {
    const c = escuelaEjemplo({ novedades: [{ fecha: '01/03', titulo: 'Arrancamos' }] });
    expect(seccionesVisibles(c)).toEqual(['sobreLaEscuela', 'categorias', 'actividades', 'galeria', 'novedades', 'inscripcion', 'ubicacion']);
  });

  it('oculta la inscripción si no hay formulario ni WhatsApp', () => {
    const c = escuelaEjemplo({ inscripcion: {}, contacto: {} });
    expect(seccionesVisibles(c)).not.toContain('inscripcion');
  });
});

describe('coloresDelTema', () => {
  it('elige el texto con más contraste sobre el color de la escuela', () => {
    expect(coloresDelTema('#1F4FA8').sobrePrincipal).toBe('#FFFFFF');
    expect(coloresDelTema('#FFD400').sobrePrincipal).toBe('#14181F');
  });

  it('usa negro para los íconos si el color no llega a 3 a 1 sobre blanco', () => {
    expect(coloresDelTema('#FFD400').acentoSobreBlanco).toBe('#14181F');
    expect(coloresDelTema('#3D982C').acentoSobreBlanco).toBe('#3D982C');
  });

  it('usa blanco en la portada si el color no se lee sobre la foto oscura', () => {
    expect(coloresDelTema('#1A1A40').acentoSobreFoto).toBe('#FFFFFF');
  });

  it('oscurece el color del texto si no llega a 4,5 a 1 sobre el fondo gris', () => {
    const { textoAcento } = coloresDelTema('#3D982C');
    expect(textoAcento).not.toBe('#3D982C');
    expect(contraste(textoAcento, '#F5F6F8')).toBeGreaterThanOrEqual(4.5);
    expect(coloresDelTema('#1F4FA8').textoAcento).toBe('#1F4FA8');
  });

  it('calcula el contraste como WCAG', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });
});

describe('enlaces', () => {
  it('arma el enlace de WhatsApp con el mensaje inicial', () => {
    expect(enlaceWhatsapp('+54 9 351 704-6487', 'Hola')).toBe('https://wa.me/5493517046487?text=Hola');
  });

  it('"Inscribite" lleva al formulario si la escuela lo cargó', () => {
    expect(enlaceInscripcion(escuelaEjemplo())).toBe('https://forms.example.com/alamos');
  });

  it('sin formulario, "Inscribite" lleva a WhatsApp con un mensaje de inscripción', () => {
    const enlace = enlaceInscripcion(escuelaEjemplo({ inscripcion: {} }));
    expect(enlace).toMatch(/^https:\/\/wa\.me\/5493410000000\?text=/);
    expect(decodeURIComponent(enlace!)).toContain('inscribir');
  });

  it('usa el subdominio de la plataforma salvo que la escuela tenga dominio propio', () => {
    expect(urlDelSitio(escuelaEjemplo())).toBe('https://los-alamos.sportgestor.com.ar/');
    const propia = escuelaEjemplo({ escuela: { nombre: 'X', codigo: 'x', dominio: 'www.clubx.com.ar' } });
    expect(urlDelSitio(propia)).toBe('https://www.clubx.com.ar/');
  });
});
