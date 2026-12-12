package ar.com.sportgestor;

import java.util.UUID;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.MountableFile;

/**
 * Base de las pruebas de integración: levanta un PostgreSQL 16 real, crea los usuarios con el
 * script de producción ({@code scripts/crear-usuarios.sql}) y arranca Spring con el perfil
 * {@code prueba}. El contenedor es único para todas las pruebas de la ejecución.
 */
@SpringBootTest
@ActiveProfiles("prueba")
public abstract class BaseDeIntegracion {

    private static final String BASE = "gestion";
    private static final String CLAVE_OWNER = "owner-" + UUID.randomUUID();
    private static final String CLAVE_APP = "app-" + UUID.randomUUID();

    protected static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16")
            .withDatabaseName(BASE)
            .withUsername("postgres")
            .withPassword("admin-" + UUID.randomUUID())
            .withCopyFileToContainer(
                    MountableFile.forHostPath("scripts/crear-usuarios.sql"), "/tmp/crear-usuarios.sql");

    static {
        POSTGRES.start();
        crearUsuarios();
    }

    private static void crearUsuarios() {
        try {
            var resultado = POSTGRES.execInContainer(
                    "psql", "-U", POSTGRES.getUsername(), "-d", BASE,
                    "-v", "ON_ERROR_STOP=1",
                    "-v", "base=" + BASE,
                    "-v", "clave_owner=" + CLAVE_OWNER,
                    "-v", "clave_app=" + CLAVE_APP,
                    "-f", "/tmp/crear-usuarios.sql");
            if (resultado.getExitCode() != 0) {
                throw new IllegalStateException("Falló crear-usuarios.sql: " + resultado.getStderr());
            }
        } catch (Exception e) {
            throw new IllegalStateException("No se pudieron crear los usuarios de la base", e);
        }
    }

    @DynamicPropertySource
    static void conexion(DynamicPropertyRegistry registro) {
        registro.add("DB_URL", POSTGRES::getJdbcUrl);
        registro.add("DB_APP_USER", () -> "gestion_app");
        registro.add("DB_APP_PASSWORD", () -> CLAVE_APP);
        registro.add("DB_OWNER_USER", () -> "gestion_owner");
        registro.add("DB_OWNER_PASSWORD", () -> CLAVE_OWNER);
    }

    /** Conexión como dueño del esquema, para verificar cosas que la aplicación no puede ver. */
    protected static java.sql.Connection conexionDelOwner() throws java.sql.SQLException {
        return java.sql.DriverManager.getConnection(POSTGRES.getJdbcUrl(), "gestion_owner", CLAVE_OWNER);
    }
}
