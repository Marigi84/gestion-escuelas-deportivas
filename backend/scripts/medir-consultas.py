"""Mide las consultas frecuentes del modelo con EXPLAIN (ANALYZE, BUFFERS).

Se usa sobre una base con las migraciones V1 a V4 y los datos de
src/test/resources/db/volumen-referencia.sql. La conexión se toma de las
variables de entorno de psql (PGHOST, PGPORT, PGDATABASE, PGUSER).

Uso: python3 medir-consultas.py etiqueta salida.json
Resultados y criterios: docs/04-modelo-de-datos/indices-vistas-transacciones.md
"""
import json, subprocess, sys

Q = {
 "C-01 Deuda de un alumno (cuotas)": """
  select c.id, m.anio, m.mes,
         c.monto * (1 - c.descuento / 100) - coalesce((select sum(i.importe) from imputacion i
             where i.escuela_id = 3 and i.cuota_id = c.id and i.estado = 'vigente'), 0) as saldo
  from cuota c join mes m on m.id = c.mes_id
  where c.escuela_id = 3 and c.alumno_id = 4321 and c.estado = 'vigente'""",
 "C-02 Saldo a favor de un alumno": """
  select p.id, p.importe - coalesce((select sum(i.importe) from imputacion i
             where i.escuela_id = 3 and i.pago_id = p.id and i.estado = 'vigente'), 0) as saldo
  from pago p where p.escuela_id = 3 and p.alumno_id = 4321 and p.concepto = 'cuotas' and p.estado = 'vigente'""",
 "C-03 Deudores de la escuela": """
  select c.alumno_id, sum(c.monto * (1 - c.descuento / 100) - coalesce(i.imputado, 0)) as deuda
  from cuota c
  join mes m on m.id = c.mes_id and m.escuela_id = 3
  left join (select cuota_id, sum(importe) as imputado from imputacion
             where escuela_id = 3 and estado = 'vigente' and cuota_id is not null group by cuota_id) i on i.cuota_id = c.id
  where c.escuela_id = 3 and c.estado = 'vigente' and m.fecha_vencimiento < date '2027-02-15'
  group by c.alumno_id
  having sum(c.monto * (1 - c.descuento / 100) - coalesce(i.imputado, 0)) > 0""",
 "C-04 Recaudación de un mes": """
  select o.forma_pago_id, p.concepto, sum(p.importe)
  from operacion o join pago p on p.escuela_id = o.escuela_id and p.operacion_id = o.id
  where o.escuela_id = 3 and o.fecha_pago between date '2026-03-01' and date '2026-03-31' and p.estado = 'vigente'
  group by 1, 2""",
 "C-05 Alumnos activos por categoría": """
  select extract(year from a.fecha_nacimiento) as categoria, count(*)
  from alumno a join permanencia p on p.alumno_id = a.id and p.fecha_baja is null
  where a.escuela_id = 3 group by 1""",
 "C-06 Buscar alumno por apellido": """
  select id, apellido, nombre from alumno
  where escuela_id = 3 and lower(apellido) like 'gonzález 1%' order by apellido limit 20""",
 "C-07 Recibos de un alumno (portal)": """
  select r.numero, r.emitido_en, p.importe from pago p join recibo r on r.pago_id = p.id and r.estado = 'vigente'
  where p.escuela_id = 3 and p.alumno_id = 4321""",
 "C-08 Posible operación repetida": """
  select o.id from operacion o
  where o.escuela_id = 3 and o.fecha_pago = date '2026-03-05' and o.importe = 30000 and o.estado <> 'anulada'""",
 "C-09 Alumnos de un tutor (portal)": """
  select a.id, a.nombre from alumno_tutor t join alumno a on a.id = t.alumno_id where t.tutor_id = 8641""",
 "C-10 Cuotas para el recargo diario": """
  select c.id from cuota c join mes m on m.escuela_id = c.escuela_id and m.id = c.mes_id
  where m.fecha_vencimiento = date '2027-02-10' and c.estado = 'vigente'
    and not exists (select 1 from recargo r where r.escuela_id = c.escuela_id and r.cuota_id = c.id and r.escalon = 1 and r.estado in ('vigente', 'condonado'))""",
}

def run(sql):
    cmd = ["psql", "-At", "-v", "ON_ERROR_STOP=1", "-f", "-"]
    out = subprocess.run(cmd, input="set jit = off;\n" + sql, capture_output=True, text=True, check=True).stdout
    return out

res = {}
for name, q in Q.items():
    times = []
    for _ in range(5):
        out = run("explain (analyze, buffers, format json) " + q + ";")
        plan = json.loads(out[out.index("["):])[0]
        times.append(plan["Execution Time"])
    scans = []
    def walk(n):
        if "Scan" in n["Node Type"]:
            scans.append(f'{n["Node Type"]} {n.get("Relation Name", "")} {n.get("Index Name", "")}'.strip())
        for c in n.get("Plans", []):
            walk(c)
    walk(plan["Plan"])
    times.sort()
    res[name] = {"ms": round(times[2], 2), "scans": scans, "buffers": plan["Plan"].get("Shared Hit Blocks", 0) + plan["Plan"].get("Shared Read Blocks", 0)}
    print(f'{name}: {res[name]["ms"]} ms | {res[name]["buffers"]} bloques | {"; ".join(scans)}')
json.dump(res, open(sys.argv[2], "w"), ensure_ascii=False, indent=1)
