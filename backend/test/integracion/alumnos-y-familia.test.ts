import type { Response } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Categorias, FichaDeAlumno, ListadoDeAlumnos } from '../../src/alumnos/alumnos.esquemas.js';
import type { FichaDeTutor, ListadoDeTutores } from '../../src/tutores/tutores.esquemas.js';
import { AplicacionDePrueba } from './aplicacion-de-prueba.js';
import { Navegador, SUPERADMIN_DE_PRUEBA } from './sesion-de-prueba.js';

// Criterios de #58 y #62 (CU-07, CU-08, CU-20). La escuela 1 es la de los datos ficticios: seis alumnos y tres tutores.
// La 2 se crea acá, con un alumno (Pablo) y su tutora (Rosa), que no están en la 1.
const [TOMAS, JULIA, BRUNO, CAMILA, LUCAS] = ['1', '2', '3', '4', '5'];
const [LAURA, MARTIN] = ['1', '2'];
const DNI_DE_ROSA = '20777777';
const DATOS = { nombre: 'Nora', apellido: 'Nueva', telefono: '011 5555-0909', mail: null, telefonoEmergencia: '011 5555-0910' };

describe('alumnos, tutores y grupos familiares (#58, #62)', () => {
  let prueba: AplicacionDePrueba;
  let admin: Navegador;
  let pablo = '';
  let rosa = '';

  beforeAll(async () => {
    prueba = await AplicacionDePrueba.levantar();
    await prueba.dueno.query(`
      insert into escuela (nombre, codigo, estado, fecha_alta) values ('Club Vecino', 'club-vecino', 'activa', '2026-01-01');
      insert into configuracion (escuela_id, dia_vencimiento, descuento_hermanos) values (2, 5, 0);
      insert into usuario (mail, mail_verificado, estado, es_superadmin, contrasena_hash, intentos_fallidos, debe_cambiar_contrasena)
        values (null, false, 'activo', false, 'x', 0, true);`);
    const una = async (sql: string): Promise<string> => (await prueba.dueno.query<{ id: string }>(sql)).rows[0]?.id ?? '';
    pablo = await una(`insert into alumno (escuela_id, dni, nombre, apellido, fecha_nacimiento, domicilio)
      values (2, '50999999', 'Pablo', 'Vecino', '2015-05-05', 'Otra calle 1') returning id`);
    rosa = await una(`insert into tutor (dni, usuario_id, nombre, apellido, telefono, mail)
      values ('${DNI_DE_ROSA}', (select max(id) from usuario), 'Rosa', 'Vecina', '011 5555-7777', 'rosa@vecina.test') returning id`);
  });
  afterAll(() => prueba?.detener());

  beforeEach(async () => {
    prueba.reiniciar();
    // Como en V100: Laura es la madre de Tomás y Julia, que son hermanos; Martín, el padre de Bruno y Mía; Sofía, la madre de Camila y Lucas.
    await prueba.dueno.query(`
      delete from alumno_tutor;
      insert into alumno_tutor (alumno_id, tutor_id, escuela_id, parentesco) values
        (1, 1, 1, 'Madre'), (2, 1, 1, 'Madre'), (3, 2, 1, 'Padre'), (6, 2, 1, 'Padre'), (4, 3, 1, 'Madre'), (5, 3, 1, 'Madre'), (${pablo}, ${rosa}, 2, 'Madre');
      update alumno set grupo_familiar_id = null;
      delete from grupo_familiar;
      with g as (insert into grupo_familiar (escuela_id) values (1) returning id) update alumno set grupo_familiar_id = g.id from g where alumno.id in (1, 2);
      update tutor set telefono = '011 5555-0101', mail = 'laura@correo-demo.test', telefono_emergencia = null where id = 1;
      delete from sesion;`);
    admin = new Navegador(prueba.app);
    expect((await admin.ingresar()).status).toBe(201);
  });

  const alumnos = async (filtro = ''): Promise<ListadoDeAlumnos> => {
    const respuesta = await admin.pedir('get', `/alumnos${filtro}`);
    expect(respuesta.status).toBe(200);
    return respuesta.body as ListadoDeAlumnos;
  };
  const nombres = async (filtro = ''): Promise<string[]> => (await alumnos(filtro)).datos.map(({ nombre }) => nombre);
  const ficha = async (id: string): Promise<FichaDeAlumno> => (await admin.pedir('get', `/alumnos/${id}`)).body as FichaDeAlumno;
  const vincular = (id: string, dni: string, datos: object | null = null): Promise<Response> =>
    admin.pedir('post', `/alumnos/${id}/tutores`, { dni, parentesco: 'Tía', datos });
  const hermanos = (id: string, alumnoId: string): Promise<Response> => admin.pedir('post', `/alumnos/${id}/hermanos`, { alumnoId });
  const grupos = async (): Promise<number> => Number((await prueba.dueno.query<{ n: string }>('select count(*) as n from grupo_familiar')).rows[0]?.n);

  describe('listado de alumnos', () => {
    it('trae solo los de la escuela, por apellido, con su categoría y sus tutores, y sin datos de salud', async () => {
      const { datos, total } = await alumnos();
      expect(total).toBe(6);
      expect(datos.map(({ apellido, nombre }) => `${apellido} ${nombre}`)).toEqual([
        'Ejemplo Julia', 'Ejemplo Tomás', 'Muestra Bruno', 'Muestra Mía', 'Prueba Camila', 'Prueba Lucas',
      ]);
      expect(datos[1]).toEqual({ id: TOMAS, nombre: 'Tomás', apellido: 'Ejemplo', dni: '50111111', categoria: 2015, estado: 'activo', tutores: [{ id: LAURA, nombre: 'Laura', apellido: 'Ejemplo' }] });
      // Camila tiene una alergia cargada: no aparece ni en el listado ni en su ficha (RNF-10).
      expect(JSON.stringify([datos, await ficha(CAMILA)])).not.toMatch(/salud|alergia|penicilina|apto/i);
    });

    it.each([
      ['?estado=activo&texto=prueba', ['Camila']],
      ['?estado=baja', ['Lucas']],
      ['?categoria=2015', ['Tomás', 'Bruno']],
      ['?texto=TOMAS', ['Tomás']],
      ['?texto=ejemplo%20juli', ['Julia']],
      ['?texto=50.333.333', ['Bruno']],
      ['?texto=laura%20ejemplo', ['Julia', 'Tomás']],
      ['?texto=%25', []],
      ['?texto=pablo', []],
      ['?tamano=2&pagina=1', ['Bruno', 'Mía']],
      ['?pagina=9', []],
    ])('%s', async (filtro, esperados) => {
      expect(await nombres(filtro)).toEqual(esperados);
    });

    it('rechaza un filtro que no es válido', async () => {
      expect((await admin.pedir('get', '/alumnos?categoria=abc')).status).toBe(400);
      expect((await admin.pedir('get', '/alumnos?estado=otro')).status).toBe(400);
    });

    it('cuenta los activos de cada categoría', async () => {
      expect((await admin.pedir('get', '/categorias')).body as Categorias).toEqual({
        categorias: [{ categoria: 2014, activos: 0 }, { categoria: 2015, activos: 2 }, { categoria: 2016, activos: 2 }, { categoria: 2017, activos: 1 }],
      });
    });

    it('un alumno de otra escuela responde igual que uno que no existe', async () => {
      const [ajeno, inexistente] = [await admin.pedir('get', `/alumnos/${pablo}`), await admin.pedir('get', '/alumnos/999999')];
      expect([ajeno.status, inexistente.status]).toEqual([404, 404]);
      expect((ajeno.body as { detail: string }).detail).toBe((inexistente.body as { detail: string }).detail);
    });
  });

  describe('tutores', () => {
    it('busca por sus datos o por los de sus alumnos, y solo a los de la escuela', async () => {
      const buscar = async (texto: string): Promise<string[]> =>
        ((await admin.pedir('get', `/tutores?texto=${texto}`)).body as ListadoDeTutores).datos.map(({ nombre }) => nombre);
      expect(await buscar('')).toEqual(['Laura', 'Martín', 'Sofía']);
      expect(await buscar('martin')).toEqual(['Martín']);
      expect(await buscar('julia')).toEqual(['Laura']);
      expect(await buscar('rosa')).toEqual([]);
      expect((await admin.pedir('get', `/tutores/${rosa}`)).status).toBe(404);
    });

    it('corrige sus datos y queda en la auditoría', async () => {
      const cambios = { nombre: 'Laura', apellido: 'Ejemplo', telefono: '011 5555-9999', mail: null, telefonoEmergencia: '011 5555-8888' };
      const respuesta = await admin.pedir('put', `/tutores/${LAURA}`, cambios);
      expect(respuesta.status).toBe(200);
      expect(respuesta.body as FichaDeTutor).toMatchObject({ ...cambios, dni: '20111111', alumnos: [{ nombre: 'Julia', parentesco: 'Madre' }, { nombre: 'Tomás' }] });
      expect((await prueba.acciones('tutor', LAURA ?? '')).at(-1)).toEqual({ accion: 'modificar_tutor', usuario_id: '2', escuela_id: '1' });
      expect((await admin.pedir('put', `/tutores/${rosa}`, cambios)).status).toBe(404);
    });

    it('de uno de otra escuela muestra solo el nombre y el apellido, y la consulta queda registrada', async () => {
      const identificar = async (dni: string): Promise<unknown> => (await admin.pedir('post', '/tutores/busqueda-por-dni', { dni })).body;
      expect(await identificar('20.777.777')).toEqual({ tutor: { nombre: 'Rosa', apellido: 'Vecina', enLaEscuela: false } });
      expect((await prueba.acciones('tutor', rosa)).at(-1)?.accion).toBe('consultar_tutor_de_otra_escuela');
      expect(await identificar('20111111')).toEqual({ tutor: { nombre: 'Laura', apellido: 'Ejemplo', enLaEscuela: true } });
      expect(await identificar('29888888')).toEqual({ tutor: null });
      expect((await admin.pedir('post', '/tutores/busqueda-por-dni', { dni: '12ab' })).status).toBe(400);
    });

    it('vincula al de otra escuela sin duplicarlo', async () => {
      const respuesta = await vincular(BRUNO ?? '', '20 777 777');
      expect(respuesta.status).toBe(201);
      expect((respuesta.body as FichaDeAlumno).tutores.map(({ id, parentesco }) => [id, parentesco])).toEqual([[MARTIN, 'Padre'], [rosa, 'Tía']]);
      // De Rosa se ve a Bruno, no a su hijo de la otra escuela.
      expect(((await admin.pedir('get', `/tutores/${rosa}`)).body as FichaDeTutor).alumnos.map(({ nombre }) => nombre)).toEqual(['Bruno']);
      expect((await vincular(BRUNO ?? '', DNI_DE_ROSA)).status).toBe(409);
    });

    it('crea uno nuevo con su usuario, que tiene que cambiar la contraseña', async () => {
      const respuesta = await vincular(BRUNO ?? '', '29.123.456', DATOS);
      expect(respuesta.status).toBe(201);
      expect((respuesta.body as FichaDeAlumno).tutores.map(({ nombre }) => nombre)).toContain('Nora');
      const { rows } = await prueba.dueno.query('select t.dni, t.telefono_emergencia, u.debe_cambiar_contrasena from tutor t join usuario u on u.id = t.usuario_id where t.nombre = $1', ['Nora']);
      expect(rows).toEqual([{ dni: '29123456', telefono_emergencia: DATOS.telefonoEmergencia, debe_cambiar_contrasena: true }]);
    });

    it('avisa si el DNI ya existe y se mandan datos, o si no existe y no se mandan', async () => {
      expect((await vincular(BRUNO ?? '', DNI_DE_ROSA, DATOS)).status).toBe(409);
      expect((await vincular(BRUNO ?? '', '29000001')).status).toBe(409);
      expect((await vincular(pablo, '20111111')).status).toBe(404);
    });

    it('dos altas a la vez del mismo DNI dejan un solo tutor', async () => {
      const estados = (await Promise.all([vincular(BRUNO ?? '', '29555555', DATOS), vincular(CAMILA ?? '', '29555555', DATOS)])).map(({ status }) => status);
      expect(estados.sort()).toEqual([201, 409]);
    });

    it('desvincula, pero nunca deja al alumno sin tutores, ni con dos pedidos a la vez', async () => {
      const desvincular = (tutorId: string): Promise<Response> => admin.pedir('delete', `/alumnos/${BRUNO}/tutores/${tutorId}`);
      expect(await desvincular(MARTIN ?? '')).toMatchObject({ status: 422, body: { codigo: 'RN-26' } });
      await vincular(BRUNO ?? '', DNI_DE_ROSA);
      const estados = (await Promise.all([desvincular(MARTIN ?? ''), desvincular(rosa)])).map(({ status }) => status);
      expect(estados.sort()).toEqual([200, 422]);
      expect((await ficha(BRUNO ?? '')).tutores).toHaveLength(1);
      expect((await desvincular(LAURA ?? '')).status).toBe(404);
    });
  });

  describe('grupo familiar', () => {
    it('suma un hermano al grupo que ya existe', async () => {
      const respuesta = await hermanos(BRUNO ?? '', TOMAS ?? '');
      expect(respuesta.status).toBe(200);
      expect((respuesta.body as FichaDeAlumno).hermanos.map(({ nombre }) => nombre)).toEqual(['Tomás', 'Julia']);
      expect(await grupos()).toBe(1);
      expect((await hermanos(JULIA ?? '', BRUNO ?? '')).status).toBe(409);
    });

    it('crea el grupo si ninguno tenía, y une dos grupos', async () => {
      expect(((await hermanos(CAMILA ?? '', LUCAS ?? '')).body as FichaDeAlumno).hermanos).toMatchObject([{ nombre: 'Lucas', estado: 'baja' }]);
      expect(await grupos()).toBe(2);
      expect(((await hermanos(CAMILA ?? '', JULIA ?? '')).body as FichaDeAlumno).hermanos).toHaveLength(3);
      expect(await grupos()).toBe(1);
      expect((await ficha(TOMAS ?? '')).hermanos).toHaveLength(3);
    });

    it('al quitar a uno de dos, no queda un grupo de uno solo', async () => {
      expect(((await admin.pedir('delete', `/alumnos/${TOMAS}/grupo-familiar`)).body as FichaDeAlumno).hermanos).toEqual([]);
      expect((await ficha(JULIA ?? '')).hermanos).toEqual([]);
      expect(await grupos()).toBe(0);
      expect((await admin.pedir('delete', `/alumnos/${TOMAS}/grupo-familiar`)).status).toBe(409);
    });

    it('no acepta al mismo alumno ni a uno de otra escuela', async () => {
      expect((await hermanos(TOMAS ?? '', TOMAS ?? '')).status).toBe(409);
      expect((await hermanos(TOMAS ?? '', pablo)).status).toBe(404);
    });
  });

  it('en modo soporte se consulta, pero no se modifica ni se busca por DNI', async () => {
    const soporte = new Navegador(prueba.app);
    await soporte.ingresar(SUPERADMIN_DE_PRUEBA);
    await prueba.dueno.query("update escuela set fecha_alta = '2026-01-01' where id = 1");
    expect((await soporte.pedir('post', '/plataforma/escuelas/1/soporte')).status).toBeLessThan(300);
    expect((await soporte.pedir('get', '/alumnos')).status).toBe(200);
    expect((await soporte.pedir('post', '/tutores/busqueda-por-dni', { dni: DNI_DE_ROSA })).status).toBe(403);
    expect((await soporte.pedir('post', `/alumnos/${BRUNO}/hermanos`, { alumnoId: TOMAS })).status).toBe(403);
  });
});
