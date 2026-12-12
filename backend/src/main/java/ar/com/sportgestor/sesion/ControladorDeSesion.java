package ar.com.sportgestor.sesion;

import ar.com.sportgestor.comun.NoAutenticadoException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Controlador provisorio: todavía no hay inicio de sesión (llega en el Sprint 3, ADR-011),
 * así que siempre responde que no hay sesión.
 */
@RestController
@RequestMapping("/api/v1/sesion")
public class ControladorDeSesion {

    @GetMapping
    public Object sesionActual() {
        throw new NoAutenticadoException("No hay una sesión iniciada.");
    }
}
