import { z } from 'zod';

const TEXTO_OBLIGATORIO = 'Falta completar este dato.';

/** Iniciar sesión con mail y contraseña, o elegir la escuela con la sesión ya iniciada (CU-29). */
export const esquemaDeIngreso = z
  .union(
    [
      z.strictObject({
        mail: z.string().trim().min(1, TEXTO_OBLIGATORIO).max(120),
        contrasena: z.string().min(1, TEXTO_OBLIGATORIO).max(200),
      }),
      z.strictObject({ escuela: z.string().min(1).max(40).meta({ description: 'Código de una escuela de `GET /sesion/escuelas`.' }) }),
    ],
    { error: 'Hay que mandar el mail y la contraseña, o la escuela elegida.' },
  )
  .meta({ id: 'Ingreso' });

export type Ingreso = z.infer<typeof esquemaDeIngreso>;

const esquemaDeEscuelaDeLaSesion = z.object({
  codigo: z.string(),
  nombre: z.string(),
  color: z.string().nullable().meta({ description: 'Color principal, por ejemplo #3D982C. Nulo: la escuela no eligió el suyo.' }),
  escudo: z.string().nullable().meta({ description: 'Dirección de la imagen del escudo, dentro de la API. Nulo: la escuela no lo cargó.' }),
});

/** La sesión actual como la devuelve `GET /api/v1/sesion` (api.md). */
export const esquemaDeSesion = z
  .object({
    usuarioId: z.string().meta({ description: 'Identifica a la persona aunque cambie su nombre o su mail.' }),
    usuario: z.string().meta({ description: 'Nombre y apellido para mostrar, o el mail si no los cargó.' }),
    rol: z.enum(['admin', 'tutor', 'superadmin']),
    escuela: esquemaDeEscuelaDeLaSesion.nullable().meta({
      description: 'La escuela activa. Nula en el administrador de varias escuelas que todavía no eligió y en el superadministrador, salvo en modo soporte.',
    }),
    modoSoporte: z.boolean().meta({ description: 'El superadministrador está consultando la escuela activa: no puede modificar nada (RN-43).' }),
    puedeCambiarDeEscuela: z.boolean().meta({ description: 'Administra más de una escuela activa.' }),
    debeCambiarContrasena: z.boolean(),
  })
  .meta({ id: 'Sesion' });

export type SesionActual = z.infer<typeof esquemaDeSesion>;

/** Las escuelas que puede elegir el administrador (`GET /sesion/escuelas`). */
export const esquemaDeEscuelas = z.object({ escuelas: z.array(z.object({ codigo: z.string(), nombre: z.string() })) }).meta({ id: 'EscuelasDelAdministrador' });

export type EscuelasDelAdministrador = z.infer<typeof esquemaDeEscuelas>;
