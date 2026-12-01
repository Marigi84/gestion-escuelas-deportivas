-- V1: tablas del modelo lógico, con sus claves primarias, foráneas y únicas.
-- Documentación: docs/04-modelo-de-datos/modelo-logico.md

-- ======================================================================
-- Escuelas y usuarios
-- ======================================================================

create table escuela (
    id bigint generated always as identity primary key,
    nombre varchar(120) not null,
    estado varchar(20) not null,
    fecha_alta date not null,
    fecha_baja date
);

create table configuracion (
    escuela_id bigint primary key references escuela,
    logo_ruta varchar(255),
    color_primario varchar(7),
    color_secundario varchar(7),
    telefono varchar(30),
    mail varchar(120),
    direccion varchar(200),
    dia_vencimiento smallint not null,
    descuento_hermanos numeric(5,2) not null
);

create table configuracion_recargo (
    escuela_id bigint references configuracion,
    escalon smallint,
    porcentaje numeric(5,2) not null,
    dia smallint,
    primary key (escuela_id, escalon)
);

create table disciplina (
    id smallint generated always as identity primary key,
    nombre varchar(60) not null unique
);

create table escuela_disciplina (
    escuela_id bigint references escuela,
    disciplina_id smallint references disciplina,
    primary key (escuela_id, disciplina_id)
);

create table forma_pago (
    id smallint generated always as identity primary key,
    nombre varchar(40) not null unique
);

create table escuela_forma_pago (
    escuela_id bigint references escuela,
    forma_pago_id smallint references forma_pago,
    primary key (escuela_id, forma_pago_id)
);

create table monto_cuota (
    id bigint generated always as identity primary key,
    escuela_id bigint not null references escuela,
    fecha_desde date not null,
    monto numeric(12,2) not null,
    unique (escuela_id, fecha_desde)
);

create table usuario (
    id bigint generated always as identity primary key,
    mail varchar(120),
    mail_verificado boolean not null,
    estado varchar(20) not null,
    es_superadmin boolean not null,
    contrasena_hash varchar(100) not null,
    intentos_fallidos smallint not null,
    bloqueado_hasta timestamptz,
    debe_cambiar_contrasena boolean not null
);

create table usuario_escuela (
    usuario_id bigint references usuario,
    escuela_id bigint references escuela,
    estado varchar(20) not null,
    fecha_alta date not null,
    primary key (usuario_id, escuela_id)
);

create table tutor (
    id bigint generated always as identity primary key,
    dni varchar(12) not null unique,
    usuario_id bigint not null unique references usuario,
    nombre varchar(60) not null,
    apellido varchar(60) not null,
    telefono varchar(30) not null,
    mail varchar(120),
    telefono_emergencia varchar(30)
);

create table acceso_soporte (
    id bigint generated always as identity primary key,
    usuario_id bigint not null references usuario,
    escuela_id bigint not null references escuela,
    inicio timestamptz not null,
    fin timestamptz
);

-- ======================================================================
-- Alumnos y familias
-- ======================================================================

create table grupo_familiar (
    id bigint generated always as identity primary key,
    escuela_id bigint not null references escuela,
    unique (escuela_id, id)
);

create table alumno (
    id bigint generated always as identity primary key,
    escuela_id bigint not null references escuela,
    dni varchar(12) not null,
    nombre varchar(60) not null,
    apellido varchar(60) not null,
    fecha_nacimiento date not null,
    domicilio varchar(200) not null,
    escuela_asiste varchar(120),
    observaciones text,
    grupo_familiar_id bigint,
    unique (escuela_id, dni),
    unique (escuela_id, id),
    foreign key (escuela_id, grupo_familiar_id) references grupo_familiar (escuela_id, id)
);

create table preinscripcion (
    id bigint generated always as identity primary key,
    escuela_id bigint not null references escuela,
    recibida_en timestamptz not null,
    estado varchar(20) not null,
    dni_alumno varchar(12),
    datos jsonb,
    resuelta_por bigint references usuario,
    resuelta_en timestamptz,
    alumno_id bigint unique references alumno
);

