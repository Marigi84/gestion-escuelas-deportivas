import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ConfiguracionDeArchivos } from '../../src/comun/configuracion.js';

/** Un depósito compatible con S3 en memoria: guarda, entrega y borra, y rechaza los pedidos sin firma. */
export class DepositoDePrueba {
  readonly archivos = new Map<string, { contenido: Buffer; tipo: string | undefined }>();
  /** Método que responde error, para probar una caída. */
  falla: string | null = null;
  private servidor: Server | undefined;

  async iniciar(): Promise<ConfiguracionDeArchivos> {
    this.servidor = createServer((pedido, respuesta) => {
      const trozos: Buffer[] = [];
      pedido.on('data', (trozo: Buffer) => trozos.push(trozo));
      pedido.on('end', () => {
        const ruta = (pedido.url ?? '').replace('/deposito/', '');
        const responder = (estado: number, cuerpo?: Buffer): void => void respuesta.writeHead(estado).end(cuerpo);
        if (!pedido.headers.authorization?.startsWith('AWS4-HMAC-SHA256 Credential=clave-id/')) return responder(403);
        if (pedido.method === this.falla) return responder(400);
        if (pedido.method === 'PUT') {
          this.archivos.set(ruta, { contenido: Buffer.concat(trozos), tipo: pedido.headers['content-type'] });
          return responder(200);
        }
        if (pedido.method === 'DELETE') {
          this.archivos.delete(ruta);
          return responder(204);
        }
        const archivo = this.archivos.get(ruta);
        return archivo ? responder(200, archivo.contenido) : responder(404);
      });
    });
    await new Promise<void>((listo) => this.servidor?.listen(0, '127.0.0.1', listo));
    const { port } = this.servidor.address() as AddressInfo;
    return { endpoint: `http://127.0.0.1:${port}`, deposito: 'deposito', claveId: 'clave-id', clave: 'clave-secreta' };
  }

  async detener(): Promise<void> {
    await new Promise((listo) => (this.servidor ? this.servidor.close(listo) : listo(undefined)));
  }
}
