package ar.com.sportgestor.comun;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Reloj de la aplicación. El servidor corre en UTC; las fechas del negocio se calculan
 * siempre con la hora de Argentina, a través de {@link RelojDeNegocio} (RNF-24, ADR-013).
 */
@Configuration(proxyBeanMethods = false)
public class ConfiguracionDeReloj {

    @Bean
    public Clock reloj() {
        return Clock.system(RelojDeNegocio.ZONA_DE_NEGOCIO);
    }
}
