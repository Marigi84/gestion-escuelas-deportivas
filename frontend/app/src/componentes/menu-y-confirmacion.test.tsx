import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ErrorDeApi } from '../api/errores.ts';
import { SESIONES_DE_EJEMPLO } from '../sesion/fuentes.ts';
import { Escudo } from './Escudo.tsx';
import { Menu } from './Menu.tsx';
import { menuDe } from './menus.ts';
import { DialogoDeConfirmacion } from './ui/DialogoDeConfirmacion.tsx';

beforeAll(() => {
  // jsdom no abre los diálogos: alcanza con marcarlos abiertos. El foco y Escape se prueban en el navegador.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});
afterEach(cleanup);

describe('menú sin conexión', () => {
  it('solo quedan activos Registrar pago y Pagos pendientes', () => {
    render(<MemoryRouter><Menu menu={menuDe(SESIONES_DE_EJEMPLO.admin!)} enLinea={false} /></MemoryRouter>);
    expect(screen.getAllByRole('link').map((e) => e.textContent)).toEqual(['Registrar pago', 'Pagos pendientes']);
    expect(screen.getByText('Sin conexión solo se puede cobrar.')).toBeTruthy();
    expect(screen.getByText('Reportes').textContent).toContain('necesita conexión');
  });
});

describe('escudo', () => {
  it('muestra la imagen y, si no se puede bajar, las iniciales', () => {
    const { container } = render(<Escudo nombre="Club Demo Vóley" imagen="https://ejemplo.test/escudo.png" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.textContent).toBe('CD');
  });
});

describe('diálogo de confirmación con motivo', () => {
  function abrir(alConfirmar: (motivo: string) => Promise<void>) {
    const alCerrar = vi.fn();
    render(
      <DialogoDeConfirmacion abierto titulo="¿Anular este pago?" confirmar="Anular pago" conMotivo alCerrar={alCerrar} alConfirmar={alConfirmar}>
        <p>El recibo queda anulado.</p>
      </DialogoDeConfirmacion>,
    );
    return alCerrar;
  }

  it('sin motivo, o con espacios, no confirma e indica qué falta', async () => {
    const alConfirmar = vi.fn(async () => undefined);
    const alCerrar = abrir(alConfirmar);
    await userEvent.type(screen.getByLabelText('Motivo'), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Anular pago' }));
    expect(screen.getByText('Escribí el motivo.')).toBeTruthy();
    expect(alConfirmar).not.toHaveBeenCalled();
    expect(alCerrar).not.toHaveBeenCalled();
  });

  it('cancelar no confirma', async () => {
    const alConfirmar = vi.fn(async () => undefined);
    const alCerrar = abrir(alConfirmar);
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(alCerrar).toHaveBeenCalledOnce();
    expect(alConfirmar).not.toHaveBeenCalled();
  });

  it('si el servidor lo rechaza queda abierto, con el código de la regla y el motivo escrito; al reintentar se cierra', async () => {
    const alConfirmar = vi
      .fn<(motivo: string) => Promise<void>>()
      .mockRejectedValueOnce(new ErrorDeApi(422, { detail: 'El pago ya está anulado.', codigo: 'RN-18' }))
      .mockResolvedValueOnce();
    const alCerrar = abrir(alConfirmar);
    await userEvent.type(screen.getByLabelText('Motivo'), ' Se cargó dos veces ');
    await userEvent.click(screen.getByRole('button', { name: 'Anular pago' }));
    expect((await screen.findByRole('alert')).textContent).toContain('RN-18');
    expect((screen.getByLabelText('Motivo') as HTMLInputElement).value).toBe(' Se cargó dos veces ');
    expect(alCerrar).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Anular pago' }));
    await waitFor(() => expect(alCerrar).toHaveBeenCalledOnce());
    expect(alConfirmar).toHaveBeenLastCalledWith('Se cargó dos veces');
  });
});
