// Proxy HTTP mínimo (solo Node, sin dependencias) para las pruebas de punta a punta contra el backend REAL (#39).
// Reenvía /api/* al backend y agrega rutas de control para provocar el corte que no se puede hacer con el backend solo:
//   POST /__control/cortar-proxima-respuesta-de-pagos   el próximo POST /api/v1/pagos se reenvía al backend, se espera su
//                                                       respuesta completa (el pago YA quedó guardado) y se destruye el
//                                                       socket del cliente sin contestarle
//   POST /__control/reiniciar                           borra el corte pendiente y los contadores
//   GET  /__control/estado                              { pedidosDePago, respuestasCortadas, cierresDeSesion }
// Variables: BACKEND_URL (por defecto http://localhost:3000) y PUERTO_PROXY (por defecto 4176).
import { createServer, request as pedirHttp } from 'node:http';

const PUERTO = Number(process.env.PUERTO_PROXY ?? 4176);
const BACKEND = new URL(process.env.BACKEND_URL ?? 'http://localhost:3000');

let estado;
function reiniciar() {
  estado = { cortarProximaDePagos: false, pedidosDePago: 0, respuestasCortadas: 0, cierresDeSesion: 0 };
}
reiniciar();

function responder(res, codigo, cuerpo, tipo = 'application/json') {
  res.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
  res.end(cuerpo === undefined ? '' : JSON.stringify(cuerpo));
}

/** Reenvía el pedido al backend y entrega la respuesta completa (estado, encabezados y cuerpo). */
function reenviar(req, cuerpo) {
  return new Promise((resolver, rechazar) => {
    const saliente = pedirHttp(
      { hostname: BACKEND.hostname, port: BACKEND.port, method: req.method, path: req.url, headers: { ...req.headers, host: BACKEND.host } },
      (respuesta) => {
        const trozos = [];
        respuesta.on('data', (t) => trozos.push(t));
        respuesta.on('end', () => resolver({ estado: respuesta.statusCode, encabezados: respuesta.headers, cuerpo: Buffer.concat(trozos) }));
        respuesta.on('error', rechazar);
      },
    );
    saliente.on('error', rechazar);
    saliente.end(cuerpo);
  });
}

function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    const trozos = [];
    req.on('data', (t) => trozos.push(t));
    req.on('end', () => resolver(Buffer.concat(trozos)));
    req.on('error', rechazar);
  });
}

const servidor = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const ruta = `${req.method} ${pathname}`;
  try {
    if (ruta === 'GET /__control/estado') {
      const { pedidosDePago, respuestasCortadas, cierresDeSesion } = estado;
      return responder(res, 200, { pedidosDePago, respuestasCortadas, cierresDeSesion });
    }
    if (ruta === 'POST /__control/reiniciar') {
      reiniciar();
      return responder(res, 200, { ok: true });
    }
    if (ruta === 'POST /__control/cortar-proxima-respuesta-de-pagos') {
      estado.cortarProximaDePagos = true;
      return responder(res, 200, { ok: true });
    }

    if (!pathname.startsWith('/api/')) return responder(res, 404, { status: 404, title: 'No encontrado' }, 'application/problem+json');

    const cuerpo = await leerCuerpo(req);
    const esPago = ruta === 'POST /api/v1/pagos';
    if (esPago) estado.pedidosDePago++;
    if (ruta === 'DELETE /api/v1/sesion') estado.cierresDeSesion++;
    const respuesta = await reenviar(req, cuerpo);

    if (esPago && estado.cortarProximaDePagos) {
      // El backend ya contestó, o sea que el pago quedó guardado. El cliente nunca se entera.
      estado.cortarProximaDePagos = false;
      estado.respuestasCortadas++;
      return req.socket.destroy();
    }
    const encabezados = { ...respuesta.encabezados };
    delete encabezados['transfer-encoding'];
    res.writeHead(respuesta.estado, { ...encabezados, 'content-length': respuesta.cuerpo.length });
    return res.end(respuesta.cuerpo);
  } catch (error) {
    return responder(res, 502, { status: 502, title: 'El backend no responde', detail: String(error) }, 'application/problem+json');
  }
});

servidor.listen(PUERTO, () => console.log(`Proxy con cortes en http://localhost:${PUERTO} → ${BACKEND.origin}`));
