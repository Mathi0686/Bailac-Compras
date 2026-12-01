import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { ErrorAlert } from './ErrorAlert';

export interface ConfigConfirmacion {
  titulo: string;
  mensaje: string;
  textoConfirmar: string;
  variante?: 'primario' | 'verde' | 'rojo';
  onConfirmar: () => Promise<{ error?: string | null }>;
}

interface ConfirmacionModalProps {
  config: ConfigConfirmacion | null;
  onCerrar: () => void;
  onExito: () => void;
}

export function ConfirmacionModal({
  config,
  onCerrar,
  onExito,
}: ConfirmacionModalProps) {
  const [procesando, setProcesando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (!config) return;
    setErrorMensaje(null);
  }, [config]);

  useEffect(() => {
    if (!config) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !procesando) onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config, procesando, onCerrar]);

  if (!config) return null;

  const handleConfirmar = async () => {
    if (procesando) return;
    setErrorMensaje(null);
    setProcesando(true);
    try {
      const res = await config.onConfirmar();
      if (res.error) {
        setErrorMensaje(res.error);
        return;
      }
      onExito();
      onCerrar();
    } catch (err: unknown) {
      setErrorMensaje(
        err instanceof Error ? err.message : 'No se pudo completar la operación.'
      );
    } finally {
      setProcesando(false);
    }
  };

  const claseBoton =
    config.variante === 'rojo'
      ? 'bg-[#DC2626] hover:bg-red-700 focus-visible:ring-[#DC2626]'
      : config.variante === 'verde'
        ? 'bg-[#16A34A] hover:bg-green-700 focus-visible:ring-[#16A34A]'
        : 'bg-[#EF4A23] hover:bg-[#D93D18] focus-visible:ring-[#EF4A23]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-confirmacion"
    >
      <div
        className="fixed inset-0 bg-zinc-900/45"
        onClick={() => !procesando && onCerrar()}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <h2 id="titulo-confirmacion" className="text-base font-semibold text-zinc-900">
            {config.titulo}
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            disabled={procesando}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {errorMensaje && (
            <ErrorAlert
              message={errorMensaje}
              onDismiss={() => setErrorMensaje(null)}
            />
          )}

          <p className="text-sm text-zinc-700">{config.mensaje}</p>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onCerrar}
              disabled={procesando}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmar}
              disabled={procesando}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 disabled:opacity-60 whitespace-nowrap ${claseBoton}`}
            >
              {procesando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{procesando ? 'Procesando...' : config.textoConfirmar}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