create table datos_salud (
    alumno_id bigint primary key,
    escuela_id bigint not null,
    alergias text,
    condiciones_medicas text,
    apto_medico_ruta varchar(255),
    foreign key (escuela_id, alumno_id) references alumno (escuela_id, id)
);

create table permanencia (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    alumno_id bigint not null,
    fecha_alta date not null,
    alta_por bigint not null references usuario,
    fecha_baja date,
    motivo_baja varchar(200),
    baja_por bigint references usuario,
    unique (alumno_id, fecha_alta),
    foreign key (escuela_id, alumno_id) references alumno (escuela_id, id)
);

create table alumno_tutor (
    alumno_id bigint,
    tutor_id bigint references tutor,
    escuela_id bigint not null,
    parentesco varchar(30) not null,
    primary key (alumno_id, tutor_id),
    foreign key (escuela_id, alumno_id) references alumno (escuela_id, id)
);

-- ======================================================================
-- Cuotas
-- ======================================================================

create table mes (
    id bigint generated always as identity primary key,
    escuela_id bigint not null references escuela,
    anio smallint not null,
    mes smallint not null,
    estado varchar(20) not null,
    monto numeric(12,2),
    fecha_vencimiento date,
    abierto_por bigint references usuario,
    abierto_en timestamptz,
    sin_cobro_por bigint references usuario,
    sin_cobro_en timestamptz,
    unique (escuela_id, anio, mes),
    unique (escuela_id, id)
);

create table mes_recargo (
    mes_id bigint,
    escalon smallint,
    escuela_id bigint not null,
    porcentaje numeric(5,2) not null,
    fecha_aplicacion date not null,
    primary key (mes_id, escalon),
    foreign key (escuela_id, mes_id) references mes (escuela_id, id)
);

create table mes_anulacion (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    mes_id bigint not null,
    anulada_por bigint not null references usuario,
    anulada_en timestamptz not null,
    motivo varchar(200) not null,
    foreign key (escuela_id, mes_id) references mes (escuela_id, id)
);

create table cuota (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    mes_id bigint not null,
    alumno_id bigint not null,
    generada_en timestamptz not null,
    monto numeric(12,2) not null,
    descuento numeric(5,2) not null,
    estado varchar(20) not null,
    anulada_por bigint references usuario,
    anulada_en timestamptz,
    motivo_anulacion varchar(200),
    unique (escuela_id, id),
    unique (alumno_id, mes_id, generada_en),
    foreign key (escuela_id, mes_id) references mes (escuela_id, id),
    foreign key (escuela_id, alumno_id) references alumno (escuela_id, id)
);

create table recargo (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    cuota_id bigint not null,
    escalon smallint not null,
    porcentaje numeric(5,2) not null,
    importe numeric(12,2) not null,
    fecha_aplicacion date not null,
    estado varchar(20) not null,
    cerrado_por bigint references usuario,
    cerrado_en timestamptz,
    motivo varchar(200),
    unique (escuela_id, id),
    foreign key (escuela_id, cuota_id) references cuota (escuela_id, id)
);

create table ajuste (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    cuota_id bigint not null,
    realizado_en timestamptz not null,
    realizado_por bigint not null references usuario,
    importe_anterior numeric(12,2) not null,
    importe_nuevo numeric(12,2) not null,
    motivo varchar(200) not null,
    foreign key (escuela_id, cuota_id) references cuota (escuela_id, id)
);

-- ======================================================================
-- Eventos e indumentaria
-- ======================================================================

create table evento (
    id bigint generated always as identity primary key,
    escuela_id bigint not null references escuela,
    nombre varchar(120) not null,
    fecha date not null,
    descripcion text,
    precio numeric(12,2) not null,
    unique (escuela_id, id)
);

create table inscripcion_evento (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    evento_id bigint not null,
    alumno_id bigint not null,
    inscripta_en timestamptz not null,
    precio numeric(12,2) not null,
    estado varchar(20) not null,
    anulada_por bigint references usuario,
    anulada_en timestamptz,
    motivo_anulacion varchar(200),
    unique (escuela_id, id),
    foreign key (escuela_id, evento_id) references evento (escuela_id, id),
    foreign key (escuela_id, alumno_id) references alumno (escuela_id, id)
);

