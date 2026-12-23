# Respaldos y restauración

Cómo se respalda la base y cómo se recupera (issue #38). Cumple [RNF-23](../02-requisitos/requisitos-no-funcionales.md): perder como máximo 24 horas de datos y recuperar el servicio en 4 horas o menos.

## Qué hay

| Respaldo | Frecuencia | Dónde | Para qué |
|---|---|---|---|
| Historial de Neon | Continuo, 6 horas en el plan gratuito | Neon | Deshacer un error reciente, a cualquier minuto |
| Copia propia, cifrada | Diaria, a las 3:17 | Backblaze B2, carpeta `copias/` | Recuperar un error más viejo, o todo si falla Neon o se cierra la cuenta |
| Restauración de prueba | El día 1 de cada mes | Una base aparte que se borra al terminar | Comprobar que las copias sirven y cuánto se tarda |

La copia propia es diaria y no semanal porque las 6 horas de Neon gratis no alcanzan para cumplir las 24 horas de RNF-23.

```mermaid
flowchart LR
    N[(Neon<br/>gestion)] -->|pg_dump| G[GitHub Actions<br/>cifra con la clave pública]
    G --> B[(Backblaze B2<br/>copias/ 30 días)]
    B -->|una vez por mes| R[Base aparte<br/>descifra, restaura y comprueba]
    R --> A[Acta en actas/]
```

- **Cifrado.** Las copias van a tener datos de menores. Se cifran con [age](https://age-encryption.org) antes de salir de GitHub Actions: con la clave pública se cifra y solo con la privada se abre.
- **La clave privada está en dos lugares:** el secreto `RESPALDO_CLAVE_PRIVADA`, para la prueba mensual, y el gestor de contraseñas de la responsable. **GitHub no permite volver a leer un secreto: sin la segunda copia, perder el acceso a GitHub es perder los respaldos.**
- **Retención de 30 días.** La aplica el depósito con una regla sobre `copias/`. Las actas se conservan.
- **Qué se comprueba al restaurar:** que cada tabla tenga las mismas filas que al sacar la copia, y 12 controles de permisos y de separación entre escuelas (`backend/db/pruebas/pruebas-restauracion.sql`). No dependen de los datos, así que sirven también con los reales.

## Configuración inicial (una sola vez)

1. **Backblaze B2:** crear la cuenta y un depósito (*bucket*) privado. En *Lifecycle Settings*, una regla para el prefijo `copias/`: 28 días hasta ocultar y 1 hasta borrar. Backblaze aplica cada paso con hasta un día de demora, así que ninguna copia pasa de 30 días.
2. **Clave de acceso:** en *Application Keys*, una clave de lectura y escritura limitada a ese depósito, con *Allow List All Bucket Names* marcado.
3. **Claves de cifrado:** `age-keygen -o clave-respaldos.txt`, con age 1.4 o posterior (en Windows, `winget install --id FiloSottile.age`). Guardar el contenido en el gestor de contraseñas y borrar el archivo.
4. **GitHub**, en *Settings → Secrets and variables → Actions*:

| Nombre | Tipo | Qué es |
|---|---|---|
| `B2_KEY_ID`, `B2_APPLICATION_KEY` | Secretos | La clave de acceso del paso 2 |
| `RESPALDO_CLAVE_PRIVADA` | Secreto | La línea completa que empieza con `AGE-SECRET-KEY-` |
| `RESPALDO_CLAVE_PUBLICA` | Variable | La clave completa que empieza con `age1pq` (son unos 2.000 caracteres) |
| `B2_DEPOSITO` | Variable | Nombre del depósito |
| `B2_ENDPOINT` | Variable | `https://` más el *Endpoint* que muestra el depósito |

5. Correr a mano "Respaldar la base" y después "Restauración de prueba".

## Recuperar la base de verdad

**Si el error fue en las últimas 6 horas,** usar primero la restauración de Neon (*Backup & Restore*), que vuelve a un minuto exacto.

**Si no,** restaurar la última copia en una base nueva. Hacen falta `psql` 16, `age` y la clave privada en un archivo.

1. Descargar la última copia de `copias/`.
2. Crear un proyecto nuevo en Neon, o usar otro servidor con PostgreSQL 16, y restaurar. El script nunca pisa una base que ya existe:

    ```bash
    PGHOST=... PGUSER=... PGPASSWORD=... PGDATABASE=postgres DB_OWNER_PASSWORD=... DB_APP_PASSWORD=... \
      backend/scripts/restaurar-base.sh gestion-AAAA-MM-DDTHHMMZ.tar.age clave-respaldos.txt gestion
    ```

3. Si cambió el servidor o las contraseñas, actualizar `NEON_HOST`, `DB_OWNER_PASSWORD` y `DB_APP_PASSWORD` en GitHub y correr "Publicar la API".
4. Volver a cargar lo registrado después de la copia. Los pagos hechos sin conexión que sigan pendientes en los celulares se envían solos.
5. Volver a aplicar las anonimizaciones hechas después de la copia (RN-42).

## Si algo falla

- GitHub avisa por mail cuando falla una corrida programada.
- La restauración de prueba falla si la última copia tiene más de 48 horas.
- **GitHub apaga las tareas programadas de un repositorio público después de 60 días sin actividad.** Si el proyecto queda quieto, hay que volver a activarlas en la pestaña *Actions*.

## Actas

Cada restauración de prueba deja un acta con la fecha, la copia usada, el resultado y el tiempo, en el resumen de la corrida y en la carpeta `actas/` del depósito.
