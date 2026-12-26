// Servidor simulado del backend para las pruebas sin conexión (#39). Solo Node, sin dependencias.
// Responde con EXACTAMENTE el contrato real de POST /api/v1/pagos (backend/src/pagos) y de
// GET /api/v1/copia-escuela (backend/src/sincronizacion), con datos ficticios y en memoria.
// Rutas de control (solo para las pruebas):
//   POST /__control/reiniciar                  vuelve al estado inicial
//   POST /__control/cortar-proxima-respuesta   la próxima respuesta de POST /pagos se pierde DESPUÉS de guardar el pago
//   POST /__control/deshabilitar-forma-pago    cuerpo { formaPagoId }: esa forma de pago deja de estar habilitada (los pagos con ella dan 422 RN-11)
//   POST /__control/uuid-de-otra-escuela       cuerpo { operacionId }: ese uuid ya lo usó otra escuela (el pago da 409)
//   POST /__control/vencer-sesion              la sesión deja de estar vigente, como tras 30 minutos sin actividad
//   GET  /__control/estado                     { operaciones, pedidosDePago, cierresDeSesion }
import { createServer } from 'node:http';

const TOKEN_CSRF = 'token-csrf-de-la-prueba';
const PUERTO = Number(process.env.PUERTO_API_SIMULADA ?? 4174);

