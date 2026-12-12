package ar.com.sportgestor.comun;

/**
 * Una regla de negocio no se cumple. Se responde con 422 y el código de la regla
 * (por ejemplo {@code RN-12}) en la propiedad {@code codigo} del Problem Details.
 */
public class ReglaDeNegocioException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final String codigo;

    public ReglaDeNegocioException(String codigo, String mensaje) {
        super(mensaje);
        this.codigo = codigo;
    }

    public String getCodigo() {
        return codigo;
    }
}
