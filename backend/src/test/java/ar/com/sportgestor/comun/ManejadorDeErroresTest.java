package ar.com.sportgestor.comun;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

class ManejadorDeErroresTest {

    private MockMvc mvc;

    @BeforeEach
    void preparar() {
        mvc = MockMvcBuilders.standaloneSetup(new ControladorDeEjemplo())
                .setControllerAdvice(new ManejadorDeErrores())
                .build();
    }

    @Test
    void unaReglaDeNegocioSeResponde422ConSuCodigo() throws Exception {
        mvc.perform(get("/regla"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(422))
                .andExpect(jsonPath("$.title").value("Regla de negocio no cumplida"))
                .andExpect(jsonPath("$.detail").value("La cuota ya está paga."))
                .andExpect(jsonPath("$.codigo").value("RN-99"));
    }

    @Test
    void laFaltaDeSesionSeResponde401() throws Exception {
        mvc.perform(get("/sin-sesion"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Sesión no iniciada"));
    }

    @RestController
    static class ControladorDeEjemplo {

        @GetMapping("/regla")
        String regla() {
            throw new ReglaDeNegocioException("RN-99", "La cuota ya está paga.");
        }

        @GetMapping("/sin-sesion")
        String sinSesion() {
            throw new NoAutenticadoException("No hay una sesión iniciada.");
        }
    }
}
