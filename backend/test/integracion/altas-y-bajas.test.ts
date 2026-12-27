import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FichaDeAlumno } from '../../src/alumnos/alumnos.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { Navegador } from './sesion-de-prueba.js';

// Criterios de #59 y #60 (CU-06, CU-08) y casos PR-DNI-01 a PR-DNI-06, con los datos ficticios de la escuela 1.
const [JULIA, LUCAS] = ['2', '5'];
const DIA = 24 * 60 * 60 * 1000;
const NORA = { dni: '29123456', parentesco: 'Madre', datos: { nombre: 'Nora', apellido: 'Nueva', telefono: '011 5555-0909', mail: null, telefonoEmergencia: null } };
const LAURA = { dni: '20111111', parentesco: 'Tía', datos: null };
const DATOS = { dni: '51.234.567', nombre: 'Nico', apellido: 'Nuevo', fechaNacimiento: '2016-06-01', domicilio: 'Calle Falsa 456', escuelaAsiste: null, observaciones: null };
const ALTA = { ...DATOS, tutores: [NORA, LAURA], hermanoId: null as string | null };

describe('alta, datos, baja y reactivación de alumnos (#59, #60)', () => {
  let prueba: AplicacionDePrueba;
  let admin: Navegador;

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar();
    // Los períodos de V100 son de 2027: se pasan a un año antes de hoy, para poder cerrarlos.
    await prueba.dueno.query("update permanencia set fecha_alta = current_date - 365, fecha_baja = case when fecha_baja is not null then current_date - 30 end");
  });
  afterAll(() => prueba?.detener());
  beforeEach(async () => {
    prueba.reiniciar();
    await prueba.dueno.query('delete from sesion');
    admin = new Navegador(prueba.app);
    expect((await admin.ingresar()).status).toBe(201);
  });

  const contar = async (tabla: string): Promise<number> => Number((await prueba.dueno.query<{ n: string }>(`select count(*) as n from ${tabla}`)).rows[0]?.n);
  const cantidades = async (): Promise<number[]> => {
    const totales = [];
    for (const tabla of ['alumno', 'permanencia', 'tutor', 'alumno_tutor', 'usuario', 'auditoria']) totales.push(await contar(tabla));
    return totales;
  };
  const alta = (cambios: object = {}): Promise<Response> => admin.pedir('post', '/alumnos', { ...ALTA, ...cambios });
  const nuevo = async (dni: string): Promise<FichaDeAlumno> => {
    const respuesta = await alta({ dni, tutores: [LAURA] });
    expect(respuesta.status).toBe(201);
    return respuesta.body as FichaDeAlumno;
  };

  it('crea juntos el alumno, su permanencia, sus tutores y su grupo de hermanos', async () => {
    const respuesta = await alta({ hermanoId: JULIA });
    expect(respuesta.status).toBe(201);
    const ficha = respuesta.body as FichaDeAlumno;
    expect(ficha).toMatchObject({ dni: '51234567', nombre: 'Nico', categoria: 2016, estado: 'activo', fechaNacimiento: '2016-06-01', deuda: { total: '0.00', aFavor: '0.00' } });
    expect(ficha.tutores.map(({ nombre }) => nombre)).toEqual(['Laura', 'Nora']);
    expect(ficha.hermanos.map(({ nombre }) => nombre)).toEqual(['Tomás', 'Julia']);
    expect(ficha.permanencias).toMatchObject([{ fechaBaja: null, motivoBaja: null }]);
    expect((await prueba.acciones('alumno', ficha.id)).map(({ accion }) => accion)).toEqual(['dar_de_alta', 'vincular_tutor', 'vincular_tutor', 'agregar_hermano']);
  });

  it.each([
    ['un tutor que no existe, sin sus datos', { dni: '52000001', tutores: [NORA, { ...LAURA, dni: '29000009' }] }, 409],
    ['un hermano que no existe', { dni: '52000001', tutores: [{ ...NORA, dni: '29000008' }], hermanoId: '999999' }, 404],
    ['un DNI que ya está en la escuela (con puntos)', { dni: '50.555.555' }, 409],
    ['sin tutores', { tutores: [] }, 400],
    ['el mismo tutor dos veces', { tutores: [LAURA, { ...LAURA, dni: '20.111.111' }] }, 400],
    ['nacido mañana', { dni: '52000001', fechaNacimiento: '2090-01-01' }, 422],
    ['una fecha que no existe', { fechaNacimiento: '2016-02-30' }, 400],
    ['sin domicilio', { domicilio: ' ' }, 400],
    ['DNI de 6 números (PR-DNI-03)', { dni: '123456' }, 400],
    ['DNI de 9 números (PR-DNI-04)', { dni: '123456789' }, 400],
    ['DNI con letras (PR-DNI-05)', { dni: '1234567X' }, 400],
  ])('si falla, no queda nada: %s', async (_, cambios, estado) => {
    const antes = await cantidades();
    expect((await alta(cambios)).status).toBe(estado);
    expect(await cantidades()).toEqual(antes);
  });

  it('antes del alta dice si ya está cargado y en qué estado', async () => {
    const identificar = async (dni: string): Promise<unknown> => (await admin.pedir('post', '/alumnos/busqueda-por-dni', { dni })).body;
    expect(await identificar('50 555 555')).toEqual({ alumno: { id: LUCAS, nombre: 'Lucas', apellido: 'Prueba', estado: 'baja' } });
    expect(await identificar('1234567')).toEqual({ alumno: null });
  });

  it('dos altas a la vez del mismo DNI dejan un solo alumno', async () => {
    const estados = (await Promise.all([alta({ dni: '52000002', tutores: [LAURA] }), alta({ dni: '52000002', tutores: [LAURA] })])).map(({ status }) => status);
    expect(estados.sort()).toEqual([201, 409]);
  });

  it('dos altas a la vez con el mismo hermano quedan en un solo grupo', async () => {
    const estados = (await Promise.all(['52000003', '52000004'].map((dni) => alta({ dni, tutores: [LAURA], hermanoId: '4' })))).map(({ status }) => status);
    expect(estados).toEqual([201, 201]);
    expect(((await admin.pedir('get', '/alumnos/4')).body as FichaDeAlumno).hermanos).toHaveLength(2);
  });

  it('corrige los datos; la auditoría guarda qué cambió, sin el texto de las observaciones', async () => {
    const { id } = await nuevo('52000005');
    const cambios = { ...DATOS, dni: '52000006', fechaNacimiento: '2015-01-31', observaciones: 'Es asmático' };
    expect((await admin.pedir('put', `/alumnos/${id}`, cambios)).body).toMatchObject({ dni: '52000006', categoria: 2015, observaciones: 'Es asmático' });
    const { rows } = await prueba.dueno.query("select detalle from auditoria where entidad = 'alumno' and entidad_id = $1 and accion = 'modificar_alumno'", [id]);
    expect(rows).toEqual([{ detalle: { dni: { antes: '52000005', despues: '52000006' }, fechaNacimiento: { antes: '2016-06-01', despues: '2015-01-31' }, observaciones: 'modificadas' } }]);
    expect((await admin.pedir('put', `/alumnos/${id}`, { ...cambios, dni: '50111111' })).status).toBe(409);
    expect((await admin.pedir('put', '/alumnos/999999', cambios)).status).toBe(404);
  });

  it('la baja pide el motivo y conserva la deuda, los tutores y el historial (RN-32, RN-35)', async () => {
    const antes = (await admin.pedir('get', '/alumnos/3')).body as FichaDeAlumno;
    expect(antes.deuda).toEqual({ total: '27000.00', aFavor: '0.00' });
    expect((await admin.pedir('post', '/alumnos/3/baja', { motivo: ' ' })).status).toBe(400);
    const respuesta = await admin.pedir('post', '/alumnos/3/baja', { motivo: 'Se mudó' });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toMatchObject({ estado: 'baja', deuda: antes.deuda, tutores: antes.tutores, permanencias: [{ motivoBaja: 'Se mudó' }] });
    expect((await admin.pedir('post', '/alumnos/3/baja', { motivo: 'Otra vez' })).status).toBe(409);
    expect((await prueba.acciones('alumno', '3')).at(-1)?.accion).toBe('dar_de_baja');
  });

  it('al reactivar vuelve con sus datos y su deuda, y empieza otra permanencia (RN-34)', async () => {
    const respuesta = await admin.pedir('post', `/alumnos/${LUCAS}/reactivacion`);
    expect(respuesta.status).toBe(200);
    const ficha = respuesta.body as FichaDeAlumno;
    expect(ficha).toMatchObject({ estado: 'activo', nombre: 'Lucas', permanencias: [{ fechaBaja: null }, { motivoBaja: 'Cambió de horario de colegio' }] });
    expect(Number(ficha.deuda.total)).toBeGreaterThan(0);
    expect((await admin.pedir('post', `/alumnos/${LUCAS}/reactivacion`)).status).toBe(409);
  });

  it('reactivar el mismo día deshace la baja; al día siguiente abre otro período', async () => {
    const { id } = await nuevo('52000007');
    const accion = async (cual: string, datos?: object): Promise<FichaDeAlumno> => (await admin.pedir('post', `/alumnos/${id}/${cual}`, datos)).body as FichaDeAlumno;
    await accion('baja', { motivo: 'Por error' });
    expect((await accion('reactivacion')).permanencias).toMatchObject([{ fechaBaja: null, motivoBaja: null }]);
    await accion('baja', { motivo: 'Dejó' });
    prueba.adelanto += DIA;
    await prueba.dueno.query('delete from sesion');
    await admin.ingresar();
    expect((await accion('reactivacion')).permanencias).toMatchObject([{ fechaBaja: null }, { motivoBaja: 'Dejó' }]);
  });
});
