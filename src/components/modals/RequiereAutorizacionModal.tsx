import { useEffect, useState, type FormEvent } from 'react';
import { Info, Loader2, X } from 'lucide-react';
import { supabase } from '../../config/supabase';
import { formatearPesosAR } from '../../utils/formatters';
import { ErrorAlert } from '../ErrorAlert';

interface RequiereAutorizacionModalProps {
  abierto: boolean;
  nroRequerimiento: number | string | null;
  detalleIds?: Array<string | number>;
  onCerrar: () => void;
  onGuardado: () => Promise<void> | void;
}

export function RequiereAutorizacionModal({
  abierto,
  nroRequerimiento,
  detalleIds = [],
  onCerrar,
  onGuardado,
}: RequiereAutorizacionModalProps) {
  const [motivo, setMotivo] = useState('');
  const [montoEstimado, setMontoEstimado] = useState('');
  const [montoReferencia, setMontoReferencia] = useState<number | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setMotivo('');
    setMontoEstimado('');
    setErrorMensaje(null);

    let activo = true;

    const cargarParametro = async () => {
      try {
        const { data, error } = await supabase
          .from('parametros_sistema')
          .select('monto_referencia_autorizacion')
          .limit(1)
          .maybeSingle();

        if (!activo) return;
        if (error) {
          setErrorMensaje(error.message);
          return;
        }
        const val = data?.monto_referencia_autorizacion;
        setMontoReferencia(
          val !== undefined && val !== null && !Number.isNaN(Number(val))
            ? Number(val)
            : null
        );
      } catch {
        // Si no se pudo leer el parámetro, no bloquea el envío
      }
    };

    cargarParametro();

    return () => {
      activo = false;
    };
  }, [abierto]);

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

    let montoNum: number | null = null;
    if (montoEstimado.trim() !== '') {
      const parsed = Number(montoEstimado.replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorMensaje('Si ingresás un monto estimado, debe ser mayor a 0.');
        return;
      }
      montoNum = parsed;
    }

    if (detalleIds.length === 0) {
      setErrorMensaje('Seleccioná al menos un ítem para enviar a autorización.');
      return;
    }

    setEnviando(true);
    try {
      const { error } = await supabase.rpc('gestionar_items_requerimiento', {
        p_nro: nroRequerimiento,
        p_detalle_ids: detalleIds,
        p_accion: 'PEDIR_AUTORIZACION',
        p_comentario: motivo.trim() || null,
        p_datos: {
          monto_estimado: montoNum ?? null,
        },
      });

      if (error) {
        setErrorMensaje(error.message);
        return;
      }

      await onGuardado();
      onCerrar();
    } catch (err: unknown) {
      setErrorMensaje(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar a autorización.'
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
      aria-labelledby="titulo-requiere-aut"
    >
      <div
        className="fixed inset-0 bg-zinc-900/45"
        onClick={() => !enviando && onCerrar()}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="titulo-requiere-aut" className="text-base font-semibold text-zinc-900">
              Enviar a autorización
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Pedido N° <span className="font-mono tabular-nums">{nroRequerimiento}</span>
              {detalleIds.length > 0 && (
                <>
                  {' · '}
                  <span className="font-mono tabular-nums">{detalleIds.length}</span>{' '}
                  {detalleIds.length === 1 ? 'ítem seleccionado' : 'ítems seleccionados'}
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={enviando}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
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

          {montoReferencia !== null && (
            <div className="flex items-start gap-2.5 rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
              <span>
                Recordatorio: monto de referencia para autorización{' '}
                <strong className="font-mono tabular-nums text-zinc-900">
                  {formatearPesosAR(montoReferencia)}
                </strong>
              </span>
            </div>
          )}

          <div>
            <label
              htmlFor="aut-monto-estimado"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Monto estimado ($) (opcional)
            </label>
            <input
              id="aut-monto-estimado"
              type="number"
              step="any"
              min="0.01"
              value={montoEstimado}
              onChange={(e) => setMontoEstimado(e.target.value)}
              placeholder="0.00"
              disabled={enviando}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
          </div>

          <div>
            <label
              htmlFor="aut-motivo"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Motivo (opcional)
            </label>
            <textarea
              id="aut-motivo"
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Aclaración para quien autoriza..."
              disabled={enviando}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onCerrar}
              disabled={enviando}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60 whitespace-nowrap"
            >
              {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{enviando ? 'Enviando...' : 'Enviar a autorización'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
