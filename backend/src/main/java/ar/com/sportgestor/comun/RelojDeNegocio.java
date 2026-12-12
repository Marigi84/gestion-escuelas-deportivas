package ar.com.sportgestor.comun;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.stereotype.Component;

/**
 * Da la fecha del negocio, que es la de Argentina sin importar la zona horaria del servidor.
 * Todo el código que necesite "hoy" tiene que usar esta clase y no {@code LocalDate.now()}.
 */
@Component
public class RelojDeNegocio {

    public static final ZoneId ZONA_DE_NEGOCIO = ZoneId.of("America/Argentina/Buenos_Aires");

    private final Clock reloj;

    public RelojDeNegocio(Clock reloj) {
        this.reloj = reloj;
    }

    /** Fecha de hoy en Argentina. */
    public LocalDate hoy() {
        return reloj.instant().atZone(ZONA_DE_NEGOCIO).toLocalDate();
    }

    /** Momento exacto actual. */
    public Instant ahora() {
        return reloj.instant();
    }
}
