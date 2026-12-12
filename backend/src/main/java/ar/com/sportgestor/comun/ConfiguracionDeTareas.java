package ar.com.sportgestor.comun;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Activa las tareas programadas. Todavía no hay ninguna definida. */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
public class ConfiguracionDeTareas {
}
