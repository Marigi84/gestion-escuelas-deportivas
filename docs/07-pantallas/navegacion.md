# Mapa de navegación

Cómo se pasa de una pantalla a otra, por tipo de usuario. Los identificadores P-xx son los del [inventario de pantallas](inventario.md). Los diálogos (anular, confirmar, dar de baja) quedan dentro de cada pantalla y no se dibujan.

## Administrador de la escuela

El menú lleva a cualquier pantalla de primer nivel desde cualquier otra. Las flechas muestran además los pasos directos dentro del trabajo diario.

```mermaid
flowchart TD
    P30["P-30 Ingreso"] --> P01{"¿Varias escuelas?"}
    P30 -.-> P31["P-31 Contraseña olvidada"] -.-> P32["P-32 Nueva contraseña"] -.-> P30
    P01 -->|Sí| P01b["P-01 Elegir escuela"] --> P02
    P01 -->|No| P02["P-02 Inicio"]

    subgraph Alumnos
        P03["P-03 ⭐ Preinscripciones"]
        P04["P-04 Alumnos"]
        P05["P-05 Alta de alumno"]
        P06["P-06 Ficha del alumno"]
        P07["P-07 Tutores"]
    end
    subgraph Cuotas
        P08["P-08 Meses y monto"]
        P09["P-09 ⭐ Mes"]
        P10["P-10 Cuotas"]
    end
    subgraph Eventos e indumentaria
        P11["P-11 Eventos"]
        P12["P-12 Evento"]
        P13["P-13 Pedidos"]
    end
    subgraph Cobros
        P14["P-14 ⭐ Registrar pago"]
        P15["P-15 ⭐ Pagos pendientes"]
        P16["P-16 Pagos y operaciones"]
        P17["P-17 Recibos"]
        P18["P-18 Devoluciones"]
    end
    subgraph Mensajes
        P36["P-36 Nuevo mensaje"]
        P37["P-37 Mensajes enviados"]
    end
    subgraph Reportes y configuración
        P19["P-19 Reportes"]
        P20["P-20 Configuración"]
        P21["P-21 Administradores"]
        P22["P-22 Cambiar contraseña"]
    end

    P02 -->|Aviso de mes sin abrir| P09
    P02 -->|Deudores| P06
    P04 --> P05 --> P06
    P04 --> P06
    P03 -->|Aprobada| P06
    P06 -->|Cobrar| P14
    P06 -->|Ajustar| P10
    P06 -->|Anular| P16
    P08 --> P09
    P11 --> P12
    P12 -->|Cobrar| P14
    P13 -->|Cobrar| P14
    P14 -->|Sin conexión| P15
    P14 -->|Recibo| P17
    P36 -->|Enviado| P37
    P19 -->|Deudores| P06
```

**Sin conexión** solo quedan activas Registrar pago (P-14) y Pagos pendientes (P-15), y la aplicación abre directamente en P-14. La barra superior muestra el estado de la conexión y cuántos pagos esperan enviarse, y lleva a P-15.

## Portal de familias

```mermaid
flowchart TD
    P35["P-35 Ingreso al portal de la escuela"] --> Q{"¿Primer ingreso?"}
    Q -->|Sí| P26["P-26 Cambio de contraseña"] --> P23
    Q -->|No| P23["P-23 ⭐ Mis alumnos y deuda"]
    P23 <--> P24["P-24 Historial de pagos"]
    P23 <--> P25["P-25 Mis recibos"]
    P24 <--> P25
```

El tutor entra por la dirección del portal de cada escuela, con el código de la escuela (por ejemplo, `.../rojas-fc/portal`). Si olvida la contraseña, se la restablece el administrador (RN-47).

## Superadministrador

```mermaid
flowchart TD
    P30["P-30 Ingreso"] --> P27["P-27 Escuelas"]
    P27 --> P28["P-28 Detalle de la escuela"]
    P27 <--> P29["P-29 Accesos en modo soporte"]
    P28 -->|Entrar en modo soporte| S["Pantallas P-02 a P-21, solo lectura"]
    S -->|Salir del modo soporte| P28
```

En modo soporte, todas las pantallas muestran una franja con el nombre de la escuela y el aviso de que es solo para consultar, sin los botones que modifican datos ni la pestaña de salud.

## Sin sesión

El registro de una escuela nueva (P-33) envía un mail con un enlace que abre P-32, donde el administrador elige su contraseña y con eso confirma el mail. Después entra por P-30.
