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

/** Lleva el foco al primer campo con error, cuando React ya los marcó. */
export function irAlPrimerError(formulario: HTMLFormElement): void {
  requestAnimationFrame(() => formulario.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
