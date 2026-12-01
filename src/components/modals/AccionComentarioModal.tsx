import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import type { RequerimientoItemDetalle } from '../../types/requerimientos';
import {
  esPrioridadUrgente,
  obtenerCantCompradaItem,
  obtenerCantPendienteItem,
  obtenerClasesEstado,
  obtenerEstadoVisualItem,
} from '../../utils/estados';
import { formatearPesosAR } from '../../utils/formatters';
import { ErrorAlert } from '../ErrorAlert';

export interface ContextoPedidoAccion {
  servicio?: string | null;
  solicitante?: string | null;
  prioridad?: string | null;
  montoEstimado?: number | null;
  motivoAutorizacion?: string | null;
}

export interface ConfigAccionModal {
  titulo: string;
  descripcion: string;
  nroRequerimiento: number | string;
  etiquetaComentario: string;
  placeholderComentario: string;
  comentarioObligatorio: boolean;
  textoBoton: string;
  varianteBoton: 'primario' | 'verde' | 'rojo';
  itemsSeleccionados?: RequerimientoItemDetalle[];
  contextoPedido?: ContextoPedidoAccion;
  onConfirmar: (comentario: string) => Promise<{ error?: string | null }>;
}

interface AccionComentarioModalProps {
  config: ConfigAccionModal | null;
  onCerrar: () => void;
  onExito: () => Promise<void> | void;
}

