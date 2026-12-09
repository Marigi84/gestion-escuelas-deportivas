// Escuela ficticia para las pruebas: otra disciplina, otro color, nada de Rojas FC.
import type { Contenido, Foto } from '../contenido/tipos';

const foto = (n: string): Foto => ({ src: `/${n}.webp`, avif: `/${n}.avif 480w`, webp: `/${n}.webp 480w`, ancho: 480, alto: 320 });

export function escuelaEjemplo(cambios: Partial<Contenido> = {}): Contenido {
  return {
    escuela: { nombre: 'Club de Básquet Los Álamos', nombreCorto: 'Los Álamos', codigo: 'los-alamos' },
    tema: { escudo: foto('escudo'), colorPrincipal: '#1F4FA8', fotoPortada: foto('portada') },
    secciones: {},
    portada: { titulo: { linea1: 'Básquet para', linea2: 'toda la familia' }, bajada: 'Entrenamos de lunes a viernes.' },
    sobreLaEscuela: { historia: 'Club de barrio.', valores: ['Respeto'] },
    categorias: { lista: [{ nombre: 'Mini', edades: '6 a 9 años', dias: 'Lunes', horario: '18 a 19', lugar: 'Gimnasio' }] },
    actividades: { lista: [{ titulo: 'Torneo de verano', fecha: '15/01', lugar: 'Gimnasio', descripcion: 'Torneo abierto.', requisitos: ['Apto médico'], fotos: [foto('torneo')] }] },
    galeria: { fotos: [foto('g1'), foto('g2')] },
    novedades: [],
    inscripcion: { texto: 'Sumate.', formulario: 'https://forms.example.com/alamos' },
    ubicacion: { direccion: 'Calle Falsa 123', ciudad: 'Rosario' },
    contacto: { whatsapp: '5493410000000', email: 'hola@example.com', redes: { instagram: 'https://instagram.com/ejemplo' } },
    url: 'https://los-alamos.sportgestor.com.ar/',
    imagenCompartir: '/compartir.jpg',
    favicon: '/favicon.png',
    ...cambios,
  };
}
