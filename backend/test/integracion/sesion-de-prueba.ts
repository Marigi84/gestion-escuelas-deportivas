import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { encabezadosCsrf } from './csrf-de-prueba.js';

/** El administrador de los datos ficticios (V100). */
export const ADMIN_DE_PRUEBA = { mail: 'admin@escuela-demo.test', contrasena: 'demo1234' };

/** El superadministrador de los datos ficticios (V100). */
export const SUPERADMIN_DE_PRUEBA = { mail: 'soporte@plataforma-demo.test', contrasena: 'demo1234' };

/** Un navegador de prueba: guarda las cookies y manda el token CSRF, como la aplicación web. */
export class Navegador {
  private readonly cookies = new Map<string, string>();

  constructor(private readonly app: INestApplication<App>) {}

  async pedir(metodo: 'get' | 'post' | 'put' | 'delete', ruta: string, cuerpo?: object): Promise<request.Response> {
    const pedido = request(this.app.getHttpServer())[metodo](`/api/v1${ruta}`);
    if (metodo !== 'get') pedido.set('X-CSRF-Token', await this.tokenCsrf());
    if (this.cookies.size > 0) pedido.set('Cookie', this.encabezadoCookie());
    const respuesta = await (cuerpo ? pedido.send(cuerpo) : pedido);
    this.guardarCookies(respuesta);
    return respuesta;
  }

  /** Manda un archivo como un formulario, en el campo `archivo`. */
  async subir(ruta: string, contenido: Buffer, nombre: string): Promise<request.Response> {
    return request(this.app.getHttpServer())
      .put(`/api/v1${ruta}`)
      .set('X-CSRF-Token', await this.tokenCsrf())
      .set('Cookie', this.encabezadoCookie())
      .attach('archivo', contenido, nombre);
  }

  /** Inicia sesión y, si se indica, elige la escuela. */
  async ingresar(datos: { mail: string; contrasena: string } = ADMIN_DE_PRUEBA, escuela?: string): Promise<request.Response> {
    const respuesta = await this.pedir('post', '/sesion', datos);
    return escuela === undefined ? respuesta : this.pedir('post', '/sesion', { escuela });
  }

  cookie(nombre: string): string | undefined {
    return this.cookies.get(nombre);
  }

  ponerCookie(nombre: string, valor: string): void {
    this.cookies.set(nombre, valor);
  }

  private async tokenCsrf(): Promise<string> {
    const guardado = this.cookies.get('__Host-csrf');
    if (guardado !== undefined) return guardado;
    const { Cookie, 'X-CSRF-Token': token } = await encabezadosCsrf(this.app);
    this.cookies.set(Cookie.split('=')[0] ?? '', token);
    return token;
  }

  private encabezadoCookie(): string {
    return [...this.cookies].map(([nombre, valor]) => `${nombre}=${valor}`).join('; ');
  }

  private guardarCookies(respuesta: request.Response): void {
    for (const cookie of respuesta.get('Set-Cookie') ?? []) {
      const [nombre = '', valor = ''] = (cookie.split(';')[0] ?? '').split('=');
      if (valor === '') this.cookies.delete(nombre);
      else this.cookies.set(nombre, valor);
    }
  }
}
