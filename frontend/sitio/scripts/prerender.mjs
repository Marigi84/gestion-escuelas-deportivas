// Después de compilar: mete el HTML ya armado en dist/index.html, agrega las
// etiquetas para buscadores y redes (#47) y genera sitemap.xml y robots.txt.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(raiz, 'dist');
const { render, contenido: c } = await import(pathToFileURL(path.join(raiz, 'dist-ssr', 'entry-server.js')).href);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const absoluta = (ruta) => new URL(ruta, c.url).href;
const titulo = c.portada.titulo.linea2 && !c.escuela.nombre.includes(c.portada.titulo.linea2)
  ? `${c.escuela.nombre} | ${c.portada.titulo.linea1} ${c.portada.titulo.linea2}`
  : `${c.escuela.nombre} | ${c.portada.titulo.linea1}`;
const descripcion = (c.seo?.descripcion ?? c.portada.bajada ?? '').trim();
const portada = c.tema.fotoPortada;

const cabecera = [
  `<title>${esc(titulo)}</title>`,
  `<meta name="description" content="${esc(descripcion)}" />`,
  `<link rel="canonical" href="${c.url}" />`,
  `<meta name="theme-color" content="${esc(c.tema.colorPrincipal)}" />`,
  `<link rel="icon" type="image/png" href="${c.favicon}" />`,
  `<link rel="apple-touch-icon" href="${c.favicon}" />`,
  // La foto de portada define el Largest Contentful Paint: se pide primero (RNF-32).
  `<link rel="preload" as="image" type="image/avif" imagesrcset="${esc(portada.avif)}" imagesizes="100vw" fetchpriority="high" />`,
  `<meta property="og:type" content="website" />`,
  `<meta property="og:locale" content="es_AR" />`,
  `<meta property="og:site_name" content="${esc(c.escuela.nombre)}" />`,
  `<meta property="og:title" content="${esc(titulo)}" />`,
  `<meta property="og:description" content="${esc(descripcion)}" />`,
  `<meta property="og:url" content="${c.url}" />`,
  `<meta property="og:image" content="${absoluta(c.imagenCompartir)}" />`,
  `<meta property="og:image:width" content="1200" />`,
  `<meta property="og:image:height" content="630" />`,
  `<meta name="twitter:card" content="summary_large_image" />`,
  `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SportsOrganization',
    name: c.escuela.nombre,
    url: c.url,
    logo: absoluta(c.favicon),
    ...(c.contacto.email && { email: c.contacto.email }),
    ...(c.contacto.whatsapp && { telephone: `+${c.contacto.whatsapp}` }),
    ...(c.ubicacion?.direccion && {
      address: { '@type': 'PostalAddress', streetAddress: c.ubicacion.direccion, addressLocality: c.ubicacion.ciudad, addressCountry: 'AR' },
    }),
    sameAs: Object.values(c.contacto.redes ?? {}).filter(Boolean),
  }).replace(/</g, '\\u003c')}</script>`,
].join('\n    ');

const plantilla = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
fs.writeFileSync(path.join(dist, 'index.html'), plantilla.replace('<!--cabecera-->', cabecera).replace('<!--app-->', render()));

const hoy = new Date().toISOString().slice(0, 10);
fs.writeFileSync(
  path.join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${c.url}</loc><lastmod>${hoy}</lastmod></url>\n</urlset>\n`,
);
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${c.url}sitemap.xml\n`);
fs.rmSync(path.join(raiz, 'dist-ssr'), { recursive: true, force: true });
console.log(`Sitio de "${c.escuela.codigo}" listo en dist/ (${c.url}).`);
