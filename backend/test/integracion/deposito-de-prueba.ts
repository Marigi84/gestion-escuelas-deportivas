import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ConfiguracionDeArchivos } from '../../src/comun/configuracion.js';

/**
 * Un depósito compatible con S3 en memoria: guarda, entrega, lista y borra, y rechaza los pedidos sin firma. De un
 * enlace firmado controla el vencimiento, no la firma: eso se comprueba con un almacenamiento real.
 */
export class DepositoDePrueba {
  readonly archivos = new Map<string, { contenido: Buffer; tipo: string | undefined }>();
  /** Método que responde error, para probar una caída. */
  falla: string | null = null;
  /** Cuánto se adelanta el reloj, para probar los enlaces que vencen. */
  adelanto = 0;
  /** Cuántos archivos trae cada listado: pocos, para probar que se piden los siguientes. */
  porListado = 2;
  private servidor: Server | undefined;

  async iniciar(): Promise<ConfiguracionDeArchivos> {
    this.servidor = createServer((pedido, respuesta) => {
      const trozos: Buffer[] = [];
      pedido.on('data', (trozo: Buffer) => trozos.push(trozo));
      pedido.on('end', () => {
        const { pathname, searchParams } = new URL(pedido.url ?? '', 'http://deposito');
        const ruta = pathname.replace('/deposito/', '');
        const responder = (estado: number, cuerpo?: Buffer): void => void respuesta.writeHead(estado).end(cuerpo);
        const firmado = pedido.headers.authorization?.startsWith('AWS4-HMAC-SHA256 Credential=clave-id/') ?? false;
        if (!firmado && !(pedido.method === 'GET' && this.enlaceVigente(searchParams))) return responder(403);
        if (pedido.method === this.falla) return responder(400);
        if (pedido.method === 'PUT') {
          this.archivos.set(ruta, { contenido: Buffer.concat(trozos), tipo: pedido.headers['content-type'] });
          return responder(200);
        }
        if (pedido.method === 'DELETE') {
          this.archivos.delete(ruta);
          return responder(204);
        }
        if (searchParams.has('list-type')) {
          const rutas = [...this.archivos.keys()].filter((clave) => clave.startsWith(searchParams.get('prefix') ?? '')).slice(0, this.porListado);
          return responder(200, Buffer.from(`<ListBucketResult>${rutas.map((clave) => `<Contents><Key>${clave}</Key></Contents>`).join('')}</ListBucketResult>`));
        }
        const archivo = this.archivos.get(ruta);
        return archivo ? responder(200, archivo.contenido) : responder(404);
      });
    });
    await new Promise<void>((listo) => this.servidor?.listen(0, '127.0.0.1', listo));
    const { port } = this.servidor.address() as AddressInfo;
    return { endpoint: `http://127.0.0.1:${port}`, deposito: 'deposito', claveId: 'clave-id', clave: 'clave-secreta' };
  }

  private enlaceVigente(datos: URLSearchParams): boolean {
    const [, a, m, d, h, min, s] = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(datos.get('X-Amz-Date') ?? '') ?? [];
    const firmado = Date.parse(`${a}-${m}-${d}T${h}:${min}:${s}Z`);
    return datos.has('X-Amz-Signature') && Date.now() + this.adelanto <= firmado + Number(datos.get('X-Amz-Expires')) * 1000;
  }

  async detener(): Promise<void> {
    await new Promise((listo) => (this.servidor ? this.servidor.close(listo) : listo(undefined)));
  }
}
