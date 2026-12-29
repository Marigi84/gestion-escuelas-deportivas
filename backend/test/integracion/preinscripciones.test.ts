import type { Response } from 'supertest';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { ConflictoError } from '../../src/comun/errores.js';
import { type Celda, PlanillasDeGoogle } from '../../src/preinscripciones/planillas-de-google.js';
import type { Importacion, ListadoDePreinscripciones, Preinscripcion } from '../../src/preinscripciones/preinscripciones.esquemas.js';
import { respuesta, TITULOS } from '../planilla-de-prueba.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #63 y #65 (CU-05, CU-25). Google se reemplaza: cómo se leen las planillas se prueba en las unitarias.
const CLAVE = 'clave-de-las-tareas-para-las-pruebas';
const PLANILLA = 'a'.repeat(44);
const ENLACE = `https://docs.google.com/spreadsheets/d/${PLANILLA}/edit?gid=1#gid=1`;
const CUENTA = 'lectura@proyecto.iam.gserviceaccount.com';
const DNI_DE_ROSA = '20777777';
const SOFIA = respuesta({ Alergias: 'Penicilina' });
const BRUNO = respuesta({ 'Marca temporal': 46388.25, 'Nombre del alumno': 'Bruno', 'DNI del alumno': 55999888 });

/** Con el cuerpo como `unknown`, en lugar de `any`. */
const datosDe = (respondida: Response): { status: number; body: unknown } => ({ status: respondida.status, body: respondida.body as unknown });

