import { api, datosDe } from '../../api/cliente.ts';
import { ListaDeAdministradores, type FuenteDeAdministradores } from './ListaDeAdministradores.tsx';

const conId = (id: string) => ({ params: { path: { id } } });
const DE_LA_ESCUELA: FuenteDeAdministradores = {
  pedir: () => datosDe(api.GET('/api/v1/administradores')),
  agregar: (body) => datosDe(api.POST('/api/v1/administradores', { body })),
  reenviarInvitacion: (id) => datosDe(api.POST('/api/v1/administradores/{id}/invitacion', conId(id))),
  darDeBaja: (id) => datosDe(api.POST('/api/v1/administradores/{id}/baja', conId(id))),
};

/** P-21: los administradores de la escuela (CU-21, #51). */
export function Administradores() {
  return (
    <section className="panel">
      <h1>Administradores</h1>
      <p className="pantalla__nota">Todos tienen los mismos permisos. Siempre tiene que quedar al menos uno activo.</p>
      <ListaDeAdministradores fuente={DE_LA_ESCUELA} />
    </section>
  );
}
