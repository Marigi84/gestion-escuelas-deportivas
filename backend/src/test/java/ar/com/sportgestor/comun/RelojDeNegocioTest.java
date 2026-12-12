package ar.com.sportgestor.comun;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class RelojDeNegocioTest {

    @Test
    void laFechaDeNegocioEsLaDeArgentinaAunqueEnUtcYaSeaOtroDia() {
        // 02:30 UTC del 1/1/2027 son las 23:30 del 31/12/2026 en Argentina (UTC-3).
        Clock fijo = Clock.fixed(Instant.parse("2027-01-01T02:30:00Z"), ZoneOffset.UTC);

        assertThat(new RelojDeNegocio(fijo).hoy()).isEqualTo(LocalDate.of(2026, 12, 31));
    }

    @Test
    void laFechaDeNegocioNoDependeDeLaZonaDelReloj() {
        Instant instante = Instant.parse("2027-01-01T02:30:00Z");

        assertThat(new RelojDeNegocio(Clock.fixed(instante, ZoneOffset.UTC)).hoy())
                .isEqualTo(new RelojDeNegocio(Clock.fixed(instante, ZoneOffset.ofHours(14))).hoy());
    }

    @Test
    void despuesDeLaMedianocheDeArgentinaCambiaElDia() {
        Clock fijo = Clock.fixed(Instant.parse("2027-01-01T03:00:00Z"), ZoneOffset.UTC);

        assertThat(new RelojDeNegocio(fijo).hoy()).isEqualTo(LocalDate.of(2027, 1, 1));
    }
}
