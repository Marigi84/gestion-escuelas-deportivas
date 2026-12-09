// Plugin de Vite que arma el sitio de UNA escuela: lee su archivo de contenido,
// lo valida, optimiza las fotos (AVIF y WebP en varios anchos) y lo expone como el
// módulo `virtual:escuela`. La escuela se elige con la variable ESCUELA (por defecto rojas-fc).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parse } from 'yaml';
import type { Plugin } from 'vite';
import { validarContenido } from '../src/contenido/validar.ts';
import { urlDelSitio } from '../src/contenido/reglas.ts';
import type { ContenidoArchivo } from '../src/contenido/tipos.ts';

const ID = 'virtual:escuela';
const ID_RESUELTO = '\0' + ID;

type Uso = 'portada' | 'escudo' | 'foto';
const ANCHOS: Record<Uso, number[]> = {
  portada: [640, 960, 1280, 1920],
  escudo: [96, 192],
  foto: [480, 800, 1200],
};

export function carpetaEscuela(raiz: string, codigo: string) {
  return path.join(raiz, 'escuelas', codigo);
}

export function leerContenido(raiz: string, codigo: string): ContenidoArchivo {
  const carpeta = carpetaEscuela(raiz, codigo);
  const archivo = path.join(carpeta, 'contenido.yaml');
  if (!fs.existsSync(archivo)) throw new Error(`No existe ${path.relative(raiz, archivo)}. Revisá la variable ESCUELA.`);
  const datos = parse(fs.readFileSync(archivo, 'utf8'));
  const errores = validarContenido(datos);
  if (errores.length) throw new Error(`El contenido de "${codigo}" tiene errores:\n- ${errores.join('\n- ')}`);
  return datos as ContenidoArchivo;
}

async function generar(origen: string, destino: string, tarea: () => Promise<unknown>) {
  if (fs.existsSync(destino) && fs.statSync(destino).mtimeMs >= fs.statSync(origen).mtimeMs) return;
  await tarea();
}

export function escuela(): Plugin {
  const raiz = path.resolve(import.meta.dirname, '..');
  const codigo = process.env.ESCUELA ?? 'rojas-fc';
  const salida = path.join(raiz, '.generado', codigo);

  async function procesarFoto(ruta: string, uso: Uso, importar: (archivo: string) => string) {
    const origen = path.join(carpetaEscuela(raiz, codigo), ruta);
    if (!fs.existsSync(origen)) throw new Error(`La foto "${ruta}" de "${codigo}" no existe.`);
    const meta = await sharp(origen).metadata();
    const anchoOriginal = meta.width ?? 0;
    const altoOriginal = meta.height ?? 0;
    let anchos = ANCHOS[uso].filter((a) => a <= anchoOriginal);
    if (anchos.length === 0) anchos = [anchoOriginal];
    const base = path.parse(ruta).name;
    const fuentes: Record<'avif' | 'webp', string[]> = { avif: [], webp: [] };
    for (const ancho of anchos) {
      for (const formato of ['avif', 'webp'] as const) {
        const destino = path.join(salida, `${base}-${ancho}.${formato}`);
        await generar(origen, destino, () => {
          const imagen = sharp(origen).rotate().resize({ width: ancho, withoutEnlargement: true });
          return (formato === 'avif' ? imagen.avif({ quality: 50, effort: 2 }) : imagen.webp({ quality: 74 })).toFile(destino);
        });
        fuentes[formato].push(`\${${importar(destino)}} ${ancho}w`);
      }
    }
    const medio = anchos[Math.min(1, anchos.length - 1)];
    return `{src: ${importar(path.join(salida, `${base}-${medio}.webp`))}, avif: \`${fuentes.avif.join(', ')}\`, webp: \`${fuentes.webp.join(', ')}\`, ancho: ${anchoOriginal}, alto: ${altoOriginal}}`;
  }

  async function armarModulo(): Promise<string> {
    fs.mkdirSync(salida, { recursive: true });
    const c = leerContenido(raiz, codigo);
    const imports: string[] = [];
    const importar = (archivo: string) => {
      const nombre = `a${imports.length}`;
      imports.push(`import ${nombre} from ${JSON.stringify(archivo)};`);
      return nombre;
    };
    const fotos: string[] = [];
    const marca = async (ruta: string | undefined, uso: Uso) => {
      if (!ruta) return ruta;
      fotos.push(await procesarFoto(ruta, uso, importar));
      return `__FOTO_${fotos.length - 1}__`;
    };

    const t = structuredClone(c) as ContenidoArchivo;
    t.tema.escudo = (await marca(c.tema.escudo, 'escudo'))!;
    t.tema.fotoPortada = (await marca(c.tema.fotoPortada, 'portada'))!;
    if (t.sobreLaEscuela) {
      t.sobreLaEscuela.fotos = await Promise.all((c.sobreLaEscuela?.fotos ?? []).map((f) => marca(f, 'foto') as Promise<string>));
      for (const m of t.sobreLaEscuela.equipo ?? []) m.foto = await marca(m.foto, 'foto');
    }
    for (const a of t.actividades?.lista ?? []) a.fotos = await Promise.all((a.fotos ?? []).map((f) => marca(f, 'foto') as Promise<string>));
    if (t.galeria) t.galeria.fotos = await Promise.all((c.galeria?.fotos ?? []).map((f) => marca(f, 'foto') as Promise<string>));

    // Ícono de la pestaña e imagen para compartir en redes (1200 × 630).
    const escudo = path.join(carpetaEscuela(raiz, codigo), c.tema.escudo);
    const portada = path.join(carpetaEscuela(raiz, codigo), c.tema.fotoPortada);
    const favicon = path.join(salida, 'favicon-192.png');
    const compartir = path.join(salida, 'compartir.jpg');
    await generar(escudo, favicon, () => sharp(escudo).resize(192, 192, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(favicon));
    await generar(portada, compartir, () => sharp(portada).rotate().resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 78 }).toFile(compartir));

    const json = JSON.stringify({ ...t, url: urlDelSitio(c), imagenCompartir: '__COMPARTIR__', favicon: '__FAVICON__' }, null, 1)
      .replace(/"__FOTO_(\d+)__"/g, (_, i) => `F[${i}]`)
      .replace('"__COMPARTIR__"', importar(compartir))
      .replace('"__FAVICON__"', importar(favicon));
    return `${imports.join('\n')}\nconst F = [${fotos.join(',\n')}];\nexport default ${json};\n`;
  }

  return {
    name: 'sportgestor-escuela',
    resolveId(id) {
      if (id === ID) return ID_RESUELTO;
    },
    async load(id) {
      if (id !== ID_RESUELTO) return;
      this.addWatchFile(path.join(carpetaEscuela(raiz, codigo), 'contenido.yaml'));
      return armarModulo();
    },
    handleHotUpdate(ctx) {
      if (ctx.file.includes(`${path.sep}escuelas${path.sep}`)) {
        const m = ctx.server.moduleGraph.getModuleById(ID_RESUELTO);
        if (m) ctx.server.moduleGraph.invalidateModule(m);
        ctx.server.ws.send({ type: 'full-reload' });
        return [];
      }
    },
  };
}
