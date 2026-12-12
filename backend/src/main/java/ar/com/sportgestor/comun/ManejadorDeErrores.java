package ar.com.sportgestor.comun;

import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Convierte los errores en Problem Details (RFC 9457, {@code application/problem+json}),
 * con los títulos en español (ADR-014).
 */
@RestControllerAdvice
public class ManejadorDeErrores extends ResponseEntityExceptionHandler {

    private static final Map<Integer, String> TITULOS = Map.of(
            400, "Pedido inválido",
            401, "Sesión no iniciada",
            403, "Acceso denegado",
            404, "No encontrado",
            405, "Método no permitido",
            406, "Formato no aceptable",
            409, "Conflicto",
            415, "Tipo de contenido no soportado",
            422, "Regla de negocio no cumplida",
            500, "Error interno");

    @ExceptionHandler(ReglaDeNegocioException.class)
    ResponseEntity<Object> reglaDeNegocio(ReglaDeNegocioException ex, WebRequest request) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_CONTENT, ex.getMessage());
        problema.setProperty("codigo", ex.getCodigo());
        return handleExceptionInternal(ex, problema, new HttpHeaders(), HttpStatus.UNPROCESSABLE_CONTENT, request);
    }

    @ExceptionHandler(NoAutenticadoException.class)
    ResponseEntity<Object> noAutenticado(NoAutenticadoException ex, WebRequest request) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, ex.getMessage());
        return handleExceptionInternal(ex, problema, new HttpHeaders(), HttpStatus.UNAUTHORIZED, request);
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(
            Exception ex, Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        if (body instanceof ProblemDetail problema) {
            problema.setTitle(TITULOS.getOrDefault(statusCode.value(), "Error"));
        }
        return super.handleExceptionInternal(ex, body, headers, statusCode, request);
    }
}
