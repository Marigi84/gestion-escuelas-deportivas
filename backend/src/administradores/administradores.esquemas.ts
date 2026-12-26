import { z } from 'zod';
import { mail, texto } from '../comun/campos.js';

/** Dar de alta un administrador (`POST /administradores`, RN-38). También el primero de una escuela nueva (RN-41). */
export const esquemaDeAdministradorNuevo = z.strictObject({ nombre: texto(60), apellido: texto(60), mail }).meta({ id: 'AdministradorNuevo' });

const administrador = z.object({
  id: z.string(),
  nombre: z.string().nullable(),
  apellido: z.string().nullable(),
  mail: z.string(),
  estado: z.enum(['activo', 'invitado', 'baja']).meta({ description: 'Invitado: todavía no eligió su contraseña.' }),
  invitacionVencida: z.boolean().meta({ description: 'Está invitado y no tiene ninguna invitación vigente: hay que reenviársela.' }),
  fechaAlta: z.string().meta({ description: 'AAAA-MM-DD.' }),
});

export const esquemaDeAdministradores = z.object({ administradores: z.array(administrador) }).meta({ id: 'Administradores' });

export const esquemaDeAltaDeAdministrador = z
  .object({
    administradores: z.array(administrador),
    yaTeniaCuenta: z.boolean().meta({ description: 'La persona ya usaba SportGestor: conserva su contraseña y no recibe una invitación, solo un aviso.' }),
    mailEnviado: z.boolean().meta({ description: 'Falso: el alta vale, pero no se pudo enviar el mail.' }),
  })
  .meta({ id: 'AltaDeAdministrador' });

export type AdministradorNuevo = z.infer<typeof esquemaDeAdministradorNuevo>;
export type Administradores = z.infer<typeof esquemaDeAdministradores>;
export type AltaDeAdministrador = z.infer<typeof esquemaDeAltaDeAdministrador>;
