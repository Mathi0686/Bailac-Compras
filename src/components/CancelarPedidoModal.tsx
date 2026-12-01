import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { supabase } from '../config/supabase';
import { ErrorAlert } from './ErrorAlert';

interface CancelarPedidoModalProps {
  abierto: boolean;
  nroRequerimiento: number | string | null;
  detalleIds?: Array<string | number>;
  onCerrar: () => void;
  onCancelado: () => Promise<void> | void;
}

export function CancelarPedidoModal({
  abierto,
  nroRequerimiento,
  detalleIds = [],
  onCerrar,
  onCancelado,
}: CancelarPedidoModalProps) {
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setComentario('');
    setErrorMensaje(null);
  }, [abierto, nroRequerimiento]);

  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !enviando) onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, enviando, onCerrar]);

  if (!abierto || nroRequerimiento === null) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando) return;

    setErrorMensaje(null);
    const texto = comentario.trim();
    if (!texto) {
      setErrorMensaje('El motivo de cancelación es obligatorio.');
      return;
    }

    if (detalleIds.length === 0) {
      setErrorMensaje('Seleccioná al menos un ítem para cancelar.');
      return;
    }

    setEnviando(true);
    try {
      const { error } = await supabase.rpc('gestionar_items_requerimiento', {
        p_nro: nroRequerimiento,
        p_detalle_ids: detalleIds,
        p_accion: 'CANCELAR',
        p_comentario: texto,
        p_datos: {},
      });

      if (error) {
        setErrorMensaje(error.message);
        return;
      }

      await onCancelado();
      onCerrar();
    } catch (err: unknown) {
      setErrorMensaje(
        err instanceof Error
          ? err.message
          : 'No se pudo cancelar el pedido.'
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-cancelar-pedido"
    >
      <div
        className="fixed inset-0 bg-zinc-900/45"
        onClick={() => !enviando && onCerrar()}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="titulo-cancelar-pedido" className="text-base font-semibold text-zinc-900">
              Cancelar ítems — Pedido N°{' '}
              <span className="font-mono tabular-nums">{nroRequerimiento}</span>
            </h2>
            {detalleIds.length > 0 && (
              <p className="mt-0.5 text-xs text-zinc-500">
                <span className="font-mono tabular-nums">{detalleIds.length}</span>{' '}
                {detalleIds.length === 1 ? 'ítem seleccionado' : 'ítems seleccionados'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={enviando}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4" noValidate>
          {errorMensaje && (
            <ErrorAlert
              message={errorMensaje}
              onDismiss={() => setErrorMensaje(null)}
            />
          )}

          <div>
            <label
              htmlFor="motivo-cancelacion"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Motivo de cancelación <span className="text-[#DC2626]">*</span>
            </label>
            <textarea
              id="motivo-cancelacion"
              rows={3}
              required
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder="Indicá por qué se cancela este requerimiento..."
              disabled={enviando}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20 disabled:bg-zinc-50"
            />
            <p className="mt-1 text-xs text-zinc-500">
              Esta observación quedará registrada como motivo de cierre del pedido.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onCerrar}
              disabled={enviando}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap"
            >
              Volver
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex items-center gap-2 rounded-md bg-[#DC2626] px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] disabled:opacity-60 whitespace-nowrap"
            >
              {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{enviando ? 'Cancelando...' : 'Confirmar cancelación'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