create table pedido_indumentaria (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    alumno_id bigint not null,
    pedido_en timestamptz not null,
    importe numeric(12,2) not null,
    descripcion varchar(200),
    estado varchar(20) not null,
    anulado_por bigint references usuario,
    anulado_en timestamptz,
    motivo_anulacion varchar(200),
    unique (escuela_id, id),
    foreign key (escuela_id, alumno_id) references alumno (escuela_id, id)
);

-- ======================================================================
-- Pagos y recibos
-- ======================================================================

create table operacion (
    id uuid primary key,
    escuela_id bigint not null,
    forma_pago_id smallint not null,
    importe numeric(12,2) not null,
    fecha_pago date not null,
    registrada_en timestamptz not null,
    registrada_por bigint not null references usuario,
    descripcion varchar(200),
    sin_conexion boolean not null,
    estado varchar(20) not null,
    unique (escuela_id, id),
    foreign key (escuela_id, forma_pago_id) references escuela_forma_pago (escuela_id, forma_pago_id)
);

create table pago (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    operacion_id uuid not null,
    numero_parte smallint not null,
    alumno_id bigint not null,
    concepto varchar(20) not null,
    importe numeric(12,2) not null,
    estado varchar(20) not null,
    anulado_por bigint references usuario,
    anulado_en timestamptz,
    motivo_anulacion varchar(200),
    unique (escuela_id, id),
    unique (operacion_id, numero_parte),
    foreign key (escuela_id, operacion_id) references operacion (escuela_id, id),
    foreign key (escuela_id, alumno_id) references alumno (escuela_id, id)
);

create table imputacion (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    pago_id bigint not null,
    imputada_en timestamptz not null,
    importe numeric(12,2) not null,
    estado varchar(20) not null,
    cuota_id bigint,
    recargo_id bigint,
    inscripcion_evento_id bigint,
    pedido_indumentaria_id bigint,
    check (num_nonnulls(cuota_id, recargo_id, inscripcion_evento_id, pedido_indumentaria_id) = 1),
    foreign key (escuela_id, pago_id) references pago (escuela_id, id),
    foreign key (escuela_id, cuota_id) references cuota (escuela_id, id),
    foreign key (escuela_id, recargo_id) references recargo (escuela_id, id),
    foreign key (escuela_id, inscripcion_evento_id) references inscripcion_evento (escuela_id, id),
    foreign key (escuela_id, pedido_indumentaria_id) references pedido_indumentaria (escuela_id, id)
);

create table recibo (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    numero integer not null,
    pago_id bigint not null,
    emitido_en timestamptz not null,
    estado varchar(20) not null,
    anulado_por bigint references usuario,
    anulado_en timestamptz,
    motivo_anulacion varchar(200),
    unique (escuela_id, numero),
    foreign key (escuela_id, pago_id) references pago (escuela_id, id)
);

create table devolucion (
    id bigint generated always as identity primary key,
    escuela_id bigint not null,
    pago_id bigint not null,
    forma_pago_id smallint not null,
    fecha_devolucion date not null,
    importe numeric(12,2) not null,
    motivo varchar(200) not null,
    registrada_por bigint not null references usuario,
    registrada_en timestamptz not null,
    estado varchar(20) not null,
    anulada_por bigint references usuario,
    anulada_en timestamptz,
    motivo_anulacion varchar(200),
    foreign key (escuela_id, pago_id) references pago (escuela_id, id),
    foreign key (escuela_id, forma_pago_id) references escuela_forma_pago (escuela_id, forma_pago_id)
);

create table numerador_recibo (
    escuela_id bigint primary key references escuela,
    ultimo_numero integer not null
);

-- ======================================================================
-- Auditoría
-- ======================================================================

create table auditoria (
    id bigint generated always as identity primary key,
    fecha timestamptz not null,
    usuario_id bigint references usuario,
    escuela_id bigint references escuela,
    entidad varchar(40) not null,
    entidad_id varchar(40) not null,
    accion varchar(40) not null,
    detalle jsonb
);
