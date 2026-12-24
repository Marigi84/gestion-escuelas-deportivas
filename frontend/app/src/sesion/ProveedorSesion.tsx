import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { alVencerLaSesion } from '../api/cliente.ts';
import { ContextoSesion } from './contexto.ts';
import type { FuenteSesion, Sesion } from './tipos.ts';

export function ProveedorSesion({ fuente, children }: { fuente: FuenteSesion; children: ReactNode }) {
  const [cargando, setCargando] = useState(true);
  const [sesion, setSesion] = useState<Sesion | null>(null);

  const recargar = useCallback(async () => {
    setSesion(await fuente());
    setCargando(false);
  }, [fuente]);

  useEffect(() => {
    let vigente = true;
    fuente().then((s) => {
      if (!vigente) return;
      setSesion(s);
      setCargando(false);
    });
    return () => {
      vigente = false;
    };
  }, [fuente]);

  // La sesión venció mientras se usaba la aplicación: al volver a pedirla no hay, y cada zona lleva a su ingreso.
  useEffect(() => alVencerLaSesion(() => void recargar()), [recargar]);

  const valor = useMemo(() => ({ cargando, sesion, recargar }), [cargando, sesion, recargar]);
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}