/** La contraseña que acepta el ingreso. */
const CONTRASENA = 'demo1234';
const SESION = { usuarioId: '2', usuario: 'Administración de prueba', rol: 'admin', escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC', color: '#3D982C', escudo: null }, modoSoporte: false, puedeCambiarDeEscuela: false, debeCambiarContrasena: false };

// Los ids de los alumnos viajan como texto y los de las formas de pago como número, como en el backend real.
const COPIA = {
  escuela: { codigo: 'rojas-fc', nombre: 'Rojas FC' },
  alumnos: [
    { id: '101', nombre: 'Lucía', apellido: 'Benítez', categoria: '2014', grupoFamiliarId: '1', activo: true, deuda: [
      { concepto: 'cuotas', referenciaId: 'cuota-1', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
      { concepto: 'evento', referenciaId: 'inscripcion-1', descripcion: 'Torneo de verano', saldo: '5000.00' },
    ] },
    { id: '102', nombre: 'Mateo', apellido: 'Benítez', categoria: '2016', grupoFamiliarId: '1', activo: true, deuda: [
      { concepto: 'cuotas', referenciaId: 'cuota-2', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
    ] },
    { id: '103', nombre: 'Sofía', apellido: 'Quiroga', categoria: '2012', grupoFamiliarId: null, activo: true, deuda: [
      { concepto: 'cuotas', referenciaId: 'cuota-3', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
      { concepto: 'indumentaria', referenciaId: 'pedido-1', descripcion: 'Camiseta oficial', saldo: '12500.00' },
    ] },
    { id: '104', nombre: 'Joaquín', apellido: 'Paredes', categoria: '2014', grupoFamiliarId: null, activo: true, deuda: [
      { concepto: 'cuotas', referenciaId: 'cuota-4', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
    ] },
    { id: '105', nombre: 'Valentina', apellido: 'Ruiz', categoria: '2010', grupoFamiliarId: null, activo: true, deuda: [
      { concepto: 'cuotas', referenciaId: 'cuota-5', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
    ] },
    { id: '106', nombre: 'Bautista', apellido: 'Ferreyra', categoria: '2016', grupoFamiliarId: null, activo: false, deuda: [
      { concepto: 'cuotas', referenciaId: 'cuota-6', descripcion: 'Cuota diciembre 2026', saldo: '15000.00' },
    ] },
  ],
  formasPago: [
    { id: 1, nombre: 'Efectivo' },
    { id: 2, nombre: 'Transferencia' },
  ],
};

let estado;
function reiniciar() {
  estado = { sesionActiva: true, operaciones: new Map(), pedidosDePago: 0, cierresDeSesion: 0, cortarProxima: false, formasDeshabilitadas: new Set(), uuidsDeOtraEscuela: new Set(), ultimoRecibo: 0 };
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

// --- Validación del cuerpo: lo mismo que backend/src/pagos/pagos.esquemas.ts ---
const CONCEPTOS = ['cuotas', 'evento', 'indumentaria'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMPORTE = /^\d{1,10}(\.\d{1,2})?$/;
const ISO_CON_ZONA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

const centavos = (importe) => {
  const [enteros, decimales = ''] = importe.split('.');
  return BigInt(enteros) * 100n + BigInt(decimales.padEnd(2, '0'));
};
const conDosDecimales = (importe) => `${centavos(importe) / 100n}.${String(centavos(importe) % 100n).padStart(2, '0')}`;
const importeValido = (v) => typeof v === 'string' && IMPORTE.test(v) && centavos(v) > 0n;

function fechaValida(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const fecha = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(v);
}

/** Devuelve los errores del cuerpo (vacío si es válido). */
function validar(c) {
  const errores = [];
  if (typeof c !== 'object' || c === null || Array.isArray(c)) return ['El cuerpo tiene que ser un objeto.'];
  if (typeof c.operacionId !== 'string' || !UUID.test(c.operacionId)) errores.push('operacionId: operacionId tiene que ser un uuid.');
  if (!Number.isInteger(c.formaPagoId) || c.formaPagoId <= 0) errores.push('formaPagoId: tiene que ser un número entero positivo.');
  if (!fechaValida(c.fechaPago)) errores.push('fechaPago: La fecha tiene que tener el formato AAAA-MM-DD.');
  if (!importeValido(c.importe)) errores.push('importe: El importe tiene que ser un número positivo con hasta dos decimales.');
  if (c.descripcion !== undefined && (typeof c.descripcion !== 'string' || c.descripcion.trim().length > 200)) errores.push('descripcion: tiene que ser un texto de hasta 200 caracteres.');
  if (typeof c.sinConexion !== 'boolean') errores.push('sinConexion: tiene que ser verdadero o falso.');
  if (c.cargadoEn !== undefined && (typeof c.cargadoEn !== 'string' || !ISO_CON_ZONA.test(c.cargadoEn))) errores.push('cargadoEn: cargadoEn tiene que ser una fecha y hora ISO 8601.');
  if (!Array.isArray(c.partes) || c.partes.length < 1 || c.partes.length > 50) {
    errores.push('partes: Falta al menos una parte.');
  } else {
    c.partes.forEach((p, i) => {
      const ok = typeof p === 'object' && p !== null;
      const idOk = ok && ((Number.isInteger(p.alumnoId) && p.alumnoId > 0) || (typeof p.alumnoId === 'string' && /^[1-9]\d{0,17}$/.test(p.alumnoId)));
      if (!idOk) errores.push(`partes.${i}.alumnoId: no es un identificador válido.`);
      if (!ok || !CONCEPTOS.includes(p.concepto)) errores.push(`partes.${i}.concepto: El concepto tiene que ser ${CONCEPTOS.join(', ')}.`);
      if (!ok || !importeValido(p.importe)) errores.push(`partes.${i}.importe: El importe tiene que ser un número positivo con hasta dos decimales.`);
    });
  }
  return errores;
}

/** Problem Details como los del backend (RFC 9457, ADR-014). */
function problema(res, estado, titulo, detalle, instancia, codigo) {
  return responder(res, estado, { type: 'about:blank', title: titulo, status: estado, detail: detalle, instance: instancia, ...(codigo ? { codigo } : {}) }, 'application/problem+json');
}

const formaHabilitada = (id) => COPIA.formasPago.some((f) => f.id === id) && !estado.formasDeshabilitadas.has(id);

/** La respuesta de POST /pagos: la misma forma con 201 (`repetida: false`) y con 200 (`repetida: true`). */
function armarOperacion(c) {
  const pagos = c.partes.map((p, i) => {
    estado.ultimoRecibo += 1;
    return {
      id: String(estado.operaciones.size * 100 + i + 1),
      numeroParte: i + 1,
      alumnoId: String(p.alumnoId),
      concepto: p.concepto,
      importe: conDosDecimales(p.importe),
      estado: 'vigente',
      recibo: { id: String(estado.ultimoRecibo), numero: estado.ultimoRecibo, emitidoEn: new Date().toISOString(), estado: 'vigente' },
    };
  });
  return {
    repetida: false,
    operacion: {
      id: c.operacionId,
      formaPagoId: c.formaPagoId,
      importe: conDosDecimales(c.importe),
      fechaPago: c.fechaPago,
      registradaEn: new Date().toISOString(),
      descripcion: c.descripcion?.trim() || null,
      sinConexion: c.sinConexion,
      estado: 'confirmada',
    },
    pagos,
  };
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
    if (ruta === 'POST /__control/deshabilitar-forma-pago') {
      estado.formasDeshabilitadas.add((await leerCuerpo(req)).formaPagoId);
      return responder(res, 200, { ok: true });
    }
    if (ruta === 'POST /__control/uuid-de-otra-escuela') {
      estado.uuidsDeOtraEscuela.add((await leerCuerpo(req)).operacionId);
      return responder(res, 200, { ok: true });
    }

    if (ruta === 'POST /__control/vencer-sesion') {
      estado.sesionActiva = false;
      return responder(res, 200, { ok: true });
    }

    if (ruta === 'GET /api/v1/csrf') return responder(res, 200, { token: TOKEN_CSRF });
    // Como el backend real (ADR-011): los pedidos que modifican datos sin el token dan 403.
    if (pathname.startsWith('/api/') && req.method !== 'GET' && req.headers['x-csrf-token'] !== TOKEN_CSRF) {
      return problema(res, 403, 'Acceso denegado', 'Falta el token de seguridad del pedido o ya no es válido.', pathname, 'CSRF');
    }

    if (ruta === 'GET /api/v1/sesion') {
      return estado.sesionActiva ? responder(res, 200, SESION) : responder(res, 401, { status: 401, title: 'Sin sesión' }, 'application/problem+json');
    }
    if (ruta === 'POST /api/v1/sesion') {
      if ((await leerCuerpo(req)).contrasena !== CONTRASENA) {
        return problema(res, 401, 'Sesión no iniciada', 'El mail o la contraseña no son correctos.', pathname);
      }
      estado.sesionActiva = true;
      return responder(res, 201, SESION);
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
      return responder(res, 200, { ...COPIA, formasPago: COPIA.formasPago.filter((f) => formaHabilitada(f.id)), generadaEn: new Date().toISOString() });
    }
    if (ruta === 'POST /api/v1/pagos') {
      const cuerpo = await leerCuerpo(req);
      estado.pedidosDePago++;
      const errores = validar(cuerpo);
      if (errores.length > 0) return problema(res, 400, 'Pedido inválido', errores.join(' '), pathname);

      // RN-16: las partes tienen que sumar el importe de la operación.
      const suma = cuerpo.partes.reduce((total, p) => total + centavos(p.importe), 0n);
      if (suma !== centavos(cuerpo.importe)) {
        return problema(res, 422, 'Regla de negocio no cumplida', 'Las partes del pago tienen que sumar exactamente el importe de la operación.', pathname, 'RN-16');
      }

      // Reenviar el mismo operacionId no duplica (RNF-15): 200 con lo ya guardado.
      const existente = estado.operaciones.get(cuerpo.operacionId);
      if (existente) return responder(res, 200, { ...existente, repetida: true });
      // RN-11: la forma de pago tiene que estar habilitada en la escuela.
      if (!formaHabilitada(cuerpo.formaPagoId)) {
        return problema(res, 422, 'Regla de negocio no cumplida', 'La forma de pago no está habilitada en la escuela.', pathname, 'RN-11');
      }
      // El uuid ya lo usó otra escuela: 409 (no es el posible duplicado de RN-12, que el servidor todavía no tiene).
      if (estado.uuidsDeOtraEscuela.has(cuerpo.operacionId)) {
        return problema(res, 409, 'Conflicto', 'El identificador de la operación ya fue usado.', pathname);
      }
      const conocidos = new Set(COPIA.alumnos.map((a) => a.id));
      if (cuerpo.partes.some((p) => !conocidos.has(String(p.alumnoId)))) {
        return problema(res, 404, 'No encontrado', 'Alguno de los alumnos no existe.', pathname);
      }

      const operacion = armarOperacion(cuerpo);
      estado.operaciones.set(cuerpo.operacionId, operacion);
      if (estado.cortarProxima) {
        // El pago ya quedó guardado, pero la respuesta nunca llega: se corta la conexión.
        estado.cortarProxima = false;
        return req.socket.destroy();
      }
      return responder(res, 201, operacion);
    }
    return responder(res, 404, { status: 404, title: 'No encontrado' }, 'application/problem+json');
  } catch (error) {
    return problema(res, 400, 'Pedido inválido', String(error), pathname);
  }
});

servidor.listen(PUERTO, () => console.log(`Servidor simulado en http://localhost:${PUERTO}`));
