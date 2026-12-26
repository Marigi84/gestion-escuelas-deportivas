import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { CONFIGURACION, type Configuracion } from '../../src/comun/configuracion.js';
import { RelojDeNegocio } from '../../src/comun/reloj-de-negocio.js';
import { configurarAplicacion } from '../../src/configurar-aplicacion.js';
import { DEMORA_MINIMA } from '../../src/contrasena/contrasenas.service.js';
import { CorreoService, type Mensaje } from '../../src/correo/correo.service.js';
import { type BaseDePrueba, levantarBase } from './base-de-prueba.js';

/** La aplicación completa sobre una base propia, con un reloj que se adelanta y los mails guardados en lugar de enviados. */
export class AplicacionDePrueba {
  adelanto = 0;
  enviados: Mensaje[] = [];
  correoCaido = false;

  private constructor(
    private readonly base: BaseDePrueba,
    /** Conexión del dueño, que ve todas las escuelas: para preparar datos y comprobar. */
    readonly dueno: Client,
  ) {}

  app!: INestApplication<App>;

  static async levantar(configuracion: Partial<Configuracion> = {}, demoraMinima = 0): Promise<AplicacionDePrueba> {
    const base = await levantarBase();
    const dueno = new Client({ connectionString: base.urlDueno });
    await dueno.connect();
    const prueba = new AplicacionDePrueba(base, dueno);
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONFIGURACION)
      .useValue({ entorno: 'produccion', urlBaseDeDatos: base.urlApp, urlDeLaApp: 'https://app.ejemplo.test', ...configuracion })
      .overrideProvider(RelojDeNegocio)
      .useValue(new RelojDeNegocio(() => new Date(Date.now() + prueba.adelanto)))
      .overrideProvider(DEMORA_MINIMA)
      .useValue(demoraMinima)
      .overrideProvider(CorreoService)
      .useValue({
        enviar: (mensaje: Mensaje) => {
          if (prueba.correoCaido) return Promise.reject(new Error('Resend respondió 500.'));
          prueba.enviados.push(mensaje);
          return Promise.resolve();
        },
      })
      .compile();
    prueba.app = modulo.createNestApplication({ logger: false });
    configurarAplicacion(prueba.app);
    await prueba.app.init();
    return prueba;
  }

  reiniciar(): void {
    this.adelanto = 0;
    this.enviados = [];
    this.correoCaido = false;
  }

  avanzarHoras(horas: number): void {
    this.adelanto += horas * 60 * 60_000;
  }

  /** El token del último enlace enviado a ese mail. */
  tokenPara(mail: string): string {
    const direccion = this.enviados.filter((mensaje) => mensaje.para === mail).at(-1)?.boton?.direccion;
    if (!direccion) throw new Error(`No se envió ningún enlace a ${mail}.`);
    return direccion.split('/').at(-1) ?? '';
  }

  async acciones(entidad: string, id: string): Promise<{ accion: string; usuario_id: string; escuela_id: string | null }[]> {
    return (
      await this.dueno.query<{ accion: string; usuario_id: string; escuela_id: string | null }>(
        'select accion, usuario_id, escuela_id from auditoria where entidad = $1 and entidad_id = $2 order by id',
        [entidad, id],
      )
    ).rows;
  }

  async detener(): Promise<void> {
    await this.app.close();
    await this.dueno.end();
    await this.base.contenedor.stop();
  }
}
