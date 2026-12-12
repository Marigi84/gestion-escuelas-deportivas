package ar.com.sportgestor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

class BaseDeDatosIT extends BaseDeIntegracion {

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void flywayAplicoLasMigracionesYLosDatosDePrueba() throws Exception {
        List<String> versiones = new ArrayList<>();
        try (var conexion = conexionDelOwner();
                PreparedStatement consulta = conexion.prepareStatement(
                        "select version, success from flyway_schema_history where version is not null "
                                + "order by installed_rank");
                ResultSet filas = consulta.executeQuery()) {
            while (filas.next()) {
                assertThat(filas.getBoolean("success")).as("migración %s", filas.getString("version")).isTrue();
                versiones.add(filas.getString("version"));
            }
        }
        assertThat(versiones).containsExactly("1", "2", "3", "4", "5", "6", "7", "8", "9", "100");
    }

    @Test
    void laAplicacionSeConectaComoGestionApp() {
        assertThat(jdbc.queryForObject("select current_user", String.class)).isEqualTo("gestion_app");
    }

    @Test
    void laBaseUsaUtf8() {
        assertThat(jdbc.queryForObject("show server_encoding", String.class)).isEqualTo("UTF8");
    }

    @Test
    void gestionAppNoPuedeBorrarPagos() {
        assertThatThrownBy(() -> jdbc.update("delete from pago"))
                .rootCause().hasMessageContaining("permission denied");
    }

    @Test
    void gestionAppNoPuedeModificarNiBorrarLaAuditoria() {
        assertThatThrownBy(() -> jdbc.update("update auditoria set accion = accion"))
                .rootCause().hasMessageContaining("permission denied");
        assertThatThrownBy(() -> jdbc.update("delete from auditoria"))
                .rootCause().hasMessageContaining("permission denied");
    }

    @Test
    void unTextoConTildesYEnieIdaYVuelta() throws Exception {
        String texto = "ñandú, tildes áéíóú";
        try (var conexion = conexionDelOwner()) {
            try (var s = conexion.createStatement()) {
                s.execute("create temp table prueba_utf8 (texto text)");
            }
            try (PreparedStatement insertar = conexion.prepareStatement("insert into prueba_utf8 values (?)")) {
                insertar.setString(1, texto);
                insertar.executeUpdate();
            }
            try (var s = conexion.createStatement(); ResultSet r = s.executeQuery("select texto from prueba_utf8")) {
                assertThat(r.next()).isTrue();
                assertThat(r.getString(1)).isEqualTo(texto);
            }
        }
        assertThat(jdbc.queryForObject("select ?::text", String.class, texto)).isEqualTo(texto);
    }
}
