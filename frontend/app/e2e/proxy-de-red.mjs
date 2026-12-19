// Proxy HTTP mínimo (solo Node, sin dependencias) por el que el navegador de las pruebas pide TODO: la aplicación
// compilada (vite preview) y /api. Sirve para cortar la red igual en los tres motores, sin `context.setOffline`:
// WebKit, con el service worker activo, no soporta `setOffline` (ver el comentario de e2e/sin-conexion.spec.ts).
//   POST /__control/red   cuerpo { cortada: true|false }   con la red cortada se destruye el socket de cada pedido,
//                                                          como cuando no hay internet (el navegador ve un error de red)
//   GET  /__control/red                                    { cortada }
// Variables: DESTINO_PROXY (por defecto http://localhost:4173) y PUERTO_PROXY_RED (por defecto 4175).
import { createServer, request as pedirHttp } from 'node:http';

const PUERTO = Number(process.env.PUERTO_PROXY_RED ?? 4175);
const DESTINO = new URL(process.env.DESTINO_PROXY ?? 'http://localhost:4173');

let cortada = false;
const sockets = new Set();

function responder(res, codigo, cuerpo) {
  res.writeHead(codigo, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(cuerpo));
}

function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    const trozos = [];
    req.on('data', (t) => trozos.push(t));
    req.on('end', () => resolver(Buffer.concat(trozos).toString()));
    req.on('error', rechazar);
  });
}

const servidor = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/__control/red') {
    if (req.method === 'POST') {
      cortada = JSON.parse((await leerCuerpo(req)) || '{}').cortada === true;
      // Al cortar, también se cae lo que ya estaba conectado (conexiones persistentes del navegador).
      if (cortada) for (const socket of sockets) if (socket !== req.socket) socket.destroy();
    }
    return responder(res, 200, { cortada });
  }

  if (cortada) return req.socket.destroy();

  const saliente = pedirHttp(
    { hostname: DESTINO.hostname, port: DESTINO.port, method: req.method, path: req.url, headers: { ...req.headers, host: DESTINO.host } },
    (respuesta) => {
      res.writeHead(respuesta.statusCode ?? 502, respuesta.headers);
      respuesta.pipe(res);
    },
  );
  saliente.on('error', () => req.socket.destroy());
  req.pipe(saliente);
});

servidor.on('connection', (socket) => {
  sockets.add(socket);
  socket.on('close', () => sockets.delete(socket));
});

servidor.listen(PUERTO, () => console.log(`Proxy de red en http://localhost:${PUERTO} → ${DESTINO.origin}`));
