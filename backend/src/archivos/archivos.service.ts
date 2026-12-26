import { Inject, Injectable } from '@nestjs/common';
import { AwsClient } from 'aws4fetch';
import { CONFIGURACION, type Configuracion, type ConfiguracionDeArchivos } from '../comun/configuracion.js';
import { ServicioNoDisponibleError } from '../comun/errores.js';

const ESPERA_MAXIMA = 15_000;

/** Archivos en un depósito privado compatible con S3 (ADR-013). En la base queda solo la ruta de cada uno. */
@Injectable()
export class ArchivosService {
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

  private async pedir(metodo: string, ruta: string, opciones: RequestInit = {}): Promise<Response> {
    if (!this.archivos || !this.cliente) throw new ServicioNoDisponibleError('La carga de archivos todavía no está configurada.');
    const direccion = `${this.archivos.endpoint.replace(/\/$/, '')}/${this.archivos.deposito}/${ruta}`;
    const respuesta = await this.cliente.fetch(direccion, { ...opciones, method: metodo, signal: AbortSignal.timeout(ESPERA_MAXIMA) });
    if (!respuesta.ok) throw new Error(`El almacenamiento respondió ${respuesta.status} a ${metodo}.`);
    return respuesta;
  }
}
