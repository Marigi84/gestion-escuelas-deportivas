package ar.com.sportgestor.comun;

/** Quien hace el pedido no tiene una sesión iniciada. Se responde con 401. */
public class NoAutenticadoException extends RuntimeException {

    public NoAutenticadoException(String mensaje) {
        super(mensaje);
    }
}
