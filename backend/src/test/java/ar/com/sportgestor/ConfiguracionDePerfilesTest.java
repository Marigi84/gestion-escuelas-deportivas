package ar.com.sportgestor;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.flyway.autoconfigure.FlywayProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

/** Verifica qué ubicaciones de Flyway configura cada perfil, sin necesidad de una base. */
class ConfiguracionDePerfilesTest {

    @Configuration(proxyBeanMethods = false)
    @EnableConfigurationProperties(FlywayProperties.class)
    static class Propiedades {
    }

    private java.util.List<String> ubicacionesConPerfil(String perfil) {
        var resultado = new java.util.concurrent.atomic.AtomicReference<java.util.List<String>>();
        new ApplicationContextRunner()
                .withInitializer(new ConfigDataApplicationContextInitializer())
                .withUserConfiguration(Propiedades.class)
                .withPropertyValues("spring.profiles.active=" + perfil)
                .run(contexto -> resultado.set(contexto.getBean(FlywayProperties.class).getLocations()));
        return resultado.get();
    }

    @Test
    void produccionNoIncluyeLosDatosDePrueba() {
        assertThat(ubicacionesConPerfil("produccion"))
                .containsExactly("classpath:db/migration")
                .noneMatch(ubicacion -> ubicacion.contains("datos-prueba"));
    }

    @Test
    void localYPruebaIncluyenLosDatosDePrueba() {
        assertThat(ubicacionesConPerfil("local"))
                .containsExactly("classpath:db/migration", "classpath:db/datos-prueba");
        assertThat(ubicacionesConPerfil("prueba"))
                .containsExactly("classpath:db/migration", "classpath:db/datos-prueba");
    }
}
