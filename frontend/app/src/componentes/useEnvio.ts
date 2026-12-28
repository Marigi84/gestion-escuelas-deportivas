import { useState } from 'react';

/** El envío de un formulario: mientras guarda, si salió bien y, si falló, por qué. */
export function useEnvio() {
  const [ocupado, setOcupado] = useState(false);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function enviar(accion: () => Promise<unknown>): Promise<void> {
    setOcupado(true);
    setListo(false);
    setError(null);
    try {
      await accion();
      setListo(true);
    } catch (e) {
      setError(e);
    }
    setOcupado(false);
  }

  return { ocupado, listo, error, enviar };
}

/**
 * Lleva el foco al primer campo con error, apenas React los marca. No espera al próximo cuadro de la pantalla: en un
 * equipo lento llegaría tarde y le sacaría el foco a quien ya está escribiendo en otro campo.
 */
export function irAlPrimerError(formulario: HTMLFormElement): void {
  queueMicrotask(() => formulario.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
