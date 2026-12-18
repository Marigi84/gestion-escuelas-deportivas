// Servidor simulado del backend para las pruebas sin conexión (#39). Solo Node, sin dependencias.
// Habla lo mismo que la API (docs/05-arquitectura/api.md), con datos ficticios y en memoria.
// Rutas de control (solo para las pruebas):
//   POST /__control/reiniciar                  vuelve al estado inicial
//   POST /__control/cortar-proxima-respuesta   la próxima respuesta de POST /pagos se pierde DESPUÉS de guardar el pago
//   POST /__control/dar-de-baja                cuerpo { alumnoId }: los pagos de ese alumno pasan a responder 422
//   GET  /__control/estado                     { operaciones, pedidosDePago, cierresDeSesion }
import { createServer } from 'node:http';

const PUERTO = Number(process.env.PUERTO_API_SIMULADA ?? 4174);

const SESION = { usuario: 'Administración de prueba', rol: 'admin', escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC' }, debeCambiarContrasena: false };

const COPIA = {
  escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC' },
  alumnos: [
    { id: 'alu-1', nombre: 'Lucía', apellido: 'Benítez', categoria: 'Sub-12', grupoFamiliarId: 'fam-1', deuda: [
      { concepto: 'cuota', referenciaId: 'cuota-1', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
      { concepto: 'evento', referenciaId: 'evento-1', descripcion: 'Torneo de verano', saldo: '5000.00' },
    ] },
    { id: 'alu-2', nombre: 'Mateo', apellido: 'Benítez', categoria: 'Sub-10', grupoFamiliarId: 'fam-1', deuda: [
      { concepto: 'cuota', referenciaId: 'cuota-2', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
    ] },
    { id: 'alu-3', nombre: 'Sofía', apellido: 'Quiroga', categoria: 'Sub-14', grupoFamiliarId: null, deuda: [
      { concepto: 'cuota', referenciaId: 'cuota-3', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
      { concepto: 'indumentaria', referenciaId: 'pedido-1', descripcion: 'Camiseta oficial', saldo: '12500.00' },
    ] },
    { id: 'alu-4', nombre: 'Joaquín', apellido: 'Paredes', categoria: 'Sub-12', grupoFamiliarId: null, deuda: [
      { concepto: 'cuota', referenciaId: 'cuota-4', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
    ] },
    { id: 'alu-5', nombre: 'Valentina', apellido: 'Ruiz', categoria: 'Sub-16', grupoFamiliarId: null, deuda: [
      { concepto: 'cuota', referenciaId: 'cuota-5', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
    ] },
    { id: 'alu-6', nombre: 'Bautista', apellido: 'Ferreyra', categoria: 'Sub-10', grupoFamiliarId: null, deuda: [
      { concepto: 'cuota', referenciaId: 'cuota-6', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
    ] },
  ],
  formasPago: [
    { id: 'efectivo', nombre: 'Efectivo' },
    { id: 'transferencia', nombre: 'Transferencia' },
  ],
};

let estado;
function reiniciar() {
  estado = { sesionActiva: true, operaciones: new Map(), pedidosDePago: 0, cierresDeSesion: 0, cortarProxima: false, dadosDeBaja: new Set() };
}
reiniciar();

function responder(res, codigo, cuerpo, tipo = 'application/json') {
  const texto = cuerpo === undefined ? '' : JSON.stringify(cuerpo);
  res.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
  res.end(texto);
}

function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    const trozos = [];
    req.on('data', (t) => trozos.push(t));
    req.on('end', () => {
      try {
        resolver(trozos.length ? JSON.parse(Buffer.concat(trozos).toString()) : {});
      } catch (e) {
        rechazar(e);
      }
    });
    req.on('error', rechazar);
  });
}

const servidor = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const ruta = `${req.method} ${pathname}`;
  try {
    if (ruta === 'GET /__control/estado') {
      return responder(res, 200, { operaciones: estado.operaciones.size, pedidosDePago: estado.pedidosDePago, cierresDeSesion: estado.cierresDeSesion });
    }
    if (ruta === 'POST /__control/reiniciar') {
      reiniciar();
      return responder(res, 200, { ok: true });
    }
    if (ruta === 'POST /__control/cortar-proxima-respuesta') {
      estado.cortarProxima = true;
      return responder(res, 200, { ok: true });
    }
    if (ruta === 'POST /__control/dar-de-baja') {
      estado.dadosDeBaja.add((await leerCuerpo(req)).alumnoId);
      return responder(res, 200, { ok: true });
    }

    if (ruta === 'GET /api/v1/sesion') {
      return estado.sesionActiva ? responder(res, 200, SESION) : responder(res, 401, { status: 401, title: 'Sin sesión' }, 'application/problem+json');
    }
    if (ruta === 'DELETE /api/v1/sesion') {
      estado.sesionActiva = false;
      estado.cierresDeSesion++;
      return responder(res, 204);
    }
    if (!estado.sesionActiva && pathname.startsWith('/api/')) {
      return responder(res, 401, { status: 401, title: 'Sin sesión' }, 'application/problem+json');
    }
    if (ruta === 'GET /api/v1/copia-escuela') {
      return responder(res, 200, { ...COPIA, generadaEn: new Date().toISOString() });
    }
    if (ruta === 'POST /api/v1/pagos') {
      const cuerpo = await leerCuerpo(req);
      estado.pedidosDePago++;
      const existente = estado.operaciones.get(cuerpo.id);
      if (existente) return responder(res, 200, existente); // reenviar el mismo id no duplica (RNF-15)

      const baja = cuerpo.partes?.find((p) => estado.dadosDeBaja.has(p.alumnoId));
      if (baja) {
        return responder(res, 422, {
          type: 'https://sportgestor.com.ar/errores/alumno-dado-de-baja',
          title: 'No se puede registrar el pago',
          status: 422,
          detail: 'El alumno fue dado de baja y ya no admite pagos.',
          codigo: 'RN-11',
        }, 'application/problem+json');
      }

      const operacion = { id: cuerpo.id, estado: 'confirmado', importe: cuerpo.importe, sinConexion: cuerpo.sinConexion === true };
      estado.operaciones.set(cuerpo.id, operacion);
      if (estado.cortarProxima) {
        // El pago ya quedó guardado, pero la respuesta nunca llega: se corta la conexión.
        estado.cortarProxima = false;
        return req.socket.destroy();
      }
      return responder(res, 201, operacion);
    }
    return responder(res, 404, { status: 404, title: 'No encontrado' }, 'application/problem+json');
  } catch (error) {
    return responder(res, 400, { status: 400, title: 'Pedido inválido', detail: String(error) }, 'application/problem+json');
  }
});

servidor.listen(PUERTO, () => console.log(`Servidor simulado en http://localhost:${PUERTO}`));
