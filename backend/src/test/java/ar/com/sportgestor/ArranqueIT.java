package ar.com.sportgestor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;
import org.springframework.test.web.servlet.MockMvc;

@AutoConfigureMockMvc
class ArranqueIT extends BaseDeIntegracion {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ApplicationContext contexto;

    @Test
    void laSaludEstaArriba() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
    }

    @Test
    void soloSeExponeLaSalud() throws Exception {
        mvc.perform(get("/actuator/env")).andExpect(status().isNotFound());
    }

    @Test
    void sinSesionResponde401ConProblemDetailsEnEspanol() throws Exception {
        var respuesta = mvc.perform(get("/api/v1/sesion"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.title").value("Sesión no iniciada"))
                .andReturn().getResponse();

        // El cuerpo viaja en UTF-8: la "ó" ocupa dos bytes.
        assertThat(new String(respuesta.getContentAsByteArray(), StandardCharsets.UTF_8))
                .contains("Sesión no iniciada");
    }

    @Test
    void lasTareasProgramadasEstanActivas() {
        assertThat(contexto.getBeanNamesForType(ScheduledAnnotationBeanPostProcessor.class)).isNotEmpty();
    }
}
