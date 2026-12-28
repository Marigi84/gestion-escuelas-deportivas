import { Inject, Injectable, Logger } from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import { CONFIGURACION, type Configuracion, type ConfiguracionDeArchivos } from '../comun/configuracion.js';
import { ServicioNoDisponibleError } from '../comun/errores.js';

const ESPERA_MAXIMA = 15_000;
/** Cuántos se borran a la vez al vaciar una carpeta. */
const BORRADOS_A_LA_VEZ = 10;
/** Cada listado trae hasta 1000 archivos. Con este tope, si el almacenamiento no los borra de verdad, falla en lugar de seguir para siempre. */
const LISTADOS_POR_CARPETA = 20;

/** Archivos en un depósito privado compatible con S3 (ADR-013). En la base queda solo la ruta de cada uno. */
@Injectable()
export class ArchivosService {
  private readonly registro = new Logger(ArchivosService.name);
  private readonly archivos: ConfiguracionDeArchivos | undefined;
  private readonly cliente: AwsClient | undefined;

  constructor(@Inject(CONFIGURACION) { archivos }: Configuracion) {
    this.archivos = archivos;
    this.cliente = archivos && new AwsClient({ accessKeyId: archivos.claveId, secretAccessKey: archivos.clave, service: 's3', retries: 2 });
  }

  async guardar(ruta: string, contenido: Buffer, tipo: string): Promise<void> {
    await this.pedir('PUT', ruta, { body: new Uint8Array(contenido), headers: { 'Content-Type': tipo } });
  }

  async leer(ruta: string): Promise<Buffer> {
    return Buffer.from(await (await this.pedir('GET', ruta)).arrayBuffer());
  }

  /** El depósito guarda la versión borrada 30 días más, como los respaldos de la base. */
  async borrar(ruta: string): Promise<void> {
    await this.pedir('DELETE', ruta);
  }

  /** Para un archivo que ya nadie usa: que quede sin borrar no es motivo para que falle el pedido. */
  async borrarSinFallar(ruta: string): Promise<void> {
    try {
      await this.borrar(ruta);
    } catch (error) {
      this.registro.warn(`Quedó sin borrar ${ruta}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Borra todos los archivos de una carpeta. Si alguno falla, falla; se puede volver a llamar. */
  async borrarCarpeta(carpeta: string): Promise<void> {
    // La barra final importa: sin ella, la carpeta de la escuela 1 incluiría la de la 10.
    const consulta = new URLSearchParams({ 'list-type': '2', prefix: `${carpeta}/` });
    for (let i = 0; i < LISTADOS_POR_CARPETA; i += 1) {
      const listado = await (await this.pedir('GET', `?${consulta.toString()}`)).text();
      if (!listado.includes('<ListBucketResult')) throw new Error('El almacenamiento respondió algo que no es un listado.');
      // Las rutas las arma este backend, con letras, números, guiones y barras: no hay nada que decodificar.
      const rutas = [...listado.matchAll(/<Key>([^<]+)<\/Key>/g)].map(([, ruta = '']) => ruta);
      if (rutas.length === 0) return;
      for (let j = 0; j < rutas.length; j += BORRADOS_A_LA_VEZ) {
        await Promise.all(rutas.slice(j, j + BORRADOS_A_LA_VEZ).map((ruta) => this.borrar(ruta)));
      }
    }
    throw new Error(`Siguen quedando archivos en ${carpeta}.`);
  }

  /** Una dirección que deja bajar ese archivo sin sesión, hasta que vence. */
  async enlaceTemporal(ruta: string, segundos: number, nombre: string): Promise<string> {
    const { cliente, direccion } = this.ubicar(ruta);
    const url = new URL(direccion);
    url.searchParams.set('X-Amz-Expires', String(segundos));
    url.searchParams.set('response-content-disposition', `inline; filename="${nombre}"`);
    url.searchParams.set('response-cache-control', 'no-store');
    return (await cliente.sign(url, { aws: { signQuery: true } })).url;
  }

  private ubicar(ruta: string): { cliente: AwsClient; direccion: string } {
    if (!this.archivos || !this.cliente) throw new ServicioNoDisponibleError('La carga de archivos todavía no está configurada.');
    return { cliente: this.cliente, direccion: `${this.archivos.endpoint.replace(/\/$/, '')}/${this.archivos.deposito}/${ruta}` };
  }

  private async pedir(metodo: string, ruta: string, opciones: RequestInit = {}): Promise<Response> {
    const { cliente, direccion } = this.ubicar(ruta);
    const respuesta = await cliente.fetch(direccion, { ...opciones, method: metodo, signal: AbortSignal.timeout(ESPERA_MAXIMA) });
    if (!respuesta.ok) throw new Error(`El almacenamiento respondió ${respuesta.status} a ${metodo}.`);
    return respuesta;
  }
}
