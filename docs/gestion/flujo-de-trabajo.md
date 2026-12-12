# Flujo de trabajo

## Herramientas

- **GitHub Projects:** [tablero del producto](https://github.com/users/Marigi84/projects/5) (backlog e iteraciones).
- **Issues:** cada unidad de trabajo, con plantillas por tipo.
- **Pull Requests:** todo cambio entra a `main` mediante PR.
- **Docs-as-code:** documentación en Markdown dentro del repositorio, publicada con MkDocs.

## Tablero

| Columna | Significado |
|---|---|
| Backlog | Trabajo identificado, sin priorizar |
| Listo para empezar | Definido y priorizado |
| En curso | En desarrollo |
| En revisión | PR abierto |
| Hecho | Fusionado a `main` |

### Campos

- **Tipo:** Épica, Historia, Tarea, Documentación, Bug.
- **Prioridad:** Alta, Media, Baja.
- **Estimación:** puntos (1, 2, 3, 5, 8).
- **Iteración:** sprints de 2 semanas.
- **Módulo:** escuelas, usuarios, alumnos, tutores, preinscripciones, cuotas, pagos, recibos, reportes, portal, sitio-publico, offline, docs.

## Iteraciones

El modelo de desarrollo está en [ADR-010](../adr/0010-modelo-de-desarrollo.md): sprints de 2 semanas con planificación, revisión con la escuela piloto y retrospectiva, en versión corta. Cada hito se cierra con una prueba de aceptación (UAT).

## Ramas y commits

Ver [CONTRIBUTING.md](https://github.com/Marigi84/gestion-escuelas-deportivas/blob/main/CONTRIBUTING.md).

## Checks obligatorios

Para que nada llegue a `main` sin pasar la integración continua, estos checks deben ser obligatorios. Los nombres son los de cada job tal como aparecen en GitHub, en la pestaña *Checks* del PR:

| Check (nombre del job) | Workflow | Qué verifica |
|---|---|---|
| `Aplicación web - compilación y pruebas` | `app.yml` | Lint, compilación, Vitest y pruebas de punta a punta del frontend. |
| `Base de datos - pruebas SQL` | `base-de-datos.yml` | Migraciones desde cero y pruebas SQL de restricciones, seguridad y anonimización. |
| `Backend - compilación, pruebas y análisis estático` | `backend.yml` | `./mvnw verify`: compilación estricta, pruebas unitarias y de integración, SpotBugs. |
| `Backend - imagen sin privilegios` | `backend.yml` | Hadolint y que la imagen Docker no corra como root (RNF-30). |

Cómo activarlos (lo hace quien administra el repositorio; no se configura desde el código). Hay que haber corrido cada workflow al menos una vez para que GitHub ofrezca el nombre del check:

1. En GitHub, ir a **Settings > Rules > Rulesets > New ruleset > New branch ruleset**.
2. Nombre: `Proteger main`. *Enforcement status*: **Active**.
3. En *Target branches* elegir **Add target > Include default branch**.
4. Marcar **Require a pull request before merging** (con al menos 1 aprobación si hay más de una persona) y **Block force pushes**.
5. Marcar **Require status checks to pass**, activar **Require branches to be up to date before merging**, y con **Add checks** agregar los cuatro checks de la tabla.
6. Guardar con **Create**.

Atención: los workflows tienen filtro de rutas (`paths`). Si un PR no toca esas rutas, el workflow no corre y GitHub deja el check obligatorio en *Expected* (no se puede fusionar). Si pasa con los PR de documentación, hay que quitar el filtro `paths` de la sección `pull_request` de los workflows obligatorios.

## Definición de terminado

- El issue tiene criterios de aceptación cumplidos.
- La documentación afectada está actualizada.
- El PR fue revisado y los checks pasan.
- Las pruebas de la historia pasan en la integración continua.