describe('preinscripciones (#63, #65)', () => {
  let prueba: AplicacionDePrueba;
  let admin: Navegador;
  let filas: Celda[][];
  let leer: MockInstance<PlanillasDeGoogle['leer']>;

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar({ claveDeTareas: CLAVE, cuentaDeGoogle: { mail: CUENTA, clavePrivada: 'x' } });
    leer = vi.spyOn(prueba.app.get(PlanillasDeGoogle), 'leer').mockImplementation(() => Promise.resolve([TITULOS, ...filas]));
    // Rosa es tutora solo en otra escuela.
    await prueba.dueno.query(`
      insert into escuela (nombre, codigo, estado, fecha_alta) values ('Club Vecino', 'club-vecino', 'activa', '2026-01-01');
      insert into configuracion (escuela_id, dia_vencimiento, descuento_hermanos) values (2, 5, 0);
      insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena) values (null, false, 'activo', false, 'x', 0, true);
      insert into tutor (dni, usuario_id, nombre, apellido, telefono, mail) values ('${DNI_DE_ROSA}', (select max(id) from usuario), 'Rosa', 'Vecina', '011 5555-7777', 'rosa@vecina.test');
      insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio) values (2, '50999999', 'Pablo', 'Vecino', '2015-05-05', 'Otra calle 1');
      insert into alumno_tutor (alumno_id, tutor_id, escuela_id, parentesco) select a.id, t.id, 2, 'Madre' from alumno a, tutor t where a.dni = '50999999' and t.dni = '${DNI_DE_ROSA}';`);
  });
  afterAll(() => prueba?.detener());

  beforeEach(async () => {
    prueba.reiniciar();
    filas = [SOFIA, BRUNO];
    await prueba.dueno.query(`
      delete from preinscripcion; delete from auditoria; delete from sesion;
      update configuracion set planilla_id = null; update configuracion set planilla_id = '${PLANILLA}' where escuela_id = 1;`);
    admin = new Navegador(prueba.app);
    expect((await admin.ingresar()).status).toBe(201);
  });

  const importar = async (): Promise<Importacion> => {
    const { status, body } = datosDe(await admin.pedir('post', '/preinscripciones/importacion'));
    expect(status).toBe(200);
    return body as Importacion;
  };
  const listar = async (filtro = '', quien = admin): Promise<ListadoDePreinscripciones> => (await quien.pedir('get', `/preinscripciones${filtro}`)).body as ListadoDePreinscripciones;
  const consultar = async (id: string, quien = admin): Promise<Preinscripcion> => (await quien.pedir('get', `/preinscripciones/${id}`)).body as Preinscripcion;
  const idDe = async (nombre: string): Promise<string> => (await listar()).datos.find(({ alumno }) => alumno?.nombre === nombre)?.id ?? '';
  const contar = async (tabla: string): Promise<number> => Number((await prueba.dueno.query<{ n: string }>(`select count(*) as n from ${tabla}`)).rows[0]?.n);
  /** Lo que todavía hace la entrega siguiente (#64), directo en la base. */
  const rechazar = (id: string, dias: number): Promise<unknown> =>
    prueba.dueno.query(`update preinscripcion set estado = 'rechazada', resuelta_por = 2, resuelta_en = now() - make_interval(days => $2) where id = $1`, [id, dias]);

  describe('planilla de la escuela', () => {
    const conectar = (enlace: string): Promise<Response> => admin.pedir('put', '/preinscripciones/planilla', { enlace });

    it('se conecta con su enlace y dice con quién compartirla', async () => {
      await prueba.dueno.query('update configuracion set planilla_id = null');
      expect((await admin.pedir('get', '/preinscripciones/planilla')).body).toEqual({ enlace: null, cuenta: CUENTA });
      expect((await admin.pedir('post', '/preinscripciones/importacion')).status).toBe(409);
      expect((await conectar(ENLACE)).body).toEqual({ enlace: `https://docs.google.com/spreadsheets/d/${PLANILLA}`, cuenta: CUENTA });
      await conectar(ENLACE);
      expect((await prueba.acciones('escuela', '1')).map(({ accion }) => accion)).toEqual(['conectar_planilla']);
    });

    it('no se guarda si no se puede leer o le faltan preguntas', async () => {
      const otra = ENLACE.replaceAll('a'.repeat(44), 'b'.repeat(44));
      leer.mockResolvedValueOnce([['Marca temporal', 'Nombre']]);
      expect((await conectar(otra)).body).toMatchObject({ status: 422, codigo: 'RN-26' });
      leer.mockRejectedValueOnce(new ConflictoError('No tenemos permiso para ver la planilla.'));
      expect((await conectar(otra)).status).toBe(409);
      expect((await conectar('https://docs.google.com/forms/d/e/abc/viewform')).status).toBe(400);
      expect((await admin.pedir('get', '/preinscripciones/planilla')).body).toMatchObject({ enlace: expect.stringContaining(PLANILLA) as string });
    });

    it('una escuela no puede usar la planilla de otra', async () => {
      await prueba.dueno.query(`update configuracion set planilla_id = null; update configuracion set planilla_id = '${PLANILLA}' where escuela_id = 2;`);
      const { status, body } = datosDe(await conectar(ENLACE));
      expect([status, (body as { detail: string }).detail]).toEqual([409, 'Esa planilla ya la usa otra escuela. Cada escuela necesita la suya.']);
    });
  });

  describe('importación', () => {
    it('cada respuesta nueva queda pendiente, sin crear alumnos, y no entra dos veces (RN-25)', async () => {
      const alumnos = await contar('alumno');
      expect(await importar()).toEqual({ importadas: 2, conProblemas: [] });
      expect(await listar()).toMatchObject({
        total: 2, pendientes: 2,
        datos: [{ estado: 'pendiente', alumno: { nombre: 'Bruno', apellido: 'Inventada', categoria: 2015 }, alumnoId: null, resuelta: null }, { alumno: { nombre: 'Sofía' } }],
      });
      expect(await contar('alumno')).toBe(alumnos);
      filas = [BRUNO, SOFIA];
      expect(await importar()).toEqual({ importadas: 0, conProblemas: [] });
      expect((await prueba.acciones('escuela', '1')).map(({ accion }) => accion)).toEqual(['importar_preinscripciones']);
    });

    it('dos personas que importan a la vez no las duplican', async () => {
      const resultados = await Promise.all([importar(), importar(), importar()]);
      expect(resultados.reduce((suma, { importadas }) => suma + importadas, 0)).toBe(2);
      expect(await contar('preinscripcion')).toBe(2);
    });

    it('informa las que tienen problemas, importa las demás y, cuando se corrigen, entran', async () => {
      filas = [respuesta({ 'DNI del alumno': 'no sé' }), BRUNO];
      expect(await importar()).toEqual({ importadas: 1, conProblemas: [{ fila: 2, alumno: 'Sofía Inventada', problemas: ['DNI del alumno: el DNI tiene 7 u 8 números.'] }] });
      filas = [SOFIA, BRUNO];
      expect(await importar()).toEqual({ importadas: 1, conProblemas: [] });
    });

    it('una rechazada cuyos datos ya se borraron no vuelve a entrar', async () => {
      await importar();
      await rechazar(await idDe('Sofía'), 31);
      await correrTarea();
      expect(await importar()).toEqual({ importadas: 0, conProblemas: [] });
    });
  });

  describe('revisión', () => {
    it('muestra los datos, y en el listado no aparece nada de salud (RNF-10)', async () => {
      await importar();
      expect(JSON.stringify(await listar())).not.toMatch(/salud|penicilina|alergia/i);
      expect(await consultar(await idDe('Sofía'))).toMatchObject({
        recibidaEn: '2026-12-31T15:00:00+00:00',
        datos: { alumno: { dni: '55123456', fechaNacimiento: '2015-08-19' }, salud: { alergias: 'Penicilina', condicionesMedicas: null }, tutores: [{ dni: '30123456', parentesco: 'Madre' }] },
      });
    });

    it('avisa si ya están el alumno, el tutor u otra pendiente, y de otra escuela da solo el nombre (RN-29)', async () => {
      filas = [
        respuesta({ 'DNI del alumno': '50.111.111', 'DNI del tutor': '20111111', 'Nombre del segundo tutor': 'R', 'Apellido del segundo tutor': 'V', 'DNI del segundo tutor': DNI_DE_ROSA, 'Parentesco del segundo tutor': 'Tía', 'WhatsApp del segundo tutor': '1' }),
        respuesta({ 'Marca temporal': 46388, 'Nombre del alumno': 'Otra', 'DNI del alumno': 50111111 }),
        BRUNO,
      ];
      await importar();
      const { body } = datosDe(await admin.pedir('get', `/preinscripciones/${await idDe('Sofía')}/duplicados`));
      expect(body).toEqual({
        alumno: { id: '1', nombre: 'Tomás', apellido: 'Ejemplo', estado: 'activo' },
        tutores: [{ dni: '20111111', nombre: 'Laura', apellido: 'Ejemplo', enLaEscuela: true }, { dni: DNI_DE_ROSA, nombre: 'Rosa', apellido: 'Vecina', enLaEscuela: false }],
        pendientes: [{ id: await idDe('Otra'), nombre: 'Otra', apellido: 'Inventada', recibidaEn: '2027-01-01T03:00:00+00:00' }],
      });
      expect((await admin.pedir('get', `/preinscripciones/${await idDe('Bruno')}/duplicados`)).body).toEqual({ alumno: null, tutores: [], pendientes: [] });
      // El alumno de otra escuela no se informa.
      await prueba.dueno.query(`update preinscripcion set dni_alumno = '50999999', datos = jsonb_set(datos, '{alumno,dni}', '"50999999"') where id = ${await idDe('Bruno')}`);
      expect((await admin.pedir('get', `/preinscripciones/${await idDe('Bruno')}/duplicados`)).body).toMatchObject({ alumno: null });
    });

    it('se corrige mientras está pendiente, y la auditoría no guarda los datos', async () => {
      await importar();
      const id = await idDe('Sofía');
      const { datos } = await consultar(id);
      const corregidos = { ...datos, alumno: { ...datos?.alumno, dni: '55.000.111', nombre: 'Sofía Belén' } };
      expect((await admin.pedir('put', `/preinscripciones/${id}`, corregidos)).body).toMatchObject({ estado: 'pendiente', alumno: { nombre: 'Sofía Belén' }, datos: { alumno: { dni: '55000111' } } });
      expect((await prueba.dueno.query('select dni_alumno from preinscripcion where id = $1', [id])).rows).toEqual([{ dni_alumno: '55000111' }]);
      expect((await prueba.dueno.query('select accion, detalle from auditoria where entidad = $1', ['preinscripcion'])).rows).toEqual([{ accion: 'corregir_preinscripcion', detalle: null }]);
      // Después de corregirla, importar de nuevo no la trae otra vez con los datos viejos.
      expect(await importar()).toMatchObject({ importadas: 0 });

      expect((await admin.pedir('put', `/preinscripciones/${id}`, { ...corregidos, tutores: [] })).status).toBe(400);
      expect((await admin.pedir('put', `/preinscripciones/${id}`, { ...corregidos, alumno: { ...corregidos.alumno, fechaNacimiento: '2999-01-01' } })).status).toBe(422);
      await rechazar(id, 0);
      const { status, body } = datosDe(await admin.pedir('put', `/preinscripciones/${id}`, corregidos));
      expect([status, (body as { detail: string }).detail]).toEqual([409, 'La preinscripción ya está rechazada. Actualizá la página.']);
    });

    it('la de otra escuela no existe', async () => {
      await importar();
      const { datos } = await consultar(await idDe('Sofía'));
      const { rows } = await prueba.dueno.query<{ id: string }>(
        "insert into preinscripcion (escuela_id, recibida_en, estado, dni_alumno, datos) select 2, now(), 'pendiente', dni_alumno, datos from preinscripcion where dni_alumno = '55123456' returning id",
      );
      const id = rows[0]?.id ?? '';
      expect(await listar()).toMatchObject({ total: 2, pendientes: 2 });
      for (const respondida of [
        await admin.pedir('get', `/preinscripciones/${id}`), await admin.pedir('get', `/preinscripciones/${id}/duplicados`), await admin.pedir('put', `/preinscripciones/${id}`, datos ?? {}),
      ]) expect(respondida.status).toBe(404);
    });

    it('en modo soporte se consulta sin los datos de salud y no se importa ni se corrige (RN-43)', async () => {
      await importar();
      const id = await idDe('Sofía');
      const soporte = new Navegador(prueba.app);
      await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
      expect((await soporte.pedir('post', '/plataforma/escuelas/1/soporte')).status).toBeLessThan(300);
      const consulta = await consultar(id, soporte);
      expect(consulta.datos).toMatchObject({ alumno: { nombre: 'Sofía' }, salud: null });
      expect(JSON.stringify(consulta)).not.toContain('Penicilina');
      expect((await soporte.pedir('post', '/preinscripciones/importacion')).status).toBe(403);
      expect((await soporte.pedir('put', '/preinscripciones/planilla', { enlace: ENLACE })).status).toBe(403);
    });
  });

  const correrTarea = async (): Promise<unknown> => {
    const { status, body } = datosDe(await request(prueba.app.getHttpServer()).post('/api/v1/tareas/preinscripciones-rechazadas').set('Authorization', `Bearer ${CLAVE}`));
    expect(status).toBe(200);
    return body;
  };

  it('la tarea diaria borra los datos de las rechazadas hace 31 días y conserva los de 29 (#65, RN-27)', async () => {
    await importar();
    const [sofia, bruno] = [await idDe('Sofía'), await idDe('Bruno')];
    await rechazar(sofia, 31);
    await rechazar(bruno, 29);
    expect(await correrTarea()).toEqual({ borradas: 1 });
    expect(await correrTarea()).toEqual({ borradas: 0 });
    expect(await consultar(sofia)).toMatchObject({ estado: 'rechazada', alumno: null, datos: null, resuelta: { por: expect.any(String) as string } });
    expect((await listar('?estado=rechazada')).datos.map(({ id, alumno }) => [id, alumno?.nombre ?? null])).toEqual([[bruno, 'Bruno'], [sofia, null]]);
    expect((await request(prueba.app.getHttpServer()).post('/api/v1/tareas/preinscripciones-rechazadas')).status).toBe(401);
  });
});
