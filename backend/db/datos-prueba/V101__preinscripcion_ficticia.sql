-- La preinscripción ficticia de V100, con la forma que guarda la importación (#63).
update preinscripcion set datos =
  '{"alumno": {"dni": "50777777", "nombre": "Valentín", "apellido": "Demo", "fechaNacimiento": "2016-08-21", "domicilio": "Calle Inventada 1", "escuelaAsiste": null},
    "salud": {"alergias": null, "condicionesMedicas": null},
    "tutores": [{"dni": "20444444", "nombre": "Ana", "apellido": "Demo", "parentesco": "Madre", "telefono": "011 5555-0404", "mail": null, "telefonoEmergencia": null}]}'
where escuela_id = 1 and dni_alumno = '50777777' and estado = 'pendiente';