export function AccionComentarioModal({
  config,
  onCerrar,
  onExito,
}: AccionComentarioModalProps) {
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (!config) return;
    setComentario('');
    setErrorMensaje(null);
  }, [config]);

  useEffect(() => {
    if (!config) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !enviando) onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config, enviando, onCerrar]);

  if (!config) return null;

  const itemsSeleccionados = config.itemsSeleccionados ?? [];
  const tieneItems = itemsSeleccionados.length > 0;
  const ctx = config.contextoPedido;
  const tieneContexto = Boolean(
    ctx &&
      (ctx.servicio ||
        ctx.solicitante ||
        ctx.prioridad ||
        (ctx.montoEstimado !== null && ctx.montoEstimado !== undefined) ||
        (ctx.motivoAutorizacion && ctx.motivoAutorizacion.trim() !== ''))
  );

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando) return;
    setErrorMensaje(null);

    const texto = comentario.trim();
    if (config.comentarioObligatorio && !texto) {
      setErrorMensaje('Este comentario es obligatorio.');
      return;
    }

    setEnviando(true);
    try {
      const res = await config.onConfirmar(texto);
      if (res.error) {
        setErrorMensaje(res.error);
        return;
      }
      await onExito();
      onCerrar();
    } catch (err: unknown) {
      setErrorMensaje(
        err instanceof Error ? err.message : 'No se pudo completar la acción.'
      );
    } finally {
      setEnviando(false);
    }
  };

  const claseBoton =
    config.varianteBoton === 'rojo'
      ? 'bg-[#DC2626] hover:bg-red-700 focus-visible:ring-[#DC2626]'
      : config.varianteBoton === 'verde'
        ? 'bg-[#16A34A] hover:bg-green-700 focus-visible:ring-[#16A34A]'
        : 'bg-[#EF4A23] hover:bg-[#D93D18] focus-visible:ring-[#EF4A23]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-accion-modal"
    >
      <div
        className="fixed inset-0 bg-zinc-900/45"
        onClick={() => !enviando && onCerrar()}
        aria-hidden="true"
      />

      <div
        className={`relative z-10 w-full ${
          tieneItems ? 'max-w-lg' : 'max-w-md'
        } rounded-lg border border-zinc-200 bg-white shadow-xl`}
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="titulo-accion-modal" className="text-base font-semibold text-zinc-900">
              {config.titulo}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Pedido N° <span className="font-mono tabular-nums">{config.nroRequerimiento}</span>
              {tieneItems && (
                <>
                  {' · '}
                  <span className="font-mono tabular-nums">{itemsSeleccionados.length}</span>{' '}
                  {itemsSeleccionados.length === 1 ? 'ítem seleccionado' : 'ítems seleccionados'}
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
          <p className="text-sm text-zinc-600">{config.descripcion}</p>

          {tieneContexto && ctx && (
            <div className="rounded-md border border-zinc-200 bg-zinc-50/80 px-3.5 py-2.5 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-zinc-600">
                {ctx.servicio && (
                  <span>
                    Servicio: <strong className="font-medium text-zinc-900">{ctx.servicio}</strong>
                  </span>
                )}
                {ctx.solicitante && (
                  <span>
                    Solicitante: <strong className="font-medium text-zinc-900">{ctx.solicitante}</strong>
                  </span>
                )}
                {ctx.prioridad && (
                  <span
                    className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-medium ${
                      esPrioridadUrgente(ctx.prioridad)
                        ? 'border-red-200 bg-red-50 text-[#DC2626]'
                        : 'border-zinc-200 bg-white text-zinc-700'
                    }`}
                  >
                    {ctx.prioridad}
                  </span>
                )}
              </div>
              {ctx.montoEstimado !== null && ctx.montoEstimado !== undefined && (
                <div className="text-zinc-600">
                  Monto estimado informado:{' '}
                  <strong className="font-mono tabular-nums text-zinc-900">
                    {formatearPesosAR(ctx.montoEstimado)}
                  </strong>
                </div>
              )}
              {ctx.motivoAutorizacion && ctx.motivoAutorizacion.trim() !== '' && (
                <div className="text-zinc-700">
                  <span className="text-zinc-500">Motivo de solicitud: </span>
                  {ctx.motivoAutorizacion}
                </div>
              )}
            </div>
          )}

          {tieneItems && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-zinc-700">
                <span>Detalle de ítems incluidos</span>
                <span className="font-mono tabular-nums text-zinc-500">
                  {itemsSeleccionados.length}
                </span>
              </div>
              <ul className="max-h-56 divide-y divide-zinc-200/80 overflow-y-auto rounded-md border border-zinc-200 bg-zinc-50/50">
                {itemsSeleccionados.map((it, idx) => {
                  const desc =
                    it.descripcion ?? it.item_descripcion ?? 'Ítem sin descripción';
                  const obs = it.observaciones_item ?? it.observaciones;
                  const cantComprada = obtenerCantCompradaItem(it);
                  const cantPendiente = obtenerCantPendienteItem(it);
                  const estadoVisual = obtenerEstadoVisualItem(it);
                  const montoEstItem =
                    typeof it.monto_estimado === 'number' &&
                    Number.isFinite(it.monto_estimado)
                      ? it.monto_estimado
                      : null;

                  return (
                    <li
                      key={String(it.detalle_id ?? it.id ?? it.item_id ?? idx)}
                      className="px-3 py-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                            {it.codigo && (
                              <span className="font-mono text-[11px] text-zinc-500 tabular-nums shrink-0">
                                {it.codigo}
                              </span>
                            )}
                            <span className="font-medium text-zinc-900 leading-snug">
                              {desc}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <span className="font-semibold text-zinc-900">
                            {it.cantidad}
                          </span>
                          {it.unidad && (
                            <span className="ml-1 text-[11px] font-normal text-zinc-500">
                              {it.unidad}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-500">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${obtenerClasesEstado(
                            estadoVisual
                          )}`}
                        >
                          {estadoVisual}
                        </span>
                        {it.rubro && <span>Rubro: {it.rubro}</span>}
                        {cantComprada > 0 && (
                          <span className="font-mono tabular-nums">
                            Comp.: {cantComprada} · Pend.: {cantPendiente}
                          </span>
                        )}
                        {montoEstItem !== null && (
                          <span className="font-mono tabular-nums text-zinc-700">
                            Est.: {formatearPesosAR(montoEstItem)}
                          </span>
                        )}
                        {obs && String(obs).trim() !== '' && (
                          <span className="text-zinc-600">Obs.: {String(obs)}</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {errorMensaje && (
            <ErrorAlert
              message={errorMensaje}
              onDismiss={() => setErrorMensaje(null)}
            />
          )}

          <div>
            <label
              htmlFor="accion-comentario"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              {config.etiquetaComentario}{' '}
              {config.comentarioObligatorio && (
                <span className="text-[#DC2626]">*</span>
              )}
            </label>
            <textarea
              id="accion-comentario"
              rows={3}
              required={config.comentarioObligatorio}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder={config.placeholderComentario}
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
              Volver
            </button>
            <button
              type="submit"
              disabled={enviando}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 disabled:opacity-60 whitespace-nowrap ${claseBoton}`}
            >
              {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{enviando ? 'Procesando...' : config.textoBoton}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
