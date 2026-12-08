# Elección de proveedores

Comparación de los planes vigentes para cumplir [ADR-013](../adr/0013-archivos-y-despliegue.md) y la sección 5 del [modelo físico](../04-modelo-de-datos/modelo-fisico.md). Precios en dólares por mes, consultados el 5/12/2026 en las páginas de cada proveedor o en comparativas con fecha de octubre a diciembre de 2026. Se vuelven a verificar al crear cada cuenta.

## Resumen

| Pieza | Elección | Costo | Cuándo se necesita |
|---|---|---|---|
| Dominio | `sportgestor.com.ar` en NIC Argentina | ARS 8.500 por año | Sprint 1 |
| DNS y sitio estático | Cloudflare (DNS y Pages) | Gratis | Sprint 1 |
| Backend | Render, plan Starter | USD 7 | Sprint 2 |
| Base | Neon, plan Launch | USD 5 a 10, según el uso | Sprint 2 |
| Correo transaccional | Resend, plan gratuito | Gratis | Sprint 3 |
| Archivos | Backblaze B2 | Gratis hasta 10 GB | Sprint 3 |

**Total estimado:** USD 0 en el Sprint 1 (solo el dominio) y entre USD 12 y 17 por mes desde el Sprint 2.

## Direcciones

| Dirección | Qué hay |
|---|---|
| `sportgestor.com.ar` | Presentación de la plataforma (más adelante). |
| `rojas-fc.sportgestor.com.ar` | Sitio público de Rojas FC (Sprint 1). Cada escuela nueva tiene su subdominio, con el código de la escuela. Si una escuela tiene dominio propio, se puede apuntar a su sitio. |
| `app.sportgestor.com.ar` | Aplicación: administración, superadministración y portal de familias (`app.sportgestor.com.ar/rojas-fc/portal`). |
| `api.sportgestor.com.ar` | API. Comparte el dominio con la aplicación, para la cookie de sesión (ADR-011, ADR-013). |

El nombre se eligió por ser claro en español, corto y fácil de dictar. Se descartó SportAdmin porque ya existe un sistema de gestión de clubes con ese nombre.

## Comparación por pieza

### Dominio

| Opción | Costo | Comentario |
|---|---|---|
| **`.com.ar` en NIC Argentina** | ARS 8.500 por año (alta y renovación) | Requiere CUIT o CUIL y clave fiscal de ARCA nivel 2. Es el más barato y el que esperan las familias. |
| `.com` en un registrador internacional | Alrededor de USD 10 a 15 por año | Se paga en dólares. Sirve si la plataforma apunta a escuelas de otros países. |

### Sitio estático (frontend y sitio público)

| Opción | Plan gratuito | Comentario |
|---|---|---|
| **Cloudflare Pages** | Sitios y ancho de banda sin costo, HTTPS automático, dominio propio | Permite uso comercial en el plan gratuito. Con el DNS en Cloudflare, el dominio se configura en minutos. |
| Vercel | Plan Hobby gratuito | El plan gratuito es solo para uso no comercial, y una escuela que cobra cuotas es un uso comercial. |
| Netlify | Plan gratuito con límites mensuales | Válido, pero no aporta nada frente a Cloudflare, que además da el DNS. |

### Backend (contenedor Docker)

| Opción | Costo | Comentario |
|---|---|---|
| **Render Starter** | USD 7 por 512 MB | No se duerme. Despliega la imagen Docker desde GitHub. Spring Boot entra en 512 MB ajustando la memoria de Java; si no alcanza, el plan siguiente cuesta USD 25 por 2 GB. |
| Render gratuito | USD 0 | Se duerme a los 15 minutos sin uso y tarda un minuto en despertar: un administrador que abre la aplicación esperaría un minuto. Se descarta para producción. |
| Fly.io | USD 6,70 por 1 GB encendido todo el mes | Más memoria por el mismo precio, pero más configuración. Es la alternativa si 512 MB no alcanzan. |
| Railway Hobby | USD 5 de mínimo, más el uso (unos USD 10 por GB de memoria) | Se cobra por uso, así que es difícil de prever. |

### Base de datos (PostgreSQL 16 con `btree_gist`)

| Opción | Costo | Recuperación a un momento dado | Comentario |
|---|---|---|---|
| **Neon Launch** | Por uso: USD 0,106 por hora de cómputo y USD 0,35 por GB al mes, sin mínimo | Hasta 7 días | Se suspende a los 5 minutos sin uso y despierta en menos de un segundo, así que de noche no cobra. |
| Neon gratuito | USD 0 | 6 horas | Sirve para desarrollo y para las pruebas de concepto, no para producción. |
| Render Postgres | Desde USD 6 por 1 GB | 3 días | Opción simple si el backend queda en Render. |
| Supabase Pro | USD 25 | Copias diarias; la recuperación a un minuto es un agregado pago | Trae mucho que no se usa (autenticación, almacenamiento, API propia). El plan gratuito se pausa a los 7 días sin uso. |

Las dos primeras cumplen el respaldo diario y la recuperación a un minuto del modelo físico. El `pg_dump` semanal fuera del proveedor se guarda en Backblaze B2.

### Correo transaccional

| Opción | Plan gratuito | Comentario |
|---|---|---|
| **Resend** | 3.000 por mes, 100 por día, 3 dominios | Alcanza para invitaciones y enlaces para restablecer la contraseña. Los mensajes a los tutores (RN-66) pueden superar los 100 por día: los que sobran salen al día siguiente. Cuando una escuela lo necesite, el plan Pro cuesta USD 20 por mes (50.000 mails, sin límite diario). |
| Brevo | 300 por día | Necesita que aprueben la cuenta antes de enviar. |
| MailerSend | 500 por mes | Límite más bajo. |

### Archivos (compatible con S3)

| Opción | Costo | Versiones de archivos | Comentario |
|---|---|---|---|
| **Backblaze B2** | 10 GB gratis, después USD 6,95 por TB | Sí, con reglas para borrar las versiones viejas a los 30 días | Cumple la retención de 30 días de ADR-013. |
| Cloudflare R2 | 10 GB gratis, sin costo de descarga | **No tiene versiones** | No cumple ADR-013 sin un respaldo aparte. |

## Verificaciones al crear las cuentas

- Neon: región más cercana a Argentina y que `CREATE EXTENSION btree_gist` funcione.
- Render: que la imagen corra con un usuario sin privilegios y que la memoria de Java entre en 512 MB.
- Backblaze B2: activar las versiones y la regla de 30 días.
- Cloudflare: que los subdominios `app.` y `api.` compartan el dominio, para la cookie de sesión.

## Fuentes

- [Precios de Neon](https://neon.com/pricing) y [comparativa de Postgres administrado](https://neon.com/guides/cheapest-postgres-hosting-developers-2026)
- [Railway, Render y Fly.io, precios 2026](https://pethost.dev/blog/railway-vs-render-vs-fly-io-pricing/)
- [Planes gratuitos de correo transaccional](https://markrelay.com/research/free-transactional-email-api-plans-compared)
- [Cloudflare R2 frente a S3](https://cityuderek.com/fa-docs/cloudflare/cloudflare-r2-free-tier-vs-s3)
- [Precios de Backblaze B2](https://www.backblaze.com/cloud-storage/pricing)
- [Registro de dominios .com.ar](https://hubert.com.ar/guias/como-registrar-un-dominio-com-ar)
