import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ErrorDeApi } from '../api/errores.ts';
import { AvisoDeError } from './AvisoDeError.tsx';

afterEach(cleanup);
const texto = (error: unknown) => {
  render(<AvisoDeError error={error} />);
  return screen.getByRole('alert').textContent;
};

describe('AvisoDeError', () => {
  it('un 422 muestra el mensaje con el código de la regla', () => {
    expect(texto(new ErrorDeApi(422, { detail: 'Ya hay un pago igual de este alumno.', codigo: 'RN-12' }))).toBe('Ya hay un pago igual de este alumno. (RN-12)');
  });

  it('sin conexión, o si el pedido tarda demasiado, lo explica', () => {
    const esperado = 'No se pudo conectar con el servidor. Revisá la conexión y probá de nuevo.';
    expect(texto(new TypeError('Failed to fetch'))).toBe(esperado);
    cleanup();
    expect(texto(new DOMException('abortado', 'AbortError'))).toBe(esperado);
  });

  it('no muestra detalles técnicos de una falla inesperada', () => {
    expect(texto(new Error('undefined is not a function'))).toBe('Ocurrió un error inesperado. Probá de nuevo.');
  });

  it('sin error no muestra nada', () => {
    const { container } = render(<AvisoDeError error={null} />);
    expect(container.innerHTML).toBe('');
  });
});
